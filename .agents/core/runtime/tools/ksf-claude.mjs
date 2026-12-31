#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

const home = homedir();
const { routes, auth } = JSON.parse(readFileSync(join(home, '.claude', 'ksf-bridge', 'config.json'), 'utf8'));
const [name = 'astra-medium', ...args] = process.argv.slice(2);
const model = 'ksf-' + name.replace(/^(?:claude-)?ksf-/, '');
if (name === '--help' || !Object.hasOwn(routes, model) || args.some((v) => /^--model(?:=|$)/.test(v))) {
  console.error(
    'ksf-claude <' +
      Object.keys(routes)
        .map((k) => k.replace(/^ksf-/, ''))
        .join('|') +
      '> [Claude Code 参数]',
  );
  process.exit(name === '--help' ? 0 : 1);
}
const route = routes[model];
const r = await fetch('http://127.0.0.1/v1/models', {
  headers: { authorization: 'Bearer ' + route.secret },
  redirect: 'error',
  signal: AbortSignal.timeout(8000),
});
if (!r.ok) throw Error('无法读取 KSF 模型容量，请检查本机服务和密钥。');
const info = (await r.json()).data.find((item) => item.id === route.model);
const cap = info?.ksf?.contextWindow;
if (!cap) throw Error('本机 KSF 未提供窗口信息。');
const env = { ...process.env, ANTHROPIC_BASE_URL: 'http://127.0.0.1:18763', ANTHROPIC_AUTH_TOKEN: auth };
delete env.ANTHROPIC_API_KEY;
delete env.CLAUDE_CODE_MAX_CONTEXT_TOKENS;
delete env.CLAUDE_CODE_AUTO_COMPACT_WINDOW;
// Use the bare KSF ID. Claude-prefixed custom aliases ignore the per-process override.
const window = cap.effectiveTokens;
if (Number.isSafeInteger(window) && window > 0) env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = String(window);
// Claude also uses the compaction window as /context's denominator.
// Keep it aligned with the effective model window. The client reserves space
// before compaction; KSF enforces the independent wire and character limits.
if (route.kind === 'codex') {
  const budget = window ?? 200000;
  if (budget >= 100000) env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = String(Math.floor(budget));
}
if (args[0] === '--capacity') {
  console.log(
    JSON.stringify(
      { model, ...cap, autoCompactWindow: Number(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) || null },
      null,
      2,
    ),
  );
  process.exit(0);
}
const cli = join(home, '.local', 'bin', 'claude');
process.execve(cli, [cli, '--model', model, ...args], env);
