import { requireAI, terminal, reportedModel, reasoningEfforts } from './schema.js';

// Text deltas update the event cursor, not the identity of the work being stopped.
export function stopVersion(task) {
  return [task.aiTaskId, task.status, task.attempts.at(-1)?.attemptId ?? ''].join(':');
}

export function category(t) {
  const code = t.error?.code;
  if (code === 'AI_STORAGE_INVALID') return '历史成果损坏';
  if (t.error?.outcomeUnknown || t.status === 'reconciling') return '结果待核对';
  if (!code) return null;
  if (/AUTH|LOGIN/.test(code)) return '登录失效';
  if (/VERSION|UNAVAILABLE.*CLI|CLI_UNAVAILABLE/.test(code)) return 'CLI 路径或版本';
  if (/REFUS|REJECT|RATE_LIMIT/.test(code)) return '连接拒绝或限流';
  if (/DISK|ENOSPC|SPACE/.test(code)) return '存储空间不足';
  if (/TIMEOUT|DEADLINE/.test(code)) return '超时';
  if (/IMAGE/.test(code)) return '图片生成';
  if (/OUTPUT/.test(code)) return '输出校验';
  if (/MODEL|PROFILE|CONFIG|REASONING/.test(code)) return '模型配置';
  return '执行异常';
}
// Administrative reads share a whitelist. Application views also contain
// business context, results, delivery identifiers and adapter-specific data.
export function activitySelection(t) {
  const last = t.attempts.at(-1);
  const profile = t.snapshot.profile;
  return {
    profileId: profile.id ?? t.request?.profileId,
    outputFormat: t.request?.outputSpec?.format,
    ...(t.request?.outputSpec?.format === 'image' && t.status === 'succeeded' && t.output?.value
      ? {image:{width:t.output.value.width,height:t.output.value.height,size:t.output.value.size}} : {}),
    model: reportedModel(last?.actualModel) ?? profile.model ?? null,
    reasoningEffort: [last?.actualReasoningEffort, profile.reasoningEffort]
      .find(value => reasoningEfforts.includes(value)) ?? null,
  };
}
export function managementTask(t) {
  const last = t.attempts.at(-1);
  const issue = category(t);
  return {
    aiTaskId: t.aiTaskId, appId: t.appId, status: t.status, revision: t.revision,
    executorId: t.snapshot.connection.id,
    ...activitySelection(t),
    attempts: t.attempts.length, stopConfirmed: last?.stopConfirmed ?? null,
    receivedAt: t.timestamps.receivedAt, updatedAt: t.timestamps.updatedAt,
    finishedAt: terminal(t.status) && last?.stopConfirmed !== false ? completionTime(t) : null,
    error: issue ? { message: issue, outcomeUnknown: !!t.error?.outcomeUnknown } : null,
  };
}

export function completionTime(t) {
  const finished = t.timestamps.finishedAt ?? t.timestamps.updatedAt;
  const settled = t.attempts.at(-1)?.finishedAt;
  return settled > finished ? settled : finished;
}

function attemptEnd(attempt, active, now) {
  if (attempt.recoveredFromReceipt) return NaN;
  if (attempt.stopConfirmed !== false) return Date.parse(attempt.finishedAt);
  return active && attempt.executionOutcome === 'running' && !attempt.finishedAt ? now : NaN;
}

function timings(t, now, active) {
  const received = Date.parse(t.timestamps.receivedAt);
  const first = Date.parse(t.attempts[0]?.startedAt ?? t.timestamps.finishedAt ?? new Date(now).toISOString());
  const spans = t.attempts.map((a) => [
    Date.parse(a.startedAt),
    // A reserved slot after a crash is not evidence of ongoing execution.
    attemptEnd(a, active, now),
  ]);
  const run = spans.reduce((n, [s, e]) => n + Math.max(0, e - s), 0);
  return {
    waitMs: Math.max(0, first - received),
    runMs: spans.length && Number.isFinite(run) ? run : null,
    spans,
  };
}

function summary(rows) {
  const events = [];
  const sum = {
    tasks: rows.length,
    attempts: 0,
    succeeded: 0,
    failed: 0,
    cancelled: 0,
    unresolved: 0,
    inputTokens: null,
    outputTokens: null,
    covered: 0,
    peak: 0,
    timedAttempts: 0,
    waitMs: null,
    runMs: null,
    waitCount: 0,
    runCount: 0,
  };
  let wait = 0,
    run = 0,
    liveAttempts = 0;
  for (const { t, spans, waitMs, runMs } of rows) {
    sum.attempts += t.attempts.length;
    const last = t.attempts.at(-1);
    if (Number.isFinite(spans.at(-1)?.[1]) && last.executionOutcome === 'running' && last.stopConfirmed === false)
      liveAttempts++;
    if (t.status === 'cancelled') sum.cancelled++;
    else if (t.error?.outcomeUnknown || t.status === 'reconciling') sum.unresolved++;
    else if (terminal(t.status)) sum[t.status]++;
    if (t.attempts.length) {
      wait += waitMs;
      sum.waitCount++;
    }
    if (runMs !== null) {
      run += runMs;
      sum.runCount++;
    }
    for (const [s, e] of spans) {
      if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) continue;
      sum.timedAttempts++;
      if (e > s) events.push([s, 1], [e, -1]);
      else if (e === s) sum.peak = Math.max(1, sum.peak);
    }
    for (const { usage: u } of t.attempts) {
      const fields = ['inputTokens', 'outputTokens'].filter((k) => Number.isSafeInteger(u?.[k]) && u[k] >= 0);
      if (fields.length === 2 && !u.partial) sum.covered++;
      for (const k of fields) sum[k] = (sum[k] ?? 0) + u[k];
    }
  }
  let concurrency = 0;
  for (const [, delta] of events.sort((a, b) => a[0] - b[0] || a[1] - b[1]))
    sum.peak = Math.max(sum.peak, (concurrency += delta));
  // A newly dispatched attempt can start exactly at the sample time. It
  // counts at that instant without adding a fictional millisecond of runtime.
  sum.peak = Math.max(sum.peak, liveAttempts);
  if (sum.attempts && !sum.timedAttempts) sum.peak = null;
  if (sum.waitCount) sum.waitMs = Math.round(wait / sum.waitCount);
  if (sum.runCount) sum.runMs = Math.round(run / sum.runCount);
  return sum;
}
export function activityReport(tasks, connections, scheduler, now, { hours = 24, appId = '' } = {}, active) {
  requireAI(
    [1, 24, 168, 720].includes(hours) && typeof appId === 'string',
    'MONITOR_ARGUMENT',
    '请选择时间范围和应用。',
  );
  const from = now - hours * 3600000;
  const pools = new Map();
  const pauses = scheduler?.status() ?? [];
  for (const c of connections.filter((c) => c.enabled)) {
    const key = scheduler.pool(c);
    const p = pools.get(key) ?? {
      connections: [],
      limit: 8,
      running: 0,
      pendingExit: 0,
      queued: 0,
      pausedUntil: null,
      probe: false,
    };
    p.connections.push(c.id);
    p.limit = Math.min(p.limit, c.concurrency ?? 4);
    const pause = pauses.find((x) => x.pool === key);
    if (pause) {
      p.pausedUntil = pause.until_ms;
      p.probe = pause.probeAllowed;
    }
    pools.set(key, p);
  }
  const byApp = new Map(),
    all = [],
    live = [],
    history = [];
  const bins = Array.from({ length: 6 }, () => []);
  for (const t of tasks) {
    const last = t.attempts.at(-1),
      held = last?.stopConfirmed === false;
    const queued = ['queued', 'retry_wait'].includes(t.status);
    const current = !terminal(t.status) || held;
    const at = Date.parse(t.timestamps.receivedAt),
      inRange = at >= from && at <= now;
    if (!inRange && !current) continue;
    const connection = t.snapshot.connection;
    let blocked = false;
    if (current) {
      const key = scheduler.pool(connection);
      const p = pools.get(key) ?? {
        connections: [connection.id],
        limit: 0,
        running: 0,
        pendingExit: 0,
        queued: 0,
        pausedUntil: null,
        probe: false,
      };
      if (!p.limit && !p.connections.includes(connection.id)) p.connections.push(connection.id);
      if (held) {
        p.running++;
        if (t.status !== 'running') p.pendingExit++;
      }
      if (queued) p.queued++;
      blocked = !p.limit || !p.connections.includes(connection.id);
      pools.set(key, p);
    }
    if (!byApp.has(t.appId)) byApp.set(t.appId, { appId: t.appId, rows: [], running: 0, queued: 0 });
    const app = byApp.get(t.appId),
      row = { t, ...timings(t, now, t.status === 'running' || (t.status === 'cancelled' && active?.has(t.aiTaskId))) };
    if (held) app.running++;
    if (queued) app.queued++;
    if (inRange) app.rows.push(row);
    if (appId && appId !== t.appId) continue;
    if (inRange) {
      all.push(row);
      bins[Math.min(5, Math.floor(((at - from) * 6) / (now - from)))].push(row);
    }
    const info = {
      id: t.aiTaskId,
      appId: t.appId,
      version: t.agentRunId ? String(t.revision) : stopVersion(t),
      status: t.status,
      receivedAt: t.timestamps.receivedAt,
      updatedAt: t.timestamps.updatedAt,
      finishedAt: current ? null : completionTime(t),
      attempts: t.attempts.length,
      ...activitySelection(t),
      connection: connection.id,
      waitMs: row.waitMs,
      runMs: row.runMs,
      stopConfirmed: last?.stopConfirmed ?? null,
      issue: blocked && queued ? '原连接不可用' : category(t),
      canStop: !terminal(t.status),
    };
    (current ? live : history).push(info);
  }
  const recent = (a, b) => b.receivedAt.localeCompare(a.receivedAt);
  return {
    at: new Date(now).toISOString(),
    hours,
    appId,
    pools: [...pools.values()],
    total: summary(all),
    apps: [...byApp.values()].map(({ rows, ...app }) => ({ ...app, ...summary(rows) })),
    trend: bins.map((rows, i) => ({ from: from + (i * (now - from)) / 6, ...summary(rows) })),
    current: live.sort(recent),
    history: history.sort((a,b) => b.finishedAt.localeCompare(a.finishedAt) || recent(a,b)).slice(0, 100),
  };
}
