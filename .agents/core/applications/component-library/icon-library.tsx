import { ScrollArea } from '@ksf/sdk/scroll-area';
import { Drawer } from '@ksf/sdk/drawer';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { SearchField } from '@ksf/sdk/search-field';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { MotionIcon, motionIcons, motionMaterials, type MotionIconName } from '@ksf/sdk/motion-icon';
import component from '@ksf/sdk/motion-icon?raw';
import sheet from '@ksf/sdk/motion-icon.css?raw';
import './icon-library.css';

// Keep the two-file offline copy self-contained, including the original textures.
const portable = component.replace("import { motionMaterials } from './motion-materials';", '') +
  '\nconst motionMaterials = ' + JSON.stringify(motionMaterials) + ';\n';
const names = Object.keys(motionIcons) as MotionIconName[];
const formats = [
  { value: 'usage', label: '用法' },
  { value: 'tsx', label: 'TSX' },
  { value: 'css', label: 'CSS' },
];
function Source({ name }: { name: MotionIconName }) {
  const [format, change] = useState('usage');
  const [status, notify] = useState('');
  useEffect(() => notify(''), [name]);
  const field = useRef<HTMLTextAreaElement>(null);
  const code =
    format === 'tsx'
      ? portable
      : format === 'css'
        ? sheet
        : `import { MotionIcon } from '@ksf/sdk/motion-icon';
import { StackedTool } from '@ksf/sdk/window-toolbar';

<StackedTool label="${motionIcons[name][0]}" artwork={<MotionIcon name="${name}" />} onClick={onAction} />`;
  async function copy() {
    const el = field.current;
    try {
      await navigator.clipboard.writeText(code);
      if (el === field.current) notify('已复制');
    } catch {
      if (el && el === field.current) {
        el.focus();
        el.select();
        notify('已选中，请手动复制');
      }
    }
  }
  return (
    <div className="mi-source">
      <div className="mi-row">
        <ToggleGroup
          label="接入方式"
          options={formats}
          value={format}
          onValueChange={(v) => {
            change(v);
            notify('');
          }}
        />
        <span role="status">{status}</span>
        <Button onClick={copy}>复制{format === 'usage' ? '用法' : '源码'}</Button>
      </div>
      <textarea
        key={format + name}
        ref={field}
        aria-label="图标代码"
        readOnly
        spellCheck={false}
        value={code}
        rows={format === 'usage' ? 6 : 9}
      />
      <p>
        {format === 'usage'
          ? '把 onAction 换成按钮的实际操作。旧 SDK 可复制 TSX 和 CSS 到同一目录后从本地引入。'
          : '两个文件包含整组图标，分别保存为 motion-icon.tsx 与 motion-icon.css。'}
      </p>
    </div>
  );
}
export default function IconLibrary({
  narrow,
  hidden,
  open,
  onClose,
}: {
  narrow: boolean;
  hidden: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const [q, search] = useState('');
  const [choice, choose] = useState<MotionIconName>();
  const [size, resize] = useState('96');
  const [epoch, tick] = useState(0);
  const [wave, playAll] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!wave || !grid.current) return;
    let cancelled = false;
    const playing = grid.current.getAnimations({ subtree: true });
    Promise.allSettled(playing.map((a) => a.finished)).then(() => {
      if (!cancelled) playAll(0);
    });
    return () => {
      cancelled = true;
    };
  }, [wave]);
  const hits = names.filter((id) =>
    [id, ...motionIcons[id]].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  );
  const index = choice && hits.includes(choice) ? hits.indexOf(choice) : 0;
  const name = hits[index];
  const replay = () => tick((v) => v + 1);
  const step = (delta: number) => choose(hits[(index + delta + hits.length) % hits.length]);
  const main = useRef<HTMLDivElement>(null);
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    grid.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [name]);
  const select = (id: MotionIconName) => {
    choose(id);
    replay();
    if (narrow) onClose();
  };
  const directory = (
    <aside className="mi-directory" aria-label="图标列表">
      {!narrow && (
        <h2>
          动态图标库 <small>{hits.length} 款</small>
        </h2>
      )}
      <SearchField
        clearable
        searchPosition="start"
        aria-label="搜索动态图标"
        placeholder="搜索名称、用途或 ID"
        value={q}
        onValueChange={search}
        onSearch={() => {
          if (name) select(name);
        }}
      />
      <ScrollArea label="动态图标列表" className="mi-items">
        <div
          ref={grid}
          className="mi-list"
          onKeyDown={(e) => {
            if (e.altKey || e.metaKey || e.ctrlKey || !hits.length) return;
            const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
            const current = buttons.indexOf(e.target as HTMLButtonElement);
            if (current < 0) return;
            const columns = getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length;
            const last = hits.length - 1;
            const destinations: Record<string, number> = {
              Home: 0,
              End: last,
              ArrowLeft: Math.max(0, current - 1),
              ArrowRight: Math.min(last, current + 1),
              ArrowUp: current >= columns ? current - columns : current,
              ArrowDown: current + columns <= last ? current + columns : current,
            };
            const next = destinations[e.key];
            if (typeof next !== 'number') return;
            e.preventDefault();
            choose(hits[next]);
            buttons[next]?.focus();
          }}
        >
          {hits.map((id) => (
            <button
              type="button"
              key={id}
              aria-label={motionIcons[id][0]}
              aria-current={id === name}
              tabIndex={id === name ? 0 : -1}
              onClick={() => select(id)}
            >
              <MotionIcon key={wave} name={id} size={32} play={wave > 0} />
            </button>
          ))}
        </div>
        {!hits.length && (
          <div className="mi-empty">
            没有匹配的图标<Button onClick={() => search('')}>清空搜索</Button>
          </div>
        )}
      </ScrollArea>
      <Button className="mi-replay" disabled={!hits.length} onClick={() => playAll((v) => v + 1)}>
        全部重播
      </Button>
    </aside>
  );
  return (
    <div className="mi-workspace">
      {narrow ? (
        <Drawer open={open} title="动态图标库" side="start" size={290} onClose={onClose}>
          {directory}
        </Drawer>
      ) : (
        !hidden && directory
      )}
      <ScrollArea
        ref={main}
        label="图标详情"
        className="component-library-content library-scroll-area"
      >
        <section className="mi-page">
          {!name ? (
            <div className="mi-empty">
              没有匹配的动态图标 <Button onClick={() => search('')}>清空搜索</Button>
            </div>
          ) : (
            <div className="mi-detail">
              <div className="mi-row mi-nav">
                <h2 aria-live="polite">
                  {motionIcons[name][0]} <code>{name}</code>
                </h2>
                {hits.length > 1 && (
                  <>
                    <Button
                      aria-label="上一个图标"
                      icon={<ChevronLeft />}
                      onClick={() => step(-1)}
                    />
                    <small>
                      {index + 1} / {hits.length}
                    </small>
                    <Button
                      aria-label="下一个图标"
                      icon={<ChevronRight />}
                      onClick={() => step(1)}
                    />
                  </>
                )}
              </div>
              <button
                type="button"
                className="mi-stage"
                aria-label="重播当前图标"
                onPointerEnter={replay}
                onClick={replay}
              >
                <MotionIcon key={name + epoch} name={name} play size={Number(size)} />
              </button>
              <div className="mi-spec">
                <p>{motionIcons[name][1]}</p>
                <div className="mi-row">
                  <ToggleGroup
                    label="预览尺寸"
                    value={size}
                    onValueChange={(v) => {
                      resize(v);
                      replay();
                    }}
                    options={['24', '35', '96'].map((value) => ({ label: value + ' px', value }))}
                  />
                  <Button className="mi-replay" onClick={replay}>
                    重播
                  </Button>
                </div>
              </div>
              <Source name={name} />
            </div>
          )}
          <small className="mi-reduced">已跟随系统减少动态效果，显示静态图标</small>
          <details>
            <summary>如何收录新图标</summary>
            <p>
              在 SDK 的 <code>src/motion-icon.tsx</code> 中按现有图标注册英文
              ID、名称和关键词。主工具和辅助控件都先核对静态物件，在 motion-materials.ts 登记透明材质，再沿真实接缝拆分 SVG 部件。在 <code>src/motion-icon.css</code>{' '}
              中为各部件分别定义动作。
            </p>
            <p>
              重新构建组件库后，新图标会自动出现在这里。请在三档尺寸下核对悬停、键盘聚焦、连续重播和减少动态效果。
            </p>
          </details>
        </section>
      </ScrollArea>
    </div>
  );
}
