import { useEffect, useLayoutEffect, useState, type ComponentType, type ReactNode } from 'react';
import { searchComponentRecords } from '@ksf/sdk/component-catalog';
import { Button } from '@ksf/sdk/button';
import { ChevronRight } from 'lucide-react';

import { Heading } from '@ksf/sdk/typography';
import { EmptyState } from '@ksf/sdk/empty-state';
import { Skeleton } from '@ksf/sdk/skeleton';

import { DirectoryFilters } from './directory-filters';
import type { LibraryController } from './library-controller';
import { CategoryCard } from './category-card';
const aiComponents = searchComponentRecords('AI SDK');
const generate = aiComponents.find((item) => item.id === 'AI-09');
const revise = aiComponents.find((item) => item.id === 'AI-08');

type PageProps = { controller: LibraryController };

// Resolve on the module's own clock. Keep the component type (never the
// mounted sample state) across visits and allow retry after a failed import.
function pageModule(load: () => Promise<ComponentType<PageProps>>, fallback: ReactNode, retryLabel: string) {
  let cached: ComponentType<PageProps> | undefined;
  let pending: Promise<void> | undefined;
  function prepare() {
    return pending ??= load().then(
      (component) => { cached = component; },
      (error) => { pending = undefined; throw error; },
    );
  }
  function Page(props: PageProps) {
    const [ready, setReady] = useState(!!cached);
    const [failed, setFailed] = useState(false);
    useLayoutEffect(() => {
      if (ready || failed) return;
      let live = true;
      prepare().then(
        () => { if (live) setReady(true); },
        () => { if (live) setFailed(true); },
      );
      return () => { live = false; };
    }, [ready, failed]);
    if (failed) return <Button onClick={() => setFailed(false)}>{retryLabel}</Button>;
    const Content = cached;
    return ready && Content ? <Content {...props} /> : fallback;
  }
  return { Page, prepare };
}
const { Page: ControlBench } = pageModule(
  () => import('./control-bench').then((m) => m.ControlBench),
  <Skeleton active rows={6} />,
  '重新加载基准控件',
);
const { Page: ComponentGallery, prepare: prepareGallery } = pageModule(
  () => import('./component-gallery').then((m) => m.ComponentGallery),
  <div role="status" aria-label="加载分类实览"><Skeleton active rows={4} /></div>,
  '重新加载分类实览',
);

export function CatalogPage({
  controller: c,
  inlineSearch,
}: {
  controller: LibraryController;
  inlineSearch: boolean;
}) {
  const group = c.route.group;
  useEffect(() => {
    if (group) return;
    const view = c.content.current?.ownerDocument.defaultView;
    if (!view?.requestIdleCallback) return;
    let idle: number | undefined;
    const timer = view.setTimeout(() => {
      idle = view.requestIdleCallback(() => {
        // A speculative failure must not block retry when a group is selected.
        void prepareGallery().catch(() => {});
      });
    }, 350);
    return () => {
      view.clearTimeout(timer);
      if (idle !== undefined) view.cancelIdleCallback(idle);
    };
  }, [group, c.content]);
  if (!group)
    return (
      <>
        <header className="library-page-heading library-overview-heading">
          <Heading level={1}>{c.filtering ? '搜索与筛选' : '组件总览'}</Heading>
          {c.filtering ? (
            <div className="library-match-count">
              {c.matching.length} 项匹配
              <Button size="small" onClick={c.resetFilters}>
                清除条件
              </Button>
            </div>
          ) : (
            <div className="library-stats">
              <span>
                <b>{c.inventory.available}</b> 已具备
              </span>
              <span>
                <b>{c.inventory.examples.toLocaleString('zh-CN')}</b> 示例
              </span>
              <span>
                <b>{c.inventory.items - c.inventory.available}</b> 待实现
              </span>
            </div>
          )}
        </header>
        {inlineSearch && <DirectoryFilters controller={c} />}
        {!c.filtering && aiComponents.length > 0 && (
          <nav className="library-ai-shortcuts" aria-label="AI SDK 模型调用">
            <strong>AI SDK · 模型调用</strong>
            <Button size="small" onClick={() => {
              c.updateFilter('query', 'AI SDK');
              c.selectGroup('ai');
            }}>查看 {aiComponents.length} 个组件</Button>
            {generate && <Button size="small" onClick={() => c.selectItem(generate, 'task.ai-project-summary')}>一键生成</Button>}
            {revise && <Button size="small" onClick={() => c.selectItem(revise, 'task.ai-revise')}>A 稿多轮修改</Button>}
          </nav>
        )}
        {!c.filtering && <ControlBench controller={c} />}
        <section className="category-index" aria-label="分类分组">
          {!c.filtering && (
            <h2>
              分类索引 <small>{c.inventory.groups}</small>
            </h2>
          )}
          {c.groups.length ? (
            <div className={c.filtering ? 'category-results' : 'category-list'}>
              {c.groups.map((g) => (
                <CategoryCard key={g.id} group={g} controller={c} />
              ))}
            </div>
          ) : (
            <EmptyState
              heading="没有匹配组件"
              description="试试其他名称、用途或组件编号。"
              actions={<Button onClick={c.resetFilters}>重置筛选</Button>}
            />
          )}
        </section>
      </>
    );
  const matching = c.matching.filter((i) => group.items.some((v) => v.id === i.id)),
    planned = matching.filter((i) => !i.available),
    available = group.items.filter((i) => i.available).length;
  return (
    <>
      <header className="gallery-heading">
        <div className="gallery-location">
          <button type="button" onClick={c.overview}>
            组件总览
          </button>
          <ChevronRight size={14} aria-hidden="true" />
          <Heading level={1}>{group.label}</Heading>
        </div>
        <div className="gallery-count">
          <span>{c.filtering ? matching.length + ' 项匹配' : available + ' 项可试用'}</span>
          {!!planned.length && (
            <button
              type="button"
              onClick={() => {
                const target = c.content.current?.querySelector<HTMLElement>('.gallery-planned');
                target?.scrollIntoView({ block: 'start' });
                target?.querySelector('button')?.focus({ preventScroll: true });
              }}
            >
              {planned.length} 待实现
            </button>
          )}
        </div>
      </header>
      {inlineSearch && <DirectoryFilters controller={c} />}
      {!matching.length && (
        <EmptyState
          heading="本分类没有匹配条目"
          description="调整搜索或筛选条件，或返回组件总览。"
          actions={
            <>
              <Button onClick={c.resetFilters}>重置筛选</Button>
              <Button variant="text" onClick={c.overview}>
                返回组件总览
              </Button>
            </>
          }
        />
      )}
      {matching.some((i) => i.available) && (
        <ComponentGallery key={group.id} controller={c} />
      )}
      {planned.length > 0 && (
        <section className="gallery-planned" aria-label="待实现条目">
          <h2>
            待实现条目 <small>{planned.length}</small>
          </h2>
          <div>
            {planned.map((i) => (
              <button
                type="button"
                key={i.id}
                aria-label={'查看候选 ' + i.label}
                onClick={() => c.selectItem(i)}
              >
                <span>
                  {i.label} <small>{i.name}</small>
                </span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
