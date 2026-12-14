import {validateAll} from './model.mjs';import {need} from './dates.mjs';import {clone} from './storage.mjs';
export function independentAppointmentCall(app,method,input){
 const {id,data,operationId,ifMatch,source}=input;
 return app.repo.store.transaction({operationId,op:method,id,...(data?{data}:{}),ifMatch,...(source?{source}:{})},tx=>{
  const row=tx.get('timetable','personal');need(row.version===ifMatch,'日程已在别处改变，请重新读取并核对','CONFLICT');
  const tt=clone(row.data),index=tt.busyBlocks.findIndex(b=>b.id===id),old=tt.busyBlocks[index];
  need(!old?.source?.taskId,'关联任务的日程请在任务检查器中修改');
  let appointment;
  if(method==='appointments.cancel'){need(old,'未找到日程','NOT_FOUND');appointment={...old,state:'cancelled'};}
  else {need(method==='appointments.save'&&data&&data.id===id,'日程身份无效');need(!data._timeInput,'请完整填写日程起止时间');need(typeof data.title==='string'&&data.title.trim(),'请填写日程内容');for(const key of Object.keys(data))need(['id','title','start','end','allDay','state','source','note'].includes(key),'日程字段不支持：'+key);need(!data.source?.taskId,'关联任务请使用任务日程接口');appointment={...clone(data),title:data.title.trim(),state:'active',source:old?.source||data.source||'本人录入'};}
  if(index<0)tt.busyBlocks.push(appointment);else tt.busyBlocks[index]=appointment;tt.modified=new Date().toISOString();const all=app.repo.all();all.timetable=tt;validateAll(all);tx.put('timetable',tt,row.version);return {data:{appointment,timezone:tt.timezone}};
 });
}
