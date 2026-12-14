import {useEffect,useRef,type HTMLAttributes} from 'react';
import {dragMinutes} from './time-model';

type Drag={id:number;y:number;start:number;last:number;moved:boolean};
export function useMinuteDrag(enabled:boolean,clock:number,minutes:Map<number,number[]>,
 set:(time:number,commit:boolean)=>void):HTMLAttributes<HTMLDivElement>{
 const drag=useRef<Drag|null>(null),blockClick=useRef(false);
 useEffect(()=>{if(!enabled)drag.current=null;},[enabled]);
 if(!enabled)return {};
 return {
  style:{touchAction:'none',userSelect:'none',cursor:'ns-resize'},
  onPointerDown:e=>{
    blockClick.current=false;
    if(e.button!==0||!e.isPrimary||!(e.target as Element).closest('button:enabled'))return;
    drag.current={id:e.pointerId,y:e.clientY,start:clock,last:clock,moved:false};
  },
  onPointerMove:e=>{
    const d=drag.current;
    if(!d||d.id!==e.pointerId||!e.buttons)return;
    const distance=d.y-e.clientY;
    if(!d.moved&&Math.abs(distance)<6)return;
    if(!d.moved){d.moved=true;e.currentTarget.setPointerCapture(e.pointerId);}
    const next=dragMinutes(d.start,Math.round(distance/28),minutes);
    if(next!==d.last){set(next,false);d.last=next;}
  },
  onPointerUp:e=>{
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    drag.current=null;
    if(d.moved){blockClick.current=true;if(d.last!==d.start)set(d.last,true);}
  },
  onClickCapture:e=>{if(blockClick.current&&e.detail){e.preventDefault();e.stopPropagation();blockClick.current=false;}},
  onLostPointerCapture:e=>{const d=drag.current;if(d?.id===e.pointerId){drag.current=null;if(d.moved)set(d.start,false);}},
  onPointerCancel:()=>{const d=drag.current;drag.current=null;if(d?.moved)set(d.start,false);},
 };
}
