import type { WorkActivity, WorkMetric, WorkPeriod, WorkStats, WorkTarget } from './types';
export const workMetrics: { id: WorkMetric; label: string }[] = [{ id: 'tasks', label: '聊天' }, { id: 'turns', label: '对话轮次' }, { id: 'projects', label: '项目' }, { id: 'knowledge', label: '知识' }, { id: 'abilities', label: '能力' }];
export const workPeriodLabels = { today: '今日', week: '本周' };
export const workPageSize = 30;
export function workRows(data: WorkStats, period: WorkPeriod, target?: string) {
  const range = data[period];
  return data.activity.filter(row => row.startedAt >= range.startAt && row.startedAt < range.endAt && (!target || row.primaryTargets.some(t => t.key === target)));
}
export function workTasks(rows: WorkActivity[]) {
  const tasks = new Map<string, { id: string; title: string; turns: number; latest: WorkActivity }>();
  for (const row of rows) {
    const item = tasks.get(row.taskId) ?? { id: row.taskId, title: row.taskTitle, turns: 0, latest: row }; item.turns++;
    if (row.startedAt > item.latest.startedAt) item.latest = row;
    tasks.set(row.taskId, item);
  }
  return [...tasks.values()].sort((a, b) => b.latest.startedAt.localeCompare(a.latest.startedAt) || a.id.localeCompare(b.id));
}
export function workTargets(rows: WorkActivity[], metric: WorkMetric) {
  const kind = { projects: 'project', knowledge: 'knowledge', abilities: 'ability' }[metric as 'projects' | 'knowledge' | 'abilities'];
  const targets = new Map<string, { target: WorkTarget; tasks: Set<string>; turns: Set<string>; at: string }>();
  for (const row of rows) for (const target of row.primaryTargets) {
    if (target.kind !== kind) continue;
    const item = targets.get(target.key) ?? { target, tasks: new Set<string>(), turns: new Set<string>(), at: row.startedAt };
    if (row.startedAt > item.at) { item.at = row.startedAt; item.target = target; }
    item.tasks.add(row.taskId); item.turns.add(`${row.taskId}:${row.turnId}`); targets.set(target.key, item);
  }
  return [...targets.values()].sort((a, b) => b.at.localeCompare(a.at) || a.target.label.localeCompare(b.target.label));
}
export function workSearch(row: WorkActivity, target?: string) {
  return new URLSearchParams({ task: row.taskId, turn: row.turnId, target: target ?? row.navigationTarget }).toString();
}
export function workDateRange(data: WorkStats, period: WorkPeriod) {
  const short = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
  return period === 'today' ? short(data.today.startDate) : `${short(data.week.startDate)}–${short(data.week.endDate)}`;
}
export function nextWorkMidnight(at = new Date()) {
  const next = new Date(at); next.setHours(24, 0, 0, 0); return Math.max(1, next.getTime() - at.getTime());
}

// Bucket the same rows used by the detail view, using the snapshot's civil
// time. Local hours can be skipped or repeated on a daylight-saving day.
export interface WorkBucket { label: string; range: string; rows: WorkActivity[] }
export type WorkSummary = Omit<WorkStats,'activity'> & {
  buckets:Record<WorkPeriod,Array<Record<WorkMetric,number>>>;
};
export function workTurnBuckets(data: WorkStats|WorkSummary, period: WorkPeriod): WorkBucket[] {
  const week = period === 'week';
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const format = new Intl.DateTimeFormat('en-US', { timeZone: data.timeZone,
    ...(week ? { weekday: 'short' as const } : { hour: '2-digit' as const, hourCycle: 'h23' as const }) });
  const hour = (index: number) => String(index * 3).padStart(2, '0');
  const buckets: WorkBucket[] = Array.from({ length: week ? 7 : 8 }, (_, index) => {
    const label = week ? '周' + '一二三四五六日'[index] : hour(index) + '时';
    return { label, range: week ? label : hour(index) + ':00–' + hour(index + 1) + ':00', rows: [] };
  });
  if('buckets' in data)return buckets;
  for (const row of workRows(data, period)) {
    const key = format.format(new Date(row.startedAt));
    const index = week ? weekdays.indexOf(key) : Math.floor(Number(key) / 3);
    buckets[index]?.rows.push(row);
  }
  return buckets;
}

export function workMetricCount(rows: WorkActivity[], metric: WorkMetric) {
  if (metric === 'turns') return rows.length;
  if (metric === 'tasks') return workTasks(rows).length;
  return workTargets(rows, metric).length;
}

export function workBucketLabel(data:WorkStats|WorkSummary,period:WorkPeriod,bucket:WorkBucket,index:number) {
  if(period==='today')return bucket.range;
  // These are civil dates, independent of the browser's UTC offset.
  const date=new Date(data.week.startDate+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+index);
  return (date.getUTCMonth()+1)+'/'+date.getUTCDate()+' '+bucket.label;
}

export function workBucketRows(bucket:WorkBucket,target?:string) {
  return target ? bucket.rows.filter(row=>row.primaryTargets.some(t=>t.key===target)) : bucket.rows;
}

// Keep the time axis tied to the same civil clock as the counts, including
// old snapshots shown while a refresh is unavailable.
export function currentWorkBucket(data: Pick<WorkStats,'generatedAt'|'timeZone'>, period: WorkPeriod) {
  const date = new Date(data.generatedAt);
  if (period === 'week') {
    const day = new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:data.timeZone}).format(date);
    return ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(day);
  }
  const hour = new Intl.DateTimeFormat('en-US',{hour:'2-digit',hourCycle:'h23',timeZone:data.timeZone}).format(date);
  return Math.floor(Number(hour)/3);
}
