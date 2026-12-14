import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {mountReact,useApplicationSDK} from '@ksf/sdk/react';
import {View} from '@ksf/sdk/view';
import {Button} from '@ksf/sdk/button';
import type {ApplicationSDK} from '@ksf/sdk/application-sdk';
import {ArrowUpRight,Plus,ChevronRight,Ellipsis,Flag,RefreshCw,Check,Clock3,CalendarDays,LoaderCircle} from 'lucide-react';
import {cardRead,cardRoute,cardCompletion,subscribeCardChanges,serialCardRefresh} from '../ui/desktop-card-model.mjs';
import {dateSummary} from '../ui/shared';
import '@ksf/sdk/theme.css';
import './attention.css';
type Data=Record<string,any>;
function AttentionCard(){
 const sdk=useApplicationSDK(),[data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[readError,setReadError]=useState(''),[operationError,setOperationError]=useState(''),[loading,setLoading]=useState(true),[notice,setNotice]=useState(''),[height,setHeight]=useState(460),[tick,setTick]=useState(0),root=useRef<HTMLDivElement>(null),alive=useRef(true),reader=useRef<any>(null),refreshRef=useRef<(force?:boolean)=>Promise<void>>(async()=>{}),controller=useRef<any>(null);
 if(!controller.current)controller.current=cardCompletion(sdk,()=>{if(alive.current)setTick(v=>v+1);});
 const complete=controller.current,retryAt=useRef(0),readFailures=useRef(0);
 function open(args:Data={}){sdk.openApp(sdk.appId,cardRoute(args));}
 async function loadOperations(){try{await complete.init();if(alive.current)setOperationError('');}catch(e){if(alive.current)setOperationError('操作记录读取失败：'+(e as Error).message);}}
 refreshRef.current=(force=false)=>reader.current?.refresh(force)||Promise.resolve();
 useEffect(()=>{
  alive.current=true;reader.current=serialCardRefresh((force:boolean)=>cardRead(sdk,force),(out:Data)=>{readFailures.current=0;retryAt.current=0;if(alive.current){setData(out.data);setReadError('');setLoading(false);}},(e:Error)=>{retryAt.current=Date.now()+Math.min(300000,30000*2**readFailures.current++);if(alive.current){setReadError('读取失败：'+e.message);setLoading(false);}});void loadOperations();
  const visible=()=>sdk.getSnapshot().enabled!==false&&document.visibilityState!=='hidden';
  const refresh=()=>{if(visible()&&Date.now()>=retryAt.current)void refreshRef.current();};
  let shown=visible();if(shown)refresh();else setLoading(false);
  const unsubscribe=sdk.subscribe(()=>{const next=visible();if(next&&!shown)refresh();shown=next;});
  const timer=setInterval(refresh,30000),change=subscribeCardChanges(()=>{if(visible())void refreshRef.current(true);}),visibility=()=>{if(visible())refresh();};
  document.addEventListener('visibilitychange',visibility);
  const close=({reason}:{reason:string})=>{
   if(reason==='close')return complete.busy?{status:'cancelled' as const}:{status:'ready' as const};
   if(complete.busy||complete.pending)return {status:'failed' as const,message:'请先等任务保存完成，或在「当前任务」卡片核对上次操作，再重载。'};
   return {status:'ready' as const,validate:()=>alive.current&&!complete.busy&&!complete.pending};
  };
  const guard=sdk.onCloseRequest?.(close)||sdk.onBeforeClose(()=>!complete.busy);
  return()=>{alive.current=false;reader.current.dispose();clearInterval(timer);unsubscribe();change();guard?.();document.removeEventListener('visibilitychange',visibility);};
 },[sdk]);
 useEffect(()=>{const o=new ResizeObserver(entries=>setHeight(entries[0].contentRect.height));if(root.current)o.observe(root.current);return()=>o.disconnect();},[]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(t);},[notice]);
 const [menuOpen,setMenuOpen]=useState(false);
 const menu=useRef<HTMLDivElement>(null),menuTrigger=useRef<HTMLButtonElement>(null);
 const initialItem=useRef<'first'|'last'>('first');
 const menuItems=()=>Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('.tm-card-popover button:enabled')??[]);
 function menuKey(e:React.KeyboardEvent<HTMLDivElement>){
  if(!menuOpen&&!['ArrowDown','ArrowUp'].includes(e.key))return;
  if(!['ArrowDown','ArrowUp','Home','End','Escape'].includes(e.key))return;
  e.stopPropagation();e.preventDefault();
  if(e.key==='Escape'){setMenuOpen(false);menuTrigger.current?.focus();return;}
  if(!menuOpen){initialItem.current=e.key==='ArrowUp'?'last':'first';setMenuOpen(true);return;}
  const items=menuItems(),n=items.length;
  if(!n)return;
  const at=items.findIndex(el=>el===document.activeElement);
  const step=e.key==='ArrowUp'?-1:1;
  items[e.key==='Home'?0:e.key==='End'?n-1:at<0?(step<0?n-1:0):(at+step+n)%n].focus();
 }
 useEffect(()=>{
  if(!menuOpen)return;
  const items=menuItems();
  items[initialItem.current==='last'?items.length-1:0]?.focus({preventScroll:true});
  initialItem.current='first';
  const outside=(e:PointerEvent)=>{if(!menu.current?.contains(e.target as Node))setMenuOpen(false);};
  document.addEventListener('pointerdown',outside,true);
  return ()=>document.removeEventListener('pointerdown',outside,true);
 },[menuOpen]);
 const dense=height<302,compact=height<360;
 // Size the writing area after header, status and agenda have taken their space.
 const list=useRef<HTMLDivElement>(null);
 const [space,setSpace]=useState(0);
 const [saved,setSaved]=useState<{id:string;items:Data[]}|null>(null);
 const [saving,setSaving]=useState<string|null>(null);
 const [retry,setRetry]=useState<string|null>(null);
 useLayoutEffect(()=>{
  const node=list.current!;
  const measure=()=>setSpace(node.clientHeight);
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(node);
  return ()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!saved)return;
  const timeout=setTimeout(()=>setSaved(null),matchMedia('(prefers-reduced-motion: reduce)').matches?0:350);
  return ()=>clearTimeout(timeout);
 },[saved]);
 const items:Data[]=saved?.items??data?.tasks??[];
 const pastDue=items.length>0&&items.every(t=>t.overdue&&t.date&&dateSummary(t.date,data!.timezone).slice(0,10)<data!.date);
 const shortAgenda=space<132;
 const agenda=(data?.appointments||[]).slice(0,compact||space<152?1:2);
 const reserved=agenda.length?(shortAgenda?4:28)+agenda.length*36:0;
 const rows=Math.max(1,Math.min(6,Math.floor((space-reserved)/52)));
 const tasks=items.slice(0,rows);
 const retryTask=retry&&!complete.pending?tasks.find(t=>t.id===retry):undefined;
 async function finish(task:Data){
  if(saving||saved||complete.pending||complete.busy)return;
  setNotice('');setSaving(task.id);setRetry(null);setError('');
  try{
   await complete.complete(task);
   if(!alive.current)return;
   setSaved({id:task.id,items});
   setData(prev=>{
    if(!prev?.tasks)return prev;
    const tasks=prev.tasks.filter((t:Data)=>t.id!==task.id);
    return {...prev,tasks,taskCount:tasks.length};
   });
   setNotice('已完成 · '+task.name);
   void refreshRef.current(true);
  }catch(e){
   if(!complete.pending)setRetry(task.id);
   setError((e as Error).message);
   void refreshRef.current(true);
  }finally{setSaving(null);}
 }
 async function recover(){setError('');try{await complete.recover();setNotice('已核对完成结果');void refreshRef.current(true);}catch(e){setError((e as Error).message);}}
 const clock=(n:number)=>new Intl.DateTimeFormat('zh-CN',{timeZone:data?.timezone||'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(n);
 const projectLabel=(t:Data)=>t.noProject||!t.projectName?'':t.projectName;
 function hint(t:Data){if(!t.date)return '';const text=dateSummary(t.date,data!.timezone),date=text.slice(0,10),label=(date===data!.date?'今天':date.slice(5).replace('-','月')+'日')+(text.length>10?' '+text.slice(11):'');return (t.reason==='due'?(t.overdue?'已逾期 · ':'')+label+'截止':label+(t.reason==='plan'?'计划':'可开始'));}
 function shortTime(t:Data){
  const text=dateSummary(t.date,data!.timezone),day=text.slice(0,10),hm=text.slice(11);
  if(day===data!.date)return hm||(t.reason==='due'?'今天截止':t.reason==='plan'?'今天计划':'今天开始');
  const label=Number(day.slice(5,7))+'/'+Number(day.slice(8,10));
  return label+(hm?' '+hm:'');
 }
 return <View ref={root} className={'tm-desktop-card'+(compact?' tm-card-compact':'')} direction="column" data-dense={dense} data-card-tick={tick}>
  <button className="tm-card-mini" onClick={()=>open()} aria-label="打开当前任务"><Clock3 size={19}/><span>当前任务</span></button>
  <header className="tm-card-header">
   <button className="tm-card-title" onClick={()=>open()}>当前任务<ChevronRight size={15}/></button>
   <div className="tm-card-header-right">
    <button className="tm-card-tool tm-card-add" aria-label="快速收集任务" title="快速收集" onClick={()=>open({capture:true})}><Plus size={17}/><span>快速收集</span></button>
    <div ref={menu} className="tm-card-menu" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenuOpen(false);}}
      onKeyDown={menuKey}>
     <button ref={menuTrigger} className="tm-card-tool" aria-haspopup="menu" aria-expanded={menuOpen} aria-label="更多任务操作" title="更多任务操作" onClick={()=>setMenuOpen(value=>!value)}>
       {loading?<RefreshCw size={14} className="tm-card-spin"/>:<Ellipsis size={18}/>}
     </button>
     {menuOpen&&<div className="tm-card-popover" role="menu" aria-label="任务操作">
      <button role="menuitem" disabled={loading} onClick={()=>{setMenuOpen(false);menuTrigger.current?.focus();setLoading(true);void refreshRef.current(true);}}><RefreshCw size={14}/>刷新卡片</button>
      <button role="menuitem" disabled={!data?.date} onClick={()=>{setMenuOpen(false);open({date:data?.date});}}><CalendarDays size={14}/>今天预测</button>
      <button role="menuitem" onClick={()=>{setMenuOpen(false);open();}}><ArrowUpRight size={14}/>打开应用</button>
     </div>}
    </div>
   </div>
  </header>
  <nav className="tm-card-summary" aria-label="任务数量">{[['inbox','待分配','新收集与整理不完整，沿用应用待分配规则'],['todayFlagged','今天标旗','今天待办中直接标旗的未完成任务；点击打开今天预测，不进行标旗筛选'],['todayTodo','今天待办','预测今天的未完成任务去重，包含今天稍后可开始与关联日程；不把独立日程算作任务'],['todayDue','今天截止','按应用时区统计今天截止的未完成任务，不含往日逾期；点击打开今天完整预测']].map(([key,label,description])=><button key={key} type="button" data-metric={key} data-empty={data?.counts?.[key]===0} disabled={!data?.initialized} title={description} aria-label={'查看'+label+'任务'} onClick={()=>open({scope:key,...(key!=='inbox'&&data?.date?{date:data.date}:{})})}><span className="tm-card-metric-label">{label}</span><span className="tm-card-metric-value">{data?.initialized&&data.counts?data.counts[key]:'—'}</span></button>)}</nav>
  {(readError||error&&!complete.pending&&!retryTask)&&<div className="tm-card-error" role="alert">
   <span>{readError||error}</span><Button variant="text" size="small" onClick={()=>{setError('');setRetry(null);void refreshRef.current(true);}}>刷新</Button>
  </div>}
  {operationError&&<div className="tm-card-error" role="alert"><span>{operationError}</span><Button size="small" variant="text" onClick={()=>void loadOperations()}>重试读取</Button></div>}
  {complete.pending&&!saving&&<div className="tm-card-pending" role="status"><div><span>{complete.busy?'正在保存…':'上次完成操作待核对'}</span>{!complete.busy&&error&&<p className="tm-card-recovery-error" role="alert">{error}</p>}</div>{!complete.busy&&<Button size="small" variant="text" onClick={()=>void recover()}>核对结果</Button>}</div>}
  {data?.initialized&&<div className="tm-card-context">
   {retryTask&&error?<><span role="alert" title={error}>{error}</span>
    <button className="tm-card-open" onClick={()=>void finish(retryTask)}>重试完成<RefreshCw size={13}/></button></>
    :<>{notice&&!saved?<span className="tm-card-success" role="status" title={notice}><Check size={14}/>{notice}</span>
    :<span data-overdue={pastDue}>{pastDue?'往日逾期':'当前关注'}{items.length?' · '+items.length+' 项':''}</span>}
   <button className="tm-card-open" onClick={()=>open()}>{items.length?'查看全部':'打开应用'}<ArrowUpRight size={14}/></button></>}
  </div>}
  <div className="tm-card-content" ref={list} data-short-agenda={shortAgenda}>
   {!data?(<div className="tm-card-empty">{loading?'正在读取当前关注…':'暂时无法读取任务'}{!loading&&<Button size="small" onClick={()=>void refreshRef.current(true)}>重新读取</Button>}</div>):!data.initialized?<div className="tm-card-empty">先在应用中建立任务库<Button size="small" onClick={()=>open()}>打开应用</Button></div>:<>
    <div className="tm-card-tasks" data-spare={!agenda.length&&tasks.length>0&&tasks.length<rows} aria-label="当前任务列表">{tasks.map((t:Data,index)=><div key={t.id} className="tm-card-task" data-saved={saved?.id===t.id} data-moving={!!saved&&items.findIndex(v=>v.id===saved.id)<index}>
     <button className="tm-card-check" aria-label={(saved?.id===t.id?'已完成 ':saving===t.id?'正在保存 ':retry===t.id?'重试完成 ':'完成 ')+t.name}
      disabled={!!saving||!!saved||complete.busy||!!complete.pending||!complete.ready} onClick={()=>void finish(t)}>
      {saved?.id===t.id?<Check size={16} strokeWidth={2.6}/>:saving===t.id||complete.pending?.input.id===t.id?<LoaderCircle size={15} className="tm-card-spin"/>:retry===t.id?<RefreshCw size={13}/>:null}
     </button>
     <button className="tm-card-task-main" title={[t.name,projectLabel(t),hint(t)].filter(Boolean).join(' · ')} onClick={()=>open({taskId:t.id})}>
      <span className="tm-card-task-copy">
       <span className="tm-card-task-name">{t.name}</span>
       {projectLabel(t)&&<span className="tm-card-task-meta">{projectLabel(t)}</span>}
      </span>
      {t.flagged&&<Flag className="tm-card-flag" size={14} aria-label="已标旗" fill="currentColor"/>}
      {t.date&&<span className="tm-card-when" data-overdue={!!t.overdue&&!pastDue} aria-label={hint(t)}>{t.overdue&&!pastDue&&<b>已逾期</b>}{shortTime(t)}</span>}
     </button>
    </div>)}{!tasks.length&&<div className="tm-card-empty"><Check size={23}/><span>当前没有需要关注的任务</span><small>有新的计划到点时，会出现在这里</small></div>}</div>
    {agenda.length>0&&<section className="tm-card-agenda" aria-label="最近日程"><header><span><CalendarDays size={13}/>最近日程</span><button aria-label="查看今天" title="查看今天" onClick={()=>open({date:data.date})}>查看今天<ArrowUpRight size={11}/></button></header>{agenda.map((b:Data)=><button className="tm-card-appointment" title={b.title} key={b.id} onClick={()=>open({date:data.date,...(b.taskId?{taskId:b.taskId}:{appointmentId:b.id})})}><span className="tm-card-appointment-time">{b.allDay?'全天':clock(b.start)+'–'+clock(b.end)}</span><span className="tm-card-appointment-title">{b.title}</span>{b.ongoing&&!b.allDay&&<span className="tm-card-live">进行中</span>}</button>)}</section>}
   </>}
  </div>
  {readError&&data?.asOf&&<div className="tm-card-stale"><Clock3 size={11}/>上次更新 {clock(Date.parse(data.asOf))}</div>}
 </View>;
}
export function mount(container:HTMLElement,sdk:ApplicationSDK){return mountReact(AttentionCard,container,sdk);}
