import {useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import type {Bounds} from '../desktop-model';
import {windowGeometry} from '../window-geometry';
import {requestSync} from '../vendor/liquid-surface';
import {moveDivider,type Divider} from './snap-dividers';

type Point={clientX:number;clientY:number};
type Draft=Map<string,Bounds>;
type Drag={pointer:number;start:Point;lines:Divider[];gesture:ReturnType<typeof windowGeometry.begin>};
const key=(d:Divider)=>d.axis+[...d.before,...d.after].map(w=>w.id).sort().join('/');
const full=(d:Divider)=>d.before.length===2&&d.after.length===2;

function adjusted(drag:Drag,p:Point){
  const changes:Draft=new Map();
  const positions=new Map<string,number>();
  for(const line of drag.lines){
    const delta=line.axis==='x'?p.clientX-drag.start.clientX:p.clientY-drag.start.clientY;
    const moved=moveDivider(line,line.edge+delta);
    positions.set(key(line),moved.edge);
    for(const [id,b] of moved.changes){
      // The four-way grip moves the column first, then the row.
      const column=changes.get(id);
      changes.set(id,column?{...column,y:b.y,height:b.height}:b);
    }
  }
  return {changes,positions};
}

export function SnapDividers({lines,owner,preview,commit}:{
  lines:Divider[];owner:string;preview:(bounds:Draft|null)=>void;commit:(bounds:Draft)=>void;
}){
  const current=useRef<Drag|null>(null);
  const [positions,setPositions]=useState<Map<string,number>|null>(null);
  const edge=(line:Divider)=>positions?.get(key(line))??line.edge;
  const finish=(p?:Point)=>{
    const drag=current.current;
    if(!drag)return;
    current.current=null;
    const cancelled=drag.gesture.finish();
    preview(null);
    setPositions(null);
    if(!cancelled&&p){
      const moved=adjusted(drag,p);
      if(drag.lines.some(d=>moved.positions.get(key(d))!==d.edge))commit(moved.changes);
    }
    requestAnimationFrame(requestSync);
  };
  // Discard the preview if the desktop, participant list or work area changes.
  const geometry=lines.map(d=>[key(d),d.edge,d.gap,d.start,d.end,d.min,d.max].join(':')).sort().join('|');
  useLayoutEffect(()=>{
    const cancel=()=>finish();
    window.addEventListener('blur',cancel);
    return ()=>{window.removeEventListener('blur',cancel);cancel();};
  },[owner,geometry]);

  const events=(...targets:Divider[])=>({
    onPointerDown(e:PointerEvent<HTMLDivElement>){
      if(e.button!==0||!e.isPrimary||current.current)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      current.current={pointer:e.pointerId,start:{clientX:e.clientX,clientY:e.clientY},lines:targets,
        gesture:windowGeometry.begin(owner,()=>finish())};
      setPositions(new Map(targets.map(line=>[key(line),line.edge])));
    },
    onPointerMove(e:PointerEvent<HTMLDivElement>){
      const drag=current.current;
      if(!drag||drag.pointer!==e.pointerId)return;
      const moved=adjusted(drag,e);
      setPositions(moved.positions);
      preview(moved.changes);
    },
    onPointerUp(e:PointerEvent<HTMLDivElement>){if(current.current?.pointer===e.pointerId)finish(e);},
    onPointerCancel(){finish();},onLostPointerCapture(){finish();},
  });
  const x=lines.find(d=>d.axis==='x'&&full(d)),y=lines.find(d=>d.axis==='y'&&full(d));
  return <>{lines.map(line=>{
    const vertical=line.axis==='x',length=line.end-line.start,position=edge(line);
    const place=(px:number)=>{if(!current.current)commit(moveDivider(line,px).changes);};
    const active=positions?.has(key(line));
    return <div key={key(line)} role="separator" aria-label={vertical?'调整左右窗口宽度':'调整上下窗口高度'}
      aria-orientation={vertical?'vertical':'horizontal'} tabIndex={0}
      aria-valuenow={position} aria-valuemin={line.min} aria-valuemax={line.max}
      aria-valuetext={position+' 像素'} title="拖动调整相邻窗口 · 双击均分"
      className={'snap-divider'+(active?' is-dragging':'')}
      style={{zIndex:line.layer,visibility:positions&&!active?'hidden':undefined,...(vertical?
        {left:position,top:line.start,width:line.gap,height:length}:
        {left:line.start,top:position,width:length,height:line.gap})}}
      onDoubleClick={()=>place(line.reset)}
      onKeyDown={e=>{
        const keys=vertical?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'];
        if(keys.includes(e.key)){
          e.preventDefault();
          place(line.edge+(keys[0]===e.key?-1:1)*(e.shiftKey?48:12));
        }else if(e.key==='Enter'||e.key==='Home'){e.preventDefault();place(line.reset);}
      }}
      {...events(line)}>
      <i/>{full(line)&&<i/>}
    </div>;
  })}
  {x&&y&&<div className="snap-intersection" title="拖动同时调整行高和列宽"
    style={{left:edge(x),top:edge(y),width:x.gap,height:y.gap,zIndex:Math.max(x.layer,y.layer),
      visibility:positions?.size===1?'hidden':undefined}} {...events(x,y)}/>}
  </>;
}
