import type {Bounds} from '../desktop-model.ts';
import {cellBounds,savedCell,snapGap} from './snap-layout.ts';

type Size=Pick<Bounds,'width'|'height'>;
type Tile={id:string;mode:string;bounds:Bounds;z:number};
type Axis='x'|'y';
export type Divider={
  axis:Axis; start:number; end:number; edge:number; gap:number; layer:number;
  before:Tile[];after:Tile[]; min:number;max:number;reset:number;
};

// A grid cell either spans an axis (including the middle of three columns)
// or sits in a corner. Do not depend on preset proportions after a drag.
export function gridFrame(b:Bounds,area:Size){
  const right=area.width-b.x-b.width,bottom=area.height-b.y-b.height;
  if(Math.min(b.x,b.y,right,bottom)<-1||b.width<=0||b.height<=0)return false;
  const fullWidth=b.x<=1&&right<=1,fullHeight=b.y<=1&&bottom<=1;
  return fullWidth!==fullHeight||(!fullWidth&&Math.min(b.x,right)<=1&&Math.min(b.y,bottom)<=1);
}

const size=(axis:Axis)=>axis==='x'?'width':'height';
const far=(b:Bounds,axis:Axis)=>b[axis]+b[size(axis)];
const overlaps=(a:Bounds,b:Bounds)=>a.x<far(b,'x')&&b.x<far(a,'x')&&a.y<far(b,'y')&&b.y<far(a,'y');

// Input is the visible stack of one desktop, front first. Reconstruct shared
// edges from the stored rectangles, including layouts saved before handles.
export function gridDividers(stack:readonly Tile[],area:Size):Divider[]{
  const tiles:Tile[]=[];
  for(const w of stack){
    if(w.mode==='max')break;
    if(w.mode==='normal'&&gridFrame(w.bounds,area)&&!tiles.some(t=>overlaps(t.bounds,w.bounds)))tiles.push(w);
  }
  const result:Divider[]=[];
  for(const axis of ['x','y'] as const){
    const cross=axis==='x'?'y':'x';
    for(const a of tiles)for(const b of tiles){
      if(a===b)continue;
      const edge=far(a.bounds,axis),gap=b.bounds[axis]-edge;
      // Proportional restore at another resolution can scale the gutter.
      if(gap<2||gap>24)continue;
      const start=Math.max(a.bounds[cross],b.bounds[cross]);
      const end=Math.min(far(a.bounds,cross),far(b.bounds,cross));
      if(end<=start)continue;
      let line=result.find(d=>d.axis===axis&&Math.abs(d.edge-edge)<=1&&Math.abs(d.edge+d.gap-b.bounds[axis])<=1);
      if(!line){
        line={axis,edge,start,end,gap,layer:0,before:[],after:[],min:0,max:0,reset:0};
        result.push(line);
      }
      line.start=Math.min(line.start,start);
      line.end=Math.max(line.end,end);
      line.layer=Math.max(line.layer,a.z,b.z);
      if(!line.before.includes(a))line.before.push(a);
      if(!line.after.includes(b))line.after.push(b);
    }
  }
  for(const d of result){
    const left=Math.max(...d.before.map(t=>t.bounds[d.axis]));
    const right=Math.min(...d.after.map(t=>far(t.bounds,d.axis)))-d.gap;
    const minimum=Math.min(d.axis==='x'?320:240,Math.floor((right-left)*.4));
    d.min=Math.min(d.edge,left+minimum);
    d.max=Math.max(d.edge,right-minimum);
    d.reset=Math.round((left+right)/2);
  }
  return result;
}

export function moveDivider(d:Divider,position:number){
  const edge=Math.max(d.min,Math.min(d.max,Math.round(position)));
  const changes=new Map<string,Bounds>();
  const axis=d.axis,length=size(axis);
  for(const {id,bounds:b} of d.before)changes.set(id,{...b,[length]:edge-b[axis]});
  for(const {id,bounds:b} of d.after)changes.set(id,{...b,[axis]:edge+d.gap,[length]:far(b,axis)-edge-d.gap});
  return {edge,changes};
}

// Scale the dividing lines, keeping the gutter a fixed number of pixels.
// Only resize custom cells with a matching neighbour, never a free window.
export function reflowTiles(windows:readonly (Tile&{groupId:string;normal:Bounds})[],from:Size,to:Size){
  const next=new Map<string,Bounds>();
  if(!from.width||!from.height||!to.width||!to.height)return next;
  const groups=new Map<string,Tile[]>();
  for(const w of windows){
    const preset=savedCell(w.normal,from);
    if(preset)next.set(w.id,cellBounds(preset,to));
    const list=groups.get(w.groupId)??[];
    list.push({...w,mode:'normal',bounds:w.normal});
    groups.set(w.groupId,list);
  }
  const a=snapGap(from),b=snapGap(to);
  const scale=(n:number,axis:Axis)=>Math.round(n*(to[size(axis)]+b)/(from[size(axis)]+a));
  for(const list of groups.values())for(const d of gridDividers(list.sort((a,b)=>b.z-a.z),from)){
    for(const {id,bounds:r} of [...d.before,...d.after]){
      if(next.has(id))continue;
      const x=scale(r.x,'x'),y=scale(r.y,'y');
      next.set(id,{x,y,width:Math.max(1,scale(far(r,'x')+a,'x')-x-b),height:Math.max(1,scale(far(r,'y')+a,'y')-y-b)});
    }
  }
  return next;
}
