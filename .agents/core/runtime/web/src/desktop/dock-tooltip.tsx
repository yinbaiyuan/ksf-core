import {createContext,useContext,useEffect,useId,useLayoutEffect,useRef,useState,type PointerEvent,type FocusEvent,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {useHostTheme} from '../components/host-theme';
import {DesktopScreen} from './dock-system-icons';

type Hint={id:string;anchor:HTMLButtonElement;name:string};
type Hints={active?:string;show:(hint:Hint,instant:boolean)=>void;hide:(id:string,linger?:boolean)=>void};
const Context=createContext<Hints|null>(null);

// One portal for the whole tray. Bridge the gaps between buttons without
// committing to a tooltip when the pointer merely crosses the tray.
export function DockHints({motion,children}:{motion:boolean;children:ReactNode}){
 const [hint,setHint]=useState<Hint|null>(null);
 const node=useRef<HTMLSpanElement>(null), timer=useRef<number|undefined>(undefined);
 const target=useRef<string|null>(null);
 const theme=useHostTheme();
 const clear=()=>{window.clearTimeout(timer.current);target.current=null;setHint(null);};
 const show=(next:Hint,instant:boolean)=>{
  window.clearTimeout(timer.current);
  target.current=next.id;
  if(instant||hint)setHint(next);
  else timer.current=window.setTimeout(()=>setHint(next),160);
 };
 const hide=(id:string,linger=false)=>{
  if(target.current!==id)return;
  window.clearTimeout(timer.current);
  if(linger&&hint)timer.current=window.setTimeout(clear,85);
  else clear();
 };
 useEffect(()=>{
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')clear();};
  window.addEventListener('keydown',escape);
  window.addEventListener('scroll',clear,true);
  window.addEventListener('resize',clear);
  window.addEventListener('blur',clear);
  return ()=>{
   window.clearTimeout(timer.current);
   window.removeEventListener('keydown',escape);
   window.removeEventListener('scroll',clear,true);
   window.removeEventListener('resize',clear);
   window.removeEventListener('blur',clear);
  };
 },[]);
 useLayoutEffect(()=>{
  const tip=node.current;
  if(!tip||!hint)return;
  const place=()=>{
   const b=hint.anchor.getBoundingClientRect(), half=tip.offsetWidth/2;
   const top=hint.anchor.closest('.os-dock')?.getBoundingClientRect().top??b.top;
   tip.style.left=Math.max(8+half,Math.min(b.left+b.width/2,innerWidth-8-half))+'px';
   tip.style.bottom=Math.min(innerHeight-8-tip.offsetHeight,innerHeight-top+8)+'px';
  };
  place();
  const observer=new ResizeObserver(place);observer.observe(tip);observer.observe(hint.anchor);
  return ()=>observer.disconnect();
 },[hint]);
 return <Context.Provider value={{active:hint?.id,show,hide}}>
  {children}
  {hint&&createPortal(<span ref={node} id={hint.id} className={'dock-tooltip is-floating host-surface '+theme} data-motion={motion} role="tooltip">{hint.name}</span>,document.body)}
 </Context.Provider>;
}

export function useDockTooltip(trigger:RefObject<HTMLButtonElement|null>,name:string,disabled=false){
 const ctx=useContext(Context)!;
 const id=useId()+'-tooltip';
 const hide=()=>ctx.hide(id);
 const show=(instant:boolean)=>{if(!disabled&&trigger.current)ctx.show({id,anchor:trigger.current,name},instant);};
 useLayoutEffect(()=>{if(disabled)hide();return hide;},[disabled,id,name]);
 return {id,visible:ctx.active===id&&!disabled,hide,events:{
  onPointerEnter:(e:PointerEvent)=>{if(!e.buttons&&e.pointerType!=='touch')show(false);},
  onPointerLeave:()=>ctx.hide(id,true),onPointerDown:hide,onBlur:hide,
  onFocus:(e:FocusEvent)=>{if(e.currentTarget.matches(':focus-visible'))show(true);}
 }};
}

export function DockLauncherButton({anchor,open,toggle,children}:{anchor:RefObject<HTMLButtonElement|null>;open:boolean;toggle:()=>void;children:ReactNode}){
 const tip=useDockTooltip(anchor,'所有应用',open);
 return <button ref={anchor} type="button" className="dock-item" aria-label="所有应用" aria-describedby={tip.visible?tip.id:undefined} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?'ksf-application-launcher':undefined}
  {...tip.events} onClick={()=>{tip.hide();toggle();}}>{children}</button>;
}

export function DockDesktopButton({desktop,canRestore,toggle}:{desktop:boolean;canRestore:boolean;toggle:()=>void}){
 const anchor=useRef<HTMLButtonElement>(null);
 const tip=useDockTooltip(anchor,canRestore?'恢复窗口':'显示桌面');
 return <button ref={anchor} className={'dock-item'+(desktop?' selected':'')} aria-label="显示桌面" aria-pressed={desktop}
   aria-describedby={tip.visible?tip.id:undefined} {...tip.events} onClick={()=>{tip.hide();toggle();}}>
   <span className="desktop-icon"><DesktopScreen/></span>
 </button>;
}
