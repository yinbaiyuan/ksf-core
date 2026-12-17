import { useId, useRef, useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { AIContextPreview } from '@ksf/sdk/ai-context-preview';
import { AIRunButton } from '@ksf/sdk/ai-run-button';
import { AITaskStatus } from '@ksf/sdk/ai-task-status';
import { AITaskControls } from '@ksf/sdk/ai-task-controls';
import { AIStreamOutput } from '@ksf/sdk/ai-stream-output';
import { AIResultPreview } from '@ksf/sdk/ai-result-preview';
import { snapshot, useLocalJob, directions, revise } from '@ksf/sdk/component-examples/ai-task-demo';

export default function Example() {
  const group = useId();
  const [resetFor, setResetFor] = useState<string>();
  const resetButton = useRef<HTMLButtonElement>(null);
  const cancelReset = () => {
    setResetFor(undefined);
    requestAnimationFrame(() => resetButton.current?.focus());
  };
  const job = useLocalJob('revision'),
    { task } = job;
  const { versions } = job;
  const base = versions.at(-1)!;
  const [selection, choose] = useState<{ id?: string; version: number; choice: string }>();
  const choice =
    job.busy && job.job?.direction
      ? job.job.direction
      : selection?.version === versions.length && selection.id === task?.aiTaskId
        ? selection.choice
        : (!job.job?.adopted && job.job?.direction) ||
          directions.find((d) => revise(base, d) !== base) ||
          directions[0];
  const run = () => job.run(revise(base, choice), 'editor', 'medium', { direction: choice });
  const candidate = !!task?.output && !job.job?.adopted;
  const resetting = !!resetFor && resetFor === task?.aiTaskId && !job.busy;
  const reset = () => {
    job.clear();
    choose(undefined);
    setResetFor(undefined);
  };
  const changed = choice !== job.job?.direction;
  const canRetry = task?.status === 'cancelled' && !changed;
  return (
    <div className="ksf-ai-block ksf-ai-demo">
      <header>
        <strong>A 稿 · 第 {versions.length} 版</strong>
        <Button
          ref={resetButton}
          size="small"
          type="button"
          variant="outlined"
          disabled={job.busy || resetting || (!task && versions.length === 1)}
          onClick={() => {
            if (task && (versions.length > 1 || candidate)) setResetFor(task.aiTaskId);
            else reset();
          }}
        >
          重置示例
        </Button>
      </header>
      {resetting && (
        <div
          className="ksf-ai-reset"
          role="group"
          aria-label="确认重置示例"
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancelReset();
          }}
        >
          <span>将清除本地候选稿和修改记录，回到第 1 版。</span>
          <Button type="button" size="small" autoFocus onClick={cancelReset}>
            取消
          </Button>
          <Button type="button" size="small" onClick={reset}>
            确认重置
          </Button>
        </div>
      )}
      {job.warning && <div role="alert">{job.warning}</div>}
      <div className="ksf-ai-compare">
        <div className="ksf-ai-draft">
          <strong>当前底稿</strong>
          <div>{base}</div>
        </div>
        {(candidate || job.busy) && task && (
          <div className="ksf-ai-candidate">
            <strong>
              {job.busy ? '正在修改' : '候选稿'} · {job.job?.direction}
            </strong>
            {job.busy ? (
              <AIStreamOutput task={task} preview={job.preview} />
            ) : (
              <AIResultPreview task={task} onAdopt={resetting ? undefined : job.adopt} />
            )}
          </div>
        )}
      </div>
      <fieldset className="ksf-ai-directions" disabled={job.busy || resetting}>
        <legend>{candidate ? '换个方向再试' : '修改方向'}</legend>
        <div>
          {directions.map((direction) => {
            const applied = revise(base, direction) === base;
            return (
              <label key={direction}>
                <input
                  type="radio"
                  name={group}
                  value={direction}
                  disabled={applied}
                  checked={choice === direction}
                  onChange={() => choose({ id: task?.aiTaskId, version: versions.length, choice: direction })}
                />
                <span>
                  {direction}
                  {applied && <small>已包含</small>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="ksf-ai-progress">
        {job.job?.adopted ? (
          <strong role="status">已采用为第 {versions.length} 版</strong>
        ) : task ? (
          <AITaskStatus task={task} />
        ) : (
          <span className="ksf-ai-sub">先生成候选稿，采用后才会更新底稿</span>
        )}
        {resetting ? null : task && (job.busy || canRetry) ? (
          <AITaskControls
            task={task}
            onStop={job.stop}
            onCheck={job.check}
            onRetry={() => {
              choose(undefined);
              job.retry();
            }}
          />
        ) : candidate ? (
          changed ? (
            <Button type="button" variant="outlined" onClick={run}>
              替换候选稿
            </Button>
          ) : (
            <span className="ksf-ai-sub">采用后保存为第 {versions.length + 1} 版</span>
          )
        ) : (
          <AIRunButton task={task} label="修改 A 稿" disabled={revise(base, choice) === base} onRun={run} />
        )}
      </div>
      <details className="ksf-ai-fold">
        <summary>
          预览{(candidate && changed) || job.job?.adopted ? '下轮' : '本轮'}输入 · 第 {versions.length} 版
        </summary>
        <AIContextPreview snapshot={snapshot(base, versions.length, choice)} />
      </details>
      {versions.length > 1 && (
        <details className="ksf-ai-fold">
          <summary>本地版本记录 · {versions.length}</summary>
          <ol reversed>
            {versions
              .slice()
              .reverse()
              .map((text, i) => (
                <li key={versions.length - i}>
                  <span>
                    第 {versions.length - i} 版{i === 0 && ' · 当前'}
                  </span>
                  {text}
                </li>
              ))}
          </ol>
        </details>
      )}
    </div>
  );
}
