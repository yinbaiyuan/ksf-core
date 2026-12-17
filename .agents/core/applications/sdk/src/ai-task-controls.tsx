import type { AITask } from './ai-tasks';
import { taskState } from './ai-task-ui';
import { TaskButton, type TaskAction } from './ai-task-action';
export interface AITaskControlsProps {
  task: AITask;
  onStop?: TaskAction;
  onRetry?: TaskAction;
  onCheck: TaskAction;
}
export function AITaskControls({ task, onStop, onRetry, onCheck }: AITaskControlsProps) {
  const { active, unknown, pending } = taskState(task);
  if (unknown || pending) return <TaskButton key={task.aiTaskId} label="核对原任务" action={onCheck} />;
  if (active && onStop) return <TaskButton key={task.aiTaskId} label="停止" action={onStop} />;
  if ((task.status === 'failed' || task.status === 'cancelled') && onRetry)
    return <TaskButton key={task.aiTaskId} label="重新生成" action={onRetry} />;
  return null;
}
