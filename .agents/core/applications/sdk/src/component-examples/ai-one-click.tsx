import { Button } from '@ksf/sdk/button';
import { useState } from 'react';
import type { AIReasoningEffort } from '@ksf/sdk/ai-tasks';
import { AIModelSelect } from '@ksf/sdk/ai-model-select';
import { AIEffortSelect } from '@ksf/sdk/ai-effort-select';
import { AIRunButton } from '@ksf/sdk/ai-run-button';
import { AITaskStatus } from '@ksf/sdk/ai-task-status';
import { AITaskControls } from '@ksf/sdk/ai-task-controls';
import { AIStreamOutput } from '@ksf/sdk/ai-stream-output';
import { AIResultPreview } from '@ksf/sdk/ai-result-preview';
import { models, useLocalJob } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  const job = useLocalJob('one'),
    { task } = job;
  const previousModel = job.job?.inheritModel ? undefined : job.job?.model;
  const previousEffort = job.job?.inheritEffort ? undefined : job.job?.effort;
  // A local edit belongs to the task displayed when it was made.
  const [draft, setDraft] = useState<{ id?: string; model?: string; effort?: AIReasoningEffort }>();
  const id = task?.aiTaskId;
  const { model, effort } =
    draft && draft.id === id ? draft : { model: previousModel, effort: previousEffort };
  const current = models.find((m) => m.id === model) ?? models[0];
  const canRetry = task?.status === 'cancelled' && model === previousModel && effort === previousEffort;
  const run = () =>
    job.run(
      current.id === 'quick' ? '起夜，脚边有光。' : '半夜起身，床沿亮起一线柔光，陪你走到门口。',
      current.id,
      effort ?? (current.id === 'quick' ? 'low' : 'medium'),
      { inheritModel: model === undefined, inheritEffort: effort === undefined },
    );
  return (
    <div className="ksf-ai-block ksf-ai-demo">
      <header>
        <strong>为感应夜灯写一句开场白</strong>
        <span className="ksf-ai-sub">本地模拟 · 不消耗额度</span>
      </header>
      {job.warning && <div role="alert">{job.warning}</div>}
      <div className="ksf-ai-options">
        <AIModelSelect
          models={models}
          inherited="editor"
          value={model}
          disabled={job.busy}
          onChange={(m) => {
            setDraft({ id, model: m });
          }}
        />
        <AIEffortSelect
          model={current}
          value={effort}
          disabled={job.busy}
          onChange={(value) => setDraft({ id, model, effort: value })}
        />
      </div>
      <div className="ksf-ai-progress">
        {task ? <AITaskStatus task={task} /> : <span className="ksf-ai-sub">使用默认设置即可生成</span>}
        {task && (job.busy || canRetry) ? (
          <AITaskControls task={task} onStop={job.stop} onCheck={job.check} onRetry={job.retry} />
        ) : task?.output && !job.job?.adopted ? (
          <Button type="button" variant="outlined" onClick={run}>
            再生成一次
          </Button>
        ) : (
          <AIRunButton task={task} onRun={run} label={task?.output ? '再生成一次' : '一键生成'} />
        )}
      </div>
      {task && <AIStreamOutput task={task} preview={job.preview} />}
      {task?.output && <AIResultPreview task={task} adopted={job.job?.adopted} onAdopt={job.adopt} />}
      {task?.output && (model !== previousModel || effort !== previousEffort) && (
        <div className="ksf-ai-sub" role="status">
          设置已更改，再生成一次后生效。上方仍是上次的结果。
        </div>
      )}
    </div>
  );
}
