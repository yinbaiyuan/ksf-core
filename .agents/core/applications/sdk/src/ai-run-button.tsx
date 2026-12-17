import type { AITask } from './ai-tasks';
import { taskState } from './ai-task-ui';
import { TaskButton, type TaskAction } from './ai-task-action';
export interface AIRunButtonProps {
  task?: AITask | null;
  disabled?: boolean;
  label?: string;
  onRun: TaskAction;
}
export function AIRunButton({ task, onRun, disabled, label = '生成' }: AIRunButtonProps) {
  return (
    <TaskButton
      key={task?.aiTaskId}
      primary
      action={onRun}
      label={label}
      disabled={disabled || taskState(task).blocked}
    />
  );
}
