import { effortLabel, modelLabel } from './ai-task-ui';
import type { ContextSnapshot } from './ai-context';
import { AIMaterialList, type AIMaterialListProps } from './ai-material-list';
import './ai-task-ui.css';
export interface AIContextPreviewProps extends Omit<AIMaterialListProps, 'items' | 'renderPreview'> {
  snapshot: Readonly<
    Omit<ContextSnapshot, 'blocks'> & {
      blocks: readonly (AIMaterialListProps['items'][number] & { text: string })[];
      prompt?: string;
    }
  >;
}
export function AIContextPreview({ snapshot: s, ...props }: AIContextPreviewProps) {
  return (
    <div className="ksf-ai-block">
      <div className="ksf-ai-line">
        <strong>上下文预览{s.outputFormat === 'image' && ' · 单张图片'}</strong>
        <span className="ksf-ai-sub">
          {modelLabel(s.model, s.profileId)} · {effortLabel(s.reasoningEffort)}
        </span>
      </div>
      {s.imageReference && (
        <span className="ksf-ai-sub">
          参考图 {s.imageReference.value.width} × {s.imageReference.value.height} · {s.imageReference.id}
        </span>
      )}
      <div key={s.snapshotId + '-instruction'} className="ksf-ai-body" aria-label="本轮指令" tabIndex={0}>
        {s.instruction}
      </div>
      <div
        className={s.remainingBytes < 0 || s.promptChars > s.maxPromptChars ? 'ksf-ai-alert' : 'ksf-ai-sub'}
      >
        输入 {s.inputBytes} 字节 ·{' '}
        {s.remainingBytes < 0 ? '超出 ' + -s.remainingBytes : '剩余 ' + s.remainingBytes} 字节 · 提示{' '}
        {s.promptChars} / {s.maxPromptChars} 字符
      </div>
      <AIMaterialList
        key={s.snapshotId}
        items={s.blocks}
        {...props}
        renderPreview={(_, position) => {
          const b = s.blocks[position];
          return (
            <details key={JSON.stringify([b.source, b.version, b.range])}>
              <summary aria-label={'查看选段 · ' + b.source}>查看选段</summary>
              <div className="ksf-ai-body" tabIndex={0}>
                {b.text}
              </div>
            </details>
          );
        }}
      />
      {s.prompt !== undefined && (
        <details key={s.snapshotId}>
          <summary>查看完整提示</summary>
          <div className="ksf-ai-body" tabIndex={0}>
            {s.prompt}
          </div>
        </details>
      )}
    </div>
  );
}
