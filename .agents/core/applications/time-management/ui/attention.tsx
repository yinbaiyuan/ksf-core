import React from 'react';
import {PlayCircle,Check} from 'lucide-react';
import {Accordion} from '@ksf/sdk/accordion';
import {EmptyState} from '@ksf/sdk/empty-state';
import {Button} from '@ksf/sdk/button';
import {useApp} from './state';
import {Data,dateSummary,containerName} from './shared';
import {TaskOutline} from './outline';
import {Help} from './components';
import {completedToday,projectInk} from './desk/journal.mjs';

export function CurrentAttention({onOpen,search='',onClear}:{onOpen:(id:string)=>void,search?:string,onClear:()=>void}) {
 const a=useApp(),w=a.w,v=w.attention;
 if(!v)return <Help>正在读取当前任务…</Help>;
 const map=new Map<string,Data>(v.tasks.map((task:Data)=>[task.id,task]));
 const items=(v.currentIds||[]).map((id:string)=>map.get(id))
  .filter((task:Data)=>task&&(task.name+' '+task.note).toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  .map((task:Data)=>({...task,attention:{...task.attention,group:'current',waiting:false}}));
 // The rolling list and the calendar day's receipts have different scopes.
 const done=search?[]:completedToday(w,v.date);
 return <div className="attention-page">
  <header className="of-page-heading">
   <div><h1>当前关注</h1><p>{v.date.replaceAll('-','/')} · {search?'匹配 '+items.length+' 项':items.length+' 项待办'}</p></div>
   {!search&&w.date===v.date&&<div className="journal-tally">
    <i><Check aria-hidden size={17}/></i><span><b key={done.length}>{done.length}</b>今日已完成</span>
   </div>}
  </header>
  {items.length?<TaskOutline items={items} onOpen={onOpen} group={false} preserveInput flat label="当前关注任务"/>:
   <EmptyState compact className="attention-empty" illustration={search?<PlayCircle size={24}/>:<Check size={26}/>}
    heading={search?'没有匹配的当前任务':'当前没有到时可做的任务'}
    description={search?null:'计划到时后，任务会出现在这里。'}
    actions={search?<Button size="small" onClick={onClear}>清除搜索</Button>:undefined}/>}
  {!!done.length&&<Accordion key={v.date} className="journal-history" appearance="plain"
   defaultValue={done.length<=5?['done']:[]} items={[{
    id:'done',title:<span className="journal-finished-title">今日已完成 <b>{done.length}</b></span>,
    content:<div className="journal-receipts">{done.map(({task,when}:{task:Data;when:Data})=>{
     const at=dateSummary(when,w.timezone);
     return <button type="button" key={task.id} aria-current={a.ui.selectedTask===task.id||undefined}
      onClick={()=>onOpen(task.id)} className="journal-receipt" aria-label={'查看已完成任务 '+task.name+'，'+at}>
      <i aria-hidden="true"><Check size={13}/></i>
      <span><s>{task.name}</s><small className="attention-project" data-ink={projectInk(task.effective?.projectId)}>{containerName(task,w)}</small></span>
      <time title={at}>{at.startsWith(v.date+' ')?at.slice(11):at}</time>
     </button>;
    })}</div>
   }]}/>}
 </div>;
}
