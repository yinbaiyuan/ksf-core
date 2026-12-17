import type { ReactNode } from 'react';
import type { ContextSnapshot } from './ai-context';
import { Button } from './button';
import './ai-task-ui.css';
type Material = Pick<
  ContextSnapshot['blocks'][number],
  'source' | 'version' | 'range' | 'role' | 'bytes' | 'index'
>;
export interface AIMaterialListProps {
  items: readonly Material[];
  issues?: Readonly<Record<number, string>>;
  renderPreview?: (item: Material, position: number) => ReactNode;
  onLocate?: (item: Material) => void;
}
export function AIMaterialList({ items, issues, onLocate, renderPreview }: AIMaterialListProps) {
  return (
    <div className="ksf-ai-block" role="list" aria-label="输入材料">
      {!items.length && <span className="ksf-ai-sub">未附加材料</span>}
      {items.map((m, position) => (
        <div role="listitem" key={m.index} className="ksf-ai-line ksf-ai-row">
          <div className="ksf-ai-file">
            <strong>{m.source}</strong> · {m.version}
            <div className="ksf-ai-sub">
              {m.role} · {!m.range || m.range === 'all' ? '全文' : m.range} · {m.bytes} 字节
            </div>
            {issues?.[m.index] && <div className="ksf-ai-alert">{issues[m.index]}</div>}
          </div>
          {onLocate && (
            <Button
              type="button"
              size="small"
              aria-label={['定位', m.source, m.version, m.range].join(' ')}
              onClick={() => onLocate(m)}
            >
              定位
            </Button>
          )}
          {renderPreview?.(m, position)}
        </div>
      ))}
    </div>
  );
}
