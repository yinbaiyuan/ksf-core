import {standardSlots} from '../domain/calendar-periods.mjs';
import {standardProfileOptions} from './time-calendar-model.mjs';
export function referenceOptions(rows,current,missing){const options=rows.map(x=>({value:x.id,label:x.name}));if(current&&!options.some(x=>x.value===current))options.push({value:current,label:missing});return options;}
export function preferenceSummary(item,w){
 const conditions=item.conditions||{},target=item.target||{},parts=[];
 for(const [key,rows,missing] of [['projectId',w.projects,'原项目已不存在'],['tagId',w.tags,'原标签已不存在']])if(conditions[key])parts.push(rows.find(x=>x.id===conditions[key])?.name||missing);
 const profile=target.profileId?standardProfileOptions(w.timetable,[target.profileId]).find(x=>x.value===target.profileId):null,slot=target.profileId&&target.slotId?standardSlots(w.timetable,target.profileId).find(x=>x.id===target.slotId):null;
 return {scope:parts.join(' · ')||'全部任务',time:target.profileId?(profile?.label||'原作息已不存在')+(target.slotId?' · '+(slot?`${slot.start}–${slot.end}${slot.endDayOffset?'（次日）':''}${slot.purpose?' '+slot.purpose:''}`:'原时段已不存在'):''):target.slotId?'原时段已不存在':'文字偏好'};
}
export function patchPreference(value,id,patch){return {...value,items:value.items.map(item=>item.id===id?{...item,...patch}:item)};}
export const profileTarget=(target,profileId)=>({...target,profileId:profileId||null,slotId:null});
