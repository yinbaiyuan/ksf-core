import type { AgentRun } from './ai-agent';

const labels: Record<string, string> = {
  desktopWarning: 'Desktop 提示',
  started: 'Codex 已开始工作',
  repair: '修正请求',
  evidence: '应用核对依据',
  resolved: '已结束核对',
  queued: '等待调度',
  running: '正在执行',
  waiting: '等待答复',
  cancelling: '正在取消',
  steer: '追加指令',
  question: '请求补充信息',
  permission: '请求系统权限',
  answered: '已答复',
  message: 'Codex',
  tool: '工具',
  correcting: '修正交付',
  succeeded: '已完成',
  failed: '失败',
  cancelled: '已取消',
  blocked: '缺少必要条件',
  unknown: '待核对',
};
export function AgentTimeline({ run }: { run: AgentRun }) {
  return (
    <section aria-label="Agent 执行时间线">
      <strong role="status">{run.resolution ? '核对已结束，原执行结果未知' : labels[run.status]}</strong>
      {run.desktopThreadId && /^[a-zA-Z0-9_-]{8,128}$/.test(run.desktopThreadId) && (
        <a href={`codex://threads/${run.desktopThreadId}`}> 在 Codex Desktop 查看</a>
      )}
      <ol>
        {run.events.map(({ at, type, data }, i) => (
          <li key={i}>
            <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleTimeString()}</time>
            {' · '}
            {labels[type] ?? type}
            {data != null && (
              <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {typeof data === 'string' ? data : JSON.stringify(data)}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
