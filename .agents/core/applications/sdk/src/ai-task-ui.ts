import { aiEffortLabels, type AITask, type AIStatus } from './ai-tasks.ts';
const titles: Record<AIStatus, string> = {
  queued: '排队中',
  running: '生成中',
  retry_wait: '等待自动重试',
  reconciling: '执行待核对',
  succeeded: '已生成',
  failed: '生成失败',
  cancelled: '已取消',
};
export function taskState(task?: AITask | null) {
  const status = task?.status;
  const last = task?.execution?.attempts.at(-1);
  const terminalFailure = status === 'cancelled' || status === 'failed';
  const pending =
    task?.stopState === 'pending' ||
    (terminalFailure && last?.stopConfirmed === false && task?.stopState !== 'unknown');
  const unknown =
    status === 'reconciling' ||
    task?.stopState === 'unknown' ||
    !!task?.error?.outcomeUnknown ||
    (terminalFailure && last?.executionOutcome === 'unknown');
  const active = status === 'queued' || status === 'running' || status === 'retry_wait';
  return {
    active,
    pending,
    unknown,
    blocked: pending || unknown || active,
    label:
      unknown && task?.stopState !== 'pending'
        ? '执行待核对'
        : pending
          ? '停止待确认'
          : status
            ? task?.outputFormat === 'image' && status === 'running'
              ? last?.imageStage === 'validating'
                ? '图片保存中'
                : '图片生成中'
              : titles[status]
            : '尚未执行',
  };
}

export function effortLabel(level: unknown) {
  const levels: Record<string, string> = aiEffortLabels;
  return typeof level === 'string' && Object.hasOwn(levels, level) ? '推理强度 ' + levels[level] : '默认强度';
}

export function modelLabel(model: string | null, profileId: string) {
  return model ?? '默认模型（方案 ' + profileId + '）';
}

export function executionLabel(execution: AITask['execution']) {
  const last = execution.attempts.at(-1);
  const actual = last?.actualModel;
  const model =
    typeof actual === 'string' && /^[a-zA-Z0-9._:/@+-]{1,128}$/.test(actual)
      ? actual
      : modelLabel(execution.model, execution.profileId);
  const reported = last?.actualReasoningEffort;
  const level =
    typeof reported === 'string' && Object.hasOwn(aiEffortLabels, reported)
      ? reported
      : execution.reasoningEffort;
  const effort = effortLabel(level);
  return [model, effort, execution.attempts.length ? '尝试 ' + execution.attempts.length + ' 次' : null]
    .filter(Boolean)
    .join(' · ');
}
