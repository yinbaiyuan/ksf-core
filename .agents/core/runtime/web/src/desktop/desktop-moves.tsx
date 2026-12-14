import {useEffect, useLayoutEffect, useMemo, useRef, useState, type SetStateAction} from 'react';
import {ArrowUpRight,Columns2,Image,MinusCircle,Monitor,Plus,Settings,SquarePen,Undo2} from 'lucide-react';
import {currentGroup,withGroupLayout,type DesktopPreferences,type WidgetLayout} from '../desktop-model';
import {overlays} from '../overlay-coordinator';
import {changedLayouts,dropConflict,transferTile,undoLayouts,type LayoutChange} from './workspace-model';
import {clientPoint} from './window-layout';
import {desktopPlacement,tileBounds,type desktopMetrics} from './summit-model';

type Move={changes:LayoutChange[];message:string;editing:boolean;undoLabel:string};
export function useDesktopMoves(prefs:DesktopPreferences, editing:boolean, desktop:boolean, cols:number, persist:(value:DesktopPreferences)=>void) {
  const [drafts,setDrafts]=useState(new Map<string,WidgetLayout[]>());
  const [last,setLast]=useState<Move|null>(null);
  const [toast,show]=useState(false);
  const noticeRef=useRef<HTMLDivElement>(null);
  const group=currentGroup(prefs);
  const stored=drafts.get(group.id)??group.layout;
  const draft=useMemo(()=>desktopPlacement(stored,cols),[stored,cols]);
  const setDraft=(update:SetStateAction<WidgetLayout[]>)=>setDrafts(before=>{
    const value=desktopPlacement(before.get(group.id)??group.layout,cols);
    return new Map(before).set(group.id,typeof update==='function'?update(value):update);
  });
  const working=editing?{...prefs,groups:prefs.groups.map(g=>drafts.has(g.id)?{...g,layout:drafts.get(g.id)!}:g)}:prefs;
  const commit=(next:DesktopPreferences)=>{
    if(editing)setDrafts(new Map(next.groups.filter(g=>g.layout!==prefs.groups.find(p=>p.id===g.id)?.layout).map(g=>[g.id,g.layout])));
    else persist(next);
  };
  const record=(next:DesktopPreferences,message:string,undoLabel='撤销上次移动')=>{
    const changes=changedLayouts(working,next);
    if(!changes.length)return;
    commit(next);setLast({changes,message,editing,undoLabel});show(true);
  };
  const move=(layout:WidgetLayout[],resize=false)=>record(withGroupLayout(working,layout),resize?'已调整大小':'已移动');
  const removeCard=(id:string)=>{
    const layout=currentGroup(working).layout.filter(item=>item.i!==id||item.kind==='app');
    record(withGroupLayout(working,layout),'已移除卡片','撤销移除卡片');
  };
  const transfer=(id:string,to:string)=>{
    const target=working.groups.find(g=>g.id===to);
    if(target)record(transferTile(working,id,to,cols),'已移至「'+target.name+'」');
  };
  const canUndo=last && last.editing===editing && undoLayouts(working,last.changes)!==working;
  const undo=()=>{
    if(!last||!canUndo)return;
    commit(undoLayouts(working,last.changes));setLast(null);show(false);
  };
  const saveDraft=()=>{
    if(last?.editing && canUndo)setLast({...last,editing:false});
    return withGroupLayout(working,stored);
  };
  useEffect(()=>{
    if(!editing){setDrafts(new Map());setLast(value=>value?.editing?null:value);}
  },[editing]);
  useEffect(()=>{
    const el=noticeRef.current;
    if(!el||!toast)return;
    let start=0,remaining=4500,timer:number|undefined;
    const pause=()=>{
      if(timer===undefined)return;
      clearTimeout(timer);timer=undefined;
      remaining-=performance.now()-start;
    };
    const resume=()=>{
      if(timer!==undefined||document.hidden||el.matches(':hover,:focus-within'))return;
      start=performance.now();
      timer=window.setTimeout(()=>show(false),Math.max(remaining,700));
    };
    const visibility=()=>document.hidden?pause():resume();
    el.addEventListener('pointerenter',pause);
    el.addEventListener('pointerleave',resume);
    el.addEventListener('focusin',pause);
    el.addEventListener('focusout',resume);
    document.addEventListener('visibilitychange',visibility);
    resume();
    return ()=>{
      pause();
      el.removeEventListener('pointerenter',pause);
      el.removeEventListener('pointerleave',resume);
      el.removeEventListener('focusin',pause);
      el.removeEventListener('focusout',resume);
      document.removeEventListener('visibilitychange',visibility);
    };
  },[last,toast,desktop,canUndo]);
  useEffect(()=>{
    if(!desktop||!canUndo)return;
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.isComposing||e.repeat||e.shiftKey||e.altKey||!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='z')return;
      if(overlays.owner()||document.querySelector('.react-draggable-dragging,.summit-panel,.desktop-context')||
        (e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true],[role=dialog],.widget-content'))return;
      e.preventDefault();undo();
    };
    document.addEventListener('keydown',key);
    return ()=>document.removeEventListener('keydown',key);
  });
  const notice=toast&&last&&canUndo&&desktop?<div ref={noticeRef} className="summit-undo" role="status">
    <span>{last.message}</span><button onClick={undo}><Undo2 size={14}/>撤销</button>
  </div>:null;
  return {working,draft,setDraft,move,transfer,removeCard,notice,undo:canUndo&&last?{label:last.undoLabel,run:undo}:null,saveDraft,dirty:editing&&changedLayouts(prefs,working).length>0};
}

export type Landing={item:WidgetLayout;origin?:WidgetLayout;target?:string;neighbors:WidgetLayout[]};
export function targetAt(host:HTMLElement|null,event:unknown){
  if(!host||!event)return;
  const {clientX:x,clientY:y}=clientPoint(event);
  for(const el of host.querySelectorAll<HTMLElement>('[data-destination]')){
    const r=el.getBoundingClientRect();
    if(x>=r.left && x<=r.right && y>=r.top && y<=r.bottom)return el.dataset.destination;
  }
}
export function DropTargets({prefs,landing,host}:{prefs:DesktopPreferences;landing:Landing;host:React.RefObject<HTMLDivElement|null>}) {
  const destinations=prefs.groups.filter(g=>g.id!==prefs.activeGroupId);
  if(!destinations.length)return null;
  return <div className="summit-destinations" ref={host}>
    <span>{landing.item.name&&<b>{landing.item.name}</b>}移至桌面</span>
    {destinations.map(group=>{
      const conflict=dropConflict(group.layout,landing.item);
      return <div key={group.id} data-destination={group.id} data-over={group.id===landing.target} aria-disabled={!!conflict}>
        <Monitor size={15}/><b>{group.name}</b>{conflict&&<small>{conflict}</small>}
      </div>;
    })}
  </div>;
}

export function LocalGuides({item,metrics,neighbors,origin,target}:Landing & {metrics:ReturnType<typeof desktopMetrics>}) {
  const dx=metrics.cell+metrics.gap,dy=metrics.row+metrics.gap;
  const start=origin&&(target||item.x!==origin.x||item.y!==origin.y)?(
    <div aria-hidden="true" className="summit-origin" style={tileBounds(origin,metrics)}/>
  ):null;
  if(target)return start;
  const col=neighbors.filter(v=>v.i!==item.i&&(v.x===item.x||v.x+v.w===item.x+item.w));
  const row=neighbors.filter(v=>v.i!==item.i&&(v.y===item.y||v.y+v.h===item.y+item.h));
  // Stop at the nearest aligned neighbor. Limit the extension to two cells.
  const length=(distances:number[],pitch:number)=>{
    const gaps=distances.filter(n=>n>=0&&n<=2);
    return (gaps.length?Math.min(...gaps)*pitch+metrics.gap+34:34)+'px';
  };
  return <>{start}<div className="summit-guides" aria-hidden="true" style={{...tileBounds(item,metrics),
    '--guide-top':length(col.map(v=>item.y-v.y-v.h),dy),
    '--guide-bottom':length(col.map(v=>v.y-item.y-item.h),dy),
    '--guide-left':length(row.map(v=>item.x-v.x-v.w),dx),
    '--guide-right':length(row.map(v=>v.x-item.x-item.w),dx)
  } as React.CSSProperties}><i/><i/></div></>;
}

type CardCommands={
  anchor:HTMLElement;
  settings?:()=>void;
  openApp?:()=>void;
  remove:()=>void;
};
type ContextProps={card?:CardCommands;x:number;y:number;close:()=>void;edit:()=>void;library:()=>void;wallpaper:()=>void;split:()=>void;undo:{label:string;run:()=>void}|null;editing:boolean};
export function DesktopContext(p:ContextProps) {
  const menu=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=menu.current!;
    el.style.left=Math.max(6,Math.min(innerWidth-el.offsetWidth-6,p.x))+'px';
    el.style.top=Math.max(6,Math.min(innerHeight-el.offsetHeight-6,p.y))+'px';
    el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true});
    const outside=(e:Event)=>{if(!el.contains(e.target as Node))p.close();};
    document.addEventListener('pointerdown',outside,true);window.addEventListener('resize',p.close);
    window.addEventListener('blur',p.close);
    return ()=>{
      document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',p.close);
      window.removeEventListener('blur',p.close);
    };
  },[p.x,p.y,p.close]);
  const dismiss=()=>{
    p.card?.anchor.focus({preventScroll:true});
    p.close();
  };
  const command=(label:string,icon:React.ReactNode,run:()=>void,disabled=false)=>
    <button role="menuitem" disabled={disabled} onClick={()=>{dismiss();run();}}>{icon}{label}</button>;
  return <div ref={menu} className="desktop-context" role="menu" aria-label={p.card?'卡片菜单':'桌面菜单'} onContextMenu={e=>e.preventDefault()}
    onKeyDown={e=>{
      if(e.key==='Tab'){p.close();return;}
      if(!['Escape','ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(e.key==='Escape'){dismiss();return;}
      const choices=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const at=choices.indexOf(document.activeElement as HTMLButtonElement);
      choices[e.key==='Home'?0:e.key==='End'?choices.length-1:(at+(e.key==='ArrowUp'?-1:1)+choices.length)%choices.length]?.focus();
    }}>
    {p.card?.settings&&command('设置卡片',<Settings size={16}/>,p.card.settings)}
    {p.card?.openApp&&!p.editing&&command('打开应用',<ArrowUpRight size={16}/>,p.card.openApp)}
    {!p.card&&p.undo&&command(p.undo.label,<Undo2 size={16}/>,p.undo.run)}
    {!p.editing&&command('整理桌面',<SquarePen size={16}/>,p.edit)}
    {command('添加卡片',<Plus size={16}/>,p.library)}
    {p.card?<><div role="separator"/>
      {command('移除卡片',<MinusCircle size={16}/>,p.card.remove)}
    </>:<>
      {command('更换壁纸',<Image size={16}/>,p.wallpaper,p.editing)}
      {command('窗口分屏',<Columns2 size={16}/>,p.split,p.editing)}
    </>}
  </div>;
}
