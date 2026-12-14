import { Ellipsis } from 'lucide-react';
import { DropdownMenu } from '@ksf/sdk/dropdown-menu';
import { StackedTool } from '@ksf/sdk/window-toolbar';

const tools = [
  ['catalog', '组件浏览', '01'],
  ['rules', '设计规范', '04'],
  ['sizes', '尺寸实测', '08'],
  ['source', 'AI 指南', 'G'],
] as const;
export type LibraryPage = (typeof tools)[number][0];

export function ManualTools({
  page,
  onPage,
  width,
}: {
  page: LibraryPage;
  onPage: (page: LibraryPage) => void;
  width: number;
}) {
  const count = width >= 370 ? 4 : width >= 305 ? 3 : width >= 238 ? 2 : width >= 166 ? 1 : 0;
  // Keep the active view visible after the window shrinks or a menu item is chosen.
  const active = tools.findIndex(([id]) => id === page);
  const visible = tools.filter(
    (_, i) => i < Math.max(0, count - 1) || (count > 0 && i === Math.max(count - 1, active)),
  );
  const extra = tools.filter((tool) => !visible.includes(tool));
  return (
    <div className="library-objects">
      {visible.map(([id, title, art]) => (
        <StackedTool
          key={id}
          label={title}
          artwork={<i className="library-art" data-art={art} />}
          aria-pressed={page === id}
          onClick={() => onPage(id)}
        />
      ))}
      {extra.length > 0 && (
        <DropdownMenu
          label="更多工具"
          triggerMode="click"
          placement="bottom-end"
          trigger={<Ellipsis size={16} />}
          triggerProps={{ className: 'library-more' }}
          items={extra.map(([id, label]) => ({ id, label, checked: page === id, onAction: () => onPage(id) }))}
        />
      )}
    </div>
  );
}
