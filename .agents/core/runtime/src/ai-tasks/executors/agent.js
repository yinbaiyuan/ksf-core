import { join } from 'node:path';
import { homedir } from 'node:os';
import { symlink, rm, realpath } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { AppServer } from '../../codex-conversations/app-server.js';
import { desktopOptions, checkDesktop, checkHistory, labelDesktop } from './agent-desktop.js';
import { deliveryInstruction } from '../agent-run.js';
import { executionEnvironment } from './codex.js';
import { supportedCodexVersion } from './codex-compatibility.js';
import { safeDirectory, atomicBytes } from '../store.js';
import { requireAI, fail } from '../schema.js';

const exec = promisify(execFile);
const text = (value) => ({ type: 'text', text: value, text_elements: [] });

// Private by default. Desktop sessions require separate approval for visible history.
export async function prepareAgent({ root, session, run, dir, connection, env }) {
  const home = join(dir, 'native'),
    auth = join(home, 'auth.json');
  await safeDirectory(root, home);
  const selected = executionEnvironment(connection, env);
  const login = join(selected.CODEX_HOME || join(selected.HOME || homedir(), '.codex'), 'auth.json');
  const cli = await realpath(connection.executablePath);
  const version = await exec(cli, ['--version'], { env: selected, timeout: 10000 });
  requireAI(supportedCodexVersion(version.stdout), 'AI_CLI_VERSION_UNSUPPORTED', '未验证的 Codex 版本。');

  const rules = new Map([
    [':minimal', 'read'],
    // The filesystem helper re-executes the CLI inside the sandbox.
    [cli, 'read'],
    ['/usr', 'read'],
    ['/System/Library', 'read'],
  ]);
  if (!session.limited) rules.set(session.cwd, run.readOnly ? 'read' : 'write');
  for (const base of new Set([root, session.cwd, session.instance ?? root]))
    for (const folder of ['.agents', '.codex', '.git', '.ssh']) rules.set(join(base, folder), 'deny');
  if (session.ksf) rules.set(join(session.instance ?? root, '.agents/core'), 'read');
  rules.set(run.inputDir, 'read');
  rules.set(run.outDir, 'write');
  const cwd = session.limited ? run.inputDir : session.cwd;
  const features = {
    default_mode_request_user_input: run.interactive,
    request_permissions_tool: run.interactive,
    hooks: false,
    apps: false,
    plugins: false,
    multi_agent: false,
    multi_agent_v2: false,
    browser_use: false,
    computer_use: false,
    memories: false,
    shell_snapshot: false,
    image_generation: false,
  };
  const desktop =
    session.desktop === 'show' ? await desktopOptions({ root, cwd, selected, cli, rules, run, features }) : null;
  if (!desktop) {
    const config = `default_permissions = "ksf-agent"
approval_policy = "never"
project_doc_max_bytes = 0
web_search = "disabled"
[permissions.ksf-agent.filesystem]
${Array.from(rules, ([path, mode]) => JSON.stringify(path) + ' = ' + JSON.stringify(mode)).join('\n')}
[permissions.ksf-agent.network]
enabled = ${run.network}
[shell_environment_policy]
inherit = "none"
[features]
${Object.entries(features)
  .map(([key, value]) => key + ' = ' + value)
  .join('\n')}
`;
    await atomicBytes(join(home, 'config.toml'), Buffer.from(config));
    selected.HOME = home;
    selected.CODEX_HOME = home;
  }
  // Fail closed on unsupported sandbox builds, before exposing login or input.
  const probe = join(run.outDir, '.probe');
  await exec(
    cli,
    [
      ...(desktop?.args ?? []),
      'sandbox',
      '-P',
      desktop?.permissions ?? 'ksf-agent',
      '-C',
      cwd,
      '--',
      '/bin/sh',
      '-c',
      'echo ok > "$1" && ! /bin/cat "$2" >/dev/null 2>&1',
      'probe',
      probe,
      join(dir, 'session.json'),
    ],
    { cwd: desktop ? cwd : home, env: selected, timeout: 15000 },
  ).catch(() => {
    throw fail('AI_AGENT_SANDBOX', '无法验证 Agent 隔离权限。');
  });
  await rm(probe);
  if (desktop) return { cwd, cli, selected, features, ...desktop };
  await rm(auth, { force: true });
  await symlink(login, auth);
  return { cwd, cli, home, auth, selected };
}

export async function openAgent(options) {
  const { session, run, profile, emit, signal } = options;
  const {
    cwd,
    cli,
    home,
    auth,
    selected,
    projectId,
    args = ['--no-daemon'],
    permissions = 'ksf-agent',
    features,
  } = await prepareAgent(options);
  let lastTurnId,
    threadId = session.threadId,
    active,
    question;
  function reject(error) {
    active?.reject(error);
  }
  function onMessage({ id, method, params: p }) {
    if (!active) return;
    if (id != null) {
      if (run.interactive && question == null && p.threadId === threadId && p.turnId === active.id) {
        if (method === 'item/tool/requestUserInput') {
          question = { id, method };
          emit('question', p.questions);
          return;
        }
        // Native acceptance may bypass the sandbox. Only pass through refusal
        // or a request to stop; ordinary business consent uses requestUserInput.
        if (
          [
            'item/commandExecution/requestApproval',
            'item/fileChange/requestApproval',
            'item/permissions/requestApproval',
          ].includes(method)
        ) {
          question = { id, method };
          emit('permission', {
            method,
            itemId: p.itemId,
            reason: p.reason?.slice(0, 1024),
            command: p.command?.slice(0, 2048),
            requested: p.permissions ?? p.additionalPermissions ?? p.grantRoot,
          });
          return;
        }
      }
      server.child.stdin.write(JSON.stringify({ id, error: { code: -32601, message: 'Not allowed' } }) + '\n');
      reject(fail('AI_AGENT_BLOCKED', '执行需要未授权的工具或用户输入。'));
      return;
    }
    if (p?.threadId !== threadId) return;
    const turnId = p.turnId ?? p.turn?.id;
    if (active.id && active.id !== turnId) return;
    if (method === 'turn/started') {
      active.id = turnId;
      lastTurnId = turnId;
      emit('started');
    }
    if (!active.id) return;
    if (['item/started', 'item/completed'].includes(method) && p.item) {
      const item = p.item;
      if (item.type === 'agentMessage') {
        if (method === 'item/started') return;
        if (item.phase !== 'commentary' && typeof item.text === 'string') active.answer = item.text;
        emit('message', item.text);
      } else if (
        [
          'commandExecution',
          'fileChange',
          'mcpToolCall',
          'dynamicToolCall',
          'webSearch',
          'imageView',
          'imageGeneration',
          'sleep',
        ].includes(item.type)
      ) {
        emit('tool', {
          id: item.id,
          type: item.type,
          status: method === 'item/started' ? 'inProgress' : (item.status ?? 'completed'),
          durationMs: item.durationMs,
          exitCode: item.exitCode,
        });
      }
    }
    if (method === 'thread/tokenUsage/updated' && p.tokenUsage?.last) {
      const total = p.tokenUsage.total?.totalTokens;
      if (total == null || total !== active.lastUsage) emit('usage', p.tokenUsage.last);
      active.lastUsage = total;
    }
    if (method === 'turn/completed') {
      if (p.turn.status === 'completed' && active.answer) active.resolve(active.answer);
      else
        reject(
          fail(
            p.turn.status === 'interrupted'
              ? 'AI_AGENT_INTERRUPTED'
              : p.turn.status === 'failed'
                ? 'AI_AGENT_FAILED'
                : 'AI_AGENT_UNKNOWN',
            'Codex 未确认交付。',
          ),
        );
    }
  }
  const server = new AppServer(cli, projectId ? cwd : home, { env: selected, codexDirectory: home, args, onMessage });
  // A per-run profile lives only in this process. Persist a built-in
  // profile for Desktop reloads, including while a turn is running.
  const resetDesktop = () =>
    server.call('thread/settings/update', { threadId, permissions: ':read-only', approvalPolicy: 'never' });
  async function close(status) {
    try {
      if (projectId && threadId && lastTurnId) {
        await resetDesktop().catch(() => emit('desktopWarning', '无法保存内置只读权限，重开时请选择只读。'));
        if (status)
          await labelDesktop(server, threadId, session, status).catch(() =>
            emit('desktopWarning', 'Desktop 标题未同步。'),
          );
      }
      await server.close();
    } finally {
      if (auth) await rm(auth, { force: true });
    }
  }
  try {
    signal.throwIfAborted();
    await server.start();
    server.exited.then(() => reject(fail('AI_AGENT_UNKNOWN', '原执行连接中断。')));
    const params = {
      cwd,
      permissions: projectId ? ':read-only' : permissions,
      ...(projectId && !threadId ? { projectId, serviceName: 'ksf_agent' } : {}),
      approvalPolicy: 'never',
      model: profile.model,
      config: {
        agents: { enabled: false },
        skills: { include_instructions: false },
        tools: { experimental_request_user_input: { enabled: run.interactive } },
      },
    };
    if (projectId) {
      await checkDesktop(server, cwd, permissions, features);
      if (threadId) await checkHistory(server, threadId, projectId, session.desktopTurnId);
    }
    const result = await server.call(threadId ? 'thread/resume' : 'thread/start', { ...params, threadId });
    requireAI(
      result.thread?.id && (!threadId || result.thread.id === threadId),
      'AI_AGENT_SESSION',
      '原生会话无法接续。',
    );
    if (projectId) {
      requireAI(
        result.thread.projectId === projectId &&
          result.activePermissionProfile?.id === params.permissions &&
          result.approvalPolicy === 'never' &&
          result.cwd === cwd,
        'AI_AGENT_DESKTOP',
        'Desktop 项目或权限不匹配。',
      );
      await labelDesktop(server, result.thread.id, session, 'running');
    }
    threadId = result.thread.id;
  } catch (e) {
    await close();
    if (projectId && /active writer/.test(e.message))
      throw fail('AI_AGENT_BUSY', 'Desktop 正在占用该会话。请先结束另一端的操作，再从原应用续用。');
    throw e;
  }
  return {
    threadId,
    pid: server.child.pid,
    get lastTurnId() {
      return lastTurnId;
    },
    close,
    async turn(prompt, images = []) {
      signal.throwIfAborted();
      const pending = Promise.withResolvers();
      lastTurnId = undefined;
      active = pending;
      const stop = () => {
        if (active?.id) server.call('turn/interrupt', { threadId, turnId: active.id }).catch(() => {});
        pending.timer = setTimeout(() => reject(fail('AI_AGENT_UNKNOWN', '停止尚未确认。')), 5000);
      };
      signal.addEventListener('abort', stop, { once: true });
      server
        .call('turn/start', {
          threadId,
          ...(projectId ? { permissions } : {}),
          ...(run.interactive ? { approvalPolicy: 'on-request' } : {}),
          model: profile.model,
          effort: profile.reasoningEffort,
          input: [text(prompt), ...images.map((path) => ({ type: 'localImage', path }))],
        })
        .then(({ turn }) => {
          pending.id = turn.id;
          lastTurnId = turn.id;
          if (projectId) return resetDesktop().catch(() => emit('desktopWarning', '本轮结束后再保存只读配置。'));
        }, pending.reject)
        .catch(pending.reject);
      try {
        const answer = await pending.promise;
        if (projectId) await checkHistory(server, threadId, projectId, lastTurnId);
        return answer;
      } finally {
        clearTimeout(pending.timer);
        signal.removeEventListener('abort', stop);
        active = null;
      }
    },
    steer(value) {
      requireAI(active?.id, 'AI_AGENT_BUSY', '暂时不能追加指令。');
      return server.call('turn/steer', {
        threadId,
        expectedTurnId: active.id,
        input: [text(value + '\n本次追加不改变原交付约定。' + deliveryInstruction(run.output))],
      });
    },
    answer(answers) {
      requireAI(question != null, 'AI_AGENT_STALE', '交互已失效。');
      const { id, method } = question;
      question = null;
      const decision = answers.permission?.answers?.[0];
      const result =
        method === 'item/tool/requestUserInput'
          ? { answers }
          : method === 'item/permissions/requestApproval'
            ? { permissions: {}, scope: 'turn' }
            : { decision: decision === 'cancel' ? 'cancel' : 'decline' };
      server.child.stdin.write(JSON.stringify({ id, result }) + '\n');
      if (method !== 'item/tool/requestUserInput' && decision === 'cancel')
        reject(fail('AI_AGENT_BLOCKED', '请由用户核对系统授权后再发起调用。'));
    },
  };
}
