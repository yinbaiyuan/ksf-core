import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Masonry } from '@ksf/sdk/masonry';
import { Button } from '@ksf/sdk/button';
const studies = [
  ['向阳面', 105],
  ['白昼与夜', 58],
  ['回廊', 84],
  ['山脊线', 100],
  ['晨雾', 72],
  ['天光', 62],
] as const;
export function MasonryBasicExample() {
  const [expanded, set] = useState(false),
    [columns, change] = useState(3);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <div className="ka-row">
          <Button size="small" onClick={() => set((v) => !v)}>
            {expanded ? '收起第二张' : '展开第二张'}
          </Button>
          <Button size="small" onClick={() => change((n) => 5 - n)}>
            {columns === 3 ? '改为两列' : '改为三列'}
          </Button>
        </div>
        <small>光影习作 · 6 张</small>
      </div>
      <Masonry columns={columns} gap={10} aria-label="光影习作">
        {studies.map(([name, height], i) => (
          <article className="ka-study" key={name}>
            <div data-print={i} style={{ height: height + (i === 1 && expanded ? 96 : 0) }} />
            <footer>
              <code>0{i + 1}</code>
              {name}
            </footer>
          </article>
        ))}
      </Masonry>
    </div>
  );
}
