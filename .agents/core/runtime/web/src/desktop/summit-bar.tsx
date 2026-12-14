import {useEffect, useLayoutEffect, useId, useRef, useState, type CSSProperties, type ReactNode} from 'react';
import {ArrowLeftRight, Check, ChevronDown, ChevronLeft, Columns2, LayoutDashboard, Maximize2, PanelLeft, PanelRight, Plus, SquarePen, X} from 'lucide-react';
import {ApplicationIcon} from '../apps/application-icon';
import type {DesktopGroup, WidgetLayout} from '../desktop-model';
import {appDefinition, apps} from './registry';
import type {AppWindow} from './desktop';
import {isClock, splitChoices, type Preset} from './summit-model';
import {DesktopSheets, SplitScreen} from './summit-symbols';
import {SummitClock} from './summit-clock';
import {CommandArt} from './summit-menu-art';
import {overlays} from '../overlay-coordinator';

type Page = 'screens'|'split'|'left'|'right'|'presets'|'workbench';
type Props = {
  splitAnchor:React.Ref<HTMLButtonElement>;
  logo:ReactNode; appMenu:ReactNode; background:ReactNode;
  groups:DesktopGroup[]; group:DesktopGroup; layout:WidgetLayout[]; pinned:string[];
  active?:AppWindow; windows:AppWindow[]; desktop:boolean; editing:boolean; focused:boolean;
  select:(id:string)=>void; manage:(create:boolean)=>void;
  focus:()=>void; edit:()=>void; library:()=>void; preset:(mode:Preset)=>void;
  openLauncher:()=>void; action:(id:string,kind:string)=>void;
  pair:(ids:string[])=>void; restore:(ids:string[])=>void;
};

function Icon({id}:{id:string}) {
  return <ApplicationIcon appId={id} manifest={appDefinition(id)?.release?.manifest} variant="status"/>;
}
function Thumbnail({layout}:{layout:WidgetLayout[]}) {
  const rows=Math.max(6,...layout.map(v=>v.y+v.h));
  return <span className="summit-thumb" aria-hidden="true">
    {layout.map(item=><span key={item.i} className="summit-micro" style={{
      left:(3+item.x*94/12)+'%',top:(10+item.y*80/rows)+'%',
      width:item.w*94/12+'%',height:item.h*80/rows+'%'
    }}>
      {isClock(item)?<SummitClock/>:item.kind==='app'?<Icon id={item.appId!}/>:<i/>}
    </span>)}<span className="micro-dock"/>
  </span>;
}

const names:Record<Page,string>={workbench:'工作台',screens:'切换桌面',split:'窗口分屏',presets:'布局预设',left:'选择左侧应用',right:'选择右侧应用'};

export function SummitBar(p:Props) {
  const [page,setPage]=useState<Page|null>(null);
  const [choice,setChoice]=useState<string[]>([]);
  const trigger=useRef<HTMLButtonElement|null>(null), panel=useRef<HTMLDivElement>(null);
  const [left,setLeft]=useState<number|null>(null);
  const uid=useId();
  const initialFocus=useRef<'default'|'last'>('default');
  const held=useRef<{id:number;row:HTMLButtonElement|null}|null>(null);
  const openedOnPress=useRef(false);
  // The desktop and the foreground application share this slot.
  const leftOpen=page==='workbench';
  useLayoutEffect(()=>{
    if(p.appMenu && leftOpen)setPage(null);
  },[!!p.appMenu,leftOpen]);
  const [flipped,setFlipped]=useState(false);
  const split=splitChoices(p.windows,p.pinned,apps.map(app=>app.id));
  const pair=choice.length===2 && choice.every(id=>split.ids.includes(id)) ? choice : split.pair;
  const paired=!p.desktop && split.windows && pair.every((id,i)=>id===split.pair[i]);
  const screenOpen=page==='screens'||page==='presets';
  const splitOpen=page==='split'||page==='left'||page==='right';
  const close=(focus=true)=>{
    held.current=null;
    setPage(null);
    if(focus)trigger.current?.focus({preventScroll:true});
  };
  const run=(command:()=>void)=>{close();command();};
  const open=(target:Page, button:HTMLButtonElement, last=false)=>{
    if(page&&button===trigger.current){close();return;}
    initialFocus.current=last?'last':'default';
    trigger.current=button;
    setLeft(target==='workbench'?Math.max(8,Math.min(button.getBoundingClientRect().left,innerWidth-236)):null);
    setFlipped(false);
    setChoice([]);setPage(target);
  };
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if(event.isComposing||event.defaultPrevented||!p.desktop||overlays.owner()||
        (event.target as HTMLElement)?.closest?.('input,textarea,[contenteditable=true],[role=dialog]'))return;
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault();p.openLauncher();
      }else if(event.key==='Escape'&&p.focused&&!page)p.focus();
    };
    document.addEventListener('keydown',key);
    return ()=>document.removeEventListener('keydown',key);
  },[p.desktop,p.focused,p.focus,p.openLauncher,page]);
  useEffect(()=>{
    if(!page)return;
    const outside=(e:Event)=>{
      const node=e.target as Node;
      if(!panel.current?.contains(node)&&!trigger.current?.contains(node))setPage(null);
    };
    const dismiss=()=>setPage(null);
    const frame=requestAnimationFrame(()=>{
      if(!panel.current)return;
      const element=initialFocus.current==='last'
        ? [...panel.current.querySelectorAll<HTMLButtonElement>('button:enabled')].at(-1)
        : panel.current.querySelector<HTMLElement>('.is-current .summit-choose,button[aria-pressed=true]')
          ??panel.current?.querySelector<HTMLElement>('button:enabled');
      initialFocus.current='default';
      element?.focus({preventScroll:true});
      element?.scrollIntoView({block:'nearest'});
    });
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside,true);
    window.addEventListener('resize',dismiss);
    window.addEventListener('blur',dismiss);
    return ()=>{
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('focusin',outside,true);
      window.removeEventListener('resize',dismiss);
      window.removeEventListener('blur',dismiss);
    };
  },[page]);
  useLayoutEffect(()=>{
    const tray=panel.current;
    if(!page||!tray||!trigger.current)return;
    const bounds=trigger.current.getBoundingClientRect();
    tray.style.setProperty('--summit-hinge',bounds.left+bounds.width/2-(left??tray.offsetLeft)+'px');
  },[page,left]);
  const keyNav=(event:React.KeyboardEvent<HTMLDivElement>)=>{
    if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;
    const key=event.key;
    if(key==='Tab' && leftOpen){close();return;}
    if(key==='Escape'){
      event.preventDefault();event.stopPropagation();
      if(page==='left'||page==='right')setPage('split');
      else if(page==='presets')setPage('screens');
      else close();
      return;
    }
    if(left!==null&&(key==='ArrowLeft'||key==='ArrowRight')){
      event.preventDefault();event.stopPropagation();
      return;
    }
    if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(key))return;
    event.preventDefault();event.stopPropagation();
    const horizontal=key==='ArrowLeft'||key==='ArrowRight';
    const selector=horizontal&&(event.target as HTMLElement).closest('.summit-choose')?'.summit-choose':'button:not(:disabled)';
    const list=[...event.currentTarget.querySelectorAll<HTMLElement>(selector)];
    const index=list.indexOf(document.activeElement as HTMLElement),n=list.length;
    list[key==='Home'?0:key==='End'?n-1:(index+(key==='ArrowUp'||key==='ArrowLeft'?-1:1)+n)%n]?.focus();
  };
  // A mouse may traverse the menu with the button held. A touch scroll must
  // never dispatch a command. Only accept the last row actually traversed.
  useEffect(()=>{
    if(!leftOpen)return;
    const finish=(e:PointerEvent)=>{
      const gesture=held.current;
      if(!gesture||e.pointerId!==gesture.id)return;
      held.current=null;
      const target=e.target instanceof Element?e.target:null;
      if(e.type==='pointerup'&&target){
        if(trigger.current?.parentElement?.contains(target))return;
        const row=target.closest('button:enabled');
        if(gesture.row&&gesture.row===row&&panel.current?.contains(row)){
          gesture.row.click();
          return;
        }
      }
      close(false);
    };
    document.addEventListener('pointerup',finish,true);
    document.addEventListener('pointercancel',finish,true);
    return ()=>{
      held.current=null;
      document.removeEventListener('pointerup',finish,true);
      document.removeEventListener('pointercancel',finish,true);
    };
  },[leftOpen]);
  const followRow=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(e.pointerType!=='mouse'||!e.movementX&&!e.movementY)return;
    const row=(e.target as Element).closest('button:enabled');
    if(held.current?.id===e.pointerId)held.current.row=row instanceof HTMLButtonElement?row:null;
    if(row instanceof HTMLButtonElement && row!==document.activeElement)row.focus({preventScroll:true});
  };
  const workbenchButton=<button type="button" aria-expanded={leftOpen} aria-controls={leftOpen?uid:undefined} aria-haspopup="dialog"
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return;
        openedOnPress.current=e.pointerType==='mouse'&&!leftOpen;
        if(e.pointerType!=='mouse')return;
        held.current={id:e.pointerId,row:null};
        if(!leftOpen)open('workbench',e.currentTarget);
      }}
      onClick={e=>{
        if(e.detail===0||!openedOnPress.current)open('workbench',e.currentTarget);
        openedOnPress.current=false;
      }}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault();
          if(!leftOpen)open('workbench',e.currentTarget,e.key==='ArrowUp');
          else {
            const rows=panel.current?.querySelectorAll<HTMLButtonElement>('button:enabled');
            rows?.[e.key==='ArrowUp'?rows.length-1:0]?.focus();
          }
        }else if(leftOpen&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
      }}>{names.workbench}</button>;
  const back=(target:Page)=><button className="summit-back" onClick={()=>setPage(target)}><ChevronLeft size={16}/>{page&&names[page]}</button>;
  const action=(title:string,command:()=>void,icon?:ReactNode)=><button onClick={()=>run(command)}>{icon}{title}</button>;
  const mode=p.active?.mode;
  return <>
    <div className="status-left">
      {p.logo}
      {p.appMenu || <div className="summit-menu">{workbenchButton}</div>}
    </div>
    <div className="status-right">
      {p.background}
      <div className="summit-keys" role="group" aria-label="系统按键">
        <button title={'切换桌面 · '+p.group.name} aria-label="切换桌面" aria-controls={screenOpen?uid:undefined} aria-haspopup="dialog" aria-expanded={screenOpen} onClick={e=>open('screens',e.currentTarget)}>
          <DesktopSheets/>
        </button>
        <button ref={p.splitAnchor} aria-label="窗口分屏" title="窗口分屏" aria-haspopup="dialog" aria-expanded={splitOpen}
          aria-controls={splitOpen?uid:undefined} disabled={p.editing} onClick={e=>open('split',e.currentTarget)}>
          <SplitScreen/>
        </button>
      </div>
      <SummitClock status/>
    </div>
    {page&&<div id={uid} className={'summit-panel '+(left!==null?'at-left ':'')+'page-'+page} style={left===null?undefined:{left} as CSSProperties} role="dialog" aria-label={names[page]} ref={panel} onKeyDown={keyNav} onPointerMove={leftOpen?followRow:undefined}>
      {page==='workbench'&&<div className="summit-list">
        {action('整理桌面',p.edit,<CommandArt name="arrange"/>)}
        {action('添加卡片',p.library,<CommandArt name="add"/>)}
      </div>}
      {page==='screens'&&<>
        <div className="summit-title"><strong>切换桌面</strong><button disabled={p.editing} onClick={()=>run(()=>p.manage(true))}><Plus size={16}/>新建</button></div>
        <div className="summit-grid">{p.groups.map(g=><div key={g.id} className={g.id===p.group.id?'is-current':''}>
          <button className="summit-choose" aria-label={'切换到'+g.name} title={g.name} aria-pressed={g.id===p.group.id} onClick={()=>run(()=>p.select(g.id))}>
            <Thumbnail layout={g.id===p.group.id?p.layout:g.layout}/>
            <span className="summit-label">{g.id===p.group.id&&<Check size={15}/>}<span>{g.name}</span></span>
          </button></div>)}
        </div>
        <div className="summit-actions">
          {action('整理桌面',p.edit,<SquarePen size={15}/>)}
          <button onClick={()=>setPage('presets')}><LayoutDashboard size={15}/>布局预设</button>
          {action('管理桌面',()=>p.manage(false))}
        </div>
      </>}
      {page==='presets'&&<>{back('screens')}<div className="summit-list"><p>只调整当前桌面，点「完成」后保存。</p>
        {action('登峰 · 卡片靠左',()=>p.preset('summit'))}
        {action('卡片靠右',()=>p.preset('right'))}
        {action('交错摆放',()=>p.preset('mixed'))}
      </div></>}
      {page==='split'&&<>
        <div className="summit-title"><strong>窗口分屏</strong><button aria-label="关闭" onClick={()=>close()}><X size={16}/></button></div>
        {pair.length===2?<><div className="summit-pair">
          {pair.map((id,i)=><button key={id} aria-label={(i?'右':'左')+'侧应用 · '+appDefinition(id)?.name} onClick={()=>{setFlipped(false);setPage(i?'right':'left');}}>
            <span key={id} className={flipped?'summit-flipped':''}><Icon id={id}/></span><span>{appDefinition(id)?.name}<ChevronDown size={14}/></span>
          </button>)}
          <button className="summit-swap" aria-label="交换左右" title="交换左右" onClick={()=>{setFlipped(true);setChoice([...pair].reverse());}}><ArrowLeftRight size={16}/></button>
        </div>
        <button className="summit-apply" onClick={()=>run(()=>paired?p.restore(split.windows!):p.pair(pair))}><Columns2 size={16}/>{paired?'退出分屏':'左右并排'}</button></>:<p>需要两个可打开的应用才能分屏。</p>}
        {p.active&&<><p>当前窗口 · {appDefinition(p.active.appId)?.name}</p>
          <div className="summit-actions">{(['left','right','max'] as const).map((side,i)=>
            <button key={side} onClick={()=>run(()=>p.action(p.active!.id,mode===side?'normal':side))}>
              {i===0?<PanelLeft size={15}/>:i===1?<PanelRight size={15}/>:<Maximize2 size={15}/>}{mode===side?'还原':['左半屏','右半屏','最大化'][i]}
            </button>)}</div></>}
      </>}
      {(page==='left'||page==='right')&&<>{back('split')}<div className="summit-list">
        {split.ids.map(id=>{
          const slot=page==='left'?0:1,other=pair[1-slot];
          return <button key={id} onClick={()=>{
            const next=[...pair];
            setFlipped(id===other);
            if(id===other)next.reverse();else next[slot]=id;
            setChoice(next);setPage('split');
          }}><Icon id={id}/><span>{appDefinition(id)?.name}</span>{pair[slot]===id?<Check size={16}/>:other===id?<small>交换左右</small>:null}</button>;
        })}
      </div></>}
    </div>}
  </>;
}
