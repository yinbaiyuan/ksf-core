import {
  Activity,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  List,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@ksf/sdk/button';
import { SearchField } from '@ksf/sdk/search-field';
import { Dialog } from '@ksf/sdk/dialog';
import type { ColorTheme } from '@ksf/sdk/theme';
import type { ComponentContract } from './component-contracts';
import { ComponentLivePreview } from './component-live-preview';
import { exampleIndex, type DetailTab } from './library-model';

type Example = ComponentContract['examples'][number];
const number = (n: number) => String(n).padStart(2, '0');

export function ExampleBrowser({
  contract,
  example,
  theme,
  onExample,
  onShowUsage,
  tab,
  expanded,
  onExpand,
  children,
}: {
  contract: ComponentContract;
  example: Example;
  theme?: ColorTheme;
  onExample: (id: string) => void;
  onShowUsage: (id: string) => void;
  tab: DetailTab;
  expanded: boolean;
  onExpand: (expand: boolean) => void;
  children: ReactNode;
}) {
  const preview = tab === 'preview';
  const work = useRef<HTMLDivElement>(null);

  const index = useRef<HTMLElement>(null);
  const nameId = useId();
  const [query, search] = useState('');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [revision, reset] = useState(0);
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const [restored, confirmReset] = useState(false);
  useEffect(() => {
    if (!revision) return;
    confirmReset(true);
    const timer = window.setTimeout(() => confirmReset(false), 1050);
    return () => window.clearTimeout(timer);
  }, [revision]);
  useEffect(() => {
    confirmReset(false);
  }, [tab, example.id]);
  // Do not start a demo for direct documentation links. After the first visit,
  // Activity keeps local React state while stopping effects on the other tabs.
  const [visited, visit] = useState(preview);
  useEffect(() => {
    if (preview) visit(true);
  }, [preview]);
  const groups = useMemo(() => exampleIndex(contract.examples, contract.showcase), [contract]);
  const all = groups.flatMap((g) => g.entries);
  const term = query.trim().toLowerCase();
  const filtered = groups
    .map((g) => ({
      ...g,
      entries: g.entries.filter(
        (e) => !term || [g.name, e.title, e.id, e.effects].join(' ').toLowerCase().includes(term),
      ),
    }))
    .filter((g) => g.entries.length);
  const matches = filtered.flatMap((g) => g.entries);
  const position = all.indexOf(example);
  const ordinals = new Map(all.map((e, i) => [e.id, i + 1]));
  const currentGroup = groups.find((group) => group.entries.includes(example));
  useLayoutEffect(() => {
    if (currentGroup)
      setCollapsed((old) =>
        old.includes(currentGroup.name) ? old.filter((v) => v !== currentGroup.name) : old,
      );
  }, [example.id, currentGroup]);
  const currentCollapsed = !!currentGroup && collapsed.includes(currentGroup.name);
  const many = all.length > 1;
  const folded = compact || expanded;
  useLayoutEffect(() => {
    const node = work.current;
    if (!node) return;
    const measure = () => setCompact(node.clientWidth < 782);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!folded || tab === 'api') setOpen(false);
  }, [folded, tab]);
  useLayoutEffect(() => {
    const nav = index.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current=true]');
    const list = nav.querySelector<HTMLElement>('.example-list');
    if (!list) return;
    if (term) {
      list.scrollTop = 0;
      return;
    }
    if (!active) return;
    const box = list.getBoundingClientRect(),
      row = active.getBoundingClientRect();
    if (row.top < box.top || row.bottom > box.bottom)
      list.scrollTop += row.top - box.top - (box.height - row.height) / 2;
  }, [term, example.id, open, folded, tab, currentCollapsed]);

  useEffect(() => {
    const node = work.current;
    if (!expanded || !node) return;
    function leave(event: globalThis.KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !open &&
        node?.closest('.component-library')?.contains(event.target as Node)
      ) {
        event.preventDefault();
        onExpand(false);
      }
    }
    node.ownerDocument.addEventListener('keydown', leave);
    return () => node.ownerDocument.removeEventListener('keydown', leave);
  }, [expanded, onExpand, open]);

  function choose(id: string) {
    search('');
    if (id !== example.id) onExample(id);
    else if (currentCollapsed) setCollapsed((old) => old.filter((name) => name !== currentGroup?.name));
    setOpen(false);
    const frame = work.current;
    if (!frame) return;
    const host = frame.closest('.component-library-content');
    if (host && frame.getBoundingClientRect().top < host.getBoundingClientRect().top) host.scrollTop = 0;
  }
  function navigateIndex(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing) return;
    const el = event.target as HTMLElement;
    if (event.key === 'Escape' && query) {
      event.preventDefault();
      event.stopPropagation();
      search('');
      return;
    }
    const items = Array.from(index.current?.querySelectorAll<HTMLButtonElement>('[data-example-link]') ?? []);
    if (!items.length || event.defaultPrevented || el.closest('.group-toggle')) return;
    const i = items.findIndex((item) => item === el);

    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const dest = step
      ? i < 0
        ? step > 0
          ? 0
          : items.length - 1
        : Math.max(0, Math.min(items.length - 1, i + step))
      : i >= 0 && event.key === 'Home'
        ? 0
        : i >= 0 && event.key === 'End'
          ? items.length - 1
          : null;
    if (dest === null) return;
    event.preventDefault();
    items[dest].focus();
  }
  const directory = (
    <nav
      ref={index}
      className="library-examples"
      data-in-dialog={folded || undefined}
      aria-label="示例目录"
      onKeyDown={navigateIndex}
    >
      {!folded && (
        <header>
          <h3>示例目录</h3>
          <span>
            {term ? matches.length + ' / ' : ''}
            {all.length}
          </span>
        </header>
      )}
      {all.length > 6 && (
        <SearchField
          aria-label="搜索示例"
          placeholder="搜索示例或操作"
          clearable
          value={query}
          onValueChange={search}
          onSearch={() => {
            if (matches.length) choose(matches[0].id);
          }}
        />
      )}
      <div className="example-list library-scroll-area">
        {!matches.length && (
          <div className="example-empty">
            <p role="status">没有匹配的示例</p>
            <Button size="small" onClick={() => search('')}>
              清空搜索
            </Button>
          </div>
        )}
        {filtered.map((group) => {
          const grouped = all.length > 6 && !term;
          const closed = grouped && collapsed.includes(group.name);
          return (
            <div className="example-group" key={group.name}>
              {grouped && (
                <h4>
                  <button
                    className="group-toggle"
                    type="button"
                    aria-expanded={!closed}
                    onClick={() =>
                      setCollapsed((old) =>
                        closed ? old.filter((name) => name !== group.name) : [...old, group.name],
                      )
                    }
                  >
                    {group.name}
                    <span>{group.entries.length}</span>
                    <ChevronDown size={13} aria-hidden="true" />
                  </button>
                </h4>
              )}
              {!closed &&
                group.entries.map((e) => (
                  <button
                    type="button"
                    key={e.id}
                    data-example-link={e.id}
                    aria-current={e === example ? 'true' : undefined}
                    onClick={() => choose(e.id)}
                  >
                    <span aria-hidden="true">{number(ordinals.get(e.id)!)}</span>
                    {e.title}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </nav>
  );
  return (
    <div
      ref={work}
      className="example-workspace"
      data-wide={(many && !folded && tab !== 'api') || undefined}
      hidden={tab === 'api'}
    >
      <section
        className="library-scene"
        tabIndex={-1}
        data-demo-id={example.id}
        data-component-id={contract.id}
        data-width={contract.showcase?.width}
        aria-labelledby={nameId}
      >
        <header>
          <h2 id={nameId} aria-live="polite">
            {example.title}
          </h2>
          {many && (
            <div className="example-pager">
              <Button
                size="small"
                variant="text"
                aria-label="上一个示例"
                title="上一个示例"
                icon={<ChevronLeft />}
                disabled={position <= 0}
                onClick={() => choose(all[position - 1].id)}
              />
              <span>
                {number(position + 1)}
                <i>/</i>
                {number(all.length)}
              </span>
              <Button
                size="small"
                variant="text"
                aria-label="下一个示例"
                title="下一个示例"
                icon={<ChevronRight />}
                disabled={position === all.length - 1}
                onClick={() => choose(all[position + 1].id)}
              />
            </div>
          )}
          <div className="example-actions">
            {many && folded && (
              <Button
                size="small"
                variant="text"
                icon={<List />}
                aria-haspopup="dialog"
                onClick={() => setOpen(true)}
              >
                示例目录
              </Button>
            )}
            {preview && (
              <>
                <Button
                  size="small"
                  variant="text"
                  title="重置当前示例"
                  aria-label="重置当前示例"
                  icon={<RotateCcw />}
                  onClick={() => reset((n) => n + 1)}
                >
                  <span aria-live="polite">{restored ? '已重置' : '重置'}</span>
                </Button>
                <Button
                  size="small"
                  variant="text"
                  className="example-expand"
                  aria-label={expanded ? '退出专注预览' : '专注预览'}
                  title={expanded ? '退出专注预览 (Esc)' : '专注预览'}
                  icon={expanded ? <Minimize2 /> : <Maximize2 />}
                  onClick={() => onExpand(!expanded)}
                />
              </>
            )}
          </div>
        </header>
        {example.effects && example.effects !== example.title && (
          <p className="scene-caption">{example.effects}</p>
        )}
        {(preview || visited) && (
          <Activity mode={preview ? 'visible' : 'hidden'}>
            <ComponentLivePreview key={example.id + ':' + revision} exampleId={example.id} theme={theme} />
          </Activity>
        )}
        {preview && (
          <div className="scene-foot">
            <code>{example.id}</code>
            <Button size="small" variant="text" icon={<Code2 />} onClick={() => onShowUsage(example.id)}>
              查看代码
            </Button>
          </div>
        )}
        {tab === 'usage' && children}
      </section>
      {many && !folded && tab !== 'api' && directory}
      {many && folded && open && tab !== 'api' && (
        <Dialog
          open
          title={'示例目录 · ' + all.length}
          width={384}
          footer={false}
          onClose={() => setOpen(false)}
        >
          {directory}
        </Dialog>
      )}
    </div>
  );
}
