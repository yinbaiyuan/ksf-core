import {appointmentRange} from '../domain/appointments.mjs';
import {at,addDays,wallTime,need} from '../domain/dates.mjs';

export function appointmentForm(block,tz){
 if(block._timeInput)return block._timeInput;
 const range=appointmentRange(block,tz);
 if(range.allDay)return {allDay:true,startDate:range.startDate,endDate:addDays(range.endDate,-1),startTime:'00:00',endTime:'00:00'};
 const start=wallTime(range.start,tz),end=wallTime(range.end,tz);
 return {allDay:false,startDate:start.slice(0,10),endDate:end.slice(0,10),startTime:start.slice(11,16),endTime:end.slice(11,16)};
}
/** Incomplete inputs belong to the existing UI draft, never the business store. */
export function applyAppointmentForm(block,form,tz){
 const next={...block,allDay:form.allDay};delete next._timeInput;
 try{
  need(form.startDate,'请选择日程开始日期');need(form.endDate,'请选择日程结束日期');
  if(!form.allDay){need(form.startTime,'请填写日程开始时刻');need(form.endTime,'请填写日程结束时刻');}
  next.start=form.allDay?{kind:'date',value:form.startDate}:at(form.startDate,form.startTime,tz);
  next.end=form.allDay?{kind:'date',value:addDays(form.endDate,1)}:at(form.endDate,form.endTime,tz);
  appointmentRange(next,tz);return next;
 }catch(error){return {...next,start:null,end:null,_timeInput:{...form,error:error.message}};}
}
export function switchAppointmentMode(block,allDay,tz){
 const form=appointmentForm(block,tz);if(form.allDay===allDay)return block;
 if(allDay){
  let endDate=form.endDate;if(form.endTime==='00:00'&&endDate>form.startDate)endDate=addDays(endDate,-1);
  return applyAppointmentForm(block,{...form,allDay:true,endDate},tz);
 }
 return applyAppointmentForm(block,{...form,allDay:false,endDate:form.endDate?addDays(form.endDate,1):'',startTime:'00:00',endTime:'00:00'},tz);
}
export function appointmentSummary(block,tz){
 const range=appointmentRange(block,tz);
 if(range.allDay){const end=addDays(range.endDate,-1);return (range.startDate===end?range.startDate:range.startDate+' — '+end)+' · 全天';}
 return wallTime(range.start,tz).replace('T',' ').slice(0,16)+' — '+wallTime(range.end,tz).replace('T',' ').slice(0,16);
}
