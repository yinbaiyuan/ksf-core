import {fitBounds, appendWidget, currentGroup, sameLayout, SQUARE_GRID, withGroupLayout, type Bounds, type DesktopPreferences, type WidgetLayout} from '../desktop-model.ts';
import {snapGap} from './snap-layout.ts';
import {gridFrame} from './snap-dividers.ts';
import {isClock} from './summit-model.ts';

export type Area = Pick<Bounds, 'width'|'height'>;
export type Edge = 'left'|'right'|'max';

// Keep slots stable while switching within the same page of desktops.
export function desktopStripRange(count:number, current:number, width:number) {
  const limit=width>=1200?4:width>=950?3:width>=700?2:1;
  const start=Math.floor(current/limit)*limit;
  return {start,end:Math.min(start+limit,count)};
}

export function splitGeometry(area:Area, ratio:number) {
  const gap=snapGap(area);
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


type GroupWindow={groupId:string;minimized:boolean;z:number};
export function desktopWindows<T extends GroupWindow>(windows:readonly T[],groupId:string){
  return windows.filter(w=>w.groupId===groupId&&!w.minimized).sort((a,b)=>b.z-a.z);
}

// Dock previews describe this page's live instances, including minimized ones.
// Saved layouts and applications running without windows must not create tiles.
export function dockDesktops<G extends {id:string},W extends GroupWindow>(
  groups:readonly G[], windows:readonly W[],
){
  const byGroup=new Map<string,W[]>();
  for(const window of windows){
    const list=byGroup.get(window.groupId);
    if(list)list.push(window);
    else byGroup.set(window.groupId,[window]);
  }
  return groups.filter(group=>byGroup.has(group.id))
    .map(group=>{
      const local=byGroup.get(group.id)!.sort((a,b)=>b.z-a.z);
      const target=local.find(w=>!w.minimized)??local[0];
      return {group,local,target};
    });
}

// Fit complete rows around the icon, keeping row-major catalog order.
export function dockPreviewColumns(limit:number, index:number, center:number, viewport:number, tileWidth:number){
  const margin=8+1+10; // viewport inset, tray border, gallery padding
  for(let columns=limit;columns>1;columns--){
    const offset=(index%columns)+.5;
    if(offset*tileWidth+margin<=center && (columns-offset)*tileWidth+margin<=viewport-center)return columns;
  }
  return 1;
}

// Anchor the current tile without changing the desktop order. With no local
// window (or for global tools) the whole picker stays centered on the icon.
export function dockPreviewLeft(iconCenter:number, width:number, viewport:number, tileCenter=width/2){
  return Math.max(8,Math.min(iconCenter-tileCenter,viewport-width-8));
}

// Real frames and their miniature outlines must use identical fitted geometry.
export function frameBounds(model:{mode:'normal'|Edge;bounds:Bounds},area:Area,ratio:number,minimum?:Area):Bounds{
  if(model.mode==='max')return {x:0,y:0,...area};
  if(model.mode!=='normal')return splitGeometry(area,ratio)[model.mode];
  const b=model.bounds;
  // Like edge snaps, intentional grid cells may be smaller than the app's preferred minimum.
  if(minimum&&(b.width<minimum.width||b.height<minimum.height)&&gridFrame(b,area))return fitBounds(b,area,{width:1,height:1});
  return fitBounds(b,area,minimum);
}

export function recoverWindowGroups<T extends {groupId?:string}>(windows:T[],groups:{id:string}[],fallback:string,legacy=fallback){
  const ids=new Set(groups.map(g=>g.id));
  return windows.map(w=>{
    const id=w.groupId??legacy;
    return {...w,groupId:ids.has(id)?id:fallback};
  });
}

// At thumbnail size the normal 24px opening offset can collapse into a single
// border. Fan only near-identical consecutive frames; keep split panes exact.
export function thumbnailBounds(frames:Bounds[],area:Area){
  const boxes=frames.map(r=>({x:r.x/area.width,y:r.y/area.height,width:r.width/area.width,height:r.height/area.height}));
  for(let start=0;start<boxes.length;){
    const first=boxes[start];
    let end=start+1;
    while(end<boxes.length){
      const next=boxes[end];
      if(Math.max(Math.abs(first.x-next.x),Math.abs(first.y-next.y),
        Math.abs(first.width-next.width),Math.abs(first.height-next.height))>.08)break;
      end++;
    }
    if(end-start>1){
      const steps=Math.min(3,end-start-1);
      const dx=Math.min(.064,first.width*.16),dy=Math.min(.095,first.height*.15);
      const width=Math.min(first.width,1-dx*steps),height=Math.min(first.height,1-dy*steps);
      const x=Math.min(first.x,1-(width+dx*steps)),y=Math.min(first.y,1-(height+dy*steps));
      for(let i=start;i<end;i++){
        const n=Math.max(0,steps-(end-1-i));
        boxes[i]={x:x+n*dx,y:y+n*dy,width,height};
      }
    }
    start=end;
  }
  return boxes;
}
