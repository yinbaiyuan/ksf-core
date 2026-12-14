import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Dialog} from '@ksf/sdk/dialog';
import {TreeSelect} from '@ksf/sdk/tree-select';
import {AlignLeft,Check,Inbox,LoaderCircle,Plus,X,CornerDownLeft,ChevronUp} from 'lucide-react';
import {useApp,useDraft} from './state';
import {Button,TextField,TextArea,DatePicker,tagNodes} from './components';
import {containerOptions} from './container-options.mjs';
import {creationPayload,sameContainer} from './task-creation-model.mjs';
import {Data,datesEqual,operationId,containerName} from './shared';

/** A durable submission is separate from editable input. Recovery always queries its original ID. */
function useTaskCreation(d:any,quick:boolean,onSaved:(task:Data,disposition:string)=>void){
 const a=useApp(),[saving,setSaving]=useState(false),[error,setError]=useState(''),[errorCode,setErrorCode]=useState(''),busy=useRef(false),latest=useRef<any>(null);
 const pending=a.ui.creationPending?.[d.key];latest.current={d,onSaved,pending};
 const setPending=(value:Data|null)=>a.updateUi((ui:Data)=>({creationPending:{...(ui.creationPending||{}),[d.key]:value}}));
 function finish(out:Data,submitted:Data){
  const current=latest.current.d;
  const unchanged=datesEqual(current.value,submitted.value)||!a.drafts[d.key];
  a.clearDraftIf(d.key,submitted.value);setPending(null);setError('');
  if(unchanged)latest.current.onSaved(out.data,submitted.disposition);
  else a.setNotice('已保存上一条任务，新的输入已保留');
 }
 async function recover(){
  const saved=latest.current.pending;if(!saved||busy.current)return;
  busy.current=true;setSaving(true);setError('');
  try{
   const receipt=await a.read('operations.get',{id:saved.operationId});
   if(!receipt.data?.result?.data?.id){setError('原操作仍未得到确定结果，请稍后核对。');return;}
   if(a.unknown?.input?.operationId===saved.operationId)await a.reconcile();
   finish(receipt.data.result,saved);
  }catch{setError('暂未查到确定回执，输入和原操作号已保留。请稍后核对。');}
  finally{busy.current=false;setSaving(false);}
 }
 useEffect(()=>{if(pending&&!busy.current)void recover();},[pending?.operationId,a.unknown?.input?.operationId]);
 async function submit(disposition='close'){
  if(busy.current||pending||a.unknown||!d.value.name?.trim())return;
  busy.current=true;setSaving(true);setError('');
  const submitted={operationId:operationId(),value:structuredClone(d.value),disposition};setPending(submitted);
  try{
   const out=await a.write('tasks.create',{...creationPayload(submitted.value,quick),operationId:submitted.operationId,ifMatch:'missing'},{draftKey:d.key,draftValue:submitted.value,local:true,quiet:true});
   finish(out,submitted);
  }catch(e){
   const err=e as any;setErrorCode(err.code||'');
   if(!['INVALID_RESPONSE','OUTCOME_UNKNOWN','INTERNAL_ERROR'].includes(err.code)&&err.code)setPending(null);
   setError(err.message||'保存结果待核对，输入已保留。');
  }finally{busy.current=false;setSaving(false);}
 }
 return {saving,error,errorCode,pending,submit,recover,blocked:saving||!!pending||!!a.unknown};
}

export function QuickCapture({open,onClose}:{open:boolean,onClose:()=>void}){
 const a=useApp(),d=useDraft('capture:inbox',{name:'',note:'',noteOpen:false},'missing',{active:open,exclusive:true}),input=useRef<HTMLInputElement>(null),[notice,setNotice]=useState('');
 const c=useTaskCreation(d,true,(task,disposition)=>{
  if(disposition==='continue'){d.clear();setNotice('已收集 · '+task.name);requestAnimationFrame(()=>input.current?.focus());}
  else{a.setNotice('已收集到待分配 · '+task.name);onClose();}
 });
 const close=()=>{if(c.saving)return false;onClose();};
 useEffect(()=>{if(open){setNotice('');requestAnimationFrame(()=>input.current?.focus());}},[open]);
 const noteOpen=d.value.noteOpen===undefined?!!d.value.note:!!d.value.noteOpen;
 return <Dialog open={open} title={<span className="capture-heading"><Inbox size={16} aria-hidden/><span>快速收集</span></span>} width={520} centered closeOnOutside={false} onClose={close} initialFocus={input} footer={false} className="tm-app overlay-skin capture-dialog"><form className="capture-form" onSubmit={e=>{e.preventDefault();void c.submit();}} onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();void c.submit();}}}>
  <div className="capture-writing"><TextField label="任务名称" ref={input} autoFocus variant="outlined" size="large" className="capture-title" aria-label="收集任务标题" placeholder="记下一件要做的事…" value={d.value.name||''} disabled={c.saving} onValueChange={name=>{setNotice('');d.set({...d.value,name});}} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter'&&!e.metaKey&&!e.ctrlKey){e.preventDefault();void c.submit();}}}/>
  {noteOpen&&<TextArea label="备注" aria-label="收集任务备注" placeholder="添加补充说明、链接或想法…" autoSize minRows={2} maxRows={7} disabled={c.saving} value={d.value.note||''} onValueChange={note=>d.set({...d.value,note,noteOpen:true})}/>}</div>
  <div className="capture-meta"><span className="capture-destination"><Inbox size={13} aria-hidden/><span>保存到待分配</span></span><Button className="capture-note-toggle" variant="text" size="small" aria-expanded={noteOpen} disabled={c.saving} onClick={()=>d.set({...d.value,noteOpen:!noteOpen})}>{noteOpen?<ChevronUp size={14}/>:<AlignLeft size={14}/>}{noteOpen?'收起备注':d.value.note?'展开备注':'添加备注'}</Button></div>
  {notice&&<div className="capture-notice" role="status"><Check size={14}/>{notice}</div>}
  <CreationFeedback creation={c}/>
  <div className="capture-footer"><div className="capture-footer-left">{d.dirty?<Button size="large" variant="text" disabled={c.blocked} onClick={()=>{d.clear();setNotice('');input.current?.focus();}}>放弃草稿</Button>:<span className="capture-key-hint"><kbd>Esc</kbd>关闭</span>}</div><div className="capture-actions"><Button size="large" variant="outlined" disabled={!d.value.name?.trim()||c.blocked} onClick={()=>void c.submit('continue')}>保存并继续</Button><Button size="large" type="submit" variant="solid" tone="primary" loading={c.saving} disabled={!d.value.name?.trim()||c.blocked}>保存<CornerDownLeft size={14} aria-hidden/></Button></div></div>
 </form></Dialog>;
}

function CreationFeedback({creation:c}:{creation:any}){
 return <>{c.error&&<p className="creation-error" role="alert">{c.error}</p>}{c.pending&&!c.saving&&<div className="creation-receipt"><span>上次提交待核对，原输入已保留。</span><Button size="small" variant="text" onClick={()=>void c.recover()}>核对原操作</Button></div>}</>;
}

export function NewTaskRow({request}:{request:Data}){
 const a=useApp(),d=useDraft(request.key,request.seed,'missing'),input=useRef<HTMLInputElement>(null),root=useRef<HTMLElement>(null),[candidates,setCandidates]=useState<Data[]>(a.w.tasks),[candidateError,setCandidateError]=useState('');
 useEffect(()=>{if(request.legacy&&!a.drafts[request.key])d.set({...request.seed,...request.legacy.value});},[request.key]);
 useEffect(()=>{let alive=true;(async()=>{const items:Data[]=[];let offset=0;do{const r=await a.read('tasks.list',{limit:500,offset});items.push(...r.data.items);offset=r.data.nextOffset??-1;}while(offset>=0);if(alive)setCandidates(items);})().catch((e:Error)=>{if(alive)setCandidateError(e.message);});return()=>{alive=false;};},[request.key,a.collectionRevision.tasks]);
 const close=()=>a.updateUi((ui:Data)=>({taskCreation:ui.taskCreation?.key===request.key?null:ui.taskCreation}));
 const c=useTaskCreation(d,false,(task)=>{
  if(request.legacy)a.clearDraftIf(request.legacy.key,request.legacy.value);
  const stillHere=a.page===request.page&&a.ui.taskCreation?.key===request.key;close();if(stillHere)a.updateUi({selectedTask:task.id,inspectorKind:'task',inspectorOpen:true});
  const destination=task.container.kind==='task'?'父任务「'+(a.peek('tasks',task.container.id)?.data?.name||'原父任务')+'」':containerName(task,a.w);a.setNotice('已保存到'+destination+' · '+task.name);a.setToastAction({label:'查看任务',run:async()=>{a.updateUi({selectedTask:task.id,inspectorKind:'task',inspectorOpen:true});}});
 });
 useLayoutEffect(()=>{input.current?.focus();root.current?.scrollIntoView({block:'nearest'});},[request.focus]);
 const value=d.value,container=value.container||{kind:'inbox'},containerValue=container.kind==='inbox'?'inbox':container.kind+':'+container.id;
 const nodes=containerOptions({id:'__new__'},candidates,a.w.projects),hasNode=(rows:any[]):boolean=>rows.some(n=>n.id===containerValue||n.children&&hasNode(n.children));
 if(!hasNode(nodes))nodes.push({id:containerValue,label:request.containerName||a.peek('tasks',container.id)?.data?.name||'原父任务',children:[]});
 const setContainer=(selected:string)=>{const[kind,id]=selected.split(':'),next=kind==='inbox'?{kind}:{kind,id};d.set({...value,container:next,...(!sameContainer(next,container)?{afterTaskId:null}:{})});};
 return <article ref={root} className="new-task-row" role="treeitem" aria-label="新建任务录入行" data-new-task={request.key}>
  <div className="new-task-title"><Plus size={17}/><TextField ref={input} autoFocus aria-label="新任务标题" placeholder="新任务" value={value.name||''} disabled={c.saving} onValueChange={name=>d.set({...value,name})} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();void c.submit();}if(e.key==='Escape'&&!c.saving){e.preventDefault();close();}}}/><Button aria-label="关闭新建，保留草稿" size="small" variant="text" disabled={c.saving} onClick={close}><X size={14}/></Button></div>
  <div className="new-task-context"><TreeSelect size="small" aria-label="新任务归属" searchable clearable={false} disabled={c.saving} nodes={nodes} value={containerValue} onValueChange={v=>setContainer(v as string)}/><TreeSelect size="small" aria-label="新任务标签" placeholder="添加标签" multiple searchable cascadeChecks={false} clearable disabled={c.saving} nodes={tagNodes(a.w.tags)} value={value.tagIds||[]} onValueChange={tagIds=>d.set({...value,tagIds})}/><DatePicker size="small" aria-label="新任务计划日期" placeholder="计划日期" disabled={c.saving} value={value.plannedDate?.value||''} onValueChange={day=>d.set({...value,plannedDate:day?{kind:'date',value:day}:null})}/></div>
  {candidateError&&<p className="creation-error">归属列表暂未读全：{candidateError}。当前已选归属保留。</p>}<CreationFeedback creation={c}/>
  {c.errorCode==='CREATE_POSITION_CHANGED'&&value.afterTaskId&&!c.pending&&<Button size="small" variant="text" onClick={()=>d.set({...value,afterTaskId:null})}>改为添加到当前归属末尾</Button>}
  <div className="new-task-footer"><span>{c.saving?<><LoaderCircle size={13} className="saving-spinner"/>正在保存…</>:d.dirty?'回车保存 · Esc 保留草稿并关闭':'填写标题后回车保存'}</span><div>{d.dirty&&<Button size="small" variant="text" disabled={c.blocked} onClick={()=>{if(request.legacy)a.clearDraftIf(request.legacy.key,request.legacy.value);d.clear();close();}}>放弃草稿</Button>}<Button size="small" variant="solid" tone="primary" loading={c.saving} disabled={!value.name?.trim()||c.blocked} onClick={()=>void c.submit()}>添加</Button></div></div>
 </article>;
}

export function NewTaskFallback({main}:{main:React.RefObject<HTMLElement|null>}){
 const a=useApp(),request=a.ui.taskCreation;
 const active=request?.page===a.page?request:null;
 const [fallback,setFallback]=useState<string|null>(null);
 // The parent ref is ready after the layout phase. Re-evaluate when an async
 // outline arrives or a split panel is remounted during window resizing.
 useEffect(()=>{
  const root=main.current;
  if(!root||!active){setFallback(null);return;}
  const selector='[data-creation-scope="'+CSS.escape(active.target||'')+'"]';
  const reconcile=()=>setFallback(root.querySelector(selector)?null:active.key);
  reconcile();
  const observer=new MutationObserver(reconcile);
  observer.observe(root,{subtree:true,childList:true,attributeFilter:['data-creation-scope']});
  return ()=>observer.disconnect();
 },[main,active?.key,active?.target,active?.focus]);
 return active&&fallback===active.key?<NewTaskRow request={active}/>:null;
}
