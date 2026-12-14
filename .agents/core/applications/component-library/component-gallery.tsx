import { ChevronRight, Maximize2 } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { Dialog } from '@ksf/sdk/dialog';
import { Text } from '@ksf/sdk/typography';
import { componentContracts, type CatalogItem } from '@ksf/sdk/component-catalog';
import { ComponentLivePreview } from './component-live-preview';
import type { LibraryController } from './library-controller';
import { gallerySections } from './gallery-sections';
import { galleryCaptions } from './gallery-captions';
import { usePreview } from './preview-queue';
import { galleryColumns } from './library-model';

// Preserve room for multi-pane content before putting its description alongside it.
const wideCanvases = new Set([
  'FND-01',
  'LAY-03',
  'LAY-07',
  'LAY-08',
  'DSP-45',
  'DSP-16',
  'EXT-10',
  'INP-39',
  'NAV-05',
  'NAV-13',
]);
const contracts = new Map(componentContracts.map((c) => [c.id, c]));
function Sample({
  controller: c,
  item,
  pair,
  trio,
  immediate,
}: {
  controller: LibraryController;
  item: CatalogItem;
  pair: number;
  trio: number;
  immediate: boolean;
}) {
  const { ready, ...trigger } = usePreview<HTMLElement>(immediate);
  const [zoom, setZoom] = useState(false);
  const contract = contracts.get(item.id)!;
  const examples = contract.examples.filter(
    (e) =>
      !c.filters.library ||
      (c.filters.library === 'Kokonut UI') === !!e.referenceIds?.some((id) => id.startsWith('kokonut:')),
  );
  const example = examples.find((e) => e.id === contract.showcase?.recommended) ?? examples[0];
  const open = () => c.selectItem(item, example?.id);
  return (
    <article
      {...trigger}
      className="library-sample"
      data-component-id={item.id}
      data-width={contract.showcase?.width}
      data-pair={pair}
      data-trio={trio}
      data-spacious={wideCanvases.has(item.id) || undefined}
      aria-label={item.label}
    >
      <header>
        <h3>
          {item.label} <small>{item.name}</small>
        </h3>
        <p>{(example && galleryCaptions[example.id]) || item.purpose}</p>
        <div className="sample-actions">
          {example && (
            <Button
              variant="text"
              size="small"
              aria-label={'放大体验 ' + item.label}
              title="放大体验"
              icon={<Maximize2 />}
              onClick={() => setZoom(true)}
            />
          )}
          <Button
            variant="text"
            size="small"
            aria-label={'查看 ' + item.name + ' 详情'}
            tone="primary"
            onClick={open}
          >
            详情 <ChevronRight size={13} aria-hidden="true" />
          </Button>
        </div>
      </header>
      {example && !ready ? (
        <div className="library-preview-pending" aria-busy="true" aria-label="准备示例" />
      ) : example ? (
        <ComponentLivePreview key={example.id} exampleId={example.id} theme={c.theme} />
      ) : (
        <Text tone="muted">当前来源暂无示例，详情中可查看参考资料。</Text>
      )}
      {zoom && example && (
        <Dialog
          title={item.label}
          description={example.effects}
          width={960}
          open
          footer={false}
          onClose={() => setZoom(false)}
        >
          <div className="library-zoom">
            <ComponentLivePreview exampleId={example.id} theme={c.theme} />
          </div>
        </Dialog>
      )}
    </article>
  );
}

type Chapter = ReturnType<typeof gallerySections<CatalogItem>>[number];

// Only measure chapter offsets, never individual previews, while scrolling.
// The scroll area belongs to this window, including when several are open.
function ChapterLinks({ sections }: { sections: Chapter[] }) {
  const nav = useRef<HTMLElement>(null);
  const [current, select] = useState(0);
  const jumped = useRef<{ index: number; scrollTop: number } | null>(null);
  useLayoutEffect(() => {
    const bar = nav.current,
      gallery = bar?.parentElement,
      host = gallery?.parentElement;
    if (!bar || !gallery || !host) return;
    const groups = Array.from(gallery.querySelectorAll<HTMLElement>('[data-chapter]'));
    jumped.current = null;
    let frame = 0;
    const sync = () => {
      frame = 0;
      const line = bar.getBoundingClientRect().bottom + 24;
      let active = 0;
      for (const [i, el] of groups.entries()) {
        if (el.getBoundingClientRect().top > line) break;
        active = i;
      }
      // Short last chapters can share the same scroll stop. Keep the user's
      // explicit choice through inline expansion until the viewport moves.
      const anchor = jumped.current;
      if (anchor && Math.abs(anchor.scrollTop - host.scrollTop) < 1 && groups[anchor.index]) {
        active = anchor.index;
      } else {
        jumped.current = null;
        if (host.scrollTop > 2 && host.scrollTop + host.clientHeight >= host.scrollHeight - 2)
          active = groups.length - 1;
      }
      select(active);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(bar);
    for (const el of groups) observer.observe(el);
    host.addEventListener('scroll', schedule, { passive: true });
    sync();
    return () => {
      observer.disconnect();
      host.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, [sections]);
  return (
    <nav ref={nav} className="library-jumps" aria-label="组内定位">
      {sections.map(({ title }, i) => (
        <button
          type="button"
          key={title}
          aria-current={current === i ? 'location' : undefined}
          onClick={() => {
            const bar = nav.current,
              gallery = bar?.parentElement,
              host = gallery?.parentElement;
            const target = gallery?.querySelector<HTMLElement>('[data-chapter="' + i + '"]');
            if (!target || !bar || !host) return;
            select(i);
            host.scrollTop =
              i === 0
                ? 0
                : host.scrollTop +
                  target.getBoundingClientRect().top -
                  host.getBoundingClientRect().top -
                  bar.offsetHeight -
                  16;
            jumped.current = { index: i, scrollTop: host.scrollTop };
            target
              .querySelector<HTMLElement>('.sample-actions button:last-child')
              ?.focus({ preventScroll: true });
          }}
        >
          {title}
        </button>
      ))}
    </nav>
  );
}

export function ComponentGallery({ controller: c }: { controller: LibraryController }) {
  const group = c.groups.find((g) => g.id === c.route.group?.id);
  const sections = useMemo(
    () => gallerySections(group?.id ?? '', group?.items.filter((i) => i.available) ?? []),
    [group],
  );
  return (
    <section className="component-gallery" aria-label="组件实览" data-collection={group?.id}>
      {sections.length > 1 && <ChapterLinks sections={sections} />}
      {sections.map(({ title, rows }, index) => (
        <section className="gallery-chapter" data-chapter={index} aria-label={title} key={title}>
          {rows.map((row, rowIndex) => {
            const single = row.map((item) => wideCanvases.has(item.id));
            const pairs = galleryColumns(single, 2),
              trios = galleryColumns(single, 3);
            return row.map((item, i) => (
              <Sample key={item.id} immediate={index === 0 && rowIndex === 0} pair={pairs[i]} trio={trios[i]} controller={c} item={item} />
            ));
          })}
        </section>
      ))}
    </section>
  );
}
