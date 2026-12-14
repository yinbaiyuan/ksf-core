import {appendWidget, currentGroup, sameLayout, SQUARE_GRID, withGroupLayout, type Bounds, type DesktopPreferences, type WidgetLayout} from '../desktop-model.ts';
import {isClock} from './summit-model.ts';

export type Area = Pick<Bounds, 'width'|'height'>;
export type Edge = 'left'|'right'|'max';

export function splitGeometry(area:Area, ratio:number) {
  const gap=Math.min(12,Math.floor(area.width/5));
  const width=area.width-gap;
  const minimum=Math.min(320, Math.floor(width*.4));
  const left=Math.max(minimum,Math.min(width-minimum,Math.round(width*ratio)));
  return {
    gap, width, minimum,
    left:{x:0,y:0,width:left,height:area.height},
    right:{x:left+gap,y:0,width:width-left,height:area.height}
  };
}

export function snapEdge(x:number,y:number,width:number,top:number):Edge|null {
  if (x<=14) return 'left';
  if (x>=width-14) return 'right';
  return y<=top+7 ? 'max' : null;
}

export function dropConflict(layout:WidgetLayout[], item:WidgetLayout) {
  if (layout.length>=200) return '桌面已满';
  if (item.kind==='app' && layout.some(v=>v.kind==='app' && v.appId===item.appId)) return '已有此应用';
  if (isClock(item) && layout.some(isClock)) return '已有时钟';
  if (layout.some(v=>v.i===item.i)) return '已有此卡片';
  return '';
}

// A transfer writes both groups in one preference update. The stored size and
// config of the tile are authoritative even on a narrow projected desktop.
export function transferTile(prefs:DesktopPreferences, id:string, to:string, cols:number=SQUARE_GRID.defaultCols) {
  const source=currentGroup(prefs), target=prefs.groups.find(group=>group.id===to);
  const item=source.layout.find(v=>v.i===id);
  if (!item || !target || source===target || dropConflict(target.layout,item)) return prefs;
  const layout=appendWidget(target.layout,{...item,x:0,y:0},cols);
  if (layout.length!==target.layout.length+1) return prefs;
  const next=withGroupLayout(prefs,source.layout.filter(v=>v.i!==id));
  return {...next,groups:next.groups.map(group=>group.id===to?{...group,layout}:group)};
}

export type LayoutChange={id:string;before:WidgetLayout[];after:WidgetLayout[]};
export function changedLayouts(before:DesktopPreferences, after:DesktopPreferences):LayoutChange[] {
  return before.groups.flatMap(group=>{
    const layout=after.groups.find(v=>v.id===group.id)?.layout;
    return layout && !sameLayout(group.layout,layout) ? [structuredClone({id:group.id,before:group.layout,after:layout})] : [];
  });
}

// Revert only the affected groups. Reject stale undo if another edit changed
// either endpoint, including a card's own settings.
export function undoLayouts(current:DesktopPreferences, changes:LayoutChange[]) {
  if (!changes.length || !changes.every(change=>{
    const layout=current.groups.find(v=>v.id===change.id)?.layout;
    return layout && sameLayout(change.after,layout) && change.after.every(item=>
      layout.some(v=>v.i===item.i && v.appId===item.appId && v.cardId===item.cardId && v.kind===item.kind));
  })) return current;
  return {...current,groups:current.groups.map(group=>{
    const change=changes.find(v=>v.id===group.id);
    return change ? {...group,layout:change.before} : group;
  })};
}
