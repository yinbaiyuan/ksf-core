import { Mark, Flywheel, CategorySymbol } from './library-art';
import { gallerySections } from './gallery-sections';
import { useEffect, useMemo, useRef } from 'react';
import { NavigationList, type NavigationItem } from '@ksf/sdk/navigation-list';
import { ScrollArea } from '@ksf/sdk/scroll-area';
import { Badge } from '@ksf/sdk/badge';
import { Text, Heading } from '@ksf/sdk/typography';
import type { LibraryController } from './library-controller';
import { DirectoryFilters } from './directory-filters';
export function CatalogNavigation({
  controller: c,
  onBrowse,
  browsing = true,
  showHeading = true,
}: {
  controller: LibraryController;
  onBrowse?:()=>void;
  browsing?: boolean;
  showHeading?: boolean;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const selected = browsing ? c.route.item?.id ?? c.route.group?.id ?? 'overview' : '';
  useEffect(() => {
    const host = scroll.current;
    if (!host) return;
    // Keep the selected branch in view, without moving the application or its content area.
    const reveal = () => {
      const node = host.querySelector<HTMLElement>('button[aria-current=page]');
      if (!node || node.closest('[aria-hidden=true]')) return;
      const box = host.getBoundingClientRect(),
        target = node.getBoundingClientRect();
      if (c.route.group?.id === selected && c.expandedIds.includes(selected)) {
        // Make room for the selected group's controls even after a deep jump.
        host.scrollTop += target.top - box.top - 8;
      } else if (target.bottom > box.bottom - 8) host.scrollTop += target.bottom - box.bottom + 8;
      else if (target.top < box.top + 8) host.scrollTop += target.top - box.top - 8;
    };
    reveal();
    const opened = (event: TransitionEvent) => {
      if ((event.target as HTMLElement).matches('.ksf-nav-branch')) reveal();
    };
    host.addEventListener('transitionend', opened);
    return () => host.removeEventListener('transitionend', opened);
  }, [selected, c.directoryOpen, c.route.group && c.expandedIds.includes(c.route.group.id)]);
  const items = useMemo<NavigationItem[]>(
    () => [
      { id: 'overview', label: '组件总览', icon: <CategorySymbol group="overview" /> },
      ...c.groups.map((group) => ({
        id: group.id,
        icon: <CategorySymbol group={group.id} />,
        label: (
          <span className="library-nav-group" title={`${group.label} · ${group.items.length} 项`}>
            <span className="library-nav-title">{group.label}</span>
            <Text className="library-nav-count" size="caption" tone="muted">
              {group.items.length}
            </Text>
          </span>
        ),
        children: [
          ...gallerySections(
            group.id,
            group.items.filter((item) => item.available),
          ).flatMap((section) => section.rows.flat()),
          ...group.items.filter((item) => !item.available),
        ].map((item) => ({
          id: item.id,
          icon: item.available ? undefined : <Badge status="default" label="待实现" />,
          label: (
            <span className="library-nav-item" title={`${item.id} ${item.label} ${item.name}`}>
              <span>{item.label}</span>
              <Text size="caption" tone="muted" ellipsis>
                {item.name}
              </Text>
            </span>
          ),
        })),
      })),
    ],
    [c.groups],
  );
  return (
    <div className="library-directory" data-library-directory onInputCapture={onBrowse}>
      {showHeading && (
        <div className="library-directory-heading">
          <Heading level={5}>
            <Mark />
            <b>KSF</b>
            <span>组件库</span>
          </Heading>
        </div>
      )}
      <DirectoryFilters controller={c} />
      <ScrollArea ref={scroll} label="组件目录列表" className="library-directory-scroll library-scroll-area">
        <NavigationList
          className="library-directory-nav"
          label="组件分类"
          selectBranches
          style={{ background: 'transparent', borderInlineEnd: 0 }}
          items={items}
          selectedId={selected}
          expandedIds={c.expandedIds}
          onExpandedChange={c.setExpandedIds}
          onSelect={(id) => {
            onBrowse?.();
            if (id === 'overview') c.overview();
            else if (c.groups.some((g) => g.id === id)) {
              // On route changes the controller opens the new branch in the same render.
              if ((c.filtering || id === c.route.group?.id) && !c.expandedIds.includes(id))
                c.setExpandedIds([...c.expandedIds, id]);
              c.selectGroup(id);
            } else {
              const item = c.matching.find((i) => i.id === id);
              if (item) c.selectItem(item);
            }
          }}
        />
        {!c.groups.length && <Text tone="muted">没有匹配组件，可重置筛选。</Text>}
      </ScrollArea>
      {showHeading && (
        <div className="library-orbit" aria-hidden="true">
          <Flywheel
            phase={
              (1 +
                c.groups.findIndex(
                  (g) => g.id === selected || g.items.some((item) => item.id === selected),
                )) %
              5
            }
          />
        </div>
      )}
    </div>
  );
}
