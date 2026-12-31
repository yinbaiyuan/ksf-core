import { agyOutput as structuredOutput } from './local-agy-output.js';
import { chatOutput, clientConversation, maxChatMessages } from './local-chat.js';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { assert, createCoordinator, digest } from './workbench-common.js';
import { atomicJSON, readJSON, safeDirectory } from '../ai-tasks/store.js';
import { canonical, terminal } from '../ai-tasks/schema.js';
import { localImage } from './local-ai-reference.js';

function text(messages) {
  assert(
    Array.isArray(messages) && messages.length && messages.length <= maxChatMessages,
    'invalid_messages',
    '需要文本消息。',
  );
  return messages
    .map((m) => {
      assert(
        ['system', 'developer', 'user', 'assistant'].includes(m?.role) && !m.tool_calls,
        'invalid_role',
        '不支持工具或未知角色。',
      );
      const content = Array.isArray(m.content)
        ? m.content
            .map((p) => {
              assert(p?.type === 'text' && typeof p.text === 'string', 'text_only', '文本接口只接收文字。');
              return p.text;
            })
            .join('\n')
        : m.content;
      assert(typeof content === 'string' && content.trim(), 'invalid_content', '消息不能为空。');
      return m.role + '\n' + content;
    })
    .join('\n\n');
}

export function createLocalKeys(root, ai) {
  const dir = join(root, '.agents', 'user-data', 'ai'),
    file = join(dir, 'local-api-keys.json');
  const lock = createCoordinator(),
    active = new Map();
  async function load() {
    await safeDirectory(root, dir);
    const data = await readJSON(file, { schemaVersion: 1, items: [] });
    assert(data.schemaVersion === 1 && Array.isArray(data.items), 'KEY_STORAGE', '密钥记录不可用。', 500);
    return data;
  }
  async function plans() {
    const catalog = await ai.describe({ appId: 'ksf.local-keys' }, { agy: true });
    return catalog.profiles
      .filter((p) => ['codex', 'agy'].includes(p.kind) && p.capabilities.includes('text'))
      .map((p) => ({
        kind: p.kind,
        contextWindow: p.limits.contextWindow,
        profileId: p.id,
        executorId: p.executorId,
        model: p.model || 'ksf-default',
        image: p.kind === 'agy' ? process.platform === 'darwin' : p.capabilities.includes('image'),
      }));
  }
  function match(key, options) {
    return options.find(
      (p) =>
        p.kind === (key.kind ?? 'codex') &&
        p.profileId === key.profileId &&
        p.executorId === key.executorId &&
        p.model === key.model &&
        (!key.image || p.image),
    );
  }
  async function manage(input) {
    return lock.run('keys', async () => {
      const data = await load(),
        options = await plans();
      let secret;
      if (input.action === 'create') {
        const name = typeof input.name === 'string' ? input.name.trim() : '';
        assert(
          name && name.length <= 60 && !/[\x00-\x1f]/.test(name),
          'KEY_NAME',
          '请输入应用名称，最多 60 字。',
        );
        const plan = options.find((p) => p.profileId === input.profileId);
        assert(
          plan &&
            (input.kind ?? 'codex') === plan.kind &&
            input.model === plan.model &&
            input.executorId === plan.executorId &&
            (!input.image || plan.image),
          'KEY_PLAN',
          '方案已变化，请刷新。',
          409,
        );
        assert(data.items.length < 100, 'KEY_LIMIT', '请先撤销不用的密钥。');
        secret = 'sk-ksf-' + randomBytes(32).toString('base64url');
        data.items.push({
          kind: plan.kind,
          profileId: plan.profileId,
          executorId: plan.executorId,
          model: plan.model,
          image: input.image === true,
          id: randomUUID(),
          name,
          created: new Date().toISOString(),
          suffix: secret.slice(-6),
          hash: digest(secret),
        });
      } else if (input.action === 'revoke') {
        data.items = data.items.filter((k) => k.id !== input.id);
      } else assert(input.action === 'list', 'KEY_ACTION', '未知密钥操作。');
      if (input.action !== 'list') await atomicJSON(file, data);
      return {
        secret,
        options,
        keys: data.items.map(({ hash, ...key }) => ({
          ...key,
          kind: key.kind ?? 'codex',
          available: !!match(key, options),
        })),
      };
    });
  }
  async function authenticate(req) {
    const bearer = /^Bearer (sk-ksf-[A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization || '');
    const hash = bearer && Buffer.from(digest(bearer[1]), 'hex');
    const key = hash && (await load()).items.find((k) => timingSafeEqual(hash, Buffer.from(k.hash, 'hex')));
    assert(key, 'invalid_api_key', '密钥无效或已撤销。', 401);
    return key;
  }
  async function handle(req, url, send, res, readBody) {
    const reply = (code, value) =>
      send(code, JSON.stringify(value), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' });
    const pictures = [];
    async function releasePictures() {
      if (pictures.length) await Promise.allSettled(pictures.splice(0).map((p) => p.dispose()));
    }
    let slot,
      task,
      caller,
      ref,
      replay = false,
      keyed = false,
      delivered = false,
      done = false;
    try {
      assert(
        ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
          !req.headers.origin &&
          !req.headers['sec-fetch-site'],
        'local_only',
        '请从本机应用后端调用。',
        403,
      );
      const key = await authenticate(req);
      const plan = match(key, await plans());
      assert(plan, 'plan_disabled', '调用方案不可用。', 403);
      const created = Math.floor(Date.now() / 1000),
        model = key.model;
      if (req.method === 'GET') {
        const info = {
          id: model,
          created,
          object: 'model',
          owned_by: 'ksf',
          ksf: {
            contextWindow: plan.contextWindow,
            idempotencyKey: true,
            outputLimits: { stop: 'text', maxCompletionTokens: false },
            capabilities: [
              'text',
              'stream',
              'json_object',
              'json_schema',
              'vision',
              ...(key.kind === 'agy' ? [] : ['history', 'tools']),
              ...(key.image ? ['image', 'reference_image'] : []),
            ],
            maxVisionImages: 4,
            maxReferenceImages: key.image ? 1 : 0,
          },
        };
        if (url.pathname === '/v1/models') return reply(200, { object: 'list', data: [info] });
        if (url.pathname === '/v1/models/' + encodeURIComponent(model)) return reply(200, info);
      }
      const image = url.pathname === '/v1/images/generations';
      assert(
        req.method === 'POST' && (image || url.pathname === '/v1/chat/completions'),
        'not_found',
        '不支持该接口。',
        404,
      );
      assert(!image || key.image, 'image_forbidden', '此密钥未授权生图。', 403);
      assert((active.get(key.id) || 0) < 4, 'busy', '并发请求过多。', 429);
      slot = key.id;
      active.set(slot, (active.get(slot) || 0) + 1);
      const body = await readBody(req, image ? 5 * 1024 * 1024 : 8 * 1024 * 1024);
      const token = req.headers['idempotency-key'];
      keyed = token !== undefined;
      assert(
        !keyed || (typeof token === 'string' && /^[!-~]{1,256}$/.test(token)),
        'invalid_idempotency_key',
        '幂等键须为 1 至 256 个非空白 ASCII 字符。',
      );
      // The caller identity already scopes keys. Hash the wire request before
      // allocating transient images, translating tools or setting a deadline.
      const operation = keyed ? 'http:' + digest(url.pathname + '\n' + token) : randomUUID();
      const requestHash = keyed ? digest(canonical(body)) : undefined;
      if (!image && (body.max_completion_tokens != null || body.max_tokens != null)) {
        assert(
          req.headers['x-ksf-strict-limits'] !== '1',
          'unsupported_limit',
          'CLI 不能保证输出 token 上限。',
        );
        res.setHeader('X-KSF-Unsupported-Limits', 'max_tokens, max_completion_tokens');
      }
      if (body.stop != null) {
        const stops = Array.isArray(body.stop) ? body.stop : [body.stop];
        assert(
          !image &&
            (!body.response_format || body.response_format.type === 'text') &&
            stops.length > 0 &&
            stops.length <= 4 &&
            stops.every((s) => typeof s === 'string' && s.length && s.length <= 1024),
          'unsupported_stop',
          '停止串仅支持文本，最多 4 个非空字符串。',
        );
      }
      assert(body.model === model, 'invalid_model', '请使用密钥对应的模型名。', 403);
      assert(
        (!image || (!body.stream && !body.tools)) &&
          (!body.stream || body.stream === true) &&
          !(key.kind === 'agy' && body.tools) &&
          !body.functions &&
          !body.function_call &&
          (body.n ?? 1) === 1,
        'unsupported',
        '每次仅支持一条结果，工具仅适用于 Codex 文本。',
      );
      let structured;
      let instruction, conversation;
      if (image) {
        assert(
          typeof body.prompt === 'string' &&
            body.prompt.trim() &&
            ['b64_json', undefined].includes(body.response_format),
          'invalid_prompt',
          '请提供提示词，返回格式为 b64_json。',
        );
        if (key.kind === 'agy') {
          assert(
            (body.output_format ?? 'png') === 'png' && !body.mask && body.background !== 'transparent',
            'unsupported_format',
            'agy 仅提供普通 PNG 输出。',
          );
        }
        const size = body.aspect_ratio || body.size || 'auto';
        assert(
          typeof size === 'string' && /^(auto|[0-9]{1,5}[:x][0-9]{1,5})$/.test(size),
          'invalid_size',
          '画幅参数无效。',
        );
        instruction = (size === 'auto' ? '' : '画幅要求 ' + size + '。\n') + body.prompt;
        if (body.image != null) ref = await localImage(root, body.image);
      } else {
        if (body.response_format != null && body.response_format.type !== 'text') {
          structured = structuredOutput(body.response_format);
        }
        const extended =
          key.kind !== 'agy' &&
          (body.tools != null ||
            body.tool_choice != null ||
            (Array.isArray(body.messages) && body.messages.some((m) => m?.role === 'tool' || m?.tool_calls)));
        if (extended) {
          assert(!structured, 'unsupported', '请分开使用结构化结果和工具。');
        }
        // Extract images before serializing tool history, including follow-up tool results.
        // Claude Code replays the original user image on subsequent Codex turns.
        if (Array.isArray(body.messages)) {
          const users = key.kind === 'agy' ? body.messages.slice(-1) : body.messages;
          const parts = users.flatMap((m) =>
            m?.role === 'user' && Array.isArray(m.content)
              ? m.content.filter((part) => part?.type === 'image_url')
              : [],
          );
          if (parts.length) {
            assert(parts.length <= 4, 'image_count', '一次最多上传 4 张图片。');
            let total = 0;
            for (const part of parts) {
              const { url, detail } = part.image_url ?? {};
              assert(
                typeof url === 'string' && [undefined, 'auto', 'high', 'low'].includes(detail),
                'invalid_image',
                '请通过 image_url.url 提供内嵌图片。',
              );
              const picture = await localImage(root, url);
              pictures.push(picture);
              total += picture.reference.value.size;
              assert(total <= 12 * 1024 * 1024, 'image_size', '图片转换后合计不能超过 12 MiB。');
              part.type = 'text';
              part.text = '[图片 ' + pictures.length + ']';
              delete part.image_url;
            }
          }
        }
        if (extended) conversation = clientConversation(body, text);
        const material = extended ? null : text(body.messages);
        if (key.kind === 'agy') {
          const messages = body.messages;
          assert(
            messages.at(-1).role === 'user' &&
              messages.slice(0, -1).every((m) => ['system', 'developer'].includes(m.role)) &&
              messages.every((m) => !m.function_call && !m.tool_call_id) &&
              !body.tool_choice &&
              !body.function_call &&
              !body.previous_response_id &&
              !body.conversation,
            'independent_task_required',
            'agy 仅接受一条用户任务，可附前置说明，不支持对话历史或工具调用。',
          );
          instruction =
            '请独立完成以下一次性任务，直接交付最终成果。\n' + material + (structured?.suffix ?? '');
        } else {
          instruction =
            conversation?.instruction ??
            '按以下对话完成最后的用户请求，仅返回最终答案。\n' + material + (structured?.suffix ?? '');
        }
      }
      caller = { appId: 'ksf.key.' + key.id };
      const deadline = Date.now() + 295000;
      task = await lock.run('keys', async () => {
        await authenticate(req);
        assert(!res.destroyed, 'closed', '请求已关闭。');
        if (keyed) {
          const existing = await ai.lookup(caller, operation);
          if (existing) {
            assert(
              existing.context?.requestHash === requestHash,
              'idempotency_conflict',
              '相同幂等键对应不同请求。',
              409,
            );
            // A repeated tool response could cause a second client-side write.
            assert(
              !conversation?.clientTools?.length,
              'tool_replay_blocked',
              '工具请求已提交，请核对原操作。',
              409,
            );
            replay = true;
            return existing;
          }
        }
        return ai.submitLocal(
          caller,
          {
            contractVersion: 'ai-task-v1',
            idempotencyKey: operation,
            context: { deliveryTarget: 'http-write', ...(keyed ? { requestHash } : {}) },
            profileId: key.profileId,
            instruction,
            inputs: [],
            limits: { maxAttempts: 1 },
            deadlineAt: new Date(deadline).toISOString(),
            outputSpec: structured?.spec ?? { format: image ? 'image' : 'text' },
          },
          {
            kind: key.kind ?? 'codex',
            executorId: key.executorId,
            model: key.model,
            allowImage: key.image === true,
            reference: ref?.reference,
            visionImages: pictures.length ? pictures.map((p) => p.reference) : undefined,
            clientTools: conversation?.clientTools,
            stream: body.stream === true && !structured,
          },
        );
      });
      if (replay && terminal(task.status) && task.status !== 'succeeded')
        assert(false, 'prior_attempt_unsuccessful', '原请求未成功，未重复生成。', 409);
      const output = chatOutput(res, body, task.aiTaskId, created);
      let cursor = 0;
      while (body.stream || !terminal(task.status)) {
        if (res.destroyed) {
          // A keyed owner keeps the input files alive until settlement. A
          // detached subscriber never owns or cancels the underlying task.
          if (!keyed || replay || terminal(task.status)) return;
          assert(Date.now() < deadline, 'timeout', '任务超时。', 504);
          await wait(250);
          task = await ai.get(caller, task.aiTaskId);
          continue;
        }
        assert(Date.now() < deadline, 'timeout', '任务超时。', 504);
        if (body.stream) {
          const page = await ai.events(caller, task.aiTaskId, cursor);
          task = page.snapshot;
          cursor = page.afterSeq;
          await authenticate(req);
          for (const e of page.events)
            if (!structured && e.type === 'text-delta' && !conversation?.required) output.delta(e.text);
          if (page.hasMore) continue;
          if (terminal(task.status)) break;
          await wait(65);
          continue;
        }
        await wait(300);
        task = await ai.get(caller, task.aiTaskId);
      }
      done = true;
      if (task.error?.code === 'AI_PROVIDER_UNAVAILABLE') {
        assert(false, 'provider_unavailable', '上游服务暂时没有可用容量，请稍后重试。', 503);
      }
      await releasePictures();
      assert(
        task.status === 'succeeded',
        'generation_failed',
        '生成未完成，请在 KSF 活动监视器中查看。',
        502,
      );
      await authenticate(req);
      if (res.destroyed) return;
      const resultData = await ai.readResult(caller, task.aiTaskId);
      const value = structured ? structured.encode(resultData.value) : resultData.value;
      if (image) {
        const chunks = [];
        for (let offset = 0; offset < value.size; ) {
          const part = await ai.readImageChunk(caller, task.aiTaskId, offset);
          const chunk = Buffer.from(part.base64, 'base64');
          assert(chunk.length, 'invalid_image', '图片不完整。', 502);
          chunks.push(chunk);
          offset += chunk.length;
        }
        reply(200, { created, data: [{ b64_json: Buffer.concat(chunks).toString('base64') }] });
        delivered = true;
        return;
      }
      const u = task.usage;
      const usage =
        Number.isInteger(u?.inputTokens) && Number.isInteger(u?.outputTokens)
          ? {
              prompt_tokens: u.inputTokens,
              completion_tokens: u.outputTokens,
              total_tokens: u.inputTokens + u.outputTokens,
            }
          : undefined;
      const result = output.finish(
        value,
        usage,
        task.execution?.attempts.at(-1)?.clientTool,
        conversation?.required,
      );
      if (result) reply(200, result);
      delivered = true;
    } catch (e) {
      await releasePictures();
      const status = e.status || 500;
      if (res.headersSent) {
        if (!res.destroyed)
          res.end(
            'data: ' +
              JSON.stringify({
                error: { code: e.status ? e.code : 'internal_error', message: 'KSF 生成已中止。' },
              }) +
              '\n\n',
          );
        return;
      }
      if (!res.destroyed)
        reply(status, {
          error: {
            message: e.status ? e.message : '本机服务暂不可用。',
            type:
              status === 401
                ? 'authentication_error'
                : status >= 500
                  ? 'server_error'
                  : 'invalid_request_error',
            code: e.status ? e.code : 'internal_error',
          },
        });
    } finally {
      if (delivered && task?.delivery) {
        // finish means flushed to the transport, not saved by the consumer.
        const receipt = task.delivery;
        const ack = () =>
          ai
            .delivery(caller, 'ack', { aiTaskId: receipt.aiTaskId, deliveryId: receipt.deliveryId })
            .catch(() => {});
        if (res.writableFinished) await ack();
        else if (!res.destroyed) res.once('finish', ack);
      }
      if (task && !done && !replay && !keyed) await ai.cancel(caller, task.aiTaskId).catch(() => {});
      await releasePictures();
      if (ref) await ref.dispose().catch(() => {});
      if (slot) {
        const n = active.get(slot) - 1;
        if (n) active.set(slot, n);
        else active.delete(slot);
      }
    }
  }
  return { manage, handle };
}
