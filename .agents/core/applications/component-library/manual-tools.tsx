import { MotionIcon } from '@ksf/sdk/motion-icon';
import { DropdownMenu } from '@ksf/sdk/dropdown-menu';
import { StackedTool } from '@ksf/sdk/window-toolbar';

const tools = [
  ['catalog', '组件浏览', 'blocks'],
  ['icons', '动态图标库', 'orbit'],
  ['rules', '设计规范', 'design'],
  ['sizes', '尺寸实测', 'measure'],
  ['source', 'AI 指南', 'guide'],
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
  const count =
    width >= 455 ? 5 : width >= 410 ? 4 : width >= 305 ? 3 : width >= 238 ? 2 : width >= 166 ? 1 : 0;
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
          artwork={<MotionIcon name={art} />}
          aria-pressed={page === id}
          onClick={() => onPage(id)}
        />
      ))}
      {extra.length > 0 && (
        <DropdownMenu
          label="更多工具"
          triggerMode="click"
          placement="bottom-end"
          trigger={<MotionIcon name="more" size={16} />}
          triggerProps={{ className: 'library-more' }}
          items={extra.map(([id, label, art]) => ({
            id,
            label,
            icon: <MotionIcon name={art} size={18} />,
            checked: page === id,
            onAction: () => onPage(id),
          }))}
        />
      )}
    </div>
  );
}
