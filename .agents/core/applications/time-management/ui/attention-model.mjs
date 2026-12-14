import {appointmentRange} from '../domain/appointments.mjs';
import {epoch,localDay,at,addDays} from '../domain/dates.mjs';
export function forecastEvents(view,options,search=''){
 const map=new Map(view.tasks.map(t=>[t.id,t])),match=t=>!search||(t.name+' '+t.note).toLocaleLowerCase().includes(search.toLocaleLowerCase()),events=view.events.filter(e=>{const t=map.get(e.taskId);return t&&match(t)&&(e.type==='due'||options[e.type]!==false)&&!(e.type==='defer'&&e.date<view.date);});
 return events;
}
export function eventsOnDate(view,events,date){return events.filter(e=>e.date===date);}
export function pastForecastEvents(view,events){return events.filter(e=>e.date<view.date&&(e.type==='due'||e.type==='plan'));}
export function forecastBusy(blocks,date,tz,lastDay){if(date==='past')return [];return blocks.filter(b=>{if(b.state!=='active')return false;const {start,end}=appointmentRange(b,tz);if(date==='future')return end>epoch(at(addDays(lastDay,1),'00:00',tz),tz);const lo=epoch(at(date,'00:00',tz),tz),hi=epoch(at(addDays(date,1),'00:00',tz),tz);return start<hi&&end>lo;});}

/** Each date bucket counts and displays each task once, retaining every date signal. */
export function forecastTasks(view,events){
 const source=new Map(view.tasks.map(t=>[t.id,t])),tasks=new Map();
 for(const event of events){const task=source.get(event.taskId);if(!task)continue;if(!tasks.has(task.id))tasks.set(task.id,{...task,attention:{...task.attention,visibleSignals:[],group:'forecast'}});const signals=tasks.get(task.id).attention.visibleSignals;if(!signals.some(s=>s.type===event.type&&s.date===event.date))signals.push(event);}
 return tasks;
}

/** Apply a visible temporary card scope without modifying saved forecast preferences. */
export function cardForecastScope(view,blocks,scope){
 const defaults={plan:true,defer:true,busy:true,reserved:true};
 // Old flagged links now open the same full forecast as today's todo counter.
 return {view,blocks,options:['todayFlagged','todayTodo','todayDue'].includes(scope)?defaults:null};
}
