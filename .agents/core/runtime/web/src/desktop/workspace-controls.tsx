import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {BookmarkMinus,BookmarkPlus,Check,Plus,X} from 'lucide-react';
import {layoutChanges,planLayout,project,pairSize} from './work-records';
import {frameBounds,thumbnailBounds} from './workspace-model';
import {desktopStripRange,dockDesktops} from './workspace-model';
import {usePreviewTray} from './preview-tray';
import {Thumbnail} from './summit-bar';
import {ordinary,type WorkController} from './work-controller';
import {inflate,fitSavedGaps,type Size} from './work-records';
import {appDefinition,refreshApplications} from './registry';
import type {AppWindow} from './desktop';
import type {DesktopGroup,DesktopPreferences} from '../desktop-model';
import {overlays} from '../overlay-coordinator';
import './workspace-controls.css';

function Panel({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
  const el=ref.current!;el.showModal();
  return ()=>el.close();
 },[]);
 return createPortal(<dialog ref={ref} className="work-panel" aria-label={title}
  onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current)close();}}>
  <div><header><h2>{title}</h2><button aria-label="关闭面板" onClick={close}><X size={18}/></button></header>{children}</div>
 </dialog>,document.body);
}
const names=new Map<string,number>();
let nextNumber=0;
function label(w:AppWindow,all:AppWindow[]){
 const title=w.object?.title||appDefinition(w.appId)?.name||w.appId;
 if(!names.has(w.id))names.set(w.id,++nextNumber);
 return title+(all.filter(v=>v.appId===w.appId).length>1?' · 窗口 '+names.get(w.id):'');
}
type PreviewProps=Pick<Props,'work'|'area'|'windows'|'ratio'>;
function DeskImage({work,group,area,windows,ratio,highlight}:PreviewProps&{group:DesktopGroup;highlight?:string}){
 const saved=work.state?.desks.get(group.id);
 const visible=work.open.includes(group.id)
  ?windows.filter(w=>ordinary(w)&&w.groupId===group.id&&!w.minimized)
    .sort((a,b)=>Number(b.appId===highlight)-Number(a.appId===highlight)||b.z-a.z)
  :fitSavedGaps(saved?.items??[],area).filter(w=>!w.minimized).sort((a,b)=>b.rank-a.rank)
    .map(w=>({id:w.recordId,appId:w.appId,mode:w.mode,bounds:inflate(w.normalRect,area)}));
 return <Thumbnail groupId={group.id} layout={group.layout} windows={visible} area={area} highlight={highlight}
   ratio={group.id===work.current?(ratio??.5):saved?.ratio??.5}/>;
}
function DeskNumber({index}:{index:number}){
 return <span className="work-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>;
}
function CurrentTile({work,group,area,windows,ratio,children,linked,index,jump,editing}:PreviewProps&{
 group:DesktopGroup;children:ReactNode;linked:boolean;index:number;jump:()=>void;editing:boolean;
}){
 const [peek,preview]=useState(false),[confirming,ask]=useState('');
 const tile=useRef<HTMLButtonElement>(null);
 const id=group.id,t=group.windowTemplate;
 const local=project(work.frames(id,windows),area);
 const count=local.filter(w=>!w.minimized).length;
 const clear=count===0;
 const intent=t?(clear?'clear:':'save:')+t.templateId:'';
 const confirm=!!intent&&confirming===intent;
 useEffect(()=>{ask('');},[intent]);
 const scope=clear?'清除此桌面在所有设备上的默认布局，保留现有窗口':'用当前排列覆盖所有设备上此桌面的默认布局';
 let n=0;
 const plan=t&&work.state?fitSavedGaps(planLayout(work.state,id,t,local,()=> 'preview-'+(++n)),area):[];
 const minimum=(app:string)=>appDefinition(app)?.minSize??{width:320,height:240};
 const left=plan.find(w=>w.mode==='left'),right=plan.find(w=>w.mode==='right');
 const split=left&&right&&t?pairSize(area,t.splitRatio,minimum(left.appId),minimum(right.appId)):t?.splitRatio??.5;
 const frames=plan.map(w=>({id:w.recordId,appId:w.appId,bounds:inflate(w.normalRect,area),
  mode:split===null&&(w.mode==='left'||w.mode==='right')?'normal' as const:w.mode}));
 const shapes=thumbnailBounds(frames.map(f=>frameBounds(f,area,split??.5,minimum(f.appId))),area);
 const {same,minimize,launch}=layoutChanges(local,plan,area,work.state?.desks.get(id)?.ratio??.5,t?.splitRatio??.5);
 const effect=[launch?'补开 '+launch+' 个':'',minimize?'最小化 '+minimize+' 个':''].filter(Boolean).join(' · ');
 const busy=work.busy||work.restoring(id);
 const show=peek&&!!t&&!same&&!busy&&!confirm;
 const save=()=>{ask('');void work.defaults(id,clear?'clear':'save');};
 return <div className="work-current-tile">
  <button ref={tile} className="work-tile" aria-current="true" aria-disabled={work.busy} data-linked={linked||undefined}
   aria-description={'桌面 '+(index+1)} aria-label={'切换到'+group.name} onClick={()=>{if(!work.busy)jump();}}>
   {show?<Thumbnail groupId={id} layout={group.layout} area={area} windows={frames.reverse()} ratio={split??.5}/>:
    <DeskImage group={group} work={work} area={area} windows={windows} ratio={ratio}/>}
   {children}
  </button>
  {!editing&&work.ready&&!work.broken&&area.width>0&&area.height>0&&
   <div className="work-layout-corner" aria-busy={busy} data-open={confirm||busy||undefined} onClick={e=>{
    // The clicked control is replaced while saving. Keep focus inside the tray
    // so a remounted app cannot dismiss the preview.
    e.stopPropagation();tile.current?.focus({preventScroll:true});
   }}>
    {show&&<span className="work-preview-hint">默认布局{effect?' · '+effect:''}</span>}
    {busy?<span className="work-layout-pending" role="status" aria-label={work.restoring(id)?'正在恢复布局':'正在处理布局'}/>:
     confirm?<>
      <button key="cancel" className="work-layout-cancel" onClick={()=>ask('')}>取消</button>
      <button key="overwrite" className="work-overwrite" onClick={save}
       title={scope} aria-description={scope}>{clear?'确认清除':'确认覆盖'}</button>
     </>:
     !t?count>0&&<button onClick={save} title={'将 '+count+' 个可见窗口设为此桌面的默认布局，各设备共享'}><Plus size={14}/>设为默认布局</button>:
     same?null:<>
      <button className="work-layout-save" aria-label={clear?'清除默认布局':'更新默认布局'} title={scope} onClick={()=>{preview(false);ask(intent);}}>
       {clear?<BookmarkMinus size={16}/>:<BookmarkPlus size={16}/>}<span>{clear?'清除默认':'更新默认'}</span></button>
      <button aria-label={'恢复默认布局'+(effect?'，'+effect:'')} onMouseEnter={()=>preview(true)} onMouseLeave={()=>preview(false)}
       onFocus={()=>preview(true)} onBlur={()=>preview(false)} onClick={()=>{preview(false);void work.restore(id,true);}}>
       <svg aria-hidden="true" width="23" height="16" viewBox="0 0 100 68" fill="currentColor">
        {shapes.map((b,i)=><rect key={i} x={b.x*94+3} y={b.y*62+3} width={b.width*94} height={b.height*62}
          rx="5" stroke="var(--surface)" strokeWidth="5" fillOpacity={i===shapes.length-1?1:.66}/>)}
       </svg>恢复</button>
     </>}
   </div>}
 </div>;
}
function DeskCaption({name,current,note,index}:{name:string;current:boolean;note?:string;index?:number}){
 return <span className="work-caption">{current&&<Check aria-label="当前桌面" size={15} strokeWidth={2.6}/>}
   {index!==undefined&&<DeskNumber index={index}/>}<b title={name}>{name}</b>{note&&<small>{note}</small>}</span>;
}
export function WindowPicker({active,items,pick,...preview}:PreviewProps&Pick<Props,'pick'>&{active:string|null;items:AppWindow[]}){
 const {work}=preview;
 const groups=dockDesktops(work.host.prefs().groups,items.filter(ordinary));
 const row=(w:AppWindow)=><button className="work-instance" role="menuitem" key={w.id} onClick={()=>pick(w.id)}>
   <span>{label(w,items)}</span>{w.minimized?<small>已最小化</small>:active===w.id?<Check size={14}/>:null}
 </button>;
 if(!groups.length)return <div className="work-global">{items.filter(w=>!ordinary(w)).map(row)}</div>;
 const app=appDefinition(items[0].appId)?.name??items[0].appId;
 return <>
  <header><b>{app}</b><small>{items.length} 个窗口</small></header>
  <div className="work-gallery" data-count={groups.length}>{groups.map(({group:g,local,target})=>{
   const current=g.id===work.current;
   const note=local.length>1?local.length+' 个窗口':target.minimized?'已最小化':undefined;
   return <section key={g.id}>
    <button role="menuitem" className="work-tile" aria-current={current||undefined}
      aria-label={g.name+' · '+app+(note?' · '+note:'')} onClick={()=>pick(target.id)}>
     <DeskImage {...preview} group={g} highlight={target.appId}/>
     <DeskCaption name={g.name} current={current} note={note}/>
    </button>
    {local.length>1&&local.map(row)}
   </section>;
  })}</div>
 </>;
}
export function MoveWindow({work,runtime,close}:{work:WorkController;runtime:string;close:()=>void}){
 const window=work.host.frames().find(w=>w.id===runtime);
 const targets=work.host.prefs().groups.filter(g=>work.open.includes(g.id)&&g.id!==window?.groupId);
 return <Panel title="移动到桌面" close={close}><main>
  {!window?'该窗口已关闭':!targets.length?'请先打开另一张桌面':<>
   <p>移动后留在当前桌面。可在提示中选择「前往」。</p>
   {targets.map(g=><button className="work-row" key={g.id} disabled={work.busy} onClick={()=>{close();void work.move(runtime,g.id);}}>{g.name}</button>)}
  </>}
 </main></Panel>;
}
type Props={work:WorkController;prefs:DesktopPreferences;area:Size;ratio:number|null;
 windows:AppWindow[];select:(id:string)=>void;pick:(id:string)=>void;editing:boolean};
export function WorkspaceBar({work,prefs,area,ratio,windows,select,pick,editing}:Props){
 const trigger=useRef<HTMLDivElement>(null);
 const gallery=useRef<HTMLDivElement>(null);
 const [pointed,point]=useState('');
 const tray=usePreviewTray(trigger,true,'top');
 useEffect(()=>{for(const id of names.keys())if(!windows.some(w=>w.id===id))names.delete(id);},[windows]);
 const open=prefs.groups.filter(g=>work.open.includes(g.id));
 const current=prefs.groups.find(g=>g.id===prefs.activeGroupId)??prefs.groups[0],id=current.id;
 const {start,end}=desktopStripRange(prefs.groups.length,prefs.groups.indexOf(current),area.width);
 const hidden=prefs.groups.length-(end-start);
 useLayoutEffect(()=>{
  if(tray.open&&pointed)gallery.current?.querySelector('[data-linked=true]')?.scrollIntoView({block:'nearest'});
 },[tray.open,pointed]);
 const index=open.indexOf(current),last=work.history.find(k=>work.open.includes(k));
 const jump=(key?:string,keyboard=false)=>{
  if(!key)return;
  tray.hide();select(key);
  if(keyboard)requestAnimationFrame(tray.focusTrigger);
 };
 const wheel=useRef({sum:0,at:0,done:false});
 const keys=(event:React.KeyboardEvent)=>{
  const e=event.nativeEvent;
  if(editing||e.defaultPrevented||e.isComposing||e.keyCode===229||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||overlays.getSnapshot?.().some(layer=>layer.modal))return;
  const k=e.key.toLowerCase();
  if(k==='arrowdown'){event.preventDefault();event.stopPropagation();tray.show(true);return;}
  const target=k==='r'?last:k==='arrowleft'?open[index-1]?.id:k==='arrowright'?open[index+1]?.id:
    k==='home'?open[0]?.id:k==='end'?open.at(-1)?.id:/^[1-9]$/.test(k)?prefs.groups[Number(k)-1]?.id:undefined;
  if(!target)return;
  event.preventDefault();event.stopPropagation();if(k!=='r'||!e.repeat)jump(target,true);
 };
 const retry=()=>void refreshApplications().then(()=>work.restore(id,!!work.state?.pending.has(id))).catch(work.fail);
 const progress=work.progress.get(id),notice=work.message;
 const status=work.broken?(notice||'未能读取上次排列'):work.retryable.has(id)&&progress?[notice,progress].filter(Boolean).join(' · '):notice||progress;
 useEffect(()=>{if(!notice||work.follow||work.broken||!/^已/.test(notice))return;const timer=setTimeout(()=>work.notify(''),4000);return()=>clearTimeout(timer);},[notice,work.follow,work.broken]);
 return <>
  <div ref={trigger} className="work-strip" role="group" aria-label="桌面快捷切换" onKeyDown={keys}
    onContextMenu={event=>{event.preventDefault();event.stopPropagation();tray.hide();}}
    {...tray.events} onWheel={e=>{
    if(editing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.defaultPrevented)return;
    const v=wheel.current,now=performance.now();if(now-v.at>180){v.sum=0;v.done=false;}v.at=now;
    v.sum+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?100:1);
    if(!v.done&&Math.abs(v.sum)>=36){v.done=true;jump(open[index+Math.sign(v.sum)]?.id);}
   }}>
   {prefs.groups.slice(start,end).map((g,i)=>
    <button className="work-tab" key={g.id} aria-current={g.id===id||undefined}
      aria-label={'桌面 '+(start+i+1)+' '+g.name} disabled={work.busy}
      aria-haspopup={g.id===id?'dialog':undefined} aria-expanded={g.id===id?tray.open:undefined}
      aria-controls={g.id===id&&tray.open?tray.id:undefined}
      onPointerEnter={event=>{point(g.id);tray.events.onPointerEnter(event);}} onPointerLeave={()=>point('')}
      onClick={event=>g.id===id?tray.show(event.detail===0):jump(g.id,event.detail===0)}>
     <DeskNumber index={start+i}/><span className="work-name">{g.name}</span>
    </button>)}
   {hidden>0&&<button className="work-more" aria-label="切换桌面" aria-description={'当前桌面 '+current.name}
     aria-haspopup="dialog" aria-expanded={tray.open} aria-controls={tray.open?tray.id:undefined}
     onPointerEnter={tray.events.onPointerEnter} onClick={event=>tray.show(event.detail===0)}>
    +{hidden}
   </button>}
  </div>
  {tray.open&&tray.render('切换桌面',
   <div ref={gallery} className="work-gallery" data-count={prefs.groups.length}>
    {prefs.groups.map((g,i)=>{
     const current=g.id===id,opened=work.open.includes(g.id);
     const count=windows.filter(w=>ordinary(w)&&w.groupId===g.id).length;
     const caption=<DeskCaption name={g.name} current={current} index={i} note={opened?(count?count+' 个窗口':undefined):'已关闭'}/>;
     if(current)return <CurrentTile key={g.id} group={g} work={work}
       area={area} windows={windows} ratio={ratio} editing={editing} index={i} linked={pointed===g.id} jump={()=>jump(g.id)}>{caption}</CurrentTile>;
     return <button key={g.id} className="work-tile" aria-current={current||undefined} disabled={work.busy}
       data-linked={pointed===g.id||undefined} aria-description={'桌面 '+(i+1)}
       aria-label={(opened?'切换到':'重新打开')+g.name} onClick={()=>jump(g.id)}>
      <DeskImage group={g} work={work} area={area} windows={windows} ratio={ratio}/>
      {caption}
     </button>;
    })}
   </div>
  )}
  {status&&createPortal(<div className="work-toast" role="status">{status}
   {work.follow&&<button onClick={()=>{pick(work.follow);work.notify('');}}>前往</button>}
   {work.broken?<button onClick={()=>location.reload()}>重新读取</button>:work.retryable.has(id)&&<button onClick={retry}>重试</button>}
   {notice&&!work.broken&&<button aria-label="关闭提示" onClick={()=>work.notify('')}><X size={15}/></button>}</div>,document.body)}
 </>;
}
