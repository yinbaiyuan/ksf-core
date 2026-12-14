import {objectFinish} from './summit-objects';
import {summitMaterial} from './summit-material';
import {AppLauncher} from '../internal-ui/desktop';
import {overlays} from '../overlay-coordinator';
import {useHostTheme} from '../components/host-theme';
import {useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {Check,Pin,PinOff,Plus,Search} from 'lucide-react';
import {useMaterial} from '../components/material-provider';
import {desktopAppearance} from '../material-settings';
import {LayeredApplicationIcon} from './glass-icons/layered-application-icon';

import type {applicationShortcuts} from './registry';

type LauncherApplication=ReturnType<typeof applicationShortcuts>[number];

export function ApplicationLauncher({open,onOpenChange,anchor,applications,openApp,manage,addedApplications,addApplication,pinnedApplications,pinApplication}:{open:boolean;onOpenChange:(value:boolean)=>void;anchor:RefObject<HTMLButtonElement|null>;applications:LauncherApplication[];openApp:(id:string)=>void;manage:(id:string)=>void;addedApplications:ReadonlySet<string>;addApplication:(id:string)=>void;pinnedApplications:ReadonlySet<string>;pinApplication:(id:string,pinned:boolean)=>void}){
 const theme=useHostTheme();
 const {settings:material}=useMaterial(),iconSize=desktopAppearance(material.desktop).iconSize;
 const icons=useRef<HTMLDivElement>(null);
 const search=useRef<HTMLInputElement>(null);
 const [query,setQuery]=useState('');
 const filter=query.trim().toLowerCase();
 const matches=filter?applications.filter(app=>app.name.toLowerCase().includes(filter)):applications;
 const panel=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null),menuTrigger=useRef<HTMLButtonElement|null>(null),close=useRef(onOpenChange);
 close.current=onOpenChange;
 const [position,setPosition]=useState<CSSProperties|null>(null);
 const [context,setContext]=useState<{appId:string;x:number;y:number}|null>(null);
 const contextApp=applications.find(app=>app.id===context?.appId);
 useLayoutEffect(()=>{
  if(!open){setContext(null);setQuery('');return;}
  const trigger=anchor.current;
  const update=()=>{
   const bounds=trigger?.getBoundingClientRect();if(!bounds)return;
   const gutter=innerWidth<640?8:16;
   const width=Math.min(760,innerWidth-2*gutter),left=(innerWidth-width)/2;
   // Use the space above the Dock, keeping clear of the 32px status bar.
   setPosition({left,width,bottom:innerHeight-bounds.top+12,maxHeight:Math.max(0,bounds.top-56)});
  };
  update();
  const frame=requestAnimationFrame(()=>search.current?.focus({preventScroll:true}));
  const inside=(target:Node)=>panel.current?.contains(target)||menu.current?.contains(target)||trigger?.contains(target);
  const outside=(event:PointerEvent)=>{if(!inside(event.target as Node))close.current(false);};
  const focusOutside=(event:FocusEvent)=>{if(!inside(event.target as Node))close.current(false);};
  const escape=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing&&event.keyCode!==229){event.preventDefault();event.stopPropagation();close.current(false);trigger?.focus({preventScroll:true});}};
  const blur=()=>close.current(false),observer=new ResizeObserver(update),dock=trigger?.closest('nav');if(dock)observer.observe(dock);
  const registration=overlays.isManaged?.()?overlays.register?.({kind:'popover',modal:false,element:()=>panel.current,trigger,autoFocus:false,onClose:()=>{close.current(false);}}):undefined;
  if(!registration){document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);}document.addEventListener('focusin',focusOutside);
  window.addEventListener('resize',update);window.addEventListener('blur',blur);
  return()=>{registration?.dispose();cancelAnimationFrame(frame);observer.disconnect();document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',focusOutside);document.removeEventListener('keydown',escape);window.removeEventListener('resize',update);window.removeEventListener('blur',blur);};
 },[open,anchor]);
 const dismissMenu=(restore=false)=>{if(!context)return;setContext(null);if(restore&&menuTrigger.current?.isConnected)menuTrigger.current.focus({preventScroll:true});};
 useLayoutEffect(()=>{
  if(!context)return;
  menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true});
  const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node)&&!menuTrigger.current?.contains(event.target as Node))setContext(null);};
  const resize=()=>{setContext(null);menuTrigger.current?.focus({preventScroll:true});};
  const registration=overlays.isManaged?.()?overlays.register?.({kind:'menu',modal:false,element:()=>menu.current,trigger:menuTrigger.current,autoFocus:false,onClose:()=>setContext(null)}):undefined;
  if(!registration)document.addEventListener('pointerdown',outside);window.addEventListener('resize',resize);
  return()=>{registration?.dispose();document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',resize);};
 },[context]);
 const showMenu=(app:LauncherApplication,trigger:HTMLButtonElement,x?:number,y?:number)=>{
  const bounds=trigger.getBoundingClientRect();menuTrigger.current=trigger;
  setContext({appId:app.id,x:x??bounds.left+bounds.width/2,y:y??bounds.top+bounds.height/2});
 };
 const menuKey=(event:KeyboardEvent<HTMLDivElement>)=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismissMenu(true);return;}
  if(event.key==='Tab'){dismissMenu(true);return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  event.preventDefault();const items=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')],index=items.indexOf(document.activeElement as HTMLButtonElement);
  items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus({preventScroll:true});
 };
 const select=(app:LauncherApplication)=>{
  onOpenChange(false);anchor.current?.focus({preventScroll:true});
  if(app.enabled&&app.hasWindow)openApp(app.id);
  else manage(app.id);
 };
 const key=(event:KeyboardEvent<HTMLDivElement>)=>{
  if(event.nativeEvent.isComposing||event.keyCode===229)return;
  if(event.target===search.current){
   if(event.key==='ArrowDown'){event.preventDefault();icons.current?.querySelector<HTMLButtonElement>('button')?.focus();}
   if(event.key==='Enter'&&filter&&matches.length){event.preventDefault();select(matches[0]);}
   return;
  }
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  const items=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')],index=items.indexOf(document.activeElement as HTMLButtonElement);if(index<0)return;
  event.preventDefault();const columns=items.filter(item=>item.offsetTop===items[0].offsetTop).length;
  if(event.key==='ArrowUp'&&index<columns){search.current?.focus();return;}
  const next=event.key==='Home'?0:event.key==='End'?items.length-1:index+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[event.key]??0);
  items[Math.max(0,Math.min(items.length-1,next))]?.focus();
 };
 if(!open||!position)return null;
 return createPortal(<><AppLauncher open presentation="inline" data-motion={material.motion} onOpenChange={onOpenChange} ref={panel} id="ksf-application-launcher" className={`application-launcher host-surface ${theme}`} style={{...summitMaterial(theme),...objectFinish(material),...position,'--launcher-icon-size':`${iconSize}px`,'--launcher-cell-min':`${Math.max(84,iconSize+24)}px`} as CSSProperties} role="dialog" aria-label="所有应用" onKeyDown={key}>
  <label className="launcher-search">
   <Search size={16} aria-hidden="true"/>
   <input ref={search} type="search" aria-label="搜索应用名称" placeholder="搜索应用" value={query}
    onChange={event=>{setQuery(event.target.value);if(icons.current)icons.current.scrollTop=0;}}/>
   <span className="launcher-search-hint" aria-live="polite">{filter?matches.length+' 个结果':<kbd>Esc</kbd>}</span>
  </label>
  <div ref={icons} className="launcher-applications" data-searching={!!filter} aria-label="已安装的应用" onScroll={()=>dismissMenu(true)}>
   {!matches.length&&<span className="launcher-no-match" role="status">没有匹配的应用</span>}
   {matches.map(app=>{
   const hit=filter?app.name.toLowerCase().indexOf(filter):-1;
   const status=!app.enabled?'已停用 · 前往管理':!app.hasWindow?'无窗口 · 前往管理':'';
   return <button type="button" key={app.id} className="launcher-application" data-launcher-app={app.id} title={`${app.name}${status?' · '+status:''}`} aria-label={`${status?'管理':'打开'}${app.name}${status?'，'+status:''}`} aria-haspopup="menu" aria-expanded={context?.appId===app.id} aria-controls={context?.appId===app.id?'ksf-launcher-context-menu':undefined} onClick={()=>select(app)} onContextMenu={event=>{event.preventDefault();event.stopPropagation();showMenu(app,event.currentTarget,event.clientX,event.clientY);}} onKeyDown={event=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();event.stopPropagation();showMenu(app,event.currentTarget);}}}>
    <LayeredApplicationIcon appId={app.id} manifest={app.release?.manifest}/><span className="launcher-application-name">
      {hit<0?app.name:<>{app.name.slice(0,hit)}<mark>{app.name.slice(hit,hit+filter.length)}</mark>{app.name.slice(hit+filter.length)}</>}
    </span>
   </button>;
  })}</div>
 </AppLauncher>{context&&contextApp&&<div ref={menu} id="ksf-launcher-context-menu" data-motion={material.motion} className={`dock-context-menu launcher-context-menu host-surface ${theme}`} role="menu" aria-label={`${contextApp.name}应用操作`} style={{...summitMaterial(theme),left:Math.max(8,Math.min(context.x,innerWidth-Math.min(232,innerWidth-16)-8)),top:Math.max(8,Math.min(context.y,innerHeight-176))}} onKeyDown={menuKey} onContextMenu={event=>event.preventDefault()}>
  <h3>{contextApp.name}</h3>
  <button role="menuitem" onClick={()=>select(contextApp)}>{contextApp.enabled&&contextApp.hasWindow?'打开应用':'管理应用'}</button>
  {(contextApp.enabled&&contextApp.hasWindow||pinnedApplications.has(contextApp.id))&&<button role="menuitem" onClick={()=>{pinApplication(contextApp.id,!pinnedApplications.has(contextApp.id));dismissMenu(true);}}>{pinnedApplications.has(contextApp.id)?<PinOff size={15}/>:<Pin size={15}/>} {pinnedApplications.has(contextApp.id)?'从 Dock 取消固定':'固定到 Dock'}</button>}
  {contextApp.hasWindow&&<button role="menuitem" disabled={addedApplications.has(contextApp.id)} onClick={()=>{onOpenChange(false);anchor.current?.focus({preventScroll:true});addApplication(contextApp.id);}}>{addedApplications.has(contextApp.id)?<><Check size={15}/>已添加到桌面</>:<><Plus size={15}/>添加到桌面</>}</button>}
 </div>}</>,document.body);
}
