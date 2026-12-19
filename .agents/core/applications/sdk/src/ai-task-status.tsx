import type { AITask } from './ai-tasks';
import { taskState, executionLabel } from './ai-task-ui';
import './ai-task-ui.css';
export interface AITaskStatusProps {
  task?: AITask | null;
}
export function AITaskStatus({ task }: AITaskStatusProps) {
  const { unknown, label } = taskState(task);
  const execution = task?.execution;
  return (
    <div role="status" className="ksf-ai-block">
      <div className="ksf-ai-line">
        <span className="ksf-ai-badge" data-state={unknown ? 'unknown' : task?.status}>
          {label}
        </span>
        {execution && (
          <span className="ksf-ai-sub">
            {executionLabel(execution)}
          </span>
        )}
      </div>
      {task?.error && <div className="ksf-ai-alert">{task.error.message}</div>}
    </div>
  );
}
