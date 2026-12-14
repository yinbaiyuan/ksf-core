import path from 'node:path';
import {activeAppointments,alignCalendar} from './arrangements.mjs';
import {canonical,clone,hash} from './storage.mjs';
import {need} from './dates.mjs';
import {validateAll} from './model.mjs';
export function arrangementPreview(repo){
 const all=repo.all(),tt=repo.get('timetable','personal'),changes=[],ambiguous=[];
 for(const task of all.tasks){const blocks=activeAppointments(all.timetable,task.id);if(blocks.length>1){ambiguous.push({taskId:task.id,appointmentIds:blocks.map(b=>b.id)});continue;}if(!blocks.length)continue;
  const before=clone(task),blockBefore=clone(blocks[0]);alignCalendar(task,blocks[0],all.timetable.timezone);if(canonical(before.plannedDate)!==canonical(task.plannedDate)||canonical(blockBefore)!==canonical(blocks[0]))changes.push({taskId:task.id,appointmentId:blocks[0].id,before:before.plannedDate,after:task.plannedDate});
 }
 return {previewToken:hash({timetable:tt.version,tasks:all.tasks.map(t=>[t.id,t._version])}),changes,ambiguous};
}
export function unifyArrangements(repo,input){
 if(input.preview)return {data:arrangementPreview(repo),versions:{}};
 return repo.store.transaction({...input,op:'data.unifyArrangements'},tx=>{
  const preview=arrangementPreview(repo);need(preview.previewToken===input.previewToken,'兼容预览后数据已变化，请重新预览','CONFLICT');need(!preview.ambiguous.length,'存在多项旧日程，请先明确各任务的当前安排','AMBIGUOUS_APPOINTMENT');need(!repo.store.json('机器/活动同步.json')&&!repo.store.json('机器/同步状态.json')?.pending?.length,'先核对正在同步或结果未知的原操作','BUSY');
  const backup=repo.store.backup(path.join(path.dirname(repo.store.root),'备份','unify-'+input.operationId),input.operationId),all=repo.all(),tt=repo.get('timetable','personal'),oldTT=canonical(all.timetable),originals=[];
  for(const change of preview.changes){const task=all.tasks.find(t=>t.id===change.taskId),block=activeAppointments(all.timetable,task.id)[0];originals.push({task:clone(task),appointment:clone(block)});alignCalendar(task,block,all.timetable.timezone);task.modified=new Date().toISOString();const copy=clone(task);delete copy._version;tx.put('tasks',copy,task._version);}
  if(oldTT!==canonical(all.timetable))tx.put('timetable',all.timetable,tt.version);
  validateAll(all);tx.machine('机器/统一安排/'+encodeURIComponent(input.operationId)+'.json',{originals,backup});
  return {data:{...preview,backup,converted:preview.changes.map(x=>x.taskId)}};
 });
}
