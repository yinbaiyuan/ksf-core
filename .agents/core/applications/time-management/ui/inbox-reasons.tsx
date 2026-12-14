import React from 'react';
import {useApp} from './state';
import {Data} from './shared';
import {openTaskProcessing} from './task-processing';

export function InboxReasons({task}:{task:Data}){
 const a=useApp();
 const reasons:Data[]=task.organization?.reasons||[];
 if(!reasons.length)return null;
 return <div className="inbox-reasons" aria-label="待分配原因">
  {task.organization.collected&&<span className="inbox-origin">新收集</span>}
  {reasons.map(reason=><button key={reason.code} className="inbox-reason" title={({plannedDate:'安排计划，或放入将来也许',container:'选择归属项目或将来也许池',estimatedMinutes:'补充预计投入的分钟数',deferDate:'选择下次检查日期',appointment:'补充日程起止或设为全天',processing:'继续处理此事项'} as Record<string,string>)[reason.field]||'选择对应分类下的标签'} aria-label={'补全'+reason.label+' · '+task.name} onClick={e=>{
   e.stopPropagation();
   a.updateUi({selectedTask:task.id,inspectorKind:'task',inspectorOpen:true});
   if(reason.field==='processing')openTaskProcessing(a,task.id);
   else if(reason.field==='appointment')a.updateUi({['appointment-open:'+task.id]:'new',inspectorReveal:{id:task.id,field:'appointment',at:Date.now()}});
   else a.updateUi(reason.field==='plannedDate'?{taskAction:{id:task.id,kind:'schedule',at:Date.now()}}:{rowCommand:{id:task.id,field:reason.field,at:Date.now()}});
  }}>{reason.label}</button>)}
 </div>;
}
