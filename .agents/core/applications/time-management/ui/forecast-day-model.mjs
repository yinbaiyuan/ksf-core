import {appointmentRange} from '../domain/appointments.mjs';
import {epoch,at,addDays,localDay} from '../domain/dates.mjs';
import {forecastTasks} from './attention-model.mjs';
/** A day agenda has real intervals for appointments and points for plans. Never infer an end from estimates. */
export function forecastDayModel(view,events,blocks,day,{busy=true,reserved=true,windows=[],search=''}={}){
 const tz=view.timezone,lo=epoch(at(day,'00:00',tz),tz),hi=epoch(at(addDays(day,1),'00:00',tz),tz),tasks=forecastTasks(view,events),consumed=new Set(),entries=[];
 const linkedIds=new Set(blocks.filter(b=>b.state==='active'&&b.source?.taskId).map(b=>b.source.taskId));
 if(!busy)for(const [id,task]of tasks){if(linkedIds.has(id)){task.attention.visibleSignals=task.attention.visibleSignals.filter(s=>s.type!=='plan');if(!task.attention.visibleSignals.length)tasks.delete(id);}}
 const appointments=busy?blocks.filter(b=>b.state==='active').map(b=>({...b,...appointmentRange(b,tz)})).filter(b=>b.start<hi&&b.end>lo).filter(b=>!search||((b.title||b.name||'')+' '+(b.note||'')).toLocaleLowerCase().includes(search.toLocaleLowerCase())||tasks.has(b.source?.taskId)).map(b=>({...b,kind:'busy',key:'busy:'+b.id,originalStart:b.start,originalEnd:b.end,start:Math.max(lo,b.start),end:Math.min(hi,b.end),taskId:b.source?.taskId||null})).sort((a,b)=>a.start-b.start||a.end-b.end||a.id.localeCompare(b.id)):[];
 for(const b of appointments){const linked=view.tasks.find(t=>t.id===b.taskId);if(!tasks.has(b.taskId)&&linked){tasks.set(linked.id,{...linked,attention:{...linked.attention,visibleSignals:[],group:'forecast'}});}const task=tasks.get(b.taskId);if(task&&!consumed.has(task.id)){b.task=task;consumed.add(task.id);}b.continuesBefore=b.originalStart<lo;b.continuesAfter=b.originalEnd>hi;b.overlaps=appointments.filter(x=>x.id!==b.id&&x.start<b.end&&b.start<x.end).map(x=>x.title||x.name);entries.push(b);}
 for(const task of tasks.values()){if(consumed.has(task.id))continue;const plan=task.attention.visibleSignals.find(e=>e.type==='plan');if(plan&&plan.value.kind!=='date'){entries.push({kind:'plan',key:'plan:'+task.id,start:epoch(plan.value,tz),end:null,task});consumed.add(task.id);}}
 if(reserved)for(const w of windows.filter(w=>w.availability!=='available'&&w.end>lo&&w.start<hi))entries.push({kind:'reserved',key:'reserved:'+w.id+':'+w.origin,start:Math.max(lo,w.start),end:Math.min(hi,w.end),title:w.purpose||'个人保留',availability:w.availability});
 entries.sort((a,b)=>a.start-b.start||(['busy','plan','reserved'].indexOf(a.kind)-['busy','plan','reserved'].indexOf(b.kind))||a.key.localeCompare(b.key));
 const untimed=[...tasks.values()].filter(t=>!consumed.has(t.id)),groups=[['due','截止提醒'],['plan','当天计划'],['defer','到时可开始']].map(([id,title])=>({id,title,items:untimed.filter(t=>(t.attention.visibleSignals.some(s=>s.type==='due')?'due':t.attention.visibleSignals.some(s=>s.type==='plan')?'plan':'defer')===id)}));
 const timelineDue=entries.filter(e=>e.task?.attention.visibleSignals.some(s=>s.type==='due')).map(e=>e.task);
 return {date:day,entries,groups,timelineDue,taskCount:tasks.size,busyCount:appointments.length,dueCount:[...tasks.values()].filter(t=>t.attention.visibleSignals.some(s=>s.type==='due')).length,lo,hi};
}
/** Pure session compatibility: a former week page becomes the same date in forecast; drafts untouched. */
export function restoreForecastNavigation(value){if(value?.ui?.page!=='week')return value;const date=value.date;return {...value,ui:{...value.ui,page:'forecast',...(/^\d{4}-\d{2}-\d{2}$/.test(date||'')?{forecastBucket:date,forecastMonth:date.slice(0,7)+'-01'}:{})}};}
export function busyRangeText(entry,tz){const text=n=>new Intl.DateTimeFormat('zh-CN',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(n);return {start:entry.continuesBefore?'00:00':text(entry.start),end:entry.continuesAfter||entry.end===epoch(at(addDays(localDay(entry.start,tz),1),'00:00',tz),tz)?'24:00':text(entry.end)};}
/** Shared full-day scale. Bars use actual intervals, plans have no inferred width.
 * Zoned tick instants also keep DST days honest (a civil day may have 23/25 hours).
 */
export function forecastDayScale(model,tz){
 const position=value=>Math.max(0,Math.min(100,(value-model.lo)/(model.hi-model.lo)*100));
 const ticks=Array.from({length:9},(_,i)=>{const hour=i*3;return {hour,label:String(hour).padStart(2,'0')+':00',left:position(hour===24?model.hi:epoch(at(model.date,String(hour).padStart(2,'0')+':00',tz),tz))};});
 return {ticks,marks:model.entries.map(entry=>({key:entry.key,left:position(entry.start),width:entry.end==null?null:position(entry.end)-position(entry.start)}))};
}
/** One shared canvas: only intersecting appointments need another lane. */
export function forecastDayAxis(model,tz,pixelWidth=800){
 const scale=forecastDayScale(model,tz),marks=new Map(scale.marks.map(m=>[m.key,m])),ends=[],intervals=[],reservations=[],points=[];
 for(const entry of model.entries){
  const mark=marks.get(entry.key);
  if(entry.kind==='busy'){
   let lane=ends.findIndex(end=>end<=entry.start);if(lane<0)lane=ends.length;ends[lane]=entry.end;
   intervals.push({...entry,...mark,lane});
  }else if(entry.kind==='reserved')reservations.push({...entry,...mark});
  const plan=entry.kind==='busy'?null:entry.task?.attention.visibleSignals.find(s=>s.type==='plan');
  if(plan&&plan.value.kind!=='date'){
   const instant=epoch(plan.value,tz);if(instant>=model.lo&&instant<model.hi)points.push({task:entry.task,entryKey:entry.key,start:instant,left:(instant-model.lo)/(model.hi-model.lo)*100});
  }
 }
 points.sort((a,b)=>a.start-b.start||a.task.id.localeCompare(b.task.id));
 const pointGroups=[],spacing=28/Math.max(1,pixelWidth)*100;
 for(const point of points){let group=pointGroups.at(-1);if(!group||point.left-group.left>=spacing){group={key:'points:'+point.task.id,left:point.left,points:[]};pointGroups.push(group);}group.points.push(point);}
 return {ticks:scale.ticks,intervals,reservations,pointGroups,laneCount:ends.length,height:Math.max(64,ends.length*32+44)};
}
