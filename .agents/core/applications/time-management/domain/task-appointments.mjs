import {appointmentRange} from './appointments.mjs';
import {need} from './dates.mjs';
import {clone} from './storage.mjs';
import {validateAll} from './model.mjs';
import {alignCalendar,calendarStart} from './arrangements.mjs';

export const linkedAppointments=(timetable,taskId)=>timetable.busyBlocks.filter(b=>b.source?.taskId===taskId);

/** One arrangement: timetable owns interval details and task.plannedDate mirrors its start. */
export function taskAppointmentCall(app,method,input){
 const repo=app.repo;
 if(method==='tasks.appointments'){
  repo.get('tasks',input.id);const tt=repo.get('timetable','personal');
  return {data:{taskId:input.id,timezone:tt.data.timezone,items:linkedAppointments(tt.data,input.id)},versions:{personal:tt.version}};
 }
 return repo.store.transaction({...input,op:method},tx=>{
  const task=tx.get('tasks',input.id);need(task,'任务不存在','NOT_FOUND');
  if(input.taskIfMatch)need(task.version===input.taskIfMatch,'任务安排已改变，请重新读取后合并','CONFLICT');
  const current=tx.get('timetable','personal');need(current?.version===input.ifMatch,'时间表已改变，请重新读取后合并','CONFLICT');
  const tt=clone(current.data),linked=linkedAppointments(tt,input.id),active=linked.filter(b=>b.state==='active');
  let previous=input.appointmentId?linked.find(b=>b.id===input.appointmentId):null;
  if(input.appointmentId)need(previous,'关联日程不存在或不属于此任务','NOT_FOUND');
  if(['tasks.cancelAppointment','tasks.convertToPlan'].includes(method)){
   need(input.appointmentId,'请选择要取消的日程');
   if(previous.state==='cancelled'){need(method!=='tasks.convertToPlan','该日程已取消，不能恢复为计划','CONFLICT');return {data:{taskId:input.id,task:clone(task.data),appointment:previous},versions:{personal:current.version,[task.data.id]:task.version}};}
  }else{
   need(input.data&&typeof input.data==='object'&&!Array.isArray(input.data),'需要日程起止信息');
   for(const key of Object.keys(input.data))need(['start','end','allDay'].includes(key),'日程字段不支持：'+key);
   need(typeof input.data.allDay==='boolean','请明确选择定时或全天');
   if(!previous){need(active.length<=1,'此任务有多项日程，请明确选择','AMBIGUOUS_APPOINTMENT');previous=active[0]||linked.find(b=>b.id==='task:'+input.id)||null;}
  }
  const id=previous?.id||'task:'+input.id;
  need(!tt.busyBlocks.some(b=>b.id===id&&b.source?.taskId!==input.id),'日程身份已被其他事项使用','CONFLICT');
  const block=method!=='tasks.setAppointment'?{...previous,state:'cancelled'}:{...previous,id,title:task.data.name,state:'active',source:previous?.source||{type:'task',taskId:input.id},...clone(input.data)};
  const plain=method==='tasks.convertToPlan'?calendarStart(previous,tt.timezone,task.data):null;
  if(method==='tasks.setAppointment'){
   const range=appointmentRange(block,tt.timezone);
   if(range.allDay){block.start={kind:'date',value:range.startDate};block.end={kind:'date',value:range.endDate};}
  }
  const index=tt.busyBlocks.findIndex(b=>b.id===id);if(index<0)tt.busyBlocks.push(block);else tt.busyBlocks[index]=block;
  // An explicit choice replaces older competing appointments, preserving their history.
  for(const other of active)if(other.id!==id)other.state='cancelled';
  if(method==='tasks.setAppointment')alignCalendar(task.data,block,tt.timezone);else task.data.plannedDate=plain;
  task.data.modified=new Date().toISOString();delete task.data._version;
  tt.modified=new Date().toISOString();const all=repo.all();all.timetable=tt;validateAll(all);
  const target=all.tasks.find(t=>t.id===input.id);Object.assign(target,task.data);validateAll(all);
  tx.put('tasks',task.data,task.version);
  tx.put('timetable',tt,current.version);
  return {data:{taskId:input.id,task:clone(task.data),appointment:clone(block)},source:input.source||{type:'system',statement:'明确调用任务日程接口'}};
 });
}
