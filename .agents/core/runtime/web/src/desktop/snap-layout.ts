import type {Bounds} from '../desktop-model.ts';

type Size=Pick<Bounds,'width'|'height'>;
type Slot=[x:number,y:number,columns:number,rows:number];
export type SnapLayout={id:string;name:string;columns:number;rows:number;slots:Slot[]};
export type SnapTarget={layout:SnapLayout;index:number};
export const snapLayouts:SnapLayout[]=[
  {id:'halves',name:'左右均分',columns:2,rows:1,slots:[[0,0,1,1],[1,0,1,1]]},
  {id:'wide-left',name:'左宽右窄',columns:3,rows:1,slots:[[0,0,2,1],[2,0,1,1]]},
  {id:'wide-right',name:'左窄右宽',columns:3,rows:1,slots:[[0,0,1,1],[1,0,2,1]]},
  {id:'thirds',name:'三栏并排',columns:3,rows:1,slots:[[0,0,1,1],[1,0,1,1],[2,0,1,1]]},
  {id:'stack-right',name:'左一右二',columns:2,rows:2,slots:[[0,0,1,2],[1,0,1,1],[1,1,1,1]]},
  {id:'stack-left',name:'左二右一',columns:2,rows:2,slots:[[0,0,1,1],[0,1,1,1],[1,0,1,2]]},
  {id:'quarters',name:'四格均分',columns:2,rows:2,slots:[[0,0,1,1],[1,0,1,1],[0,1,1,1],[1,1,1,1]]},
  {id:'rows',name:'上下均分',columns:1,rows:2,slots:[[0,0,1,1],[0,1,1,1]]},
];

export function snapGap(area:Size){
  return Math.max(0,Math.min(6,Math.floor(area.width/6),Math.floor(area.height/4)));
}

export function cellBounds({layout,index}:SnapTarget,area:Size):Bounds{
  const gap=snapGap(area);
  const [x,y,w,h]=layout.slots[index];
  const col=(n:number)=>Math.round(n*(area.width+gap)/layout.columns);
  const row=(n:number)=>Math.round(n*(area.height+gap)/layout.rows);
  return {x:col(x),y:row(y),width:col(x+w)-col(x)-gap,height:row(y+h)-row(y)-gap};
}

export function availableLayouts(area:Size){
  const gap=snapGap(area);
  return snapLayouts.filter(l=>area.width>=l.columns*320+(l.columns-1)*gap&&area.height>=l.rows*240+(l.rows-1)*gap);
}

// Persist the ordinary window rectangle. Recognize exact grid cells again after
// the browser inflates its proportional records, allowing for pixel rounding.
export function savedCell(b:Bounds,area:Size):SnapTarget|undefined{
  for(const layout of snapLayouts)for(let index=0;index<layout.slots.length;index++){
    const cell=cellBounds({layout,index},area);
    if(Math.max(Math.abs(b.x-cell.x),Math.abs(b.y-cell.y),Math.abs(b.width-cell.width),Math.abs(b.height-cell.height))<=1)
      return {layout,index};
  }
}

export function nextVacancy(ids:readonly (string|null)[],from:number){
  for(let n=1;n<ids.length;n++){
    const index=(from+n)%ids.length;
    if(!ids[index])return index;
  }
  return -1;
}
