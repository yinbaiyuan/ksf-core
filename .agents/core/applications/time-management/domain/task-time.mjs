import {validateAll} from './model.mjs';
/** Legacy ranges are archival input, never a task's active time model. */
import {hash,clone} from './storage.mjs';import {need,epoch,wallTime} from './dates.mjs';
export function planNote(kind,x,tz,legacy=false){if(kind==='tags')return null;const lines=[`<!-- KSF_NEXT:${kind}:${x.id} -->`,kind==='tasks'?(legacy?'KSF 执行安排（自动更新）':'KSF 任务计划（自动更新）'):'KSF 项目关联（自动更新）'];if(kind==='tasks'){if(x.plannedDate)lines.push('计划：'+(x.plannedDate.kind==='datetime'?wallTime(epoch(x.plannedDate,tz),tz).replace('T',' '):x.plannedDate.value.replace('T',' ')));if(legacy){if(x.schedule){lines.push((x.schedule.mode==='fixed'?'固定预约，结束：':'允许执行范围，结束：')+wallTime(epoch(x.schedule.end,tz),tz).replace('T',' '));lines.push('本次预计投入：'+(x.schedule.budgetMinutes==null?'未填写':x.schedule.budgetMinutes+'分钟'));}else lines.push('尚未指定完整执行窗口');}else if(x.estimatedMinutes!=null)lines.push('预计时长：'+x.estimatedMinutes+'分钟');}lines.push('<!-- /KSF_NEXT -->');return lines.join('\n');}
const validBudget=n=>Number.isSafeInteger(n)&&n>0;
export const estimatedMinutes=t=>t.estimatedMinutes??(validBudget(t.schedule?.budgetMinutes)?t.schedule?.budgetMinutes:null);
export function retireSchedule(tx,task,tt,operationId,{replace=false}={}){
 const old=task.schedule;if(!old){delete task.schedule;return false;}
 const archive={taskId:task.id,plannedDate:clone(task.plannedDate),estimatedMinutes:task.estimatedMinutes??null,schedule:clone(old),operationId};
 tx.machine('机器/旧执行安排/'+encodeURIComponent(task.id)+'/'+encodeURIComponent(operationId)+'.json',archive);
 if(task.estimatedMinutes==null&&validBudget(old.budgetMinutes))task.estimatedMinutes=old.budgetMinutes;
 if(old.mode==='fixed'&&task.plannedDate&&old.end){const id='legacy-task:'+task.id,block={id,title:task.name,start:clone(task.plannedDate),end:clone(old.end),state:task.status==='dropped'?'cancelled':'active',allDay:false,source:{type:'legacy-task-schedule',taskId:task.id,archiveOperationId:operationId}};need(epoch(block.end,tt.timezone)>epoch(block.start,tt.timezone),'旧固定预约日期无效，原件保持');const index=tt.busyBlocks.findIndex(b=>b.id===id);if(index<0)tt.busyBlocks.push(block);else if(replace)tt.busyBlocks[index]=block;}
 delete task.schedule;return true;
}
export function timeMigration(repo,input={}){
 const sync=repo.store.json('机器/同步状态.json');const snapshot=repo.all(),targets=snapshot.tasks.filter(t=>Object.hasOwn(t,'schedule')),token=hash({tasks:targets.map(t=>[t.id,t._version]),timetable:repo.get('timetable','personal').version,sync});
 const warnings=targets.filter(t=>t.schedule?.budgetMinutes!=null&&!validBudget(t.schedule?.budgetMinutes)).map(t=>({code:'INVALID_LEGACY_ESTIMATE',taskId:t.id,message:'旧预算格式无效，仅归档原值，不作为预计时长'}));const preview={warnings,previewToken:token,tasks:targets.length,fixedAppointments:targets.filter(t=>t.schedule?.mode==='fixed').length,fillEstimates:targets.filter(t=>t.estimatedMinutes==null&&validBudget(t.schedule?.budgetMinutes)).length,keepDifferentEstimates:targets.filter(t=>t.estimatedMinutes!=null&&t.schedule?.budgetMinutes!=null&&t.estimatedMinutes!==t.schedule?.budgetMinutes).length};if(input.preview)return {data:preview,versions:{}};
 const prior=repo.store.receipt(input.operationId);if(prior){need(prior.payload===hash({operationId:input.operationId,op:'data.simplifyTaskTimes',previewToken:input.previewToken}),'同一操作编号对应不同内容','OPERATION_CONFLICT');return {...prior.result,replayed:true};}
 return repo.store.transaction({operationId:input.operationId,op:'data.simplifyTaskTimes',previewToken:input.previewToken},tx=>{
  need(!repo.store.json('机器/活动同步.json')&&!repo.store.json('机器/同步状态.json')?.pending?.length,'同步或未知结果尚未结束，请先核对原作业','BUSY');const all=repo.all(),rows=all.tasks.filter(t=>Object.hasOwn(t,'schedule')),tt=repo.get('timetable','personal');need(hash({tasks:rows.map(t=>[t.id,t._version]),timetable:tt.version,sync:repo.store.json('机器/同步状态.json')})===input.previewToken,'迁移前数据已有变化，请重新预览','CONFLICT');
  for(const task of rows){retireSchedule(tx,task,all.timetable,input.operationId);const v=clone(task);delete v._version;tx.put('tasks',v,task._version);}
  if(rows.some(t=>snapshot.tasks.find(x=>x.id===t.id)?.schedule?.mode==='fixed')){const data=clone(all.timetable);delete data._version;tx.put('timetable',data,tt.version);}
  if(sync){let changed=false;for(const [id,link]of Object.entries(sync.links?.tasks||{})){const old=snapshot.tasks.find(t=>t.id===id),current=all.tasks.find(t=>t.id===id);if(old&&current&&!link.base?.arrangement&&link.initialArrangement===planNote('tasks',old,all.timetable.timezone,true)){link.initialArrangement=planNote('tasks',current,all.timetable.timezone);changed=true;}}if(changed)tx.machine('机器/同步状态.json',sync);}
  validateAll(all);tx.machine('机器/任务时间模型.json',{version:2,operationId:input.operationId});return {data:{...preview,converted:rows.map(t=>t.id)}};
 });
}
