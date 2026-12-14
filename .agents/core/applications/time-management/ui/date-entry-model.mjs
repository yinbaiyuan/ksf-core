import {epoch,wallTime,instant,validateDate,date} from '../domain/dates.mjs';
export function dateInputParts(value,tz){
 if(!value)return {day:'',time:'',seconds:':00'};
 if(value.kind==='date')return {day:value.value,time:'',seconds:':00'};
 const ms=value.kind==='datetime'?new Date(epoch(value,tz)).getUTCMilliseconds():0;
 const text=value.kind==='floating'?value.value:wallTime(epoch(value,tz),tz)+(ms?'.'+String(ms).padStart(3,'0'):'');
 return {day:text.slice(0,10),time:text.slice(11,16),seconds:text.slice(16)||':00'};
}
export function dateTimeKind(row){
 if(typeof row.shouldUseFloatingTimeZone==='boolean')return row.shouldUseFloatingTimeZone?'floating':'datetime';
 const dates=[row.deferDate,row.plannedDate,row.dueDate].filter(v=>v&&v.kind!=='date');
 return dates.some(v=>v.kind==='floating')&&!dates.some(v=>v.kind==='datetime')?'floating':'datetime';
}
/** Optional clock controls precision. No inferred time or mutation during display. */
export function editDateInput(value,day,time,tz,timeKind){
 if(!day)return null;date(day);
 if(!time)return {kind:'date',value:day};
 const kind=timeKind||(value?.kind==='floating'?'floating':'datetime'),old=dateInputParts(value,tz);
 if(old.day===day&&old.time===time&&value?.kind===kind)return structuredClone(value);
 const text=day+'T'+time+(old.time===time?old.seconds:':00');
 const next=kind==='floating'?{kind,value:text}:{kind:'datetime',value:new Date(instant(text,tz)).toISOString(),timeZone:tz};validateDate(next);return next;
}
