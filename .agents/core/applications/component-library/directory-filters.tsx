import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { SearchField } from '@ksf/sdk/search-field';
import { Popover } from '@ksf/sdk/popover';
import { ScrollArea } from '@ksf/sdk/scroll-area';
import { Button } from '@ksf/sdk/button';
import { useWindowContext } from '@ksf/sdk/window-context';
import { LibraryFilterFields } from './library-filters';
import type { LibraryController } from './library-controller';

export function DirectoryFilters({ controller: c }: { controller: LibraryController }) {
  const [open, setOpen] = useState(false),
    context = useWindowContext();
  const fields = useRef<HTMLDivElement>(null);
  const count =
    Number(c.filters.availability !== 'all') +
    Number(Boolean(c.filters.library)) +
    Number(Boolean(c.filters.kind));
  const resetConditions = () => {
    c.resetFacetFilters();
    const area = fields.current;
    if (area) {
      area.scrollTop = 0;
      area.querySelector<HTMLSelectElement>('select')?.focus({ preventScroll: true });
    }
  };
  useEffect(() => setOpen(false), [c.narrow, c.directoryOpen]);
  useEffect(() => {
    if (!context.active || !context.enabled) setOpen(false);
  }, [context.active, context.enabled]);
  return (
    <div className="library-directory-filters library-search" role="group" aria-label="目录筛选">
      <SearchField
        searchPosition="start"
        aria-label="查找组件"
        searchLabel="查找组件"
        title="支持名称、用途、编号和上游别名"
        placeholder="搜索组件…"
        clearable
        value={c.filters.query}
        onValueChange={(v) => c.updateFilter('query', v)}
        onSearch={(v) => {
          if (v.trim() || c.filtering) c.overview();
        }}
      />
      <div className="library-directory-tools">
        <div className="library-directory-tool-actions">
          <Popover
            trigger="click"
            placement="bottom-end"
            arrow={false}
            label="筛选组件"
            heading="筛选组件"
            open={open}
            onOpenChange={setOpen}
            content={
              <div
                className="library-directory-filter-content"
                style={{ maxHeight: Math.max(0, c.height - 96) }}
              >
                <ScrollArea
                  ref={fields}
                  label="筛选条件"
                  tabIndex={-1}
                  className="library-directory-filter-fields library-scroll-area"
                >
                  <LibraryFilterFields controller={c} />
                </ScrollArea>
                <div className="library-directory-filter-footer">
                  <Button size="small" variant="text" disabled={!count} onClick={resetConditions}>
                    重置条件
                  </Button>
                  <Button size="small" tone="primary" variant="solid" onClick={() => setOpen(false)}>
                    完成
                  </Button>
                </div>
              </div>
            }
          >
            <Button
              size="small"
              className="directory-facet"
              variant="outlined"
              title="筛选组件"
              tone={count ? 'primary' : undefined}
              aria-label={count ? `筛选组件，已启用 ${count} 项` : '筛选组件'}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              {count ? ` ${count}` : ''}
            </Button>
          </Popover>
        </div>
      </div>
    </div>
  );
}
