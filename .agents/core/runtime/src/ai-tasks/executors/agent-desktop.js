// Desktop indexes this same thread. Only the SDK process owns the running turn.
// Keep all permission overrides process-local. Never edit Desktop configuration.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { AppServer, desktopProjectForRoot } from '../../codex-conversations/app-server.js';
import { requireAI } from '../schema.js';

const check = (ok, message) => requireAI(ok, 'AI_AGENT_DESKTOP', message);
export async function desktopOptions({ root, cwd, selected, cli, rules, run, features }) {
  const home = join(homedir(), '.codex');
  check(!selected.CODEX_HOME || selected.CODEX_HOME === home, 'Desktop 只支持当前用户的默认 Codex 目录。');
  selected.CODEX_HOME = home;
  const permissions = 'ksf-agent-' + run.runId;
  const policy = Array.from(rules, ([path, mode]) => JSON.stringify(path) + '=' + JSON.stringify(mode)).join(',');
  const args = [
    '--no-daemon',
    '-a',
    'never',
    '-c',
    'project_doc_max_bytes=0',
    '-c',
    'web_search="disabled"',
    '-c',
    'shell_environment_policy.inherit="none"',
    '-c',
    'permissions.' + permissions + '={filesystem={' + policy + '},network={enabled=' + run.network + '}}',
  ];
  for (const [feature, enabled] of Object.entries(features)) args.push('-c', 'features.' + feature + '=' + enabled);
  const probe = new AppServer(cli, cwd, { args, env: selected, codexDirectory: home });
  try {
    await probe.start();
    const { id: projectId } = await desktopProjectForRoot(probe, root);
    const { config } = await probe.call('config/read', { cwd });
    for (const key of Object.keys(config.mcp_servers ?? {})) {
      check(/^[a-zA-Z0-9_-]+$/.test(key), '不能安全禁用 Desktop 外部工具。');
      args.push('-c', 'mcp_servers.' + key + '.enabled=false');
    }
    return { home, permissions, args, projectId };
  } finally {
    await probe.close();
  }
}

export async function checkDesktop(server, cwd, permissions, features) {
  const { config } = await server.call('config/read', { cwd });
  check(
    config.permissions?.[permissions] &&
      Object.entries(features).every(([k, v]) => config.features?.[k] === v) &&
      !Object.values(config.mcp_servers ?? {}).some((m) => m.enabled !== false),
    '无法确认 Desktop 执行权限。',
  );
}

export async function checkHistory(server, threadId, projectId, expected) {
  const { thread } = await server.call('thread/read', { threadId });
  const latest = await server.call('thread/turns/list', { threadId, limit: 1 });
  const pending = await server.call('thread/queue/list', { threadId, limit: 1 });
  check(
    thread.id === threadId &&
      thread.projectId === projectId &&
      expected &&
      latest.data?.[0]?.id === expected &&
      pending.data?.length === 0,
    'Desktop 中的会话已变化，已停止接续。请核对原会话。',
  );
}

export async function labelDesktop(server, threadId, session, status) {
  const labels = {
    running: '执行中',
    succeeded: '已完成',
    failed: '失败',
    cancelled: '已取消',
    blocked: '阻塞',
    unknown: '待核对',
  };
  const prefix = 'KSF Agent · ' + session.appId + ' · ' + session.sessionId.slice(0, 6) + ' · ';
  const { thread } = await server.call('thread/read', { threadId });
  if (!thread.name || thread.name.startsWith(prefix)) {
    await server.call('thread/name/set', { threadId, name: prefix + labels[status] });
  }
}
