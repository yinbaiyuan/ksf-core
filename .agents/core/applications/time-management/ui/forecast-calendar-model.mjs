import {forecastDayAxis} from './forecast-day-model.mjs';
import {epoch,at} from '../domain/dates.mjs';
/** Calendar presentation only consumes intervals; ordinary plans remain in the task list. */
export function calendarDayView(model,tz){
 const entries=model.entries.filter(e=>e.kind!=='plan'),appointments=entries.filter(e=>e.kind==='busy');
 const six=epoch(at(model.date,'06:00',tz),tz),twentyTwo=epoch(at(model.date,'22:00',tz),tz);
 // Empty early/late hours collapse independently. Actual appointments, including all-day
 // and cross-day occupancy, keep them visible; plans and reserved backgrounds do not.
 const early=appointments.some(e=>e.start<six&&e.end>model.lo),late=appointments.some(e=>e.start<model.hi&&e.end>twentyTwo);
 const startHour=early?0:6,endHour=late?24:22,lo=early?model.lo:six,hi=late?model.hi:twentyTwo;
 const axis=forecastDayAxis({...model,lo,hi,entries},tz),position=value=>Math.max(0,Math.min(100,(value-lo)/(hi-lo)*100));
 const hourPosition=hour=>position(hour===24?model.hi:epoch(at(model.date,String(hour).padStart(2,'0')+':00',tz),tz));
 const tickHours=[];for(let hour=startHour;hour<=endHour;hour++)if(hour===startHour||hour===endHour||(hour%(endHour-startHour>18?3:2)===0&&hour<=endHour-2))tickHours.push(hour);
 return {startHour,endHour,lo,hi,ticks:tickHours.map(hour=>({hour,label:String(hour).padStart(2,'0')+':00',left:hourPosition(hour)})),intervals:axis.intervals,reservations:axis.reservations,laneCount:axis.laneCount,laneHeight:80,eventHeight:72,padding:8,height:axis.laneCount?axis.laneCount*80+8:40,hourLines:Array.from({length:Math.round((hi-lo)/3600000)+1},(_,i)=>({left:Math.min(100,i*3600000/(hi-lo)*100)}))};
}

/** One normal outline row per task, regardless of whether it also owns calendar occupancy. */
export function forecastTaskGroups(model,tz){
 const rows=new Map(),calendarIds=new Set(),starts=new Map();
 for(const e of model.entries)if(e.task){rows.set(e.task.id,e.task);starts.set(e.task.id,e.start);if(e.kind==='busy')calendarIds.add(e.task.id);}
 for(const g of model.groups)for(const task of g.items)if(!rows.has(task.id))rows.set(task.id,task);
 const group=task=>task.attention.visibleSignals.some(s=>s.type==='due')?'due':calendarIds.has(task.id)||task.attention.visibleSignals.some(s=>s.type==='plan')?'plan':'defer';
 const score=(task,id)=>{const signal=task.attention.visibleSignals.find(s=>s.type===id);return signal?epoch(signal.value,tz,id==='due'):starts.get(task.id)??Infinity;};
 return [['due','截止提醒'],['plan','当天计划'],['defer','到时可开始']].map(([id,title])=>({id,title,items:[...rows.values()].filter(t=>group(t)===id).sort((a,b)=>score(a,id)-score(b,id)||(a.order??0)-(b.order??0)||a.id.localeCompare(b.id))}));
}
/** Keep the schedule list separate; reuse normal rows without mixing ordinary plans into it. */
export function forecastDaySections(model,tz){
 const scheduled=new Map(),independent=[],segments=[];
 for(const entry of model.entries.filter(e=>e.kind==='busy')){if(entry.taskId&&scheduled.has(entry.taskId))continue;if(entry.task){if(scheduled.has(entry.task.id))continue;scheduled.set(entry.task.id,entry.task);let segment=segments.at(-1);if(segment?.kind!=='tasks'){segment={kind:'tasks',key:entry.key,tasks:[]};segments.push(segment);}segment.tasks.push(entry.task);}else{independent.push(entry);segments.push({kind:'independent',key:entry.key,entry});}}
 return {tasks:[...scheduled.values()],independent,segments,groups:forecastTaskGroups(model,tz).map(group=>({...group,items:group.items.filter(task=>!scheduled.has(task.id))})),dueTaskId:[...scheduled.values()].find(task=>task.attention.visibleSignals.some(signal=>signal.type==='due'))?.id||null};
}
