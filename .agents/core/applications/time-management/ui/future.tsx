import {beginGuide,guideProgress,advanceGuide} from './future-guide.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {Layers,RotateCcw,CheckCircle2,CircleHelp} from 'lucide-react';
import {useApp} from './state';
import {Data,localText,AppError,operationId} from './shared';
import {TaskOutline} from './outline';
import {Button,Help} from './components';
import {futureScope,reviewTarget,reviewRows} from './future-model.mjs';

function ReviewDue({date,timezone}:{date?:Data,timezone:string}){const day=date?localText(date,timezone).slice(0,10).replaceAll('-','/'):'';return <span className="future-project-due" role="img" aria-label="需要回顾" title={'需要回顾'+(day?' · 回顾日期 '+day:'')}><CircleHelp size={15} aria-hidden="true"/></span>;}

export function FutureDirectory({onNavigate}:{onNavigate?:()=>void}){
 const a=useApp(),v=a.w.future;if(!v)return null;const scope=futureScope(a.ui,v),selected=scope==='all'?null:reviewTarget(a.ui,v);
 function choose(id:string|null){a.updateUi({futureScope:id?'review':'all',reviewProjectId:id,futureReviewFinished:false,futureGuideProjectId:null,selectedTask:null,inspectorKind:null});onNavigate?.();}
 return <div className="of-simple-directory"><nav className="of-directory-list of-grouped-directory future-directory" aria-label="将来也许项目"><button className={'of-directory-all future-directory-all'+(scope==='all'?' selected':'')} aria-current={scope==='all'?'page':undefined} onClick={()=>choose(null)}><Layers size={16}/><span>全部事项</span><small>{v.itemCount} 项</small></button><div className="of-directory-group future-project-list">{v.projects.map((p:Data)=><button key={p.id} className={'of-directory-item future-directory-project'+(selected===p.id?' selected':'')} aria-current={selected===p.id?'page':undefined} onClick={()=>choose(p.id)} title={p.name+(p.reviewDue?' · 已到回顾日期':'')}><Layers size={15}/><span className="of-directory-name">{p.name}</span>{p.reviewDue&&<ReviewDue date={p.nextReviewDate} timezone={v.timezone}/>}<small>{p.ids.length}</small></button>)}</div></nav></div>;
}
export function Future({onOpen,search=''}:{onOpen:(id:string)=>void,search?:string}){
 const a=useApp(),v=a.w.future;if(!v)return null;return futureScope(a.ui,v)==='all'?<FutureBrowse onOpen={onOpen} search={search}/>:<ProjectReview onOpen={onOpen} search={search}/>;
}
function FutureBrowse({onOpen,search}:{onOpen:(id:string)=>void,search:string}){
 const a=useApp(),v=a.w.future,map=new Map<string,Data>(v.tasks.map((t:Data)=>[t.id,t])),projects=v.projects.filter((p:Data)=>p.ids.length||!p.pinned),query=search.trim().toLocaleLowerCase();
 const openProject=(id:string,guide=false)=>a.updateUi({futureScope:'review',reviewProjectId:id,futureReviewFinished:false,futureGuideProjectId:guide?id:null,selectedTask:null,inspectorKind:null});
 return <div className="future-page"><header className="of-page-heading"><div><h1>将来也许</h1><p>{v.itemCount} 项 · {v.projects.length} 个项目</p></div></header>{projects.map((p:Data)=>{const items=reviewRows({items:p.ids.map((id:string)=>map.get(id)).filter(Boolean),ancestors:v.ancestors||[]},query);return <section className="future-pool" key={p.id}><header><div><h2><button className="future-project-title" onClick={()=>openProject(p.id)}>{p.name}</button><small>{p.ids.length}</small></h2><p>{p.reviewDue?'待回顾':p.nextReviewDate?'下次回顾 '+localText(p.nextReviewDate,v.timezone).slice(0,10).replaceAll('-','/'):'未设置回顾日期'}</p></div><Button size="small" variant="text" onClick={()=>openProject(p.id,true)}>{a.ui['futureGuide:'+p.id]?'继续回顾':'逐项回顾'}</Button></header>{items.length?<TaskOutline items={items} onOpen={onOpen} group={false} hideProject stateKey={'future:'+p.id} label={p.name+'事项'}/>:<Help>{query?'没有匹配事项':'没有未完成事项，可回顾项目现状。'}</Help>}</section>;})}{!projects.length&&<div className="attention-empty"><Layers size={26}/><strong>暂时没有保留事项或到期项目</strong></div>}</div>;
}
function ProjectReview({onOpen,search}:{onOpen:(id:string)=>void,search:string}){
 const a=useApp(),v=a.w.future,pid=reviewTarget(a.ui,v),[snapshot,setSnapshot]=useState<Data|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[changed,setChanged]=useState(false),[reload,setReload]=useState(0),[saving,setSaving]=useState(false),[moving,setMoving]=useState(false),inFlight=useRef(false),currentId=useRef(pid);currentId.current=pid;
 useEffect(()=>{if(pid&&!a.ui.futureReviewFinished&&(a.ui.futureScope!=='review'||!a.ui.reviewProjectId))a.updateUi({futureScope:'review',reviewProjectId:pid});},[pid,a.ui.futureScope,a.ui.reviewProjectId,a.ui.futureReviewFinished]);
 const finished=a.ui.futureReviewFinished&&!a.ui.reviewProjectId,valid=snapshot?.project.id===pid,pending=a.ui.futurePendingReview,guideKey='futureGuide:'+pid,saved=a.ui[guideKey],guiding=a.ui.futureGuideProjectId===pid,progress=valid?guideProgress(snapshot,saved):null;
 useEffect(()=>{if(valid&&guiding&&!saved)a.updateUi({[guideKey]:beginGuide(snapshot)});},[valid,guiding,guideKey,!!saved]);
 useEffect(()=>{if(!pid||finished){setSnapshot(null);return;}let alive=true;setLoading(true);a.read('reviews.get',{id:pid}).then((r:any)=>{if(!alive)return;setSnapshot(prev=>{if(prev?.project.id===pid&&prev!.snapshotToken!==r.data.snapshotToken)setChanged(true);else if(prev?.project.id!==pid)setChanged(false);return r.data;});}).catch((e:Error)=>{if(alive)setError(prev=>prev||e.message);}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[pid,finished,a.collectionRevision.tasks,a.collectionRevision.projects,a.w.future.date,a.w.timezone,reload]);
 async function afterSuccess(id:string){
  const out=await a.read('reviews.list');await a.refresh();a.updateUi({futurePendingReview:null,['futureGuide:'+id]:null,...(a.ui.futureGuideProjectId===id?{futureGuideProjectId:null}:{})});
  // The user may have switched away while saving. Keep that newer target.
  if(currentId.current!==id)return;
  const next=out.data.items.find((p:Data)=>p.id!==id);
  a.updateUi({reviewProjectId:next?.id||null,futureReviewFinished:!next,selectedTask:null,inspectorKind:null});setError('');setChanged(false);
 }
 async function reconcile(){if(!pending||inFlight.current)return;setSaving(true);try{const out=await a.read('operations.get',{id:pending.operationId});if(out.data.result){if(a.unknown?.input?.operationId===pending.operationId)await a.reconcile();await afterSuccess(pending.id);}else setError('原操作尚未完成，请稍后再核对。');}catch{setError('暂未找到确定回执。原操作号和现场已保留，可继续核对。');}finally{setSaving(false);}}
 async function returnInbox(){
  const task=progress?.current;if(!valid||!task||loading||inFlight.current||pending||a.unknown)return;
  inFlight.current=true;setMoving(true);setError('');let committed=false;
  try{await a.write('tasks.organize',{id:task.id,destination:'inbox',ifMatch:task._version},{local:true,quiet:true});committed=true;a.setNotice('已放回待分配，稍后统一整理');const fresh=await a.read('reviews.get',{id:pid});if(currentId.current===pid){setSnapshot(fresh.data);setChanged(false);}}
  catch(e){if(currentId.current!==pid)return;const err=e as AppError;if(committed){setSnapshot(null);setError('任务已放回待分配，下一项读取失败，请刷新内容继续。');}else if(!['OUTCOME_UNKNOWN','INVALID_RESPONSE','INTERNAL_ERROR'].includes(err.code))setError(err.message);if(err.code==='CONFLICT'&&!committed)setReload(n=>n+1);}
  finally{inFlight.current=false;setMoving(false);}
 }
 async function mark(){
  if(!valid||!snapshot||loading||inFlight.current||pending||a.unknown||guiding&&!progress?.ready)return;
  const input={id:pid,ifMatch:snapshot!.project._version,snapshotToken:snapshot.snapshotToken,reviewedTaskIds:snapshot.reviewedTaskIds,confirmed:true,operationId:operationId()};
  inFlight.current=true;setSaving(true);setError('');a.updateUi({futurePendingReview:input});
  try{await a.write('reviews.mark',input,{local:true,quiet:true});await afterSuccess(pid);}catch(e){const err=e as AppError;setError(err.message);if(err instanceof AppError&&!['OUTCOME_UNKNOWN','INVALID_RESPONSE','INTERNAL_ERROR'].includes(err.code)){a.updateUi({futurePendingReview:null});if(['REVIEW_CHANGED','CONFLICT','INCOMPLETE_REVIEW','INVALID_STATE'].includes(err.code)){setChanged(true);setReload(n=>n+1);}}}finally{inFlight.current=false;setSaving(false);}
 }
 if(finished||!pid)return <div className="future-review"><div className="attention-empty"><CheckCircle2 size={28}/><strong>{finished?'本轮回顾已完成':'当前没有待回顾项目'}</strong><p>{finished?'检查记录和下次日期已更新。':'可在未来池中随时主动回顾。'}</p><Button size="small" onClick={()=>a.updateUi({futureScope:'all',futureReviewFinished:false,reviewProjectId:null})}>查看全部事项</Button></div></div>;
 const rows=valid?reviewRows(snapshot,search):[],matchCount=valid?rows.filter((t:Data)=>snapshot!.reviewedTaskIds.includes(t.id)).length:0,project=valid?snapshot!.project:a.w.projects.find((p:Data)=>p.id===pid);
 const saveProgress=(next:Data)=>a.updateUi({[guideKey]:next,selectedTask:null,inspectorKind:null});
 const startGuide=()=>{if(!valid)return;if(!saved)saveProgress(beginGuide(snapshot));a.updateUi({futureGuideProjectId:pid,selectedTask:null,inspectorKind:null});};
 const pause=()=>a.updateUi({futureGuideProjectId:null,selectedTask:null,inspectorKind:null});
 return <div className="future-review"><header className="of-page-heading future-project-heading"><div><h1>{project?.name||'项目'}{valid&&snapshot!.reviewDue&&<ReviewDue date={project?.nextReviewDate} timezone={v.timezone}/>}</h1><p>{valid?snapshot!.reviewedTaskIds.length+' 项未完成':'读取中…'}{project?.nextReviewDate?' · 下次回顾 '+localText(project.nextReviewDate,v.timezone).slice(0,10).replaceAll('-','/'):''}{loading&&valid?' · 更新中…':''}</p></div>{guiding?<Button size="small" variant="text" onClick={pause}>稍后继续</Button>:<Button size="small" variant="solid" tone="primary" disabled={!valid||loading||!snapshot?.reviewable||!!pending} onClick={startGuide}>{saved?'继续回顾':'逐项回顾'}</Button>}</header>
 {pending&&<div className="future-review-message" role="status"><span>完成回顾的结果待核对，原操作号已保留。</span><Button size="small" loading={saving} onClick={()=>void reconcile()}>核对原操作</Button></div>}
 {error&&<div className="future-review-message" role="alert"><span>{error}</span><Button size="small" onClick={()=>{setError('');setReload(n=>n+1);}}>刷新内容</Button></div>}
 {changed&&!error&&<p className="future-review-hint" role="status">内容已更新，请按最新清单核对。</p>}
 {!valid?<Help>{loading?'正在读取完整项目…':'尚未读到项目内容，请刷新重试。'}</Help>:!snapshot!.reviewable?<Help>这个项目已结束，不在回顾队列中。请选择其他项目。</Help>:guiding?<GuidedReview snapshot={snapshot!} progress={progress!} saved={saved} onProgress={saveProgress} onPause={pause} onReturnInbox={()=>void returnInbox()} onFinish={()=>void mark()} moving={moving} saving={saving||a.saving} loading={loading} blocked={!!pending||!!a.unknown}/>:<>{saved&&<p className="future-review-hint">上次已看过 {progress!.seenCount} / {progress!.items.length} 项，可继续回顾。</p>}{search&&<p className="future-review-hint">搜索只影响清单显示，逐项回顾仍覆盖整份项目。</p>}{rows.length?<TaskOutline items={rows} onOpen={onOpen} group={false} hideProject stateKey={'future:review:'+pid} label="项目完整事项"/>:<div className="future-empty"><RotateCcw size={24}/><strong>{search?'没有匹配事项':'这个项目没有未完成事项'}</strong><p>{search?'清除搜索后可查看整份项目。':'也可以进入逐项回顾，核对项目现状。'}</p></div>}</>}
 </div>;
}
function GuidedReview({snapshot,progress,saved,onProgress,onPause,onReturnInbox,onFinish,moving,saving,loading,blocked}:{snapshot:Data,progress:Data,saved:Data,onProgress:(v:Data)=>void,onPause:()=>void,onReturnInbox:()=>void,onFinish:()=>void,moving:boolean,saving:boolean,loading:boolean,blocked:boolean}){
 const task=progress.current,disabled=saving||moving||loading||blocked;
 const advance=()=>{if(task)onProgress(advanceGuide(snapshot,saved,task.id));};
 return <section className="future-guide" aria-label="逐项回顾">{task?<>
 <div className="future-guide-status">还有 {progress.remaining.length} 项待回顾</div>
 <div className="future-guide-item"><h2>{task.name}</h2>{task.note&&<p className="future-guide-note">{task.note}</p>}</div>
 <div className="future-guide-actions"><Button variant="solid" tone="primary" loading={moving} disabled={disabled} onClick={onReturnInbox}>放回待分配</Button><Button disabled={disabled} onClick={advance}>已查看，暂不做</Button></div>
 </>:<div className="future-guide-summary"><CheckCircle2 size={24}/><strong>{progress.items.length?'这份项目已逐项看过':'这份项目没有未完成事项'}</strong><p>确认回顾后，只更新检查记录和下次日期。</p><div className="inline"><Button size="small" variant="solid" tone="primary" loading={saving} disabled={disabled||!progress.ready} onClick={onFinish}>完成本次回顾</Button><Button size="small" onClick={onPause}>返回清单</Button><Button size="small" variant="text" disabled={disabled} onClick={()=>onProgress(beginGuide(snapshot))}>重新看一遍</Button></div></div>}</section>;
}
