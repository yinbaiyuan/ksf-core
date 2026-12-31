import { useEffect, useRef, useState } from 'react';
import {
  CheckmarkCircle20Regular,
  ErrorCircle20Regular,
  PlugConnected20Regular,
} from '@fluentui/react-icons';
import { Button } from '@ksf/sdk/button';
import { createWorkbenchClient } from '../apps/request-client';
import { settingsError } from './settings-controls';

const client = createWorkbenchClient();
type CheckResult = { ready: boolean; scope: string; cliVersion?: string };
type State =
  | { kind: 'idle' | 'checking' }
  | { kind: 'success'; version: string }
  | { kind: 'error'; detail: string };

function failure(e: unknown) {
  const code = (e as { code?: string } | null)?.code;
  switch (code) {
    case 'AI_CLI_UNAVAILABLE':
      return '无法启动 Codex，请核对上方程序路径和执行权限。';
    case 'AI_AUTH_REQUIRED':
      return '版本检查通过。请在 KSF 后台账号下用 ChatGPT 登录 Codex 后重试。';
    case 'CONFIG_CONFLICT':
      return '连接已更新，请返回列表并重新打开连接。';
    default:
      return settingsError(e);
  }
}

// Mounted for one saved connection revision. A draft change or navigation cancels stale feedback.
export function CodexLocalCheck({ executorId, revision, agy }: { agy?: boolean; executorId: string; revision?: string | null }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function check() {
    if (!revision || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = window.setTimeout(() => controller.abort('timeout'), 25000);
    setState({ kind: 'checking' });
    try {
      const result = await client.request<CheckResult>(
        '/api/ai/check',
        { executorId, ifMatch: revision },
        controller.signal,
      );
      if (!result.ready || result.scope !== (agy ? 'local-configuration' : 'local-authentication') || !result.cliVersion)
        throw new Error('未能确认版本和登录状态，请重试。');
      if (!controller.signal.aborted)
        setState({ kind: 'success', version: result.cliVersion.replace(/^codex-cli\s+/i, '') });
    } catch (e) {
      if (controller.signal.reason === 'timeout')
        setState({ kind: 'error', detail: '检查超时，请确认本机 CLI 能正常启动后重试。' });
      else if (!controller.signal.aborted) setState({ kind: 'error', detail: agy ? settingsError(e) : failure(e) });
    } finally {
      window.clearTimeout(timeout);
      active.current = null;
    }
  }
  const checking = state.kind === 'checking';
  const success = state.kind === 'success',
    failed = state.kind === 'error';
  const Icon = success ? CheckmarkCircle20Regular : failed ? ErrorCircle20Regular : PlugConnected20Regular;
  return (
    <div className="ai-local-check" data-state={state.kind}>
      <div className="ai-check-result" role="status" aria-live="polite" aria-atomic="true">
        <Icon aria-hidden="true" />
        <div>
          <strong>{success ? agy ? '已读取 Gemini 模型列表' : '版本兼容，后台账号已登录' : failed ? '检查未通过' : agy ? 'agy 版本与模型' : 'Codex 版本与登录'}</strong>
          <span>
            {failed
              ? state.detail
              : success
                ? (agy ? 'agy ' : 'Codex CLI ') + state.version + ' · 未调用模型'
                : !revision
                  ? '请先保存连接，再检查版本和登录状态。'
                  : checking
                    ? '正在核对程序版本和后台账号登录状态…'
                    : '仅检查本机环境，不调用模型。'}
          </span>
        </div>
      </div>
      <Button type="button" disabled={!revision || checking} loading={checking} onClick={() => void check()}>
        {checking ? '检查中…' : success || failed ? '重新检查' : '开始检查'}
      </Button>
    </div>
  );
}
