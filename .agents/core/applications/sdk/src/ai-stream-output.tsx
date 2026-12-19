import { useLayoutEffect, useRef } from 'react';
import type { AITask } from './ai-tasks';
import './ai-task-ui.css';
export interface AIStreamOutputProps {
  task: AITask;
  preview?: { aiTaskId: string; attemptId: string; text: string };
}
export function AIStreamOutput({ task, preview }: AIStreamOutputProps) {
  const body = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const running = task.status === 'running';
  const attempt = task.execution.attempts.at(-1);
  const text =
    running &&
    attempt &&
    attempt.streamMode !== 'final-only' &&
    preview?.aiTaskId === task.aiTaskId &&
    preview.attemptId === attempt.attemptId
      ? preview.text
      : '';
  useLayoutEffect(() => {
    follow.current = true;
  }, [task.aiTaskId, attempt?.attemptId, running]);
  useLayoutEffect(() => {
    if (body.current && follow.current) body.current.scrollTop = body.current.scrollHeight;
  }, [text, task.aiTaskId, attempt?.attemptId]);
  if (!running) return null;
  if (task.outputFormat === 'image')
    return (
      <div className="ksf-ai-block" role="status">
        {attempt?.imageStage === 'validating'
          ? '图片已生成，正在校验和保存…'
          : attempt?.imageStage === 'generating'
            ? '正在生成图片…'
            : '正在准备图片生成…'}
      </div>
    );
  return (
    <div className="ksf-ai-block">
      <span className="ksf-ai-sub">
        {text ? '增量预览 · 尚未保存' : attempt?.streamMode === 'final-only' ? '完成后显示全文' : '等待输出…'}
      </span>
      {text && (
        <div
          key={JSON.stringify([task.aiTaskId, attempt?.attemptId])}
          className="ksf-ai-body"
          tabIndex={0}
          ref={body}
          onScroll={({ currentTarget: el }) => {
            follow.current = el.scrollHeight - el.clientHeight - el.scrollTop <= 16;
          }}
          aria-label="增量预览"
        >
          {text}
        </div>
      )}
    </div>
  );
}
