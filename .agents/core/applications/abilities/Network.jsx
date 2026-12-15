import { Button } from '@ksf/sdk/button';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { NumberField } from '@ksf/sdk/number-field';
import { focusRows } from './focusLayers.js';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { neighbourhood } from './geometry.js';
import { types } from './model.js';
import { starColors } from './starSymbols.js';
import { IconLight } from './IconLight.jsx';
import { AbilityArt } from './AbilityArt.jsx';
import { mountStars } from './StarMap.js';
const paths = {
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  sort: 'M8 19V5L4 9m12-4v14l4-4',
  down: 'M5 9l7 7 7-7',
  edit: 'M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z',
  file: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4',
  plusbox: 'M3 6h18v14H3zM5 6V4h6l2 2 M8 13h8m-4-4v8',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  zoom: 'M8 4H4v4M16 4h4v4M4 16v4h4M20 16v4h-4',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18L18 6',
  refresh: 'M20 10a8 8 0 1 0-.8 6M20 4v6h-6',
  back: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1',
  copy: 'M8 8h12v13H8zM4 16V3h12',
  focus: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M12 11v2',
  check: 'M4 12l5 5 11-11',
};
export function Icon({ name, size = 16, ...props }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
export const resetCamera = () => ({ pageKey: null });

function LinkMark({ color, incoming = false }) {
  return (
    <svg aria-hidden="true" width="28" height="12" viewBox="0 0 28 12">
      <path stroke={color} strokeWidth="2" strokeDasharray={incoming ? '5 3' : undefined} d="M1 6H22" />
      <path fill={color} d="M27 6L18 1L20 6L18 11Z" />
    </svg>
  );
}
const directions = [
  { value: 'both', label: '全部' },
  { value: 'out', label: '引用' },
  { value: 'in', label: '被引用' },
];
function Legend({ light, hot, busy, rows, count }) {
  const colors = starColors(light);
  if (busy)
    return (
      <div className="ab-hint" role="status">
        正在连接引用…
      </div>
    );
  if (!hot)
    return (
      <div className="ab-legend" role="group" aria-label="图例">
        <div className="ab-types">
          {Object.entries(types).map(([type, title]) => (
            <span key={type}>
              <AbilityArt type={type} />
              {title}
            </span>
          ))}
        </div>
        <div className="ab-direction">
          <svg aria-hidden="true" width="46" height="18" viewBox="0 0 46 18">
            <circle cx="6" cy="9" r="4.4" stroke="currentColor" strokeWidth="1.8" fill="none" />
            <path
              d="M11 9H33M28 5L33 9L28 13"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="40" cy="9" r="4.8" fill="currentColor" />
          </svg>
          <span>箭头指向被引用的能力</span>
        </div>
      </div>
    );
  const visible = new Set(rows.map((n) => n.key));
  const directCount = (keys) => keys.filter((key) => visible.has(key)).length;
  return (
    <div className="ab-reading">
      <div className="ab-preview">
        <strong>
          <AbilityArt type={hot.type} />
          <span>{hot.name}</span>
        </strong>
        <span className="ab-depth-total" role="status">{count ? `关联 ${count} 项` : '暂无关联'}</span>
      </div>
      <div className="ab-directions" role="group" aria-label={hot.name + '在图中的引用关系'}>
        <span>
          <LinkMark color={colors.incoming} incoming />
          被引用 <b>{directCount(hot.inc)}</b>
        </span>
        <span>
          <LinkMark color={colors.outgoing} />
          引用 <b>{directCount(hot.out)}</b>
        </span>
      </div>
    </div>
  );
}
export function Network({
  graph,
  hits,
  display,
  updateDisplay,
  selected,
  focus,
  tree,
  range,
  requestedDepth,
  changeRelations,
  overview,
  choose,
  cam,
  move,
  picked,
  locate,
  onLocated,
  clear,
  focusOn,
  busy,
}) {
  const ref = useRef(null),
    engine = useRef(null),
    latest = useRef(null);
  const [size, resize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState(null),
    [percent, showPercent] = useState(100);
  const { space, spin, light, many, paused } = display;
  const [warning, warn] = useState('');
  const main = graph.nodes.get(range.keys[0]);
  const layered = !!focus && !!main;
  const page = layered && range.depth === 1
    ? neighbourhood({
        ...main,
        inc: tree.direction === 'out' ? [] : main.inc,
        out: tree.direction === 'in' ? [] : main.out,
      }, size.height, locate || cam.pageKey || selected)
    : null;
  const visible = new Set(page?.keys ?? (layered ? range.keys : hits.map((n) => n.key)));
  if (!focus && main) for (const key of range.keys) visible.add(key);
  const membership = JSON.stringify([...visible].sort());
  const subset = useMemo(
    () => [...graph.nodes.values()].filter((n) => visible.has(n.key)),
    [graph, membership],
  );
  const activeTree = layered ? tree : null;
  const rows = useMemo(() => activeTree ? focusRows(subset, activeTree) : subset, [subset, activeTree]);
  const options = {
    rows,
    space,
    spin,
    tree: activeTree,
    layers: layered ? page?.pages > 1
      ? [[main.key], page.keys.slice(1)]
      : tree.layers.slice(0, range.depth + 1) : null,
    light,
    many,
    paused,
    picked,
    active: main?.key,
    detail: selected,
    accent: main?.key,
    locate,
  };
  latest.current = { choose, options, selected, focusOn };
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width),
        height = Math.round(entry.contentRect.height);
      resize((old) => (old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const measurable = !!size.width && !!size.height && rows.length > 0;
  useLayoutEffect(() => {
    setHover(null);
    if (!measurable) return;
    const fallback = () => {
      updateDisplay({ space: false });
      warn('3D 不可用，已切回平面视图');
    };
    try {
      engine.current = mountStars(ref.current, rows, size, latest.current.options, {
        choose: (key) => {
          const api = latest.current;
          api.choose(key === api.selected ? null : key);
        },
        refocus: (key) => latest.current.focusOn(key),
        preview: setHover,
        zoom: showPercent,
        stopOrbit: () => updateDisplay({ spin: false }),
        fallback,
      });
    } catch (e) {
      if (space) fallback();
      else {
        console.error(e);
        warn('图谱加载失败，请切换列表或刷新');
      }
    }
    return () => {
      engine.current?.dispose();
      engine.current = null;
    };
  // Changing the focus must not tear down the canvas or the WebGL context.
  // The engine reconciles membership and layout in setState below.
  }, [space, measurable]);
  useLayoutEffect(() => {
    engine.current?.resize(size);
    engine.current?.setState(options);
    if (locate && engine.current) {
      if (page && locate !== focus && cam.pageKey !== locate) move({ ...cam, pageKey: locate });
      onLocated();
    }
  });
  useLayoutEffect(() => {
    if (!warning) return;
    const t = setTimeout(() => warn(''), 3400);
    return () => clearTimeout(t);
  }, [warning]);
  function flip(to) {
    if (selected && selected !== focus) choose(focus);
    move({ ...resetCamera(), pageKey: page.pageKey(to) });
  }
  const hovered = graph.nodes.get(hover);
  const tip = visible.has(hover) ? hovered : null;
  const level = tree.distance.get(tip?.key);
  const paged = page?.pages > 1;
  return (
    <>
      <div
        className="ab-map ab-stars"
        ref={ref}
        data-light={light}
        data-local={!!focus}
        data-depth={main ? range.depth : undefined}
        data-busy={busy}
        data-mode={space ? '3d' : '2d'}
      >
        <canvas data-star="dust" aria-hidden="true" />
        <div
          data-star="scene"
          tabIndex={0}
          role="img"
          aria-label="能力引用关系图，箭头指向被引用方。高亮时虚线表示被引用，实线表示主动引用。聚焦时双击节点或名称可切换中心。可切换列表用键盘浏览"
        />
        <canvas data-star="labels" aria-hidden="true" />
        <div data-star="motion" aria-hidden="true">
          {hovered && !paused && <IconLight key={hovered.key} type={hovered.type} />}
        </div>
        {warning && (
          <div className="ab-star-msg" role="status">
            {warning}
          </div>
        )}
        {!rows.length && size.width > 0 && (
          <div className="ab-empty">
            没有匹配的能力<button onClick={clear}>清除条件</button>
          </div>
        )}
        {(main || tip) && (
          <div className="ab-map-head" data-ksf-theme={light ? 'light' : 'dark'}>
            {main && (
              <Button
                className="ab-back-map"
                variant="text"
                icon={
                  <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor"
                    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 4.5 3.5 10 9 15.5" />
                    <path d="M4 10H17" />
                  </svg>
                }
                title="返回全图，保留当前筛选"
                onClick={overview}
              >
                返回全图
              </Button>
            )}
            {tip && (
              <div className="ab-hover-strip" role="status">
                <AbilityArt type={tip.type} />
                <strong>{tip.name}</strong>
                {level > 0 && <span>第 {level} 层</span>}
                {tip.description && <span className="ab-excerpt">{tip.description}</span>}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="ab-mapbar" data-light={light} data-ksf-theme={light ? 'light' : 'dark'} data-active={!!main}>
        <Legend light={light} hot={main} busy={busy} rows={rows} count={range.count} />
        {main && (
          <div className="ab-depth" role="group" aria-label="关联范围">
            <ToggleGroup
              label="关联方向"
              shape="round"
              size="small"
              options={directions}
              value={tree.direction}
              onValueChange={(value) => changeRelations(value, requestedDepth)}
            />
            <div className="ab-depth-control">
              <span>关联深度</span>
              <NumberField
                aria-label="关联深度"
                size="small"
                suffix="层"
                controls="sides"
                min={1}
                max={Math.max(1, tree.max)}
                step={1}
                disabled={tree.max <= 1}
                value={range.depth}
                onValueChange={(value) => changeRelations(tree.direction, value)}
              />
            </div>
            {paged && (
              <div className="ab-pages">
                <button aria-label="上一组关系" onClick={() => flip(page.index - 1)} disabled={!page.index}>
                  <Icon name="back" />
                </button>
                {page.index + 1} / {page.pages}
                <button aria-label="下一组关系" onClick={() => flip(page.index + 1)} disabled={page.index + 1 === page.pages}>
                  <Icon name="right" />
                </button>
              </div>
            )}
          </div>
        )}
        <div className="ab-tools">
          {selected && selected !== focus && (
            <button aria-label="聚焦当前节点" title="聚焦当前节点" onClick={() => focusOn(selected)}>
              <Icon name="focus" />
            </button>
          )}
          {[
            ['minus', '缩小', () => engine.current?.magnify(0.8)],
            ['percent', '重置缩放', () => engine.current?.reset()],
            ['plus', '放大', () => engine.current?.magnify(1.25)],
            ['zoom', '适配视图', () => engine.current?.fit()],
          ].map(([icon, title, fn]) => (
            <button key={icon} aria-label={title} title={title} onClick={fn}>
              {icon === 'percent' ? percent + '%' : <Icon name={icon} />}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
