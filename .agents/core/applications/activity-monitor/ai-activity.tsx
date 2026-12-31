import { AgentHistory } from './agent-history';
import { aiEffortLabels } from '@ksf/sdk/ai-tasks';
import { Pause, Play, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApplicationSDK } from '@ksf/sdk/react';
import { randomId } from '@ksf/sdk/random-id';
import type {
  AIActivity,
  AIActivityTask,
  AIActivityStats,
  createRuntimeMonitorClient,
} from '@ksf/sdk/runtime-monitor';
import { aiIssueHint, bytes, needsAttention, statuses } from './model';

const seconds = (ms: number | null) =>
  ms === null ? '—' : (ms / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + ' 秒';
const time = (at: number | string) =>
  new Date(at).toLocaleString('zh-CN', {
    hour12: false,
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
const rate = (r: AIActivityStats) =>
  r.succeeded + r.failed ? ((100 * r.succeeded) / (r.succeeded + r.failed)).toFixed(1) + '%' : '—';
function peak(r: AIActivityStats) {
  if (r.peak == null) return '—';
  return r.timedAttempts < r.attempts ? '≥ ' + r.peak : r.peak;
}
const tokens = (r: AIActivityStats) =>
  [r.inputTokens, r.outputTokens].map((n) => n?.toLocaleString() ?? '—').join(' / ');
function state(t: AIActivityTask) {
  if (t.status === 'cancelled') return t.stopConfirmed === false ? '已取消 · 停止待核' : '已取消';
  if (t.issue === '结果待核对') return t.issue;
  return statuses[t.status] ?? t.status;
}

export function AIActivityPanel({
  client,
  names,
  stamp,
  blocked,
  onStop,
}: {
  client: ReturnType<typeof createRuntimeMonitorClient>;
  names: Record<string, string>;
  stamp?: string;
  blocked: boolean;
  onStop: (t: AIActivityTask) => void;
}) {
  const sdk = useApplicationSDK();
  const [app, setApp] = useState(''),
    [hours, setHours] = useState(24),
    [selected, setSelected] = useState('');
  const [scope, setScope] = useState<'all' | 'current' | 'issues'>('all');
  const [confirmPause, setConfirmPause] = useState<string>();
  const dispatchButton = useRef<HTMLButtonElement>(null);
  function dismissPause() {
    setConfirmPause(undefined);
    requestAnimationFrame(() => dispatchButton.current?.focus());
  }
  const origin = useRef<HTMLButtonElement>(null);
  useEffect(() => setConfirmPause(undefined), [app, hours]);
  const [report, setReport] = useState<AIActivity>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), [hours, app, refresh]);
  useEffect(() => {
    if (current.current && !current.current.signal.aborted) return;
    const request = new AbortController();
    current.current = request;
    client
      .aiActivity(hours, app, request.signal)
      .then((r) => {
        if (!request.signal.aborted) {
          setReport(r);
          setError('');
        }
      })
      .catch(() => {
        if (!request.signal.aborted) setError('无法读取 AI 状态。请核对主服务版本、配置及磁盘空间。');
      })
      .finally(() => {
        if (current.current === request) current.current = null;
      });
  }, [client, stamp, hours, app, refresh]);
  const data = report?.hours === hours && report.appId === app ? report : null;
  const selectedApp = data?.apps.find((a) => a.appId === app);
  const total = data?.total;
  const all = data ? [...data.current, ...data.history] : [];
  const issues = all.filter(needsAttention);
  const rows = scope === 'current' ? (data?.current ?? []) : scope === 'issues' ? issues : all;
  const resetSelection = () => {
    setSelected('');
    setScope('all');
  };
  const filterApp = (id: string) => {
    resetSelection();
    setApp(id);
  };
  const collapse = () => {
    setSelected('');
    origin.current?.focus();
  };
  const detail = rows.find((t) => t.id === selected);
  const inspector = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selected && inspector.current) {
      inspector.current.focus({ preventScroll: true });
      inspector.current.scrollIntoView({ block: 'nearest' });
    }
  }, [selected, detail?.id]);
  const name = (id: string) => (id === 'ksf.ai-diagnostics' ? '连接测试' : (names[id] ?? id));
  const unavailable = blocked || busy || !!error;
  const [actionError, setActionError] = useState('');
  async function toggle() {
    if (!data || unavailable) return;
    setConfirmPause(undefined);
    setBusy(true);
    setActionError('');
    try {
      await client.dispatch(data.held ? 'resume' : 'pause', data.dispatchVersion, randomId());
    } catch {
      setActionError('派发状态可能已变化，请核对刷新后的状态。');
    } finally {
      setBusy(false);
      setRefresh((x) => x + 1);
    }
  }
  const occupied = data?.pools.reduce((s, p) => s + p.running, 0);
  const limit = data?.pools.reduce((s, p) => s + p.limit, 0);
  const queued = data?.pools.reduce((s, p) => s + p.queued, 0);
  const pausePrompt =
    !!data && !data.held && confirmPause !== undefined && confirmPause === data.dispatchVersion;
  return (
    <section className="am-ai" aria-label="AI 服务活动">
      <AgentHistory client={client}/>
      <div className="am-ai-line">
        <h2>全局派发</h2>
        {data && (
          <strong role="status" className="am-ai-state" data-tone={data.held ? 'warn' : 'ok'}>
            {data.held ? '已暂停' : '已开启'}
          </strong>
        )}
        <div className="am-ai-tools">
          <button onClick={() => sdk.showDiagnostics()}>
            <SlidersHorizontal size={15} />
            诊断与修复
          </button>
          {data && !pausePrompt && (
            <button
              ref={dispatchButton}
              disabled={unavailable}
              className={data.held ? 'am-ai-resume' : ''}
              onClick={() => (data.held ? toggle() : setConfirmPause(data.dispatchVersion))}
            >
              {data.held ? <Play size={14} /> : <Pause size={14} />}
              {busy ? '正在更新…' : data.held ? '恢复全局派发' : '暂停全局派发'}
            </button>
          )}
        </div>
      </div>
      {pausePrompt && (
        <div
          className="am-ai-line am-ai-prompt"
          role="group"
          aria-label="确认暂停全局派发"
          onKeyDown={(e) => {
            if (e.key === 'Escape') dismissPause();
          }}
        >
          <span>所有应用将停止派发新任务。执行中的任务会继续，排队任务仍可能超时。</span>
          <button autoFocus onClick={dismissPause}>
            取消
          </button>
          <button disabled={unavailable} onClick={toggle}>
            确认暂停
          </button>
        </div>
      )}
      {data?.held && (
        <p className="am-ai-prompt">
          仅本次服务运行暂停派发。执行中的任务继续，排队任务仍可能超时。恢复不会重发旧任务。
        </p>
      )}
      {(error || actionError) && (
        <div role="alert">
          {error || actionError}
          <button onClick={() => setRefresh((x) => x + 1)}>重新读取</button>
        </div>
      )}
      {data && (
        <div className="am-ai-line am-ai-capacity">
          <strong>
            全局占用 {occupied} / {limit}
          </strong>
          <meter
            aria-label="全局并发占用"
            max={limit || 1}
            value={occupied ?? 0}
            hidden={!limit || (occupied ?? 0) > (limit ?? 0)}
          />
          <span>排队 {queued}</span>
          <span className="am-ai-stamp">{time(data.at)} 更新</span>
        </div>
      )}
      {data && (
        <>
          {data.incomplete && (
            <p role="alert">部分任务记录缺失，统计仅包含可读取的记录。请先恢复原件，清理已暂停。</p>
          )}
          {data.free !== null && data.free < 1024 ** 3 && (
            <p role="alert">可用空间 {bytes(data.free)}，请从诊断与修复进入通用 → 存储管理。</p>
          )}
          {!data.pools.length && <p>暂无启用的连接。前往诊断与修复检查 AI 服务。</p>}
          {data.pools.map((p) => (
            <div key={p.connections.join(',') + p.limit} className="am-ai-pool">
              <b>{p.connections.join(' / ')}</b>
              <span>
                占用 {p.running} / {p.limit}
              </span>
              <span>排队 {p.queued}</span>
              {p.pendingExit > 0 && <span>其中 {p.pendingExit} 项待确认退出</span>}
              <span data-tone={!p.limit || p.pausedUntil ? 'warn' : undefined}>
                {p.pausedUntil
                  ? p.probe
                    ? '恢复观察 · 限 1 个并发'
                    : '连续拒绝 · 暂停至 ' + time(p.pausedUntil)
                  : p.limit
                    ? '未触发保护'
                    : '原连接不可用'}
              </span>
            </div>
          ))}
        </>
      )}
      <div className="am-ai-line am-ai-range">
        <h2>资源分析</h2>
        <select aria-label="筛选应用" value={app} onChange={(e) => filterApp(e.target.value)}>
          <option value="">全部应用</option>
          {[...new Set([...(report?.apps.map((a) => a.appId) ?? []), ...(app ? [app] : [])])].map((id) => (
            <option key={id} value={id}>
              {name(id)}
            </option>
          ))}
        </select>
        <select
          aria-label="统计时间范围"
          value={hours}
          onChange={(e) => {
            setHours(Number(e.target.value));
            setSelected('');
          }}
        >
          <option value={1}>近 1 小时</option>
          <option value={24}>近 24 小时</option>
          <option value={168}>近 7 天</option>
          <option value={720}>近 30 天</option>
        </select>
        {(app || hours !== 24) && (
          <button
            onClick={() => {
              filterApp('');
              setHours(24);
            }}
          >
            重置筛选
          </button>
        )}
      </div>
      {!data && !error && <p role="status">读取 AI 服务状态…</p>}
      {data && total && (
        <>
          <div className="am-ai-kpis">
            <span>
              任务 / 尝试
              <b>
                {total.tasks} / {total.attempts}
              </b>
            </span>
            <span>
              成功率 · {total.succeeded} / {total.succeeded + total.failed}
              <b>{rate(total)}</b>
            </span>
            <span>
              失败 / 取消 / 待核
              <b>
                {total.failed} / {total.cancelled} / {total.unresolved}
              </b>
            </span>
            <span>
              峰值并发 · 可核实 {total.timedAttempts}/{total.attempts} 次<b>{peak(total)}</b>
            </span>
            <span>
              平均等待 · {total.waitCount} 项<b>{seconds(total.waitMs)}</b>
            </span>
            <span>
              平均执行 · {total.runCount} 项<b>{seconds(total.runMs)}</b>
            </span>
            <span>
              Token 输入 / 输出 · 完整 {total.covered}/{total.attempts} 次<b>{tokens(total)}</b>
            </span>
          </div>
          <div className="am-ai-breakdown">
            <details>
              <summary>按应用查看</summary>
              <div className="am-ai-scroll">
                <table className="am-table">
                  <thead>
                    <tr>
                      <th>应用</th>
                      <th>占用 / 排队</th>
                      <th>任务 / 尝试</th>
                      <th>成功 / 失败 / 取消</th>
                      <th>峰值</th>
                      <th>等待 / 执行均值</th>
                      <th>输入 / 输出</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!(app ? selectedApp : data.apps.length) && (
                      <tr>
                        <td colSpan={7}>所选范围内暂无应用记录</td>
                      </tr>
                    )}
                    {(app ? (selectedApp ? [selectedApp] : []) : data.apps).map((a) => (
                      <tr key={a.appId}>
                        <td>
                          <button
                            onClick={() => filterApp(app === a.appId ? '' : a.appId)}
                            title={app ? '查看全部应用' : '仅查看该应用'}
                          >
                            {name(a.appId)}
                          </button>
                        </td>
                        <td>
                          {a.running} / {a.queued}
                        </td>
                        <td>
                          {a.tasks} / {a.attempts}
                        </td>
                        <td>
                          {a.succeeded} / {a.failed} / {a.cancelled}
                        </td>
                        <td>{peak(a)}</td>
                        <td>
                          {seconds(a.waitMs)} / {seconds(a.runMs)}
                        </td>
                        <td>{tokens(a)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <details>
              <summary>分时趋势</summary>
              <div className="am-ai-scroll">
                <table className="am-table" aria-label="按受理时间分为六段">
                  <thead>
                    <tr>
                      <th>时段起点</th>
                      <th>任务 / 尝试</th>
                      <th>平均等待</th>
                      <th>平均执行</th>
                      <th>Token 输入 / 输出</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trend.map((b) => (
                      <tr key={b.from}>
                        <td>{time(b.from)}</td>
                        <td>
                          {b.tasks} / {b.attempts}
                        </td>
                        <td>{seconds(b.waitMs)}</td>
                        <td>{seconds(b.runMs)}</td>
                        <td>{tokens(b)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <details>
              <summary>统计口径</summary>
              <p>
                按受理时间统计。成功率仅计已知成功与失败。等待到首次派发，执行累计各次尝试。缺失值显示 —，≥
                表示并发下限。Token 仅汇总已知值，不能推算订阅余额。
              </p>
            </details>
          </div>
          <div className="am-ai-line am-ai-tasks">
            <h2>任务明细</h2>
            <div role="group" aria-label="筛选任务状态">
              {(
                [
                  ['all', '全部', all.length],
                  ['current', '当前', data.current.length],
                  ['issues', '异常', issues.length],
                ] as const
              ).map(([key, title, count]) => (
                <button
                  key={key}
                  aria-pressed={scope === key}
                  onClick={() => {
                    setSelected('');
                    setScope(key);
                  }}
                >
                  {title} {count}
                </button>
              ))}
            </div>
          </div>
          <p className="am-ai-caption">当前任务不限时间，历史按结束时间列出所选范围内最近 100 项。</p>
          {detail && (
            <aside
              ref={inspector}
              className="am-ai-focus"
              tabIndex={-1}
              aria-label="任务详情"
              onKeyDown={(e) => {
                if (e.key === 'Escape') collapse();
              }}
            >
              <div className="am-ai-line">
                <b>
                  {name(detail.appId)} · {state(detail)}
                </b>
                {detail.canStop && (
                  <button disabled={unavailable} onClick={() => onStop(detail)}>
                    停止此任务
                  </button>
                )}
                <button onClick={collapse}>收起</button>
              </div>
              <p>
                {detail.id} · {detail.connection} · {detail.attempts} 次尝试
              </p>
              <p>
                {detail.outputFormat === 'image' && (
                  <>
                    图片生成
                    {detail.image &&
                      ` · PNG ${detail.image.width} × ${detail.image.height} · ${bytes(detail.image.size)}`}{' '}
                    ·{' '}
                  </>
                )}
                {detail.profileId && <>方案 {detail.profileId} · </>}
                {detail.model ?? '默认模型'}
                {detail.reasoningEffort && <> · 推理强度 {aiEffortLabels[detail.reasoningEffort]}</>}
              </p>
              <p>
                受理 {time(detail.receivedAt)}　更新 {time(detail.updatedAt)}　等待 {seconds(detail.waitMs)}
                　执行 {seconds(detail.runMs)}
                {detail.finishedAt && <>　结束 {time(detail.finishedAt)}</>}
              </p>
              {detail.issue && (
                <p role="alert">
                  {detail.issue} · {aiIssueHint(detail.issue)}
                </p>
              )}
            </aside>
          )}
          <div className="am-ai-scroll">
            <table className="am-table am-ai-list" aria-label="任务明细">
              <thead>
                <tr>
                  <th>任务</th>
                  <th>应用</th>
                  <th>状态</th>
                  <th>模型</th>
                  <th>等待 / 执行</th>
                  <th>尝试</th>
                  <th>异常</th>
                  <th>更新时间</th>
                </tr>
              </thead>
              <tbody>
                {!rows.length && (
                  <tr>
                    <td colSpan={8} className="am-ai-empty" role="status">
                      {scope === 'issues'
                        ? '没有异常任务'
                        : scope === 'current'
                          ? '当前没有执行中或排队的任务'
                          : '所选范围内暂无任务'}
                    </td>
                  </tr>
                )}
                {rows.map((t) => (
                  <tr key={t.id} aria-selected={selected === t.id}>
                    <td>
                      <button
                        aria-expanded={selected === t.id}
                        title={t.id}
                        onClick={(e) => {
                          origin.current = e.currentTarget;
                          setSelected(selected === t.id ? '' : t.id);
                        }}
                      >
                        {t.id.slice(0, 8)}
                      </button>
                    </td>
                    <td title={name(t.appId)}>{name(t.appId)}</td>
                    <td>
                      <span
                        className="am-ai-state"
                        data-tone={
                          needsAttention(t)
                            ? 'warn'
                            : t.status === 'succeeded'
                              ? 'ok'
                              : t.canStop
                                ? 'live'
                                : undefined
                        }
                      >
                        {state(t)}
                      </span>
                    </td>
                    <td title={t.model ?? '默认'}>
                      {t.outputFormat === 'image' && '图片 · '}
                      {t.model ?? '默认'}
                    </td>
                    <td>
                      {seconds(t.waitMs)} / {seconds(t.runMs)}
                    </td>
                    <td>{t.attempts}</td>
                    <td>{t.issue ?? '—'}</td>
                    <td>{time(t.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
