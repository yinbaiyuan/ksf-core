import React,{useId,useRef,useState} from 'react';
import {Dialog} from '@ksf/sdk/dialog';
import {BookOpen,ChevronRight,Plus,AlignLeft} from 'lucide-react';
import {useApp,useDraft} from './state';
import {Button,TextField,TextArea} from './components';
import {Data} from './shared';
import {referenceIndex,referencePath} from '../domain/reference-structure.mjs';
import {useReferenceSubmission,ReferenceStatus} from './reference-state';

export function ReferenceListForm({onClose,onCreated}:{onClose:()=>void,onCreated:(id:string)=>void}){
 const a=useApp(),d=useDraft('reference:new',{name:'',note:'',items:[]},'missing',{exclusive:true}),formId=useId();
 const operation=useReferenceSubmission(d.key,(out,request)=>{a.clearDraftIf(d.key,request.value);a.setNotice('已创建清单 · '+out.data.name);onCreated(out.data.id);});
 const close=()=>{if(!operation.canClose())return false;onClose();};
 return <Dialog open title="新建参考清单" width={460} centered closeOnOutside={false} onClose={close} footer={<div className="ref-dialog-actions"><Button disabled={operation.saving} onClick={close}>取消</Button><Button type="submit" form={formId} variant="solid" tone="primary" loading={operation.saving} disabled={!d.value.name.trim()||operation.blocked}>创建清单</Button></div>}>
  <form id={formId} className="tm-app ref-dialog" onSubmit={e=>{e.preventDefault();void operation.submit('referenceLists.create',{name:d.value.name.trim(),note:d.value.note,items:[],ifMatch:'missing'},d.value).catch(()=>{});}} onKeyDown={e=>{if(e.key==='Enter'&&(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229))e.preventDefault();}}>
   <TextField autoFocus label="清单名称" placeholder="例如：回顾引子、内容选题" value={d.value.name} disabled={operation.saving||operation.blocked} onValueChange={name=>{operation.clearError();d.set({...d.value,name});}}/>
   <TextArea label="说明" placeholder="这份清单用来提醒自己什么？（选填）" rows={3} value={d.value.note} disabled={operation.saving||operation.blocked} onValueChange={note=>d.set({...d.value,note})}/>
   <ReferenceStatus operation={operation}/>
  </form>
 </Dialog>;
}
export function CaptureReference({list,version,item,onClose,onOpen,onCreated}:{list:Data,version:string,item:Data,onClose:()=>void,onOpen:(id:string)=>void,onCreated?:(id:string)=>void}){
 const a=useApp(),d=useDraft('reference-capture:'+list.id+':'+item.id,{name:item.name,note:''},version,{exclusive:true}),formId=useId(),[notes,setNotes]=useState(!!d.value.note),input=useRef<HTMLInputElement>(null),index=referenceIndex(list.items),active=(list.linkedTasks||[]).filter((task:Data)=>task.itemId===item.id&&task.status==='active');
 const operation=useReferenceSubmission(d.key,(out,request)=>{a.clearDraftIf(d.key,request.value);a.setToastAction(null);a.setNotice('已加入待分配 · '+out.data.name);onCreated?.(out.data.id);onClose();});
 const close=()=>{if(!operation.canClose())return false;onClose();};
 function submit(){void operation.submit('referenceLists.capture',{id:list.id,itemId:item.id,name:d.value.name.trim(),note:d.value.note},d.value).catch(()=>{});}
 return <Dialog open title="生成任务" width={480} centered closeOnOutside={false} onClose={close} footer={<div className="ref-dialog-actions"><span className="ref-dialog-destination">保存到待分配</span><Button disabled={operation.saving} onClick={close}>取消</Button><Button type="submit" form={formId} variant="solid" tone="primary" loading={operation.saving} disabled={!d.value.name.trim()||operation.blocked}>添加任务</Button></div>}>
  <form id={formId} className="tm-app ref-dialog" onSubmit={e=>{e.preventDefault();submit();}} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229){if(e.key==='Enter')e.preventDefault();return;}if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();submit();}}}>
   <div className="ref-source-breadcrumb" title={list.name+' / '+referencePath(index,item.id)}><BookOpen size={15}/><span>{list.name}</span><ChevronRight size={13}/><span>{item.name}</span></div>
   <TextField ref={input} autoFocus label="任务名称" placeholder="把点子改成这次具体要做的事" value={d.value.name} disabled={operation.saving||operation.blocked} onValueChange={name=>{operation.clearError();d.set({...d.value,name});}}/>
   {notes?<TextArea label="备注" rows={3} placeholder="补充说明（选填）" value={d.value.note} disabled={operation.saving||operation.blocked} onValueChange={note=>d.set({...d.value,note})}/>:<Button className="ref-note-toggle" variant="text" size="small" onClick={()=>setNotes(true)}><AlignLeft size={14}/>添加备注</Button>}
   {active.length>0&&<details className="ref-related-notice"><summary>已有 {active.length} 项关联任务未完成，仍可再次生成</summary>{active.map((task:Data)=><button type="button" key={task.id} onClick={()=>{onClose();onOpen(task.id);}}>{task.name}<ChevronRight size={13}/></button>)}</details>}
   <ReferenceStatus operation={operation}/>
  </form>
 </Dialog>;
}
