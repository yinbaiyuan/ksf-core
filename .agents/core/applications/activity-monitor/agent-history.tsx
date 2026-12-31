import { useState } from 'react';
import { AgentTimeline } from '@ksf/sdk/agent-timeline';

import type { createRuntimeMonitorClient } from '@ksf/sdk/runtime-monitor';

type Client = ReturnType<typeof createRuntimeMonitorClient>;
export function AgentHistory({ client }: { client: Client }) {
  const [rows, setRows] = useState<Awaited<ReturnType<Client['agentRuns']>>>([]);
  const [run, setRun] = useState<Awaited<ReturnType<Client['agentRun']>>>(),
    [offset, setOffset] = useState(0);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function show(page: number, id?: string, resolve = false, start = 0, remove = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (remove && id) {
        await client.deleteAgentSession(id);
        id = undefined;
      }
      if (id) {
        const next = await client.agentRun(id, resolve, start);
        if (start && run?.runId === id) next.events = [...run.events, ...next.events];
        setRun(next);
      } else {
        setRows(await client.agentRuns(page));
        setOffset(page);
        setRun(undefined);
      }
    } catch {
      setError(remove ? '无法删除，请确认会话内所有执行和核对都已结束。' : '读取失败，请刷新或核对宿主版本。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.currentTarget.open) void show(0);
        else setRun(undefined);
      }}
    >
      <summary>Agent 执行记录</summary>
      <div className="am-ai-line">
        <button disabled={busy || offset === 0} onClick={() => show(offset - 50)}>
          上一页
        </button>
        <select
          aria-label="选择执行记录"
          value={run?.runId ?? ''}
          disabled={busy}
          onChange={(e) => show(offset, e.target.value)}
        >
          <option value="">{rows.length ? '选择执行记录' : '暂无记录'}</option>
          {rows.map((r) => (
            <option key={r.runId} value={r.runId}>
              {new Date(r.createdAt).toLocaleString()} · {r.appId}
            </option>
          ))}
        </select>
        <button disabled={busy || rows.length < 50} onClick={() => show(offset + 50)}>
          下一页
        </button>
        <button disabled={busy} onClick={() => show(offset, run?.runId)}>
          刷新
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {run && (
        <div style={{ maxHeight: 360, overflow: 'auto', overflowWrap: 'anywhere' }}>
          <p>{run.instruction}</p>
          {!!run.materials?.length && (
            <details>
              <summary>输入材料（{run.materials.length}）</summary>
              <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(run.materials, null, 2)}</pre>
            </details>
          )}
          {run.usage && <p>本次执行累计用量 {run.usage.totalTokens} tokens</p>}
          {run.historyIncomplete && <p>部分执行记录缺失</p>}
          <AgentTimeline run={run} />
          {run.nextOffset != null && (
            <button disabled={busy} onClick={() => show(offset, run.runId, false, run.nextOffset)}>
              继续读取
            </button>
          )}
          {run.finishedAt && (run.status !== 'unknown' || run.resolution) && (
            <button
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    '永久删除 KSF 内此会话的对话及执行记录？无法撤销。已交付的文件仍按原期限保留。' +
                      (run.desktopThreadId ? 'Codex Desktop 的记录会保留。' : ''),
                  )
                )
                  void show(0, run.runId, false, 0, true);
              }}
            >
              永久删除会话
            </button>
          )}
          {run.status === 'unknown' && !run.resolution && run.closed && (
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm('业务结果仍未知。确认结束核对并释放会话？不会自动重试或判为成功。'))
                  void show(offset, run.runId, true);
              }}
            >
              结束核对
            </button>
          )}
        </div>
      )}
    </details>
  );
}
