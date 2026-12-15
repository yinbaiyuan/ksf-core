import { useState, useRef, useEffect } from 'react';
import { Button } from '@ksf/sdk/button';
import type { CatalogItem } from '@ksf/sdk/component-catalog';
import { guideChapters } from '@ksf/sdk/component-guide';
import standard from '@ksf/sdk/design-standard?raw';
import { PorcelainReference, referencePath } from './porcelain-reference';
import AiGuide from './ai-guide';
import type { LibraryPage } from './manual-tools';
import SizeBench from './size-bench';

const chapters = guideChapters(standard);
function plain(text: string) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .split(/(\x60[^\x60]+\x60|\*\*[^*]+\*\*)/g)
    .map((v, i) =>
      v.startsWith('`') ? (
        <code key={i}>{v.slice(1, -1)}</code>
      ) : v.startsWith('**') ? (
        <strong key={i}>{v.slice(2, -2)}</strong>
      ) : (
        v
      ),
    );
}
// Render only the block types used by the maintained guide. No raw HTML or remote resources.
function Chapter({ body }: { body: string }) {
  return (
    <>
      {body.split(/\x60{3}/).map((part, i) =>
        i % 2 ? (
          <pre key={i}>{part.replace(/^\w*\n/, '')}</pre>
        ) : (
          <div key={i}>
            {part
              .trim()
              .split(/\n\s*\n/)
              .filter(Boolean)
              .map((block, index) => {
                if (block.startsWith('![') && block.endsWith('(' + referencePath + ')')) return <PorcelainReference key={index} />;
                if (block.startsWith('### ')) return <h3 key={index}>{plain(block.slice(4))}</h3>;
                if (block.startsWith('|')) {
                  const [labels, , ...values] = block.split('\n').map((row) =>
                    row
                      .split('|')
                      .slice(1, -1)
                      .map((s) => s.trim()),
                  );
                  return (
                    <div
                      className="manual-table"
                      key={index}
                      tabIndex={0}
                      role="region"
                      aria-label={labels.join('、')}
                    >
                      <table>
                        <thead>
                          <tr>
                            {labels.map((v, j) => (
                              <th key={j}>{plain(v)}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {values.map((row, n) => (
                            <tr key={n}>
                              {row.map((v, j) => (
                                <td key={j}>{plain(v)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
                if (/^(- |\d+\. )/.test(block)) {
                  const List = block.startsWith('- ') ? 'ul' : 'ol';
                  return (
                    <List key={index}>
                      {block.split('\n').map((l, j) => (
                        <li key={j}>{plain(l.replace(/^(- |\d+\. )/, ''))}</li>
                      ))}
                    </List>
                  );
                }
                return <p key={index}>{plain(block)}</p>;
              })}
          </div>
        ),
      )}
    </>
  );
}
function ManualReader({ onPage }: { onPage: (p: LibraryPage) => void }) {
  const [active, choose] = useState(2);
  const reader = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = reader.current;
    const current = node?.querySelector<HTMLElement>('button[aria-current]');
    if (!node || !current) return;
    const nav = current.parentElement!;
    if (nav.scrollWidth > nav.clientWidth)
      nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
    const scroll = node.closest('.component-library-content');
    if (scroll) scroll.scrollTop = 0;
  }, [active]);
  const chapter = chapters[active];
  return (
    <div className="manual-reader" ref={reader}>
      <nav aria-label="规范章节">
        {chapters.map((entry, i) => (
          <button
            key={entry.name}
            type="button"
            aria-current={i === active ? 'location' : undefined}
            onClick={() => choose(i)}
          >
            <i>{String(i + 1).padStart(2, '0')}</i>
            {entry.name}
          </button>
        ))}
      </nav>
      <article aria-label={chapter.name} key={active}>
        <header>
          <i>{String(active + 1).padStart(2, '0')}</i>
          <h2>{chapter.name}</h2>
        </header>
        <Chapter body={chapter.body} />
        <footer>
          <Button onClick={() => onPage('sizes')}>查看尺寸实测</Button>
          <Button onClick={() => onPage('source')}>打开 AI 指南</Button>
        </footer>
      </article>
    </div>
  );
}
export default function DesignManual({
  page,
  onPage,
  selectedId,
  onOpen,
}: {
  page: Exclude<LibraryPage, 'catalog'|'icons'>;
  onPage: (p: LibraryPage) => void;
  selectedId?: string;
  onOpen: (entry: CatalogItem) => void;
}) {
  const title = { rules: '设计规范', sizes: '尺寸实测', source: 'AI 指南' }[page];
  return (
    <section className="manual-sheet">
      <header className="manual-head">
        <h1>{title}</h1>
        <span>书布与瓷白　/　V2.0</span>
      </header>
      {page === 'sizes' ? (
        <SizeBench />
      ) : page === 'source' ? (
        <AiGuide {...{ selectedId, onOpen }} />
      ) : (
        <ManualReader onPage={onPage} />
      )}
    </section>
  );
}
