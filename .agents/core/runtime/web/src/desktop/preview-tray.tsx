import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState,type PointerEvent,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {dockPreviewColumns,dockPreviewLeft} from './workspace-model';

type Side='top'|'dock';
let visible:{side:Side;tray:RefObject<HTMLDivElement|null>;hide:()=>void}|undefined;

// The trigger and the tray live in different DOM trees. Keep the space between
// them traversable, without introducing an invisible hit area over nearby icons.
export function usePreviewTray(trigger:RefObject<HTMLElement|null>,enabled:boolean,side:Side,motion:boolean){
  const id=useId();
  const tray=useRef<HTMLDivElement>(null);
  const timer=useRef<number|undefined>(undefined);
  const keyboard=useRef(false);
  const previous=useRef<DOMRect|null>(null);
  const [open,setOpen]=useState(false);
  const focusTrigger=useCallback(()=>{
    const anchor=trigger.current;
    (anchor?.querySelector<HTMLElement>('button[aria-current=true]')??anchor)?.focus({preventScroll:true});
  },[trigger]);
  const cancel=()=>{
    window.clearTimeout(timer.current);
    tray.current?.removeAttribute('data-leaving');
  };
  const hide=useCallback(()=>{
    cancel();
    keyboard.current=false;
    setOpen(false);
    if(visible?.hide===hide)visible=undefined;
  },[]);
  const show=(focus=false)=>{
    cancel();
    if(!enabled||!trigger.current)return;
    if(visible?.hide!==hide){
      // Keep only the outgoing geometry. The old menu loses its hit targets
      // and keyboard handlers as soon as the new app takes over.
      previous.current=!focus&&side==='dock'&&visible?.side==='dock'
        ?visible.tray.current?.getBoundingClientRect()??null:null;
      visible?.hide();
      visible={side,tray,hide};
    }
    keyboard.current=focus;
    setOpen(true);
    if(focus)requestAnimationFrame(()=>{
      const el=tray.current;
      (el?.querySelector<HTMLButtonElement>('button[aria-current=true]')??el?.querySelector('button:enabled'))?.focus();
    });
  };
  const leave=()=>{
    cancel();
    if(keyboard.current||!open)return;
    // Allow diagonal travel. Only pointer dismissal animates, so clicks and
    // Escape still release the overlay immediately. Re-entry reverses the fade.
    timer.current=window.setTimeout(()=>{
      if(!tray.current||!motion||matchMedia('(prefers-reduced-motion: reduce)').matches){hide();return;}
      tray.current.dataset.leaving='true';
      timer.current=window.setTimeout(hide,120);
    },140);
  };
  const enter=(event:PointerEvent)=>{
    if(event.pointerType==='touch'||event.buttons||!enabled)return;
    cancel();
    // A brief dwell filters fly-bys. Once browsing, follow the next icon
    // before the outgoing preview starts fading.
    const delay=side==='top'?65:visible?.side==='dock'?32:85;
    if(!open)timer.current=window.setTimeout(()=>show(),delay);
  };
  useEffect(()=>{if(!enabled)hide();},[enabled,hide]);
  useEffect(()=>()=>{cancel();if(visible?.hide===hide)visible=undefined;},[hide]);
  useLayoutEffect(()=>{
    const el=tray.current,button=trigger.current;
    if(!open||!el||!button)return;
    const from=previous.current;
    if(from)el.dataset.follow='true';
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
          const limit=Number(style.getPropertyValue('--columns'));
          const columns=dockPreviewColumns(limit,index,iconCenter,
            innerWidth,parseFloat(style.getPropertyValue('--tile-width')));
          if(columns===limit)gallery.style.removeProperty('--fit-columns');
          else gallery.style.setProperty('--fit-columns',String(columns));
        }else gallery?.style.removeProperty('--fit-columns');
        const picker=el.getBoundingClientRect();
        const tile=active?.getBoundingClientRect();
        // ResizeObserver can fire mid-zoom. Use unscaled distances for layout,
        // then anchor the animation at the icon even when clamped to the edge.
        const width=el.offsetWidth;
        const center=tile&&picker.width?(tile.left-picker.left+tile.width/2)*width/picker.width:undefined;
        const left=dockPreviewLeft(iconCenter,width,innerWidth,center);
        // Finish measuring before writing placement or animation styles.
        if(previous.current){
          const dx=previous.current.left-left;
          if(Math.abs(previous.current.width-width)<1&&Math.abs(previous.current.height-el.offsetHeight)<1&&Math.abs(dx)<120){
            el.style.setProperty('--follow-x',dx+'px');
          }
          previous.current=null;
        }
        el.style.left=left+'px';
        el.style.setProperty('--dock-origin',iconCenter-left+'px');
        el.style.bottom=innerHeight-rect.top+9+'px';
      }
    };
    place();
    const observer=new ResizeObserver(place);
    observer.observe(el);
    observer.observe(button);
    // Switching or reordering desktops may move the current tile without resizing the picker.
    const changes=side==='dock'?new MutationObserver(records=>{
      if(records.some(r=>r.type==='attributes'||r.target===el||(r.target as Element).classList.contains('work-gallery')))place();
    }):null;
    changes?.observe(el,{subtree:true,childList:true,attributeFilter:['aria-current']});
    const gallery=el.querySelector<HTMLElement>('.work-gallery');
    if(gallery&&gallery.scrollHeight>gallery.clientHeight){
      gallery.querySelector<HTMLElement>('[aria-current=true]')?.scrollIntoView({block:'nearest'});
    }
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
    <div ref={tray} id={id} role={side==='dock'?'menu':'dialog'} aria-label={title} data-motion={motion||undefined}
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
