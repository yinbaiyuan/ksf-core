import type { AIReasoningEffort } from '../ai-tasks';
export const original = '夜里起身时，智能感应灯带会在床边自动亮起，照亮从卧室到走廊的路。';
export const directions = ['精简开头', '补充光线细节', '增加使用场景', '调整开头语气'];
export function revise(text: string, choice: string) {
  if (choice === directions[3]) {
    const opening = text.startsWith('轻轻下床') ? '脚一落地，灯就亮了。' : '轻轻下床，脚边便有了光。';
    const at = text.indexOf('。');
    return opening + (at < 0 ? '' : text.slice(at + 1));
  }
  if (choice === directions[0]) {
    const end = text.indexOf('。');
    return '脚一落地，灯就亮了。' + (end < 0 ? '' : text.slice(end + 1));
  }
  const line =
    choice === directions[1] ? '一线暖光贴着地板铺开，不晃眼。' : '夜里去看孩子，也不用摸黑找开关。';
  return text.includes(line) ? text : text + line;
}
export interface Job {
  id: string;
  start: number;
  answer: string;
  model: string;
  effort: AIReasoningEffort;
  cancelled?: boolean;
  adopted?: boolean;
  direction?: string;
  baseVersion?: number;
  baseText?: string;
  inheritModel?: boolean;
  inheritEffort?: boolean;
}
export interface DemoState {
  job?: Job;
  versions: string[];
  warning?: string;
}
// Only this local example has deterministic revisions. Old records without
// base metadata can be verified by replaying their original edit.
function matchesDraft(job: Job, versions: string[]) {
  const version = versions.length - (job.adopted ? 1 : 0);
  const base = versions[version - 1];
  if (!base || !job.direction || !directions.includes(job.direction)) return false;
  if (job.baseVersion !== undefined || job.baseText !== undefined) {
    if (job.baseVersion !== version || job.baseText !== base) return false;
  }
  return (
    (!job.adopted || versions.at(-1) === job.answer) &&
    job.answer !== base &&
    revise(base, job.direction) === job.answer
  );
}

export function decodeDemo(raw: string, revision?: boolean): DemoState {
  try {
    const { job, versions } = JSON.parse(raw);
    if (!Array.isArray(versions) || !versions.length) throw Error();
    const invalid = versions.findIndex((v) => typeof v !== 'string' || !v.trim());
    if (invalid === 0) throw Error();
    if (invalid > 0)
      return {
        versions: versions.slice(0, invalid),
        warning: '示例版本记录损坏，已保留此前的有效版本。',
      };
    if (
      job !== undefined &&
      (!job ||
        typeof job.id !== 'string' ||
        !job.id ||
        typeof job.answer !== 'string' ||
        !job.answer.trim() ||
        !Number.isSafeInteger(job.start) ||
        job.start < 0 ||
        job.start > Date.now() + 60000 ||
        !['quick', 'editor'].includes(job.model) ||
        !['low', 'medium', 'high'].includes(job.effort) ||
        (job.model === 'quick' && job.effort !== 'low') ||
        (job.inheritModel && job.model !== 'editor') ||
        (job.inheritEffort && job.effort !== (job.model === 'quick' ? 'low' : 'medium')) ||
        (job.cancelled && job.adopted) ||
        ((revision ||
          job.direction !== undefined ||
          job.baseVersion !== undefined ||
          job.baseText !== undefined) &&
          (revision === false || !matchesDraft(job, versions))) ||
        [job.cancelled, job.adopted, job.inheritModel, job.inheritEffort].some(
          (v) => v !== undefined && typeof v !== 'boolean',
        ))
    )
      return { versions, warning: '示例任务与配置或版本不一致，已保留版本记录，请重新生成。' };
    return { job, versions };
  } catch {
    return { versions: [original], warning: '示例记录损坏，已显示初始内容。' };
  }
}
export function adoptDemo(state: DemoState, revision: boolean): DemoState {
  const { job, versions } = state;
  if (!job || job.cancelled || job.adopted || !job.answer?.trim()) return state;
  if (revision && !matchesDraft(job, versions)) return state;
  return { job: { ...job, adopted: true }, versions: revision ? [...versions, job.answer] : versions };
}

const legacyWarning = '旧示例的任务记录损坏，已保留稿件版本。';
export function restoreLegacyDemo(
  taskText: string | null,
  versionsText: string | null,
  revision = versionsText !== null,
): DemoState {
  let versions = [original];
  try {
    if (versionsText !== null) versions = JSON.parse(versionsText);
  } catch {
    return decodeDemo('');
  }
  let job;
  try {
    job = taskText === null ? undefined : (JSON.parse(taskText) ?? undefined);
  } catch {
    const saved = decodeDemo(JSON.stringify({ versions }));
    return { ...saved, warning: saved.warning ?? legacyWarning };
  }

  // The old example wrote the new version and the adoption flag separately.
  if (
    job &&
    typeof job === 'object' &&
    Array.isArray(versions) &&
    !job.cancelled &&
    versions.length > 1 &&
    versions.at(-1) === job.answer
  ) {
    job.adopted = true;
  }
  return decodeDemo(JSON.stringify({ versions, job }), revision);
}
