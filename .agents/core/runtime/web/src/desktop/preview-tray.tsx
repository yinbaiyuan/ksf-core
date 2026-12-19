import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState,type PointerEvent,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {dockPreviewColumns,dockPreviewLeft} from './workspace-model';

type Side='top'|'dock';
let dismissPrevious:(()=>void)|undefined;

// The trigger and the tray live in different DOM trees. Keep the space between
// them traversable, without introducing an invisible hit area over nearby icons.
export function usePreviewTray(trigger:RefObject<HTMLElement|null>,enabled:boolean,side:Side){
  const id=useId();
  const tray=useRef<HTMLDivElement>(null);
  const timer=useRef<number|undefined>(undefined);
  const keyboard=useRef(false);
  const [open,setOpen]=useState(false);
  const focusTrigger=useCallback(()=>{
    const anchor=trigger.current;
    (anchor?.querySelector<HTMLElement>('button[aria-current=true]')??anchor)?.focus({preventScroll:true});
  },[trigger]);
  const cancel=()=>window.clearTimeout(timer.current);
  const hide=useCallback(()=>{
    cancel();
    keyboard.current=false;
    setOpen(false);
    if(dismissPrevious===hide)dismissPrevious=undefined;
  },[]);
  const show=(focus=false)=>{
    cancel();
    if(!enabled||!trigger.current)return;
    if(dismissPrevious!==hide)dismissPrevious?.();
    dismissPrevious=hide;
    keyboard.current=focus;
    setOpen(true);
    if(focus)requestAnimationFrame(()=>{
      const el=tray.current;
      (el?.querySelector<HTMLButtonElement>('button[aria-current=true]')??el?.querySelector('button:enabled'))?.focus();
    });
  };
  const leave=()=>{
    cancel();
    if(!keyboard.current)timer.current=window.setTimeout(hide,230);
  };
  const enter=(event:PointerEvent)=>{
    if(event.pointerType==='touch'||event.buttons||!enabled)return;
    cancel();
    if(!open)timer.current=window.setTimeout(()=>show(),160);
  };
  useEffect(()=>{if(!enabled)hide();},[enabled,hide]);
  useEffect(()=>()=>{cancel();if(dismissPrevious===hide)dismissPrevious=undefined;},[hide]);
  useLayoutEffect(()=>{
    const el=tray.current,button=trigger.current;
    if(!open||!el||!button)return;
    const place=()=>{
      const rect=button.getBoundingClientRect();
      if(side==='top'){
        el.style.left=Math.max(8,Math.min(rect.right-el.offsetWidth,innerWidth-el.offsetWidth-8))+'px';
        el.style.top=rect.bottom+7+'px';
      }else{
        const iconCenter=rect.left+rect.width/2;
        const gallery=el.querySelector<HTMLElement>('.work-gallery');
        const active=gallery?.querySelector<HTMLElement>('.work-tile[aria-current=true]');
        if(gallery&&active){
          const style=getComputedStyle(gallery);
          const index=[...gallery.querySelectorAll('.work-tile')].indexOf(active);
          const columns=dockPreviewColumns(Number(style.getPropertyValue('--columns')),index,iconCenter,
            innerWidth,parseFloat(style.getPropertyValue('--tile-width')));
          gallery.style.setProperty('--fit-columns',String(columns));
        }else gallery?.style.removeProperty('--fit-columns');
        const picker=el.getBoundingClientRect();
        const tile=active?.getBoundingClientRect();
        const center=tile?tile.left-picker.left+tile.width/2:undefined;
        el.style.left=dockPreviewLeft(iconCenter,picker.width,innerWidth,center)+'px';
        el.style.bottom=innerHeight-rect.top+9+'px';
      }
    };
    place();
    const observer=new ResizeObserver(place);
    observer.observe(el);
    observer.observe(button);
    // Switching or reordering desktops may move the current tile without resizing the picker.
    const changes=side==='dock'?new MutationObserver(place):null;
    changes?.observe(el,{subtree:true,childList:true,attributeFilter:['aria-current']});
    const current=el.querySelector<HTMLElement>('[aria-current=true]');
    current?.scrollIntoView({block:'nearest'});
    const outside=(event:Event)=>{
      const target=event.target as Node;
      if(!el.contains(target)&&!button.contains(target))hide();
    };
    const esc=(event:KeyboardEvent)=>{
      if(event.key!=='Escape')return;
      event.preventDefault();event.stopPropagation();
      const restore=el.contains(document.activeElement);
      hide();
      if(restore)focusTrigger();
    };
    document.addEventListener('keydown',esc,true);
    document.addEventListener('focusin',outside);
    document.addEventListener('pointerdown',outside,true);
    window.addEventListener('blur',hide);
    window.addEventListener('resize',place);
    return ()=>{
      observer.disconnect();
      changes?.disconnect();
      document.removeEventListener('keydown',esc,true);
      document.removeEventListener('focusin',outside);
      document.removeEventListener('pointerdown',outside,true);
      window.removeEventListener('blur',hide);
      window.removeEventListener('resize',place);
    };
  },[open,trigger,side,hide,focusTrigger]);
  const render=(title:string,children:ReactNode)=>open&&enabled&&createPortal(
    <div ref={tray} id={id} role={side==='dock'?'menu':'dialog'} aria-label={title}
      className={'work-tray '+(side==='dock'?'work-picker':'work-switcher')}
      onPointerEnter={()=>{keyboard.current=false;cancel();}} onPointerLeave={leave}
      onClick={e=>{if((e.target as Element).closest('button'))hide();}}
      onKeyDown={e=>{
        if(e.key==='Tab'){
          const actions=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('.work-layout-corner button:enabled')];
          const current=e.currentTarget.querySelector<HTMLButtonElement>('button[aria-current=true]');
          if(current&&actions.length){
            const order=[current,...actions],at=order.indexOf(document.activeElement as HTMLButtonElement);
            const next=order[at+(e.shiftKey?-1:1)];
            if(at>=0&&next){e.preventDefault();keyboard.current=true;next.focus();return;}
          }
          hide();focusTrigger();return;
        }
        if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        keyboard.current=true;
        const buttons=[...e.currentTarget.querySelectorAll<HTMLButtonElement>(side==='top'?'.work-tile:enabled':'button:enabled')];
        const i=buttons.findIndex(b=>b===document.activeElement||b.closest('.work-current-tile')?.contains(document.activeElement));
        const cols=side==='top'?getComputedStyle(e.currentTarget.querySelector('.work-gallery')!).gridTemplateColumns.split(' ').length:1;
        const step=e.key==='ArrowUp'?-cols:e.key==='ArrowDown'?cols:e.key==='ArrowLeft'?-1:1;
        buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,i+step))]?.focus();
      }}>{children}</div>,document.body);
  return {id,open,show,hide,render,focusTrigger,events:{onPointerEnter:enter,onPointerLeave:leave}};
}
