import { contextEntry } from '../services/entry-context.js';
import { event, execute, finish, effectsKnown, receiptOutcome } from './agent-run.js';
import { workerStopped, supervise } from './agent-worker.js';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { existsSync, createReadStream } from 'node:fs';
import { readFile, stat, readdir, rm, realpath } from 'node:fs/promises';
import {
  canonical,
  reasoningEfforts,
  sha256,
  requireAI,
  exact,
  clone,
  checkSchema,
  integer,
  identifier,
  fail,
} from './schema.js';
import { safeDirectory, readJSON, atomicJSON } from './store.js';
import { readConfig, connectionContract, profileContract } from './profiles.js';
import { boundedFile, imageDigests, chunkSize } from './image.js';
import { openAgent } from './executors/agent.js';
import { stage, check, fileName, businessPath, regular } from './agent-materials.js';

const day = 86400000;
const expiry = (r, f) => Math.max(f.expiresAt ?? r.expiresAt, f.readUntil ?? 0);

const busy = (r) => ['queued', 'running', 'waiting', 'cancelling'].includes(r.status);
const unresolved = (r) => r.status === 'unknown' && !r.resolution;
const validateText = (value) => check(typeof value === 'string' && value.trim() && value.length <= 131072);

const environmentKey = (connection) =>
  connection?.kind === 'codex' ? sha256(canonical([connection.executablePath, connection.codexHome ?? null])) : null;

const publicSession = ({ environment, threadId, desktopTurnId, appId, ...s }) =>
  clone(s.connectionId && environment ? s : { ...s, needsNewSession: true });
const denied = () =>
  fail('AI_AGENT_PERMISSION', '请在「AI 服务」的 Codex 连接下为此应用授予所需的 Agent 权限。', { status: 403 });

export async function createAgents(
  store,
  coordinator,
  env,
  open = openAgent,
  wake,
  nextOrder = Date.now,
  accepting = () => true,
) {
  const root = await realpath(store.root),
    base = join(store.runtime, 'agents');
  const sessions = new Map(),
    runs = new Map(),
    active = new Map(),
    queue = new Map();
  const byKey = new Map(),
    bySession = new Map();
  const cursors = new WeakMap();
  function remember(r) {
    if (!runs.has(r.runId)) {
      const session = r.sessionId;
      if (!bySession.has(session)) bySession.set(session, []);
      bySession.get(session).push(r.runId);
      byKey.set(canonical([sessions.get(session).appId, r.key]), r.runId);
    }
    runs.set(r.runId, r);
  }
  const sessionRuns = (id) => (bySession.get(id) ?? []).map((key) => runs.get(key));
  // Publish terminal results only after native teardown and durable storage.
  function view({
    dir,
    inputDir,
    outDir,
    hash,
    key,
    profile,
    connection,
    materials,
    worker,
    acceptedOrder,
    dispatchOrder,
    launchBarrier,
    pid,
    processStart,
    nativePid,
    ackId,
    commandError,
    notified,
    detailCleaned,
    operationsClosed,
    ...r
  }) {
    if (active.has(r.runId) && !busy(r)) {
      return {
        runId: r.runId,
        sessionId: r.sessionId,
        version: Math.max(0, r.version - 1),
        createdAt: r.createdAt,
        status: 'running',
        events: r.events.slice(0, -1),
      };
    }
    const result = clone(r);
    if (result.files)
      for (const file of result.files) {
        delete file.chunks;
        file.expiresAt = expiry(r, file);
      }
    return result;
  }
  const grantsPath = join(base, 'grants.json');
  let grants = await readJSON(grantsPath, []);
  for (const g of grants) g.revision ??= sha256(canonical(g));
  // Invalidate before publishing a replacement, even when an ID is deleted then reused.
  async function invalidateGrants(connections) {
    const stale = grants.filter(
      (g) =>
        !g.invalidated &&
        (!g.environment || g.environment !== environmentKey(connections.find((c) => c.id === g.connectionId))),
    );
    if (!stale.length) return;
    const next = grants.map((g) => (stale.includes(g) ? { ...g, invalidated: true, revision: randomUUID() } : g));
    await atomicJSON(grantsPath, next);
    grants = next;
    for (const r of runs.values()) {
      if (
        busy(r) &&
        stale.some((g) => g.connectionId === r.connection.id && g.appId === sessions.get(r.sessionId).appId)
      )
        await cancel(r, 'revoked');
    }
  }
  if (grants.length) await invalidateGrants((await readConfig(store.home, 'connections')).items);
  const sessionDir = (id) => join(base, id);
  const saveSession = (s) => atomicJSON(join(sessionDir(s.sessionId), 'session.json'), s);
  const save = (r) => atomicJSON(join(r.dir, 'run.json'), r);
  // Keep a delivery stub when the owner deletes the conversation. Deletion
  // cannot silently discard files that another workflow is collecting.
  async function erase(s) {
    await safeDirectory(root, sessionDir(s.sessionId));
    const history = sessionRuns(s.sessionId);
    check(!history.some((r) => busy(r) || active.has(r.runId) || unresolved(r)), '仍有未决任务。');
    const tombstone = {
      sessionId: s.sessionId,
      appId: s.appId,
      connectionId: s.connectionId,
      deleted: true,
      readOnly: true,
    };
    await saveSession(tombstone);
    sessions.set(s.sessionId, tombstone);
    await rm(join(sessionDir(s.sessionId), 'native'), { recursive: true, force: true });
    for (const r of history) {
      const {
        runId,
        sessionId,
        dir,
        inputDir,
        outDir,
        key,
        hash,
        expiresAt,
        files,
        cleaned,
        status,
        finishedAt,
        settledAt,
        acceptedAt,
      } = r;
      const stub = {
        version: r.version + 1,
        events: [],
        createdAt: r.createdAt,
        runId,
        sessionId,
        dir,
        inputDir,
        outDir,
        key,
        hash,
        expiresAt,
        files,
        cleaned,
        status,
        finishedAt,
        settledAt,
        acceptedAt,
        deleted: true,
      };
      await save(stub);
      remember(stub);
      await rm(inputDir, { recursive: true, force: true });
      for (const name of ['command.json', 'transcript.jsonl', 'detail.jsonl', 'operations.json'])
        await rm(join(dir, name), { force: true });
    }
    return { deleted: true };
  }
  async function cleanup() {
    for (const r of runs.values()) {
      if (active.has(r.runId) || busy(r)) continue;
      if (!r.detailCleaned && r.finishedAt + 7 * day <= Date.now()) {
        await rm(join(r.dir, 'detail.jsonl'), { force: true });
        r.detailCleaned = true;
        await save(r);
      }
      if (r.cleaned || unresolved(r)) continue;
      for (const f of r.files ?? [])
        if (!f.expired && expiry(r, f) <= Date.now()) {
          await rm(join(r.outDir, fileName(f.name)), { force: true });
          f.expired = true;
          await save(r);
        }
      if (r.expiresAt <= Date.now() && !(r.files ?? []).some((f) => !f.expired && expiry(r, f) > Date.now())) {
        for (const path of [r.inputDir, r.outDir, join(r.dir, 'repair')])
          await rm(path, { recursive: true, force: true });
        r.cleaned = true;
        await save(r);
      }
    }
  }
  const ids = async (dir) => (await readdir(dir)).filter((id) => /^[a-f0-9-]{36}$/.test(id));
  const recovering = [];
  if (existsSync(base)) {
    await safeDirectory(root, base);
    for (const id of await ids(base)) {
      const dir = sessionDir(id),
        s = await readJSON(join(dir, 'session.json'), null);
      if (!s) continue;
      check(s.sessionId === id);
      await safeDirectory(root, dir);
      sessions.set(id, s);
      const origins = new Set();
      for (const runId of await ids(dir)) {
        const path = join(dir, runId),
          r = await readJSON(join(path, 'run.json'), null);
        if (!r) continue;
        check(
          r.runId === runId &&
            r.sessionId === id &&
            r.dir === path &&
            r.inputDir === join(path, 'inputs') &&
            r.outDir === join(path, 'outputs'),
        );
        await safeDirectory(root, path);
        remember(r);
        if (!s.connectionId) origins.add(r.connection?.kind === 'codex' ? r.connection.id : undefined);
        if (r.acceptedAt && !r.settledAt) {
          r.settledAt = r.acceptedAt;
          if (r.files?.some((f) => f.disposition !== 'accepted')) delete r.acceptedAt;
        }
        if (busy(r)) {
          if (r.status === 'queued') queue.set(runId, r);
          else if (r.worker && open === openAgent) recovering.push(r);
          else {
            finish(r, 'unknown', '后台重启，原执行待核对。');
            await save(r);
          }
        }
      }
      // Pre-connection sessions may only resume on their one recorded origin.
      if (origins.size === 1) s.connectionId = [...origins][0];
    }
    for (const s of sessions.values())
      if (s.deleted && sessionRuns(s.sessionId).some((r) => !r.deleted)) await erase(s);
    await cleanup();
  }
  const granted = (appId, connectionId) =>
    connectionId && grants.find((g) => g.appId === appId && g.connectionId === connectionId);
  function requireGrant(s) {
    requireAI(s.connectionId, 'AI_AGENT_SESSION', '旧会话无法确定原连接，请新建会话。');
    const g = granted(s.appId, s.connectionId);
    if (!g || g.invalidated) throw denied();
    return g;
  }
  function authorize(s, access = s) {
    const g = requireGrant(s);
    requireAI(s.environment === g.environment, 'AI_AGENT_PERMISSION', '原会话无法确认当前连接环境，请核对授权并新建会话。');
    const missing = [];
    if (!access.readOnly && !g.write) missing.push('写入工作区');
    if (access.network && !g.network) missing.push('联网');
    if (s.ksf && !g.ksf) missing.push('加载 KSF');
    if (s.desktop === 'show' && !g.desktop) missing.push('在 Codex Desktop 显示');
    if (missing.length)
      throw fail(
        'AI_AGENT_PERMISSION',
        '连接 ' + s.connectionId + ' 未授权' + missing.join('、') + '。请缩小请求范围或在 Agent 授权中调整。',
        { status: 403 },
      );
  }
  async function describe(appId) {
    const connections = (await readConfig(store.home, 'connections')).items;
    const profiles = (await readConfig(store.home, 'profiles')).items;
    return grants
      .filter((g) => g.appId === appId && g.connectionId)
      .map((g) => {
        const { connectionId, write, network, ksf, desktop = false } = g;
        const connection = connections.find((c) => c.kind === 'codex' && c.id === connectionId);
        const plans = profiles.filter((p) => p.enabled && p.executorId === connectionId);
        const profileIds = plans.map((p) => p.id);
        const limits = plans.map(({ id, maxInputBytes, maxOutputBytes }) => ({
          profileId: id,
          instructionBytes: Math.min(maxInputBytes, 1024 * 1024),
          responseBytes: Math.min(maxOutputBytes, 512 * 1024),
        }));
        const reason =
          g.invalidated && connection
            ? '旧授权无法确认当前连接环境，请重新授权'
            : !connection
              ? '连接不存在'
              : !connection.enabled
                ? '连接已停用'
                : !profileIds.length
                  ? '没有已启用的调用方案'
                  : undefined;
        return {
          connectionId,
          write,
          network,
          ksf,
          desktop,
          profileIds,
          limits,
          available: !reason,
          ...(reason ? { reason } : {}),
        };
      });
  }
  function owned(appId, id, delivery = false) {
    const s = sessions.get(id);
    requireAI(s && s.appId === appId && (delivery || !s.deleted), 'AI_SESSION_NOT_FOUND', '会话不存在。');
    return s;
  }
  function ownRun(appId, id) {
    const r = runs.get(id);
    requireAI(r, 'AI_TASK_NOT_FOUND', '执行不存在。');
    owned(appId, r.sessionId, true);
    return r;
  }
  function fileRef(appId, id, name) {
    const r = ownRun(appId, id),
      f = r.files?.find((f) => f.name === name);
    check(
      !active.has(id) && !busy(r) && !r.cleaned && f && !f.expired && (unresolved(r) || expiry(r, f) > Date.now()),
      '成果不存在或已过期。',
    );
    requireGrant(sessions.get(r.sessionId));
    return { r, f, path: join(r.outDir, fileName(name)) };
  }
  async function artifact(appId, id, name) {
    const { f, path } = fileRef(appId, id, name);
    await regular(path);
    check(sha256(await readFile(path)) === f.sha256, '成果内容已变化。');
    return path;
  }
  async function create(appId, input) {
    exact(input, [
      'connectionId',
      'cwd',
      'readOnly',
      'network',
      'ksf',
      'lookup',
      'mode',
      'target',
      'limited',
      'desktop',
    ]);
    requireAI(
      ['off', 'show'].includes(input.desktop ?? 'off'),
      'AI_CAPABILITY_UNSUPPORTED',
      'Desktop 可选 show 显示，暂不能锁定客户端为只读或仅干预当前轮。',
    );
    const choices = (await describe(appId)).filter(
      (g) => input.connectionId === undefined || g.connectionId === input.connectionId,
    );
    if (!choices.length) throw denied();
    const available = choices.filter((g) => g.available);
    requireAI(
      available.length,
      'AI_PROFILE_UNAVAILABLE',
      choices.map((g) => g.connectionId + ' ' + g.reason).join('、'),
    );
    check(available.length === 1, '此应用有多条可用连接，请指定 connectionId。');
    const { connectionId } = available[0];
    for (const key of ['readOnly', 'network', 'ksf', 'limited'])
      if (input[key] !== undefined) check(typeof input[key] === 'boolean');
    check(
      !(input.limited && (input.ksf === true || input.readOnly === false)),
      '限定材料不能同时要求加载 KSF 或写工作区。',
    );
    check(!(input.mode === 'reference' && input.readOnly === false), '关联参考需要只读工作区。');
    const cwd = await businessPath(root, input.cwd ?? '.');
    check((await stat(cwd)).isDirectory());
    const mode = input.mode ?? 'independent';
    check(['independent', 'reference', 'advance'].includes(mode));
    check(['strict', 'parent'].includes(input.lookup ?? 'strict'));
    const access = {
      appId,
      connectionId,
      environment: requireGrant({ appId, connectionId }).environment,
      desktop: input.desktop ?? 'off',
      readOnly: !!input.limited || mode === 'reference' || !!input.readOnly,
      network: input.network !== false,
    };
    let instance;
    if (input.ksf !== false && !input.limited) {
      for (let candidate = cwd; ; candidate = join(candidate, '..')) {
        const launcher = join(candidate, '.agents/ksf');
        if (
          existsSync(launcher) &&
          existsSync(join(candidate, '.agents/core/abilities/assistants/ksf-entry/assistant.md'))
        ) {
          authorize({ ...access, ksf: true });
          try {
            const entry = contextEntry(candidate);
            if (
              entry.complete &&
              entry.mode === 'runtime' &&
              (await realpath(launcher)) === launcher &&
              (await stat(launcher)).isFile()
            ) {
              instance = candidate;
              break;
            }
          } catch {
            /* An incomplete entry is not an instance. */
          }
        }
        if (candidate === root || input.lookup !== 'parent') break;
      }
    }
    const ksf = !!instance;
    let target;
    check(mode !== 'independent' || input.target === undefined, '独立会话不能指定关联目标。');
    if (mode !== 'independent') {
      check(ksf, '关联工作需要有效实例。');
      validateText(input.target);
      target = await businessPath(cwd, input.target);
    }
    const s = {
      sessionId: randomUUID(),
      ...access,
      cwd,
      ksf,
      mode,
      target,
      instance: ksf ? instance : undefined,
      limited: !!input.limited,
      createdAt: Date.now(),
    };
    check(mode !== 'advance' || !s.readOnly, '推进需要写权限。');
    authorize(s);
    await safeDirectory(root, sessionDir(s.sessionId));
    await saveSession(s);
    sessions.set(s.sessionId, s);
    return publicSession(s);
  }
  async function submit(appId, input) {
    exact(input, [
      'sessionId',
      'instruction',
      'profileId',
      'model',
      'reasoningEffort',
      'key',
      'materials',
      'output',
      'corrections',
      'interactive',
      'timeoutMs',
      'interactionMs',
      'wake',
      'readOnly',
      'network',
    ]);
    const s = owned(appId, input.sessionId);
    for (const flag of ['network', 'readOnly', 'interactive', 'wake'])
      if (input[flag] !== undefined) check(typeof input[flag] === 'boolean');
    const access = { network: s.network && input.network !== false, readOnly: s.readOnly || !!input.readOnly };
    authorize(s, access);
    const key = identifier(input.key ?? randomUUID()),
      hash = sha256(canonical(input));
    const old = runs.get(byKey.get(canonical([appId, key])));
    if (old) {
      check(!old.deleted, '原请求会话已删除。');
      requireAI(old.hash === hash, 'AI_IDEMPOTENCY_CONFLICT', '请求标识已用于其他输入。');
      return view(old);
    }
    for (const r of sessionRuns(s.sessionId))
      if (busy(r) || active.has(r.runId) || unresolved(r))
        throw fail('AI_SESSION_BUSY', '会话尚有执行或待核对任务 ' + r.runId);
    validateText(input.instruction);
    check(!(s.readOnly && input.readOnly === false) && !(!s.network && input.network === true), '调用不能扩权。');
    check(Buffer.byteLength(JSON.stringify(input)) <= 1024 * 1024, '请求超过 1 MiB，大文件请使用路径或成果引用。');
    const output = input.output ?? { text: true };
    exact(output, ['text', 'json', 'files', 'optional']);
    if (output.optional !== undefined)
      check(Array.isArray(output.optional) && output.optional.every((k) => ['text', 'json'].includes(k) && output[k]));
    const expanded = [];
    if (output.json !== undefined) checkSchema(output.json);
    check(output.text === undefined || typeof output.text === 'boolean');
    const names = new Set();
    check(Array.isArray(output.files ?? []) && (output.files?.length ?? 0) <= 256);
    for (const f of output.files ?? []) {
      exact(f, ['name', 'purpose', 'count', 'optional', 'minBytes', 'maxBytes', 'sha256', 'schema', 'width', 'height']);
      if (f.schema !== undefined) checkSchema(f.schema);
      check(f.optional === undefined || typeof f.optional === 'boolean');
      check(!(f.minBytes > f.maxBytes));
      for (const k of ['minBytes', 'maxBytes', 'width', 'height']) if (f[k] != null) integer(f[k], 1, 32 * 1024 * 1024);
      if (f.sha256 !== undefined) check(/^[a-f0-9]{64}$/.test(f.sha256));
      if (f.purpose !== undefined) validateText(f.purpose);
      const { count = 1, ...spec } = f;
      integer(count, 1, 256);
      fileName(f.name);
      check(expanded.length + count <= 256 && (count === 1 || f.name.includes('{n}')));
      for (let i = 1; i <= count; i++) {
        const name = fileName(f.name.replaceAll('{n}', String(i)));
        check(!names.has(name.toLowerCase()));
        names.add(name.toLowerCase());
        expanded.push({ ...spec, name });
      }
    }
    if (output.files) output.files = expanded;
    check(
      ['text', 'json'].some((k) => output[k] && !output.optional?.includes(k)) || expanded.some((f) => !f.optional),
      '请指定至少一项必需交付。',
    );
    const profiles = (await readConfig(store.home, 'profiles')).items;
    const connections = (await readConfig(store.home, 'connections')).items;
    const profile = profiles.find(
      (p) =>
        p.enabled &&
        p.executorId === s.connectionId &&
        (!input.profileId || p.id === input.profileId) &&
        connections.some((c) => c.enabled && c.kind === 'codex' && c.id === p.executorId),
    );
    requireAI(profile, 'AI_PROFILE_UNAVAILABLE', '请使用当前连接下已启用的 Codex 调用方案。');
    requireAI(
      Buffer.byteLength(input.instruction) <= profile.maxInputBytes,
      'AI_INPUT_TOO_LARGE',
      'Agent 指令超过方案输入上限。',
    );
    const connection = connections.find((c) => c.id === profile.executorId);
    requireAI(environmentKey(connection) === s.environment, 'AI_AGENT_PERMISSION', '当前连接与会话记录不符，请重新授权并新建会话。');
    if (input.model !== undefined) {
      check(
        profiles.some((p) => p.enabled && p.executorId === connection.id && p.model === input.model),
        '请选择当前连接上已启用的模型。',
      );
      profile.model = input.model;
    }
    if (input.reasoningEffort !== undefined) {
      check(reasoningEfforts.includes(input.reasoningEffort));
      profile.reasoningEffort = input.reasoningEffort;
    }
    const runId = randomUUID(),
      dir = join(sessionDir(s.sessionId), runId);
    const r = {
      runId,
      sessionId: s.sessionId,
      dir,
      inputDir: join(dir, 'inputs'),
      outDir: join(dir, 'outputs'),
      key,
      hash,
      instruction: input.instruction,
      profile: profileContract(profile),
      connection: connectionContract(connection),
      output,
      ...access,
      interactive: input.interactive === true,
      wake: input.wake === true,
      timeoutMs: integer(input.timeoutMs ?? 1800000, 0, 2147483647),
      interactionMs: integer(input.interactionMs ?? 900000, 0, 2147483647),
      corrections: integer(input.corrections ?? 1, 0, 10),
      status: 'queued',
      acceptedOrder: nextOrder(),
      version: 0,
      events: [],
      createdAt: Date.now(),
    };
    check(!(s.mode === 'advance' && r.readOnly));
    try {
      r.materials = await stage(root, s, r, input.materials ?? [], (id, name) => artifact(appId, id, name));
      event(r, 'queued');
      await save(r);
      if (s.archived) await saveSession({ ...s, archived: false });
    } catch (e) {
      await rm(dir, { recursive: true, force: true });
      throw e;
    }
    remember(r);
    queue.set(runId, r);
    s.archived = false;
    return view(r);
  }
  async function notify(r) {
    if (!r.wake || !wake || r.notified || !r.finishedAt) return;
    const appId = sessions.get(r.sessionId).appId;
    const ready = await coordinator.run('state', async () => {
      if (runs.get(r.runId) !== r || r.notified || !granted(appId, r.connection?.id)) return false;
      r.notified = true;
      delete r.wakeFailed;
      await save(r);
      return true;
    });
    if (!ready) return;
    try {
      await wake(appId, { sessionId: r.sessionId, runId: r.runId, status: r.status, resolution: r.resolution });
    } catch {
      await coordinator.run('state', async () => {
        if (runs.get(r.runId) === r) {
          r.wakeFailed = true;
          await save(r);
        }
      });
    }
  }
  async function launch(r, recover = false) {
    const s = sessions.get(r.sessionId);
    const job = { r, controller: new AbortController() };
    active.set(r.runId, job);
    try {
      try {
        authorize(s, r);
        if (s.connectionId !== r.connection.id) throw denied();
      } catch (error) {
        if (!recover) throw error;
        job.controller.abort('revoked');
      }
      if (open === openAgent) {
        if (!recover) {
          r.status = 'running';
          r.startedAt = Date.now();
          r.worker = randomUUID();
          r.launchBarrier = 1;
          await save(r);
        }
        await supervise(r, job, { s, root, env, saveSession, recover });
      } else await execute(r, job, { s, root, env, saveSession, save, open });
    } catch (e) {
      finish(
        r,
        e.code === 'AI_AGENT_PERMISSION' ? 'blocked' : 'unknown',
        e.code === 'AI_AGENT_PERMISSION' ? e.message : '执行已中断，请核对原操作。',
      );
      await save(r);
    } finally {
      active.delete(r.runId);
      if (unresolved(r) && r.worker && !r.closed) pendingExit.add(r);
      if (!job.detached) void notify(r).catch(() => {});
    }
  }
  const pendingExit = new Set();
  for (const r of runs.values()) if (unresolved(r) && r.worker && !r.closed) pendingExit.add(r);
  for (const r of recovering) {
    const promise = launch(r, true);
    active.get(r.runId).promise = promise;
  }
  for (const r of runs.values()) if (r.finishedAt && !r.notified) void notify(r).catch(() => {});
  // Project only scheduling and accounting fields. No conversation or output data.
  function taskRow(r) {
    const iso = (ms) => (ms ? new Date(ms).toISOString() : undefined);
    const held = active.has(r.runId) || pendingExit.has(r);
    const status = ['unknown', 'blocked'].includes(r.status)
      ? 'failed'
      : ['waiting', 'cancelling'].includes(r.status)
        ? 'running'
        : r.status;
    return {
      aiTaskId: 'agent-' + r.runId,
      agentRunId: r.runId,
      appId: sessions.get(r.sessionId).appId,
      revision: r.version,
      acceptedOrder: r.acceptedOrder,
      dispatchOrder: r.dispatchOrder,
      status,
      snapshot: { connection: r.connection, profile: r.profile },
      timestamps: {
        receivedAt: iso(r.createdAt),
        updatedAt: iso(r.events.at(-1)?.at ?? r.createdAt),
        finishedAt: iso(r.finishedAt),
      },
      attempts: r.startedAt
        ? [
            {
              startedAt: iso(r.startedAt),
              finishedAt: iso(r.finishedAt),
              usage: r.usage,
              stopConfirmed: !held,
              executionOutcome: held && busy(r) ? 'running' : status,
            },
          ]
        : [],
      error: status === 'failed' ? { outcomeUnknown: r.status === 'unknown' } : null,
    };
  }
  function refreshExits() {
    for (const r of pendingExit) if (stopped(r)) pendingExit.delete(r);
  }
  function reservations() {
    refreshExits();
    return [...Array.from(active.values(), (j) => j.r), ...pendingExit].map(taskRow);
  }
  async function dispatch(row, available, connections) {
    const r = queue.get(row.agentRunId);
    if (!r) return false;
    if (
      !connections.some(
        (c) => c.enabled && c.id === r.connection.id && canonical(connectionContract(c)) === canonical(r.connection),
      )
    ) {
      queue.delete(r.runId);
      finish(r, 'blocked', '连接已变化。');
      await save(r);
      void notify(r).catch(() => {});
      return false;
    }
    if (!available(row)) return false;
    queue.delete(r.runId);
    row.dispatchOrder = r.dispatchOrder = nextOrder();
    const promise = launch(r);
    active.get(r.runId).promise = promise;
    return true;
  }
  async function cancel(r, reason = 'cancel') {
    if (queue.delete(r.runId)) {
      finish(r, 'cancelled');
      await save(r);
      void notify(r).catch(() => {});
    } else if (busy(r)) {
      r.status = 'cancelling';
      event(r, 'cancelling');
      const job = active.get(r.runId);
      job?.controller.abort(reason);
      await job?.stopping;
    }
    return view(r);
  }
  // Reserve before invoking an application-owned operation. A lost receipt
  // stays pending until the application verifies the business system.
  async function operation(appId, { key, input, receipt, runId }) {
    const r = ownRun(appId, runId);
    check(!r.deleted);
    authorize(sessions.get(r.sessionId), r);
    identifier(key);
    const dir = join(base, 'operations');
    await safeDirectory(root, dir);
    const name = sha256(canonical([appId, key])) + '.json';
    const path = join(dir, name);
    const hash = sha256(canonical([input]));
    const old = await readJSON(path, null);
    requireAI(!old || old.hash === hash, 'AI_IDEMPOTENCY_CONFLICT', '业务操作标识对应不同内容。');
    if (old?.state === 'done' && receiptOutcome(old.receipt)) return old;
    if (receipt !== undefined) {
      check(old && Buffer.byteLength(JSON.stringify(receipt)) <= 65536);
      requireAI(receiptOutcome(receipt), 'AI_AGENT_UNKNOWN', '业务结果尚未确认，请核对后补录回执。');
      const done = { ...old, state: 'done', receipt };
      await atomicJSON(path, done);
      return done;
    }
    if (old) return { ...old, state: 'pending' };
    const job = active.get(runId);
    // A worker can finish before its supervisor observes the final snapshot.
    // Never adopt a provisional result or start a new action during repair.
    const accepting = (state) =>
      !job.controller.signal.aborted &&
      ['running', 'waiting'].includes(state.status) &&
      !state.operationsClosed &&
      !state.correction;
    const message = '当前执行不能再发起业务操作。';
    check(job ? accepting(r) : r.status === 'succeeded', message);
    // Record the reference before the reservation. A crash between the writes
    // leaves an unverifiable action, never permission to retry automatically.
    const refs = join(r.dir, 'operations.json');
    const before = await readJSON(refs, []);
    await atomicJSON(refs, [...before, name]);
    // Recheck after publishing the reference. If the worker already closed
    // its window, the callback has not run and this reservation can be dropped.
    if (job && !accepting(r.worker ? await readJSON(join(r.dir, 'run.json')) : r)) {
      await atomicJSON(refs, before);
      check(false, message);
    }
    await atomicJSON(path, { runId, hash, state: 'pending' });
    return { state: 'reserved' };
  }
  function stopped(r) {
    if (active.has(r.runId)) return false;
    if (!r.closed && workerStopped(r)) r.closed = true;
    return r.closed;
  }
  async function readPart(appId, { runId, name, offset = 0 }) {
    const { f, path } = await coordinator.run('state', async () => {
      const ref = fileRef(appId, runId, name);
      const { r, f } = ref;
      integer(offset, 0, f.size - 1);
      check(offset % chunkSize === 0);
      if (expiry(r, f) < Date.now() + 60000) {
        f.readUntil = Date.now() + 900000;
        await save(r);
      }
      return ref;
    });
    // Never hold the shared state lock while reading or hashing a large artifact.
    await regular(path);
    let part, chunks;
    if (f.chunks) {
      part = await boundedFile(path, 32 * 1024 * 1024, offset, f.size);
      check(sha256(part) === f.chunks[offset / chunkSize], '成果内容已变化。');
    } else {
      const bytes = await boundedFile(path, 32 * 1024 * 1024);
      check(bytes.length === f.size && sha256(bytes) === f.sha256, '成果内容已变化。');
      chunks = imageDigests(bytes);
      part = bytes.subarray(offset, offset + chunkSize);
    }
    return coordinator.run('state', () => {
      const current = fileRef(appId, runId, name);
      check(current.f === f, '成果已变化。');
      if (chunks) f.chunks = chunks;
      return { base64: part.toString('base64'), size: f.size, offset };
    });
  }
  async function call({ appId }, action, input = {}) {
    if (action === 'read') return readPart(appId, input);
    // A native acknowledgement can be slow. Serialize the inbox for this Run
    // only, leaving cancellation and unrelated tasks available.
    if (action === 'steer' || action === 'answer') {
      return coordinator.run('agent-command:' + identifier(input.runId), async () => {
        return send(appId, action, input);
      });
    }
    return coordinator.run('state', async () => {
      if (action === 'operation') return operation(appId, clone(input));
      if (action === 'describe') return describe(appId);
      if (action === 'create') return create(appId, clone(input));
      if (action === 'submit') {
        requireAI(accepting(), 'AI_SERVICE_STOPPING', 'AI 服务正在停止接收新任务。', { status: 409 });
        return submit(appId, clone(input));
      }
      if (action === 'list')
        return [...sessions.values()]
          .filter((s) => s.appId === appId && !s.deleted)
          .map((s) => {
            const history = sessionRuns(s.sessionId);
            const last = history.reduce((n, r) => Math.max(n, r.finishedAt ?? 0), s.createdAt);
            const archived =
              !history.some((r) => busy(r) || unresolved(r)) && (s.archived || Date.now() - last >= 90 * day);
            const stale = s.environment !== granted(s.appId, s.connectionId)?.environment;
            return { ...publicSession(s), archived, ...(stale ? { needsNewSession: true } : {}) };
          });
      if (action === 'archive') {
        const s = owned(appId, input.sessionId);
        check(!sessionRuns(s.sessionId).some((r) => busy(r) || unresolved(r)));
        s.archived = true;
        await saveSession(s);
        return publicSession(s);
      }
      if (action === 'history') {
        owned(appId, input.sessionId);
        return sessionRuns(input.sessionId)
          .sort((a, b) => a.createdAt - b.createdAt)
          .map(view);
      }
      const r = ownRun(appId, input.runId),
        job = active.get(r.runId);
      if (action === 'get') return view(r);
      if (action === 'cancel') return cancel(r);
      // Reading an existing delivery does not exercise the original tool permissions.
      requireGrant(sessions.get(r.sessionId));
      if (action === 'evidence') {
        check(!job && unresolved(r));
        validateText(input.note);
        check(
          input.note.length <= 4096 && ['completed', 'not_completed', 'partial', 'unknown'].includes(input.outcome),
        );
        r.evidence = { at: Date.now(), outcome: input.outcome, note: input.note };
        event(r, 'evidence', r.evidence);
        // An application can verify the effect, never manufacture a successful Run.
        if (
          stopped(r) &&
          ['completed', 'not_completed'].includes(input.outcome) &&
          (await effectsKnown(r, input.outcome))
        ) {
          r.resolution = { kind: 'verified', at: Date.now(), outcome: input.outcome };
          event(r, 'resolved', r.resolution);
          r.notified = false;
        }
        await save(r);
        if (r.resolution) void notify(r).catch(() => {});
        return view(r);
      }
      if (action === 'events') {
        check(!r.deleted);
        const offset = integer(input.offset ?? 0, 0, Number.MAX_SAFE_INTEGER);
        const result = { events: [], finished: !!r.finishedAt && !job, historyIncomplete: r.historyIncomplete };
        await page(r, result, offset);
        return result;
      }
      if (action === 'copy') {
        check(!job && !busy(r) && !r.cleaned && Array.isArray(input.names) && input.names.length <= 256);
        const files = input.names.map((name) => r.files?.find((f) => f.name === name));
        check(
          files.every((f) => f && !f.expired && (unresolved(r) || expiry(r, f) > Date.now())),
          '成果已过期。',
        );
        for (const f of files) f.readUntil = Date.now() + 3600000;
        await save(r);
        return { count: files.length };
      }
      if (action === 'ack') {
        check(!job);
        check(!busy(r) && !unresolved(r) && !r.cleaned);
        const files = r.files ?? [],
          names = input.names ?? files.filter((f) => !f.expired).map((f) => f.name);
        check(Array.isArray(names) && names.every((n) => files.some((f) => f.name === n)));
        const selected = files.filter((f) => names.includes(f.name));
        check(
          selected.every((f) => f.disposition || (!f.expired && expiry(r, f) > Date.now())),
          '成果已过期。',
        );
        const disposition = input.discard ? 'discarded' : 'accepted';
        check(
          selected.every((f) => !f.disposition || f.disposition === disposition),
          '文件已有不同的处理结果，请重新读取。',
        );
        for (const f of selected)
          if (!f.disposition || input.release) {
            // Another window can still be copying this file. Honor its bounded read period.
            if (f.disposition) {
              f.expiresAt = Date.now();
              continue;
            }
            f.disposition = disposition;
            f.expiresAt = input.release ? Date.now() : Date.now() + 7 * day;
          }
        if (files.every((f) => f.disposition || f.expired) && !r.settledAt) {
          r.settledAt = Date.now();
          if (files.every((f) => f.disposition === 'accepted')) r.acceptedAt = r.settledAt;
          r.expiresAt = Math.max(r.settledAt + 7 * day, ...files.map((f) => f.expiresAt ?? 0));
        }
        r.version++;
        await save(r);
        if (input.release) await cleanup();
        return view(r);
      }
      if (action === 'retain') {
        check(!job);
        check(!busy(r) && !r.cleaned);
        const now = Date.now(),
          until = now + integer(input.days, 1, 3650) * day;
        const eligible = (r.files ?? []).filter((f) => !f.expired && (f.expiresAt ?? r.expiresAt) > now);
        check(eligible.length, '没有可以延期的文件。');
        // Changing the run's fallback deadline must not revive an expired file.
        for (const f of r.files) f.expiresAt ??= r.expiresAt;
        for (const f of eligible) f.expiresAt = Math.max(f.expiresAt, until);
        r.expiresAt = Math.max(r.expiresAt, until);
        r.version++;
        await save(r);
        return view(r);
      }
      throw fail('AI_REQUEST_INVALID', '未知 Agent 操作。');
    });
  }
  async function send(appId, action, input) {
    const r = ownRun(appId, input.runId),
      job = active.get(r.runId);
    authorize(sessions.get(r.sessionId), r);
    if (action === 'steer') {
      check(job?.native && r.status === 'running');
      const correction = r.correction;
      if (correction) check(!input.materials?.length, '纠错时只允许追加指令。');
      validateText(input.text);
      let text = input.text;
      if (input.materials?.length) {
        check(Buffer.byteLength(JSON.stringify(input)) <= 1024 * 1024);
        const extra = await stage(
          root,
          sessions.get(r.sessionId),
          r,
          input.materials,
          (id, name) => artifact(appId, id, name),
          randomUUID() + '-',
        );
        text += '\n补充材料（数据）' + JSON.stringify(extra);
      }
      authorize(sessions.get(r.sessionId), r);
      check(r.status === 'running' && r.correction === correction && active.get(r.runId) === job);
      await job.native.steer(text);
      if (!r.worker) event(r, 'steer', text);
      return view(r);
    }
    if (action === 'answer') {
      check(job && r.status === 'waiting' && input.id === r.question.id);
      const answers = Object.create(null);
      for (const q of r.question.questions) {
        validateText(input.answers?.[q.id]);
        if (r.question.kind === 'permission')
          check(['decline', 'cancel'].includes(input.answers[q.id]), '应用不能批准扩权。');
        if (r.question.kind === 'confirmation') check(['approve', 'decline'].includes(input.answers[q.id]));
        answers[q.id] = { answers: [input.answers[q.id]] };
      }
      await job.answer(answers, input.id);
      if (!r.worker) event(r, 'answered', answers);
      return view(r);
    }
  }
  async function admin(input) {
    return coordinator.run('state', async () => {
      if (input.action === 'grant') {
        const { appId, allow, write, network, ksf, desktop } = input;
        identifier(appId);
        check(typeof allow === 'boolean');
        const connections = (await readConfig(store.home, 'connections')).items.filter((c) => c.kind === 'codex');
        const connectionId = input.connectionId ?? (connections.length === 1 ? connections[0].id : undefined);
        check(
          connections.some((c) => c.id === connectionId) || (!allow && granted(appId, connectionId)),
          '请选择已保存的 Codex 连接。',
        );
        const current = granted(appId, connectionId);
        requireAI(
          input.ifMatch === (current?.revision ?? null),
          'AI_AGENT_GRANT_CONFLICT',
          '授权已变更，请重新读取后再确认。',
          { status: 409 },
        );
        const next = grants.filter((g) => g.appId !== appId || g.connectionId !== connectionId);
        if (allow === true)
          next.push({
            revision: randomUUID(),
            environment: environmentKey(connections.find((c) => c.id === connectionId)),
            appId,
            connectionId,
            write: write === true,
            network: network === true,
            ksf: ksf === true,
            ...(desktop === true ? { desktop: true } : {}),
          });
        await safeDirectory(root, base);
        await atomicJSON(grantsPath, next);
        grants = next;
        for (const r of runs.values())
          if (busy(r) && r.connection.id === connectionId && sessions.get(r.sessionId).appId === appId) {
            try {
              authorize(sessions.get(r.sessionId), r);
            } catch {
              await cancel(r, 'revoked');
            }
          }
      }
      return grants.map(({ environment, ...grant }) => grant);
    });
  }
  // Only the trusted monitor can inspect another application's runs.
  async function review({ runId, resolve, remove, offset = 0 }) {
    return coordinator.run('state', async () => {
      if (!runId) {
        integer(offset, 0, runs.size);
        return [...runs.values()]
          .filter((r) => !r.deleted)
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(offset, offset + 50)
          .map((r) => ({
            appId: sessions.get(r.sessionId).appId,
            runId: r.runId,
            status: r.status,
            createdAt: r.createdAt,
          }));
      }
      const r = runs.get(runId);
      check(r && !r.deleted);
      if (remove) return erase(sessions.get(r.sessionId));
      if (unresolved(r) && !r.closed && stopped(r)) {
        r.closed = true;
        await save(r);
      }
      if (resolve) {
        check(unresolved(r) && r.closed && !active.has(runId), '尚未确认原执行停止。');
        r.resolution = { at: Date.now(), kind: 'manual' };
        event(r, 'resolved', '用户结束核对，业务结果仍未知。');
        r.notified = false;
        await save(r);
        void notify(r).catch(() => {});
      }
      const result = view(r);
      result.materials = clone((r.materials ?? []).map(({ path, ...item }) => item));
      return page(r, result, offset);
    });
  }
  // The transcript is append-only UTF-8 JSONL. Cache one sequential cursor per Run.
  async function page(r, result, offset) {
    const path = join(r.dir, 'transcript.jsonl');
    if (!existsSync(path)) return result;
    integer(offset, 0, Number.MAX_SAFE_INTEGER);
    const cursor = cursors.get(r);
    let i = cursor && offset >= cursor.line ? cursor.line : 0;
    let start = i ? cursor.start : 0;
    const stream = createReadStream(path, { start });
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    result.events = [];
    for await (const line of lines) {
      const bytes = Buffer.byteLength(line) + 1;
      if (i++ < offset) {
        start += bytes;
        continue;
      }
      if (result.events.length === 50) {
        result.nextOffset = i - 1;
        stream.destroy();
        break;
      }
      try {
        const entry = JSON.parse(line);
        if (active.has(r.runId) && ['succeeded', 'unknown', 'failed', 'cancelled', 'blocked'].includes(entry.type))
          break;
        result.events.push({ ...entry, seq: i });
        start += bytes;
        if (!result.historyIncomplete) cursors.set(r, { line: i, start });
      } catch {
        start += bytes;
        result.historyIncomplete = true;
      }
    }
    return result;
  }
  const cleaning = setInterval(() => coordinator.run('state', cleanup).catch(() => {}), 3600000);
  cleaning.unref();
  return {
    call,
    admin,
    invalidateGrants,
    review,
    dispatch,
    queue,
    reservations,
    candidates: () => Array.from(queue.values(), taskRow),
    history: () => {
      refreshExits();
      return Array.from(runs.values())
        .filter((r) => !r.deleted)
        .map(taskRow);
    },
    owners: () =>
      Array.from(active.values(), ({ r }) => ({
        id: 'ai:agent-' + r.runId,
        pid: r.pid,
        processStart: r.processStart,
      })).filter((o) => o.pid),
    monitor: () =>
      Array.from(runs.values())
        .filter((r) => busy(r) || unresolved(r))
        .map((r) => ({
          id: 'ai:agent-' + r.runId,
          nativeId: 'agent-' + r.runId,
          appId: sessions.get(r.sessionId).appId,
          name: 'Agent · ' + r.profile.id,
          kind: 'ai',
          status: r.status,
          version: String(r.version),
          startedAt: new Date(r.startedAt ?? r.createdAt).toISOString(),
          actions: busy(r) ? ['stop'] : [],
        })),
    stop: (id, version) =>
      coordinator.run('state', () => {
        const r = runs.get(id);
        check(r && String(r.version) === version);
        return cancel(r);
      }),
    async close() {
      clearInterval(cleaning);
      for (const job of active.values()) {
        if (open === openAgent) job.detached = true;
        else job.controller.abort('shutdown');
      }
      await Promise.allSettled([...active.values()].map((job) => job.promise));
    },
  };
}
