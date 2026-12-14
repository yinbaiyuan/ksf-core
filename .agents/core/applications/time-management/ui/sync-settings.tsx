import React,{useEffect,useState} from 'react';
import {Switch} from '@ksf/sdk/switch';
import {RefreshCw,CheckCircle2,AlertCircle,PauseCircle} from 'lucide-react';
import {useApp} from './state';
import {Data} from './shared';
import {Button,Help,TextField} from './components';
import './sync-settings.css';
const stamp=(value:string|null|undefined)=>value?new Date(value).toLocaleString('zh-CN',{hour12:false}):'尚未同步';
const fieldNames:Data={name:'名称',note:'备注',container:'项目归属',tagIds:'标签',lifecycle:'完成状态',arrangement:'安排说明',plannedDate:'计划日期',deferDate:'最早开始',dueDate:'真实截止',reviewInterval:'检查周期',nextReviewDate:'下次检查'};
export function SyncSettings(){
 const a=useApp(),[detail,setDetail]=useState<Data|null>(null),[changing,setChanging]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let alive=true;const check=()=>a.read('sync.status',{compact:true}).then((r:Data)=>{if(alive)setDetail(r.data);}).catch((e:Error)=>{if(alive)setError(e.message);});void check();const timer=setInterval(()=>{if(document.visibilityState==='visible')void check();},4000);return()=>{alive=false;clearInterval(timer);};},[a.collectionRevision.sync,a.collectionRevision.settings]);
 const s=detail||a.w.sync,c=s.config||a.w.settings.connection,auto=s.automation||{},available=s.availability?.available!==false,enabled=available&&!!(c.enabled&&c.automatic),busy=available&&(!!s.currentJob||auto.running),needs=(s.conflicts?.length||0)+(s.pending?.length||0),lastError=available?(auto.lastError||s.lastError):null;
 const status=!available?s.availability.reason:busy?'正在同步':!enabled?'自动同步已暂停':lastError?'暂未同步成功，将自动重试':needs?'同步已完成，有内容需要核对':auto.lastSuccess?'自动同步正常':'正在准备首次同步',Icon=busy?RefreshCw:!enabled?PauseCircle:lastError||needs?AlertCircle:CheckCircle2;
 async function toggle(checked:boolean){setChanging(true);setError('');try{await a.write('sync.configure',{patch:{enabled:checked,automatic:checked,includeInbox:true},ifMatch:s.configVersion||a.w.settings.connection._version},{quiet:true,local:true});const r=await a.read('sync.status',{compact:true});setDetail(r.data);}catch(e){setError((e as Error).message);}finally{setChanging(false);}}
 return <div className="sync-settings"><h1>连接与同步</h1>
  <div className="sync-setting-row"><div><h2>OmniFocus 自动同步</h2><Help>{available?'收取收件箱，送回整理好的待办，同步完成状态。':'仅在 macOS 上连接 OmniFocus，本地任务、日历及撤销功能不受影响。'}</Help></div><Switch label="自动同步 OmniFocus" checked={enabled} disabled={!available||changing||!!a.unknown} onCheckedChange={checked=>void toggle(checked)}/></div>
  <div className="sync-current-status"><div className="sync-status-summary" role="status"><Icon size={16} className={busy?'sync-spinning':''}/><span>{status}</span></div><Button size="small" disabled={!enabled||busy||a.saving||!!a.unknown} onClick={async()=>{try{setError('');await a.write('sync.request',{reason:'retry'},{quiet:true,local:true});setDetail((await a.read('sync.status',{compact:true})).data);}catch(e){setError((e as Error).message);}}}><RefreshCw size={13}/>{busy?'同步中…':lastError?'立即重试':'现在同步'}</Button></div>
  {available&&<dl className="sync-status-list"><div><dt>上次成功</dt><dd>{stamp(auto.lastSuccess||s.lastAlignedAt||s.lastPulledAt)}</dd></div><div><dt>同步时机</dt><dd>启动、收件箱整理时；保存后约 10 秒；每 5 分钟检查</dd></div><div><dt>项目与标签</dt><dd>保留原结构，已有任务更新原对象</dd></div></dl>}
  <Help>{available?'KSF 主服务运行时持续检查；休眠或退出后，下次运行补同步。':'已有连接配置和同步记录会保留，在 macOS 上运行时可继续使用。'}</Help>
  {available&&(error||lastError)&&<p className="sync-inline-error" role="alert">{error||lastError.message}</p>}

  {available&&!!needs&&<details className="sync-review" open><summary>需要核对 · {needs} 项</summary><Help>其余任务继续同步。下面这些内容两边都有变化，选择后自动继续。</Help>
   {(s.conflicts||[]).map((x:Data)=><div className="sync-review-item" key={x.id}><strong>{a.w[x.kind]?.find((r:Data)=>r.id===x.localId)?.name||'原任务'} · {fieldNames[x.field]||x.field}</strong><div className="compare"><div><small>KSF</small><pre>{typeof x.local==='string'?x.local:JSON.stringify(x.local,null,2)}</pre></div><div><small>OmniFocus</small><pre>{typeof x.remote==='string'?x.remote:JSON.stringify(x.remote,null,2)}</pre></div></div>{x.field==='missing'?<Help>原对象已不存在，当前保留 KSF 内容。</Help>:<div className="inline"><Button size="small" onClick={()=>void a.write('sync.resolve',{conflictId:x.id,choice:'local'},{quiet:true}).then(async()=>{await a.read('sync.request',{reason:'retry',operationId:crypto.randomUUID()});setDetail((await a.read('sync.status',{compact:true})).data);}).catch(()=>{})}>保留 KSF</Button>{<Button size="small" onClick={()=>void a.write('sync.resolve',{conflictId:x.id,choice:x.field==='arrangement'?'keep-text':'remote'},{quiet:true}).then(async()=>{await a.read('sync.request',{reason:'retry',operationId:crypto.randomUUID()});setDetail((await a.read('sync.status',{compact:true})).data);}).catch(()=>{})}>采用 OmniFocus</Button>}</div>}</div>)}
   {(s.pending||[]).map((p:Data)=><Pending key={p.id} pending={p} onRefresh={async()=>setDetail((await a.read('sync.status',{compact:true})).data)}/>)}
  </details>}
 </div>;
}
function Pending({pending:p,onRefresh}:{pending:Data,onRefresh:()=>Promise<void>}){const a=useApp(),[remoteId,setRemoteId]=useState('');return <div className="sync-review-item"><strong>上次操作结果待核对</strong><Help>系统会先查原操作，核实前不会重复创建。</Help><details><summary>补充对应对象</summary><TextField size="small" label="OmniFocus 对象 ID（选填）" value={remoteId} onValueChange={setRemoteId}/><Button size="small" onClick={()=>void a.write('sync.reconcile',{pendingId:p.id,...(remoteId?{remoteId}:{})},{quiet:true}).then(onRefresh).catch(()=>{})}>核对原操作</Button></details></div>;}
