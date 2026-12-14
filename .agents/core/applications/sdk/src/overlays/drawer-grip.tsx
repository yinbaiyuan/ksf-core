import {useLayoutEffect,useRef} from 'react';
import {useWindowContext} from '../window-context';

type Side='start'|'end'|'top'|'bottom';
interface Gesture {id:number;panel:HTMLElement;origin:number;size:number;sign:number;distance:number}
export function DrawerGrip({side,enabled,requestClose}:{side:Side;enabled:boolean;requestClose:()=>Promise<unknown>}){
  const context=useWindowContext(),active=enabled&&context.active&&context.enabled;
  const gesture=useRef<Gesture|null>(null),pending=useRef(false);
  const horizontal=side==='start'||side==='end';
  function release(){
    const g=gesture.current;
    if(!g)return;
    gesture.current=null;
    g.panel.removeAttribute('data-drag-dismiss');
    g.panel.style.removeProperty('--ksf-grip-offset');
  }
  useLayoutEffect(()=>release,[side,active]);
  return <span aria-hidden="true" data-side={side} className="ksf-drawer-grip"
    onPointerDown={event=>{
      if(!active||!event.isPrimary||event.button!==0||pending.current||gesture.current)return;
      const node=event.currentTarget,panel=node.closest<HTMLElement>('.ksf-dialog-panel');
      if(!panel)return;
      event.preventDefault();
      const sign=(side==='start'||side==='top'?-1:1)*(horizontal&&panel.matches(':dir(rtl)')?-1:1);
      gesture.current={id:event.pointerId,panel,sign,distance:0,size:horizontal?panel.clientWidth:panel.clientHeight,
        origin:horizontal?event.clientX:event.clientY};
      node.setPointerCapture(event.pointerId);
      panel.dataset.dragDismiss='true';
    }}
    onPointerMove={event=>{
      const g=gesture.current;
      if(!g||event.pointerId!==g.id)return;
      const travel=g.sign*((horizontal?event.clientX:event.clientY)-g.origin);
      g.distance=Math.min(g.size*.7,Math.max(0,travel));
      const offset=g.distance*g.sign+'px';
      g.panel.style.setProperty('--ksf-grip-offset',horizontal?offset+' 0':'0 '+offset);
    }}
    onPointerUp={event=>{
      const g=gesture.current;
      if(!g||event.pointerId!==g.id)return;
      const dismiss=g.distance>=Math.min(96,g.size*.27);
      release();
      if(active&&dismiss&&!pending.current){
        pending.current=true;
        void requestClose().finally(()=>{pending.current=false;});
      }
    }}
    onLostPointerCapture={release} onPointerCancel={release}
  />;
}
