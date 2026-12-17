import { useEffect, useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { randomId } from '@ksf/sdk/random-id';
import { createWorkbenchClient } from '../apps/request-client';
import { SettingsGroup, SettingsStatus, settingsError } from './settings-controls';
import { size } from './space-format';

const client = createWorkbenchClient();
type Probe = { aiTaskId: string; status: string; pendingRecovery?: boolean };
const labels: Record<string, string> = {
  queued: '等待派发',
  running: '正在测试',
  succeeded: '真实调用成功',
  failed: '调用失败，请核对连接和模型',
  cancelled: '测试已取消',
  reconciling: '结果待核对，请勿重复测试',
};
export function AIProbe({ profileId, disabled, versions }: {
  profileId: string;
  disabled: boolean;
  versions: { connections?: string | null; profiles?: string | null };
}) {
  const [job, setJob] = useState<Probe>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [key, setKey] = useState(() => randomId());
  const running = job && (job.pendingRecovery || ['queued', 'running', 'retry_wait'].includes(job.status));
  useEffect(() => {
    if (!running || !job) return;
    const abort = new AbortController();
    let timer = 0;
    async function poll() {
      try {
        const result = await client.request<Probe>('/api/ai/probe', { aiTaskId: job!.aiTaskId }, abort.signal);
        if (!abort.signal.aborted) {
          setJob(result);
          setError('');
        }
      } catch {
        if (!abort.signal.aborted) {
          setError('测试状态读取中断，正在核对原任务。');
          timer = window.setTimeout(poll, 5000);
        }
      }
    }
    timer = window.setTimeout(poll, job.pendingRecovery ? 5000 : 2000);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [job, running]);
  async function test() {
    if (!window.confirm('使用已保存的调用方案发送一次“Reply only with OK.”，可能消耗额度。继续吗？')) return;
    setBusy(true);
    setJob(undefined);
    setError('');
    try {
      const result = await client.request<Probe>('/api/ai/probe', { profileId, operationId: key, confirm: true, versions });
      setJob(result);
      setKey(randomId());
    } catch (e) {
      setError(settingsError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <SettingsGroup
      title="真实调用测试"
      description="仅发送固定短句，不附带业务材料。关闭页面后可在活动监视器核对。"
    >
      <Button type="button" disabled={disabled || !versions.connections || !versions.profiles || busy || running || job?.status === 'reconciling'} onClick={test}>
        测试已保存的方案
      </Button>
      {job && (
        <SettingsStatus>
          {labels[job.status] ?? job.status} · {job.aiTaskId.slice(0, 8)}
        </SettingsStatus>
      )}
      {error && <SettingsStatus error>{error}</SettingsStatus>}
    </SettingsGroup>
  );
}

type Estimate = {
  protectedBy: Record<string, number>;
  bytes: number;
  available: number | null;
  cleanable: number;
  version: string;
  count: number;
  protectedCount: number;
  incomplete: boolean;
  apps: {
    appId: string;
    tasks: number;
    results: number;
    materials: number;
    sessions: number;
    runtime: number;
    other: number;
    cleanable: number;
  }[];
};
export function AIStorage() {
  const [plan, setPlan] = useState<Estimate>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState('');
  async function scan(clean = false) {
    if (
      clean &&
      (!plan ||
        !window.confirm(
          '删除已核验的 ' + plan.count + ' 份临时文件（' + size(plan.cleanable) + '）？此操作无法撤销。',
        ))
    )
      return;
    setBusy(true);
    setError('');
    setDone('');
    setPlan(undefined);
    try {
      if (clean) {
        const result = await client.request<{ removed: number; bytes: number }>('/api/ai/storage', {
          operation: 'clean',
          version: plan?.version,
        });
        setDone('已清理 ' + result.removed + ' 份临时文件，共 ' + size(result.bytes));
      }
      setPlan(await client.request<Estimate>('/api/ai/storage', { operation: 'estimate' }));
    } catch (e) {
      setError(settingsError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <SettingsGroup
      title="AI 服务存储"
      description="只清理满 7 天且身份可核验的执行参数与回执副本。保留会话、引用、未收稿结果和待核对证据。"
      action={
        <Button disabled={busy} onClick={() => scan()}>
          {busy ? '处理中…' : '预估空间'}
        </Button>
      }
    >
      {done && <SettingsStatus>{done}</SettingsStatus>}
      {error && <SettingsStatus error>{error}</SettingsStatus>}
      {plan && (
        <>
          <p>
            已扫描 {size(plan.bytes)} · 磁盘可用 {plan.available === null ? '未知' : size(plan.available)} · 保护{' '}
            {plan.protectedCount} 个任务
          </p>
          {!!plan.protectedCount && (
            <p>
              {Object.entries(plan.protectedBy)
                .map(([reason, count]) => reason + ' ' + count + ' 项')
                .join(' · ')}
            </p>
          )}
          {plan.incomplete && <SettingsStatus error>索引不完整，已暂停清理。</SettingsStatus>}
          {plan.apps.map((a) => (
            <details key={a.appId}>
              <summary>
                {a.appId || '公共及未归属'} · 可清理 {size(a.cleanable)}
              </summary>
              <p>
                任务及快照 {size(a.tasks)} · 结果 {size(a.results)} · 材料 {size(a.materials)} · 会话{' '}
                {size(a.sessions)} · 运行数据 {size(a.runtime)} · 其他 {size(a.other)}
              </p>
            </details>
          ))}
          <Button disabled={!plan.count || busy || plan.incomplete} onClick={() => scan(true)}>
            清理临时文件 · {size(plan.cleanable)}
          </Button>
        </>
      )}
    </SettingsGroup>
  );
}
