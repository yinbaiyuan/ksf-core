import { appendWidget, fitWidgetLayout, sameLayout, squareGridMetrics, SQUARE_GRID, type WidgetLayout } from '../desktop-model.ts';

// Stay within the persisted square-v1 contract. A narrow viewport is only
// a projection. Its column count must never be used to rewrite other groups.
export function desktopMetrics(width: number, height: number, icon: number, spacing: number) {
  const gap = Math.max(8, Math.min(18, Math.round(spacing / 4)));
  // Keep the icon and its caption inside a square. Only an explicit change
  // to the desktop settings can alter its pitch, never a viewport resize.
  const cell = Math.max(SQUARE_GRID.cell, icon + 24);
  const grid = squareGridMetrics(Math.max(cell, width), {cell, gap});
  // Empty guides should end on a full row. Occupied rows can scroll.
  const visibleRows = Math.max(1, Math.floor((height + gap) / (cell + gap)));
  return {...grid, row: cell, iconSize: icon, visibleRows};
}

const clockOwner = 'com.ksf.workbench';
export const isClock = (item: WidgetLayout) => item.appId === clockOwner && item.cardId === 'clock';
export function clockCard(id: string): WidgetLayout {
  return { i: id, kind: 'card', appId: clockOwner, cardId: 'clock', name: '时钟与座右铭',
    config: {}, x: 4, y: 0, w: 4, h: 2, minW: 2, minH: 1 };
}
export function toggleClock(list: WidgetLayout[], id: string, cols: number) {
  if (list.some(isClock)) return list.filter(item => !isClock(item));
  const card = clockCard(id);
  card.x = Math.max(0, Math.floor((cols - card.w) / 2));
  return list.every(item => item.y >= card.h || item.x >= card.x + card.w || item.x + item.w <= card.x)
    ? [...list, card] : appendWidget(list, card, cols);
}
const priority = [
  'time-management','projects','markdown','knowledge','daily-brief','daily-meeting',
  'yitang-canvas','camp-tasks','conversations','abilities','cooperation-center','content-timeline',
  'documentation','app-store','ability-store','component-library','git','activity-monitor','terminal'
];
export type Preset = 'summit' | 'right' | 'mixed';
export function arrangeDesktop(source: WidgetLayout[], mode: Preset, columns: number = SQUARE_GRID.defaultCols) {
  const cols = Math.max(SQUARE_GRID.defaultCols, columns);
  const rank = (v: WidgetLayout) => {
    const n = priority.indexOf(v.appId?.split('.').pop() ?? '');
    return n < 0 ? priority.length : n;
  };
  const icons = source.filter(v => v.kind === 'app').sort((a, b) => rank(a) - rank(b));
  const cards = source.filter(v => v.kind !== 'app' && !isClock(v))
    .sort((a,b) => Number(b.cardId === 'attention') - Number(a.cardId === 'attention'));
  const result: WidgetLayout[] = [];
  const right = mode === 'right', mixed = mode === 'mixed';
  let y = 0;
  cards.forEach((card, i) => {
    const side = mixed ? i % 2 === 1 : right;
    const top = mixed ? (i < 2 ? 1 : 5 + y) : y;
    result.push({...card, x: side ? Math.max(0,cols - card.w) : 0, y: top});
    y += card.h;
  });
  icons.forEach((item, i) => {
    const side = mixed ? i % 8 >= 4 : !right;
    const row = mixed ? (i < 8 ? 0 : 4 + Math.floor((i - 8) / 8)) : Math.floor(i / 4);
    result.push({...item, x: (side ? cols - 4 : 0) + i % 4, y: row});
  });
  for(const item of source.filter(isClock)) {
    result.push({...item, x: Math.max(0,Math.floor((cols - item.w) / 2)), y: 0});
  }
  return fitWidgetLayout(result, cols);
}

// A preset follows the two edges until the user moves an item. Match the
// complete geometry so a custom desktop never gets silently rearranged.
export function desktopPlacement(source: WidgetLayout[], cols: number) {
  const span = Math.max(SQUARE_GRID.defaultCols, ...source.map(item => item.x + item.w));
  if (cols < SQUARE_GRID.defaultCols || cols === span || !source.some(isClock)) return source;
  for (const mode of ['summit', 'right', 'mixed'] as const) {
    if (sameLayout(source, arrangeDesktop(source, mode, span))) {
      return arrangeDesktop(source, mode, cols);
    }
  }
  return source;
}

type WindowInfo = {id:string; appId:string; z:number; minimized:boolean; mode:string};
export function splitChoices(windows: WindowInfo[], pinned: string[], available: string[]) {
  const recent = [...windows].sort((a,b) => Number(a.minimized)-Number(b.minimized) || b.z-a.z);
  const visible = recent.filter(w => !w.minimized);
  const west = visible.find(w => w.mode === 'left'), east = visible.find(w => w.mode === 'right');
  const paired = west && east && (visible[0] === west || visible[0] === east) && west.appId !== east.appId;
  const ids = [...new Set([...recent.map(w => w.appId), ...pinned, ...available])].filter(id => available.includes(id));
  const pair = paired ? [west.appId,east.appId] : ids.slice(0,2);
  if (!paired && east && pair[0] === east.appId) pair.reverse();
  return {ids, pair, windows: paired ? [west.id,east.id] : null};
}

// The origin and landing outline span every occupied cell, including internal gaps.
export function tileBounds(tile: Pick<WidgetLayout,'x'|'y'|'w'|'h'>, grid: Pick<ReturnType<typeof desktopMetrics>,'cell'|'row'|'gap'>) {
  const dx=grid.cell+grid.gap, dy=grid.row+grid.gap;
  return {left:tile.x*dx, top:tile.y*dy, width:tile.w*dx-grid.gap, height:tile.h*dy-grid.gap};
}

// Keep single-cell axes usable. Short cards need more of their height for charts.
export function cardGeometry(tile: WidgetLayout, grid: Parameters<typeof tileBounds>[1]) {
  const {width,height}=tileBounds(tile,grid);
  const framed=tile.kind!=='app'&&!isClock(tile);
  const insetX=framed&&tile.w>1 ? 10 : 0;
  const insetY=!framed||tile.h===1 ? 0 : tile.h===2 ? 8 : 12;
  return {insetX,insetY,width:width-2*insetX,height:height-2*insetY};
}
