import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {fitBounds,type Bounds} from '../desktop-model';
import type {AppWindow} from './desktop';
import {windowGeometry} from '../window-geometry';
import {requestSync} from '../vendor/liquid-surface';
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
      if(edge|| (e.target instanceof Element && e.target.closest('.os-dock,.dock-context-menu'))){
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
export function useSnapPreview(area:Area,ratio:number) {
  const [edge,setEdge]=useState<Edge|null>(null);
  const watching=useRef<AbortController|null>(null);
  const read=useRef<((event:unknown)=>Edge|null)|null>(null);
  useEffect(()=>()=>watching.current?.abort(),[]);
  const start=(event:unknown,host:HTMLElement)=>{
    watching.current?.abort();
    const controller=new AbortController();
    watching.current=controller;
    const origin=clientPoint(event);
    const {top,width}=host.getBoundingClientRect();
    const match=(event:unknown)=>{
      const point=clientPoint(event);
      return Math.hypot(point.clientX-origin.clientX,point.clientY-origin.clientY)>6
        ?snapEdge(point.clientX,point.clientY,width,top):null;
    };
    read.current=match;
    const update=(e:Event)=>setEdge(match(e));
    for(const type of ['mousemove','touchmove'])document.addEventListener(type,update,{capture:true,signal:controller.signal});
  };
  const finish=(event?:unknown)=>{
    const next=event && read.current ? read.current(event) : null;
    watching.current?.abort();watching.current=null;read.current=null;setEdge(null);
    return next;
  };
  const bounds=edge==='max'?{x:0,width:area.width}:edge?splitGeometry(area,ratio)[edge]:null;
  const preview=bounds && createPortal(<div className="summit-snap" data-edge={edge} aria-hidden="true"
    style={{left:bounds.x+6,width:bounds.width-12}}/>,document.body);
  return {start,finish,preview,setEdge};
}

export const titlebarControls='button,summary,details,input,select,textarea,a,[role=menu],[role=button],[role=slider],[role=tab],[contenteditable]';

// Tiled windows normally have no free travel in Rnd. Detach only after a
// deliberate drag. Keep their previous mode intact until release or Escape.
export function usePullWindow(model:AppWindow,area:Area,minimum:Area,setEdge:(edge:Edge|null)=>void,
  change:(id:string,value:Partial<AppWindow>)=>void) {
  const [bounds,setBounds]=useState<Bounds|null>(null);
  const cleanup=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>cleanup.current?.(),[model.id,model.mode,model.minimized]);
  const begin=(e:React.PointerEvent<HTMLDivElement>)=>{
    const node=e.target as Element, title=node.closest<HTMLElement>('.os-titlebar');
    if(!title||model.mode==='normal'||!e.isPrimary||e.button!==0||node.closest(titlebarControls))return;
    cleanup.current?.();
    const {left,top,width}=title.getBoundingClientRect();
    const {clientX:x,clientY:y,pointerId}=e, offset=(x-left)/width;
    const original=fitBounds(model.normal,area,minimum);
    const controller=new AbortController(),options={capture:true,signal:controller.signal};
    let drag:ReturnType<typeof windowGeometry.begin>|undefined, frame=0;
    const cancel=()=>{
      controller.abort();cancelAnimationFrame(frame);
      if(title.hasPointerCapture(pointerId))title.releasePointerCapture(pointerId);
      if(drag){drag.finish();setEdge(null);setBounds(null);requestSync();}
      cleanup.current=null;
    };
    cleanup.current=cancel;
    const position=(p:PointerEvent)=>fitBounds({...original,x:Math.round(p.clientX-original.width*offset),y:Math.round(p.clientY-y)},area,minimum);
    const edge=(p:PointerEvent)=>snapEdge(p.clientX,p.clientY,area.width,Math.floor(top));
    window.addEventListener('pointermove',p=>{
      if(p.pointerId!==pointerId)return;
      if(!drag){
        if(Math.hypot(p.clientX-x,p.clientY-y)<7)return;
        title.setPointerCapture(pointerId);
        drag=windowGeometry.begin(model.id,cancel);
      }
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{setBounds(position(p));setEdge(edge(p));requestSync();});
    },options);
    window.addEventListener('pointerup',p=>{
      if(p.pointerId!==pointerId)return;
      if(drag&&!drag.cancelled){
        const mode=edge(p),bounds=position(p);
        change(model.id,mode?{mode}:{mode:'normal',bounds,normal:bounds});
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
