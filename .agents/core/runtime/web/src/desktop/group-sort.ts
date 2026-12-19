import {useLayoutEffect,useRef,type PointerEvent} from 'react';
import type {DesktopPreferences} from '../desktop-model';

type Drag={pointer:number;from:number;to:number;start:number;active:boolean;rows:HTMLElement[];scroll:HTMLElement;top:number;frame:number};

export function useGroupSort(value:DesktopPreferences,disabled:boolean,change:(next:DesktopPreferences)=>void){
  const drag=useRef<Drag|null>(null), suppress=useRef(false);
  const order=JSON.stringify(value.groups.map(g=>g.id));
  const move=(from:number,to:number)=>{
    if(disabled||from===to||to<0||to>=value.groups.length)return;
    const groups=value.groups.slice();
    groups.splice(to,0,...groups.splice(from,1));
    change({...value,groups});
  };
  function finish(commit=false){
    const d=drag.current;
    if(!d)return;
    drag.current=null;
    cancelAnimationFrame(d.frame);
    if(!d.active)return;
    for(const row of d.rows){
      row.style.removeProperty('translate');
      delete row.dataset.sorting;
    }
    if(commit)move(d.from,d.to);
  }
  useLayoutEffect(()=>{
    const cancel=()=>finish();
    const escape=(e:KeyboardEvent)=>{
      if(drag.current?.active&&e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();cancel();
      }
    };
    window.addEventListener('keydown',escape,true);
    window.addEventListener('blur',cancel);
    return ()=>{cancel();window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',cancel);};
  },[order,disabled]);
  function track(d:Drag,y:number){
    cancelAnimationFrame(d.frame);
    const {rows,from,scroll}=d;
    const box=scroll.getBoundingClientRect();
    const step=y<box.top+28?-10:y>box.bottom-28?10:0;
    if(step){
      const old=scroll.scrollTop;
      scroll.scrollTop+=step;
      if(old!==scroll.scrollTop)d.frame=requestAnimationFrame(()=>track(d,y));
    }
    const source=rows[from],dy=y-d.start+scroll.scrollTop-d.top;
    const center=source.offsetTop+source.offsetHeight/2+dy;
    const distance=(r:HTMLElement)=>Math.abs(center-r.offsetTop-r.offsetHeight/2);
    d.to=rows.reduce((best,r,i)=>distance(r)<distance(rows[best])?i:best,from);
    const gap=rows[1].offsetTop-rows[0].offsetTop-rows[0].offsetHeight;
    const stride=source.offsetHeight+gap;
    const last=rows[rows.length-1];
    const offset=Math.max(rows[0].offsetTop-source.offsetTop,Math.min(dy,last.offsetTop+last.offsetHeight-source.offsetTop-source.offsetHeight));
    rows.forEach((row,i)=>{
      const shift=i===from?offset:i>from&&i<=d.to?-stride:i<from&&i>=d.to?stride:0;
      row.dataset.sorting=i===from?'drag':'peer';
      row.style.translate='0 '+shift+'px';
    });
  }
  return {
    onPointerDown(e:PointerEvent<HTMLDivElement>){
      if(!e.isPrimary||e.button!==0||drag.current)return;
      suppress.current=false;
      const target=e.target as HTMLElement;
      if(disabled||value.groups.length<2||target.closest('.group-row-actions'))return;
      const row=target.closest<HTMLElement>('.settings-group-row');
      if(!row||!e.currentTarget.contains(row))return;
      const rows=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.settings-group-row'));
      const from=rows.indexOf(row);
      if(from<0)return;
      let scroll:HTMLElement=e.currentTarget;
      while(scroll.parentElement&&!/auto|scroll/.test(getComputedStyle(scroll).overflowY))scroll=scroll.parentElement;
      (target.closest('.group-select')??row).setPointerCapture(e.pointerId);
      drag.current={pointer:e.pointerId,from,to:from,start:e.clientY,top:scroll.scrollTop,scroll,rows,active:false,frame:0};
    },
    onPointerMove(e:PointerEvent<HTMLDivElement>){
      const d=drag.current;
      if(!d||d.pointer!==e.pointerId||(!d.active&&Math.abs(e.clientY-d.start)<5))return;
      suppress.current=d.active=true;
      track(d,e.clientY);
    },
    onPointerUp(e:PointerEvent<HTMLDivElement>){if(drag.current?.pointer===e.pointerId)finish(true);},
    onLostPointerCapture(e:PointerEvent<HTMLDivElement>){if(drag.current?.pointer===e.pointerId)finish();},
    onPointerCancel(){finish();},
    onClickCapture(e:React.MouseEvent){
      if(suppress.current&&e.detail){e.preventDefault();e.stopPropagation();suppress.current=false;}
    },
    onKeyDown(e:React.KeyboardEvent){
      if(!e.altKey||drag.current||!['ArrowUp','ArrowDown'].includes(e.key))return;
      const btn=(e.target as HTMLElement).closest('.group-select');
      if(!btn)return;
      e.preventDefault();
      const from=Array.from(e.currentTarget.querySelectorAll('.group-select')).indexOf(btn);
      if(from>=0)move(from,from+(e.key==='ArrowUp'?-1:1));
    }
  };
}
