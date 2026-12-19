import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {fitBounds,type Bounds} from '../desktop-model';
import type {AppWindow} from './desktop';
import {windowGeometry} from '../window-geometry';
import {requestSync} from '../vendor/liquid-surface';
import {availableLayouts,cellBounds,snapLayouts,type SnapTarget} from './snap-layout';
import './snap-layout.css';
import {snapEdge,splitGeometry,type Area,type Edge} from './workspace-model';

export function useDockEdge(auto:boolean) {
  const [shown,show]=useState(false);
  useEffect(()=>{
    show(false);
    if(!auto)return;
    let timer=0, open=false;
    const hide=()=>{open=false;show(false);timer=0;};
    const track=(e:PointerEvent)=>{
      if(e.buttons && e.pointerType!=='touch')return;
      const edge=e.clientY>=innerHeight-(e.pointerType==='touch'?10:3);
      if(edge|| (e.target instanceof Element && e.target.closest('.os-dock,.dock-context-menu,.work-picker'))){
        clearTimeout(timer);timer=0;
        if(!open){open=true;show(true);}
      } else if(open&&!timer)timer=window.setTimeout(hide,320);
    };
    const leave=()=>{clearTimeout(timer);hide();};
    window.addEventListener('pointermove',track,true);
    window.addEventListener('pointerdown',track,true);
    window.addEventListener('blur',leave);
    document.documentElement.addEventListener('pointerleave',leave);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener('pointermove',track,true);
      window.removeEventListener('pointerdown',track,true);
      window.removeEventListener('blur',leave);
      document.documentElement.removeEventListener('pointerleave',leave);
    };
  },[auto]);
  return auto && shown;
}

export function clientPoint(event:unknown){
  const e=event as MouseEvent & TouchEvent;
  return e.changedTouches?.[0] ?? e.touches?.[0] ?? e;
}

// Rnd stops emitting deltas at its parent bounds. Watch the pointer all the
// way to the edge so grabbing the middle of a title bar also works.
type Drop=Edge|SnapTarget|null;
export function useSnapPreview(area:Area,ratio:number) {
  const [drop,setDrop]=useState<Drop>(null);
  const [dragging,setDragging]=useState(false);
  const bar=useRef<HTMLDivElement>(null);
  const watching=useRef<AbortController|null>(null);
  const read=useRef<((event:unknown)=>Drop)|null>(null);
  const offset=useRef({top:0,left:0});
  const layouts=availableLayouts(area);
  useEffect(()=>()=>watching.current?.abort(),[]);
  const move=(e:unknown)=>{
    if(!read.current)return;
    const hit=read.current(e);
    setDrop(old=>old&&hit&&typeof old==='object'&&typeof hit==='object'&&old.index===hit.index&&old.layout===hit.layout?old:hit);
  };
  const start=(event:unknown,host:HTMLElement,pulling=false)=>{
    watching.current?.abort();
    const controller=new AbortController();
    watching.current=controller;
    const origin=clientPoint(event);
    const {top,left,width}=host.getBoundingClientRect();
    offset.current={top,left};
    let moved=false;
    read.current=e=>{
      const p=clientPoint(e);
      const distance=Math.hypot(p.clientX-origin.clientX,p.clientY-origin.clientY);
      if(!moved&&distance<=6)return null;
      if(!moved){moved=true;setDragging(true);}
      // Pointer capture belongs to the title bar. Hit-test the painted regions
      // directly so crossing the palette never interrupts a drag.
      const barRect=bar.current?.getBoundingClientRect();
      if(bar.current&&barRect&&distance>16&&p.clientY>=barRect.top&&p.clientY<=barRect.bottom){
        for(const cell of bar.current.querySelectorAll<HTMLElement>('[data-snap-slot]')){
          const r=cell.getBoundingClientRect();
          if(p.clientX>=r.left&&p.clientX<r.right&&p.clientY>=r.top&&p.clientY<r.bottom){
            const layout=snapLayouts.find(item=>item.id===cell.parentElement?.dataset.pattern);
            if(layout)return {layout,index:Number(cell.dataset.snapSlot)};
          }
        }
      }
      return snapEdge(p.clientX-left,p.clientY,width,top);
    };
    if(!pulling){
      const signal=controller.signal;
      for(const type of ['mousemove','touchmove'])document.addEventListener(type,move,{capture:true,signal});
      for(const type of ['blur','resize','touchcancel','pointercancel'])window.addEventListener(type,()=>finish(),{signal});
    }
  };
  const finish=(event?:unknown)=>{
    const next=event&&read.current?read.current(event):null;
    watching.current?.abort();watching.current=null;read.current=null;setDrop(null);setDragging(false);
    return next;
  };
  const target=typeof drop==='object'?drop:null;
  const cell=target&&cellBounds(target,area);
  const edge=typeof drop==='string'?drop:null;
  const bounds=edge==='max'?{x:0,width:area.width}:edge?splitGeometry(area,ratio)[edge]:null;
  const preview=dragging&&createPortal(<>
    {bounds&&<div className="summit-snap" data-edge={edge} aria-hidden="true" style={{left:bounds.x+6,width:bounds.width-12}}/>}
    {cell&&<div className="snap-highlight" aria-hidden="true" style={{left:offset.current.left+cell.x,top:offset.current.top+cell.y,width:cell.width,height:cell.height}}/>}
    {layouts.length>0&&<div className="snap-ribbon" ref={bar} aria-hidden="true" style={{top:offset.current.top+10}}>
      <div className="snap-patterns">{layouts.map(layout=>
        <div key={layout.id} className="snap-pattern" data-pattern={layout.id} data-active={target?.layout===layout}
          style={{gridTemplateColumns:'repeat('+layout.columns+',1fr)',gridTemplateRows:'repeat('+layout.rows+',1fr)'}}>
          {layout.slots.map(([x,y,w,h],index)=><span key={index} data-snap-slot={index}
            data-selected={target?.layout===layout&&target.index===index}
            style={{gridColumn:(x+1)+' / span '+w,gridRow:(y+1)+' / span '+h}}/>)}
        </div>)}</div>
      <div className="snap-caption">{target?target.layout.name+' · 松手放入':'拖到上方格子，松手排列窗口'}</div>
    </div>}
  </>,document.body);
  return {start,move,finish,preview};
}

export const titlebarControls='button,summary,details,input,select,textarea,a,[role=menu],[role=button],[role=slider],[role=tab],[contenteditable]';

// Tiled windows normally have no free travel in Rnd. Detach only after a
// deliberate drag. Keep their previous mode intact until release or Escape.
export function usePullWindow(model:AppWindow,area:Area,minimum:Area,snap:ReturnType<typeof useSnapPreview>,place:(id:string,target:SnapTarget)=>void,
  change:(id:string,value:Partial<AppWindow>)=>void) {
  const [bounds,setBounds]=useState<Bounds|null>(null);
  const cleanup=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>cleanup.current?.(),[model.id,model.mode,model.minimized]);
  const begin=(e:React.PointerEvent<HTMLDivElement>)=>{
    const node=e.target as Element, title=node.closest<HTMLElement>('.os-titlebar');
    if(!title||model.mode==='normal'||!e.isPrimary||e.button!==0||node.closest(titlebarControls))return;
    cleanup.current?.();
    const host=title.closest<HTMLElement>('.os-window-area');
    if(!host)return;
    const {left,width}=title.getBoundingClientRect();
    const {clientX:x,clientY:y,pointerId}=e, offset=(x-left)/width;
    const original=fitBounds(model.normal,area,minimum);
    const controller=new AbortController(),options={capture:true,signal:controller.signal};
    let drag:ReturnType<typeof windowGeometry.begin>|undefined, frame=0;
    const cancel=()=>{
      controller.abort();cancelAnimationFrame(frame);
      if(title.hasPointerCapture(pointerId))title.releasePointerCapture(pointerId);
      if(drag){drag.finish();snap.finish();setBounds(null);requestSync();}
      cleanup.current=null;
    };
    cleanup.current=cancel;
    const position=(p:PointerEvent)=>fitBounds({...original,x:Math.round(p.clientX-original.width*offset),y:Math.round(p.clientY-y)},area,minimum);
    window.addEventListener('pointermove',p=>{
      if(p.pointerId!==pointerId)return;
      if(!drag){
        if(Math.hypot(p.clientX-x,p.clientY-y)<7)return;
        title.setPointerCapture(pointerId);
        drag=windowGeometry.begin(model.id,cancel);
        snap.start(e,host,true);
      }
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{setBounds(position(p));snap.move(p);requestSync();});
    },options);
    window.addEventListener('pointerup',p=>{
      if(p.pointerId!==pointerId)return;
      if(drag&&!drag.cancelled){
        const mode=snap.finish(p),bounds=position(p);
        if(mode&&typeof mode==='object')place(model.id,mode);
        else change(model.id,mode?{mode}:{mode:'normal',bounds,normal:bounds});
      }
      cancel();
    },options);
    window.addEventListener('pointercancel',p=>{if(p.pointerId===pointerId)cancel();},options);
    // Pressing the title bar blurs the focused input or drawer. Capturing
    // descendant blur here would cancel the pull before the first move.
    window.addEventListener('blur',cancel,{signal:controller.signal});
    window.addEventListener('resize',cancel,{signal:controller.signal});
  };
  return {bounds,begin};
}

export function SplitHandle({area,ratio,change,owner,layer}:{area:Area;ratio:number;change:(value:number)=>void;owner:string;layer:number}) {
  const {left,width,gap,minimum}=splitGeometry(area,ratio);
  const gesture=useRef<ReturnType<typeof windowGeometry.begin>|null>(null);
  const grab=useRef(0),pending=useRef(0);
  const [dragging,setDragging]=useState(false);
  const finish=(cancel=false)=>{
    const active=gesture.current;
    if(!active)return;
    gesture.current=null;
    if(cancel||active.cancelled)active.restore();
    active.finish();setDragging(false);requestSync();
  };
  useEffect(()=>()=>{
    cancelAnimationFrame(pending.current);gesture.current?.finish();
  },[]);
  const move=(px:number)=>{
    if(gesture.current?.cancelled || !width)return;
    change(Math.min(width-minimum,Math.max(minimum,px))/width);
  };
  return <div role="separator" aria-label="调整分屏比例" aria-orientation="vertical"
    aria-valuenow={Math.round(left.width*100/width)} aria-valuemin={Math.round(minimum*100/width)}
    aria-valuemax={100-Math.round(minimum*100/width)} tabIndex={0}
    className={'summit-divider'+(dragging?' is-dragging':'')} title="拖动调整分屏 · 双击恢复均分"
    style={{left:left.width,width:gap,zIndex:layer}}
    onDoubleClick={()=>change(.5)}
    onKeyDown={e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();move(left.width+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?48:12));
      }else if(e.key==='Enter'||e.key==='Home'){e.preventDefault();change(.5);}
    }}
    onPointerDown={e=>{
      if(e.button!==0||gesture.current)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      grab.current=e.clientX-left.width;
      gesture.current=windowGeometry.begin(owner,()=>{
        cancelAnimationFrame(pending.current);change(ratio);setDragging(false);
      });
      setDragging(true);
    }}
    onPointerMove={e=>{
      if(!dragging||!e.currentTarget.hasPointerCapture(e.pointerId))return;
      const px=e.clientX-grab.current;
      cancelAnimationFrame(pending.current);
      pending.current=requestAnimationFrame(()=>move(px));
    }}
    onPointerUp={e=>{
      if(!gesture.current)return;
      cancelAnimationFrame(pending.current);move(e.clientX-grab.current);finish();
    }}
    onPointerCancel={()=>finish(true)} onLostPointerCapture={()=>finish(true)}>
    <span aria-hidden="true">{dragging?Math.round(left.width*100/width)+'%':''}</span>
  </div>;
}
