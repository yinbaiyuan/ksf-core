import {addDays} from '../domain/dates.mjs';
import {slotBounds} from './time-calendar-model.mjs';
import {standardDay,inheritedProfileSlots} from '../domain/calendar-periods.mjs';
/** Editor-only reference rows never enter the effective calendar or its capacity. */
export function standardReferenceSlots(tt,day,slots){const weekday=(new Date(day+'T12:00Z').getUTCDay()+6)%7+1;return standardDay(tt,weekday).slots.filter(s=>!slots.some(current=>current.id===s.id)).map(s=>({...s,id:'standard-reference:'+s.id,_calendarReference:true}));}
/** Keep the effective calendar's provenance: a subscription replaces the weekly reference. */
export function dateCalendarColumn(tt,day,resolved){
 const holiday=resolved.holiday&&!resolved.override?resolved.holiday:null;
 const holidayIds=new Set(holiday?inheritedProfileSlots(tt,holiday.profileId,day).map(s=>s.id):[]);
 const slots=resolved.slots.map(slot=>{
  const layer=holidayIds.has(slot.id)?'holiday':resolved.override&&slot._period?.scope.kind==='weekly'?'manual':null;
  if(!layer)return slot;
  // One weekly source can serve ordinary days and a different set of subscribed dates.
  const id=slot._period?.scope.kind==='weekly'?layer+':'+JSON.stringify([layer==='holiday'?[holiday.profileId,holiday.isOffDay,holiday.name]:resolved.override.id,slot.id]):slot.id;
  return {...slot,id,_calendarLayer:layer,...(layer==='holiday'?{_calendarHoliday:holiday}:{})};
 });
 return {...resolved,slots,references:resolved.holiday?[]:standardReferenceSlots(tt,day,resolved.slots)};
}
export const gridColumnSlots=column=>[...(column.references||[]),...column.slots];
export const isCalendarReference=(slot,columns)=>!!(slot?._calendarReference||columns[0]?.id.length===10&&slot?._period?.scope.kind==='weekly')&&!['holiday','manual'].includes(slot?._calendarLayer);
export const isCalendarReadOnly=(slot,columns)=>!!(slot?._calendarReference||columns[0]?.id.length===10&&slot?._period?.scope.kind==='weekly');
const sorted=days=>[...days].sort((a,b)=>a<b?-1:a>b?1:0);
export function periodGridScope(slot,columns){const scope=slot._period?.scope,contains=c=>(slot._calendarReference?c.references||[]:c.slots).some(s=>s.id===slot.id);if(scope?.kind==='weekly'&&columns[0]?.id.length===10)return {kind:'dates',days:columns.filter(contains).map(c=>c.id)};return scope||{kind:columns[0]?.id.length===10?'dates':'weekly',days:columns.filter(contains).map(c=>c.id.length===10?c.id:Number(c.id))};}
export function shiftPeriodScope(scope,delta){const days=sorted(scope.days);if(scope.kind==='weekly')delta=Math.max(1-days[0],Math.min(7-days.at(-1),delta));return {...scope,days:days.map(day=>scope.kind==='weekly'?day+delta:addDays(day,delta))};}
export function resizePeriodScope(scope,edge,delta){const days=sorted(scope.days),first=days[0],last=days.at(-1),step=(day,n)=>scope.kind==='weekly'?day+n:addDays(day,n);let boundary=step(edge==='first'?first:last,delta);if(scope.kind==='weekly')boundary=Math.max(1,Math.min(7,boundary));boundary=edge==='first'?(boundary>last?last:boundary):(boundary<first?first:boundary);const kept=days.filter(day=>edge==='first'?day>=boundary:day<=boundary);if(edge==='first')for(let day=step(first,-1);day>=boundary&&kept.length<(scope.kind==='weekly'?7:366);day=step(day,-1))kept.push(day);else for(let day=step(last,1);day<=boundary&&kept.length<(scope.kind==='weekly'?7:366);day=step(day,1))kept.push(day);return {...scope,days:sorted(kept)};}
export const scopeColumns=(scope,columns)=>columns.flatMap((c,i)=>scope.days.includes(scope.kind==='weekly'?Number(c.id):c.id)?[i]:[]);
export function connectedRuns(indices){const runs=[];for(const i of [...indices].sort((a,b)=>a-b)){const last=runs.at(-1);if(last&&last.to+1===i)last.to=i;else runs.push({from:i,to:i});}return runs;}
/** One hit target and caption per period; only actual gaps split its painted surface. */
export function calendarGridObjects(columns){const objects=new Map();for(const [index,column] of columns.entries())for(const slot of gridColumnSlots(column)){if(!objects.has(slot.id))objects.set(slot.id,{id:slot.id,slot,indices:[],column:column.id,scope:periodGridScope(slot,columns)});objects.get(slot.id).indices.push(index);}const rows=[...objects.values()].map(row=>({...row,runs:connectedRuns(row.indices),start:slotBounds(row.slot)[0],end:slotBounds(row.slot)[1]}));const overlap=(a,b)=>a.start<b.end&&b.start<a.end&&a.indices.some(i=>b.indices.includes(i));const ordered=[...rows].sort((a,b)=>a.start-b.start||b.indices.length-a.indices.length||a.id.localeCompare(b.id));for(const row of ordered){const used=new Set(ordered.filter(x=>x!==row&&x.lane!==undefined&&overlap(row,x)).map(x=>x.lane));row.lane=0;while(used.has(row.lane))row.lane++;}for(const row of rows){const group=new Set([row]);let grew=true;while(grew){grew=false;for(const x of rows)if(!group.has(x)&&[...group].some(y=>overlap(x,y))){group.add(x);grew=true;}}row.lanes=Math.max(...[...group].map(x=>x.lane))+1;}return rows;}
