import {appointmentRange} from './appointments.mjs';
import {epoch,wallTime,addDays,convertDateMode,need} from './dates.mjs';
import {clone,canonical} from './storage.mjs';
export const activeAppointments=(tt,id)=>(tt?.busyBlocks||[]).filter(b=>b.state==='active'&&b.source?.taskId===id);
export function calendarStart(block,tz,task={}){const r=appointmentRange(block,tz),value=r.allDay?{kind:'date',value:r.startDate}:clone(block.start);return typeof task.shouldUseFloatingTimeZone==='boolean'?convertDateMode(value,task.shouldUseFloatingTimeZone,tz):value;}
export function unifiedPlan(task,tt){const rows=activeAppointments(tt,task.id);return rows.length===1?calendarStart(rows[0],tt.timezone,task):task.plannedDate;}
export function alignCalendar(task,block,tz){
 if(typeof task.shouldUseFloatingTimeZone==='boolean'&&!block.allDay)for(const field of ['start','end'])block[field]=convertDateMode(block[field],task.shouldUseFloatingTimeZone,tz);
 task.plannedDate=calendarStart(block,tz,task);
}
export function moveCalendar(block,start,tz){
 if(!start){block.state='cancelled';return;}
 const prior=appointmentRange(block,tz);
 if(start.kind==='date'){
  const endDay=prior.allDay?prior.endDate:wallTime(prior.end-1,tz).slice(0,10),startDay=wallTime(prior.start,tz).slice(0,10),days=prior.allDay?Math.round((Date.parse(endDay)-Date.parse(startDay))/86400000):Math.round((Date.parse(endDay)-Date.parse(startDay))/86400000)+1;
  block.allDay=true;block.start=clone(start);block.end={kind:'date',value:addDays(start.value,Math.max(1,days))};
 }else{const end=epoch(start,tz)+prior.end-prior.start;block.allDay=false;block.start=clone(start);block.end=start.kind==='floating'?{kind:'floating',value:wallTime(end,tz)}:{kind:'datetime',value:new Date(end).toISOString(),timeZone:start.timeZone};}
 appointmentRange(block,tz);
}
/** Used by every task write, including native merge. Preserve an interval when its start moves. */
export function alignTaskArrangement(all,task,before,{plannedChanged=canonical(task.plannedDate)!==canonical(before.plannedDate),preserveAllDay=false}={}){
 const rows=activeAppointments(all.timetable,task.id),old=canonical(all.timetable);
 if(rows.length>1){need(!plannedChanged,'旧数据有多项日程，请在日程编辑器中明确当前安排','AMBIGUOUS_APPOINTMENT');return false;}
 if(rows.length===1){const block=rows[0];if(plannedChanged){if(preserveAllDay&&block.allDay&&task.plannedDate&&wallTime(epoch(task.plannedDate,all.timetable.timezone),all.timetable.timezone).slice(11)==='00:00:00')task.plannedDate={kind:'date',value:wallTime(epoch(task.plannedDate,all.timetable.timezone),all.timetable.timezone).slice(0,10)};moveCalendar(block,task.plannedDate,all.timetable.timezone);}if(block.state==='active')alignCalendar(task,block,all.timetable.timezone);}
 return old!==canonical(all.timetable);
}
/** A timetable edit of a linked event has exactly the same semantics as the task editor. */
export function alignTimetableTasks(all,previous){
 const changed=[];for(const task of all.tasks){const before=canonical(task.plannedDate),current=activeAppointments(all.timetable,task.id),old=activeAppointments(previous,task.id);
  if(current.length===1)alignCalendar(task,current[0],all.timetable.timezone);else if(!current.length&&old.length)task.plannedDate=null;
  if(before!==canonical(task.plannedDate)){task.modified=new Date().toISOString();changed.push(task);}
 }return changed;
}
