import {appointmentForm,applyAppointmentForm,switchAppointmentMode} from './appointment-form.mjs';
import {wallTime,epoch} from '../domain/dates.mjs';

export const taskAppointments=(tt,id)=>tt.busyBlocks.filter(b=>b.source?.taskId===id);
const cleanForm=f=>Object.fromEntries(['allDay','startDate','endDate','startTime','endTime'].map(k=>[k,f[k]]));
export function appointmentSeed(task,day,tz){
 const plan=task.plannedDate;
 const text=plan?(plan.kind==='date'?plan.value:wallTime(epoch(plan,tz),tz)):day;
 return {allDay:false,startDate:text.slice(0,10),endDate:text.slice(0,10),startTime:text.slice(11,16),endTime:''};
}
export function appointmentEditorState(block,tz,seed,task={}){return {timing:block?cleanForm(appointmentForm(block,tz)):seed,present:!!block,appointmentId:block?.id||null,state:block?.state||null,timezone:tz,planState:{plannedDate:task.plannedDate||null,timeMode:task.shouldUseFloatingTimeZone??null}};}
export function appointmentInput(timing,tz){const block=applyAppointmentForm({},timing,tz);if(block._timeInput)throw Error(block._timeInput.error);return {start:block.start,end:block.end,allDay:block.allDay};}
export function switchTaskAppointmentMode(timing,allDay,tz){
 const block=applyAppointmentForm({},timing,tz);return cleanForm(appointmentForm(switchAppointmentMode(block,allDay,tz),tz));
}
/** A time range is one conflict unit; unrelated timetable edits merge on a fresh snapshot. */
export function appointmentChanged(base,latest){
 if(base.timezone!==latest.timezone||base.present!==latest.present||base.appointmentId!==latest.appointmentId||base.state!==latest.state)return true;
 if(JSON.stringify(base.planState)!==JSON.stringify(latest.planState))return true;
 return base.present&&JSON.stringify(base.timing)!==JSON.stringify(latest.timing);
}
export function cancelTaskAppointment(a,taskId,block,task={},convert=false){
 const base=appointmentEditorState(block,a.w.timezone,{},task);
 return a.appointmentWrite(convert?'tasks.convertToPlan':'tasks.cancelAppointment',{id:taskId,appointmentId:block.id},{message:convert?'已改为普通计划，保留当前开始时间':'已取消日程并清除安排，任务保留',checkFresh:fresh=>{
  const latest=taskAppointments(fresh.data,taskId).find(b=>b.id===block.id);
  if(appointmentChanged(base,appointmentEditorState(latest,fresh.data.timezone,{},fresh.task||task)))throw Error('安排已在别处修改，请重新查看后再操作。');
 }});
}
