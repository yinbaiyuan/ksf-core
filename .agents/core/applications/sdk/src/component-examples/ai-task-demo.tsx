// Local fixture only. No application service or account access.
import './ai-task-demo.css';
import { useEffect, useMemo, useSyncExternalStore, useState } from 'react';
import type { AITask, AIStatus, AIReasoningEffort, ContextSnapshot } from '../ai-tasks';
import { createAIClient } from '../ai-tasks';
import { observeAITask, type AITaskView } from '../ai-observe';
import { taskState } from '../ai-task-ui';
export const models = [
  { id: 'editor', label: '编辑模型', efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' },
  { id: 'quick', label: '速写模型', efforts: ['low'], defaultEffort: 'low' },
];
import {
  original,
  restoreLegacyDemo,
  decodeDemo,
  adoptDemo,
  type Job,
  type DemoState,
} from './ai-demo-state';
export { original, directions, revise } from './ai-demo-state';
export const bytes = (s: string) => new TextEncoder().encode(s).length;
export function snapshot(
  text = original,
  version = 1,
  instruction = '把 A 稿压缩到一句话，保留起夜场景。',
): ContextSnapshot {
  const inputBytes = bytes(text) + bytes(instruction);
  return {
    snapshotId: 'draft-' + version,
    profileId: 'demo',
    model: 'editor',
    reasoningEffort: 'medium',
    historyCount: 0,
    instruction,
    inputBytes,
    remainingBytes: 4096 - inputBytes,
    promptChars: [...(text + instruction)].length,
    maxPromptChars: 4096,
    blocks: [
      {
        index: 0,
        kind: 'text',
        source: 'A 稿.md',
        version: 'v' + version,
        role: '底稿',
        range: '第 1 段',
        bytes: bytes(text),
        text,
        sha256: 'local',
      },
    ],
  };
}
export function demoTask(
  status: AIStatus = 'succeeded',
  text = '夜里起身，脚边亮起一条回房的路。',
  id = 'demo',
): AITask<string> {
  const now = new Date().toISOString();
  return {
    aiTaskId: id,
    application: { appId: 'component-library' },
    status,
    revision: 1,
    context: {},
    warnings: [],
    timestamps: { receivedAt: now, updatedAt: now },
    usage: null,
    error:
      status === 'failed'
        ? { code: 'AI_OUTPUT_INVALID', message: '输出格式有误，未保存结果。', outcomeUnknown: false }
        : null,
    execution: {
      executorId: 'local',
      profileId: 'demo',
      model: 'editor',
      reasoningEffort: 'medium',
      connectionRevision: 1,
      profileRevision: 1,
      attempts:
        status === 'queued'
          ? []
          : [
              {
                attemptId: id + '-1',
                startedAt: now,
                stopConfirmed: !['running', 'reconciling'].includes(status),
                executionOutcome:
                  status === 'succeeded'
                    ? 'completed'
                    : status === 'running'
                      ? 'running'
                      : status === 'reconciling'
                        ? 'unknown'
                        : 'failed',
              },
            ],
    },
    output:
      status === 'succeeded'
        ? { format: 'text', value: text, artifacts: [{ resultId: id, sha256: 'demo' }] }
        : null,
  };
}
function state(job: Job) {
  const age = Date.now() - job.start;
  const task = demoTask(
    job.cancelled ? 'cancelled' : age < 450 ? 'queued' : age < 2600 ? 'running' : 'succeeded',
    job.answer,
    job.id,
  );
  task.execution.model = job.model;
  task.execution.reasoningEffort = job.effort;
  task.timestamps.receivedAt = new Date(job.start).toISOString();
  if (task.status === 'succeeded')
    task.delivery = {
      aiTaskId: job.id,
      deliveryId: job.id,
      status: 'delivered',
      confirmedAt: new Date(job.start + 2600).toISOString(),
    };
  return task;
}
// Local event bridge for the catalogue. The observer itself is the SDK observer.
function reader(job: Job) {
  return createAIClient({
    services: {
      async call<T>(_service: string, method: string, args: unknown[] = []) {
        if (method !== 'events' || args[0] !== job.id) throw Error('只能读取当前示例任务');
        const task = state(job),
          after = Number(args[1]);
        const chunks = Array.from(job.answer);
        const count =
          task.status === 'running' ? Math.floor((chunks.length * (Date.now() - job.start - 450)) / 2150) : 0;
        const end = Math.max(after, Math.min(count, chunks.length));
        const events = chunks.slice(after, end).map((text, i) => ({
          text,
          type: 'text-delta',
          attemptId: job.id + '-1',
          seq: after + i + 1,
          status: task.status,
          at: task.timestamps.receivedAt,
        }));
        task.revision = end + 1;
        return { events, afterSeq: end, hasMore: false, snapshot: task } as T;
      },
    },
  });
}
function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh);
  window.addEventListener('ksf-ai-demo', refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener('ksf-ai-demo', refresh);
  };
}
const initial = JSON.stringify({ versions: [original] });
function readDemo(name: string) {
  try {
    const saved = localStorage.getItem('ksf.ai.examples.v2.' + name);
    if (saved !== null) return 'current:' + saved;
    const old = 'ksf.ai.examples.v1.';
    return JSON.stringify([
      localStorage.getItem(old + name),
      name === 'revision' ? localStorage.getItem(old + 'versions') : null,
    ]);
  } catch {
    return null;
  }
}
export function useLocalJob(name: 'revision' | 'one') {
  const raw = useSyncExternalStore(
    subscribe,
    () => readDemo(name),
    () => 'current:' + initial,
  );
  const [temporary, setTemporary] = useState(() => decodeDemo(initial));
  const data = useMemo(() => {
    if (raw === null) return temporary;
    if (raw.startsWith('current:')) return decodeDemo(raw.slice(8), name === 'revision');
    const [taskText, versionsText] = JSON.parse(raw);
    return restoreLegacyDemo(taskText, versionsText, name === 'revision');
  }, [raw, temporary, name]);
  const { job, versions } = data;
  const [view, setView] = useState<AITaskView>();
  const [error, setError] = useState('');
  function save(next: DemoState) {
    try {
      if (raw !== readDemo(name)) {
        window.dispatchEvent(new Event('ksf-ai-demo'));
        setError('另一页面已更新，请核对后操作。');
        return;
      }
      if (raw === null) setTemporary(next);
      else localStorage.setItem('ksf.ai.examples.v2.' + name, JSON.stringify(next));
    } catch {
      setError('无法写入本地示例，原记录未变。');
      return;
    }
    setError('');
    setView(undefined);
    window.dispatchEvent(new Event('ksf-ai-demo'));
  }
  useEffect(() => {
    if (!job) return;
    const controller = new AbortController();
    void observeAITask(reader(job), job.id, setView, controller.signal).catch(() => {
      if (!controller.signal.aborted) setError('读取示例失败，请刷新后核对原任务。');
    });
    return () => controller.abort();
  }, [job]);
  const task = job ? (!job.cancelled && view?.task.aiTaskId === job.id ? view.task : state(job)) : null;
  function run(
    answer: string,
    model = 'editor',
    effort: AIReasoningEffort = 'medium',
    options: Pick<Job, 'direction' | 'inheritModel' | 'inheritEffort'> = {},
  ) {
    if (taskState(task).blocked || !answer.trim()) return;
    save({
      versions,
      job: {
        id: crypto.randomUUID(),
        answer,
        start: Date.now(),
        model,
        effort,
        ...options,
        ...(name === 'revision' ? { baseVersion: versions.length, baseText: versions.at(-1) } : {}),
      },
    });
  }
  return {
    task,
    job,
    versions,
    run,
    preview: view?.preview,
    busy: taskState(task).blocked,
    warning:
      error ||
      data.warning ||
      (raw === null ? '浏览器未开放本地存储，示例仅在本次打开期间保留。' : undefined),
    stop: () => {
      if (!job) return;
      const current = state(job);
      if (current.status === 'succeeded') setView({ task: current });
      else save({ versions, job: { ...job, cancelled: true } });
    },
    retry: () => {
      if (job?.cancelled)
        run(job.answer, job.model, job.effort, {
          direction: job.direction,
          inheritModel: job.inheritModel,
          inheritEffort: job.inheritEffort,
        });
    },
    check: () => job && setView({ task: state(job) }),
    adopt: () => {
      if (task?.status === 'succeeded') save(adoptDemo(data, name === 'revision'));
    },
    clear: () => save({ versions: [original] }),
  };
}
