import {reviewDue} from './reviews.mjs';
import {effective,projectId} from './model.mjs';
import {epoch,localDay,at,addDays} from './dates.mjs';
const POOLS=['week','month','quarter','year'];
/** Shared read-only snapshot: deadline risks first, then arrived plans or unplanned starts. */
export function attention(all,now=Date.now()){
 const tz=all.timetable.timezone,day=localDay(now,tz),lo=epoch(at(day,'00:00',tz),tz),hi=epoch(at(addDays(day,1),'00:00',tz),tz),roles=all.settings.organization.roles,focusIds=new Set(all.settings.views.focusByDate?.[day]||[]),tm=new Map(all.tasks.map(t=>[t.id,t])),pm=new Map(all.projects.map(p=>[p.id,p]));
 const groups={urgent:[],focus:[],ready:[],later:[],replan:[],waiting:[],optional:[],blocked:[]},events=[],rows=[],hidden={closed:0,inheritedClosed:0,notYet:0,inbox:0};
 const pools=POOLS.map(role=>{const p=pm.get(roles[role]);return {role,id:p.id,name:p.name,nextReviewDate:p.nextReviewDate,reviewDue:reviewDue(p,tz,now),ids:[],requiredReviewCount:all.tasks.filter(t=>t.status==='active'&&projectId(t,tm)===p.id).length};});
 function signal(t,e,field,type){const value=e[field];if(!value)return null;const chain=[t];let cur=t;while(cur.container.kind==='task'){cur=tm.get(cur.container.id);chain.push(cur);}const p=pm.get(e.projectId);if(p)chain.push(p);const source=chain.find(x=>JSON.stringify(x[field])===JSON.stringify(value))||t;return {taskId:t.id,type,value,date:localDay(epoch(value,tz),tz),sourceId:source.id,sourceName:source.name,inherited:source.id!==t.id};}
 for(const t of all.tasks){if(t.status!=='active'){hidden.closed++;continue;}const e=effective(t,all,tz,now);if(e.inheritedClosed){hidden.inheritedClosed++;continue;}
  const pool=pools.find(p=>p.id===e.projectId),waiting=e.projectId===roles.waiting,signals=[signal(t,e,'dueDate','due'),signal(t,e,'plannedDate','plan'),signal(t,e,'deferDate','defer')].filter(Boolean),due=signals.find(s=>s.type==='due'),plan=signals.find(s=>s.type==='plan'),defer=signals.find(s=>s.type==='defer'),end=null,start=t.plannedDate&&t.plannedDate.kind!=='date'?epoch(t.plannedDate,tz):null;
  const deadline=due&&epoch(due.value,tz,true)<hi,explicit=focusIds.has(t.id),overlap=start!=null&&start<hi&&end>lo,planToday=plan?.date===day,expired=!!plan&&plan.date<day,matured=!!defer&&epoch(defer.value,tz)<=now,dayLater=(start??(plan?.date===day&&plan.value.kind!=='date'?epoch(plan.value,tz):defer?epoch(defer.value,tz):null));
  const row={...t,effective:e,attention:{signals,waiting,blocked:e.reasons,pool:pool?.role||null,group:null}};rows.push(row);if(pool)pool.ids.push(t.id);
  // Someday dates are still real dates. A deadline must not disappear behind a paused project.
  for(const s of signals)if(s.type==='due'||!pool)events.push(s);
  let group=null;
  if(deadline)group='urgent';
  else if(explicit)group='focus';
  else if(pool)continue;
  else if(plan?.date>day){hidden.notYet++;continue;}
  else if(e.available&&e.flagged)group='focus';
  else if(expired)group='replan';
  else if(dayLater!=null&&dayLater>now&&(overlap||planToday||defer?.date===day))group='later';
  else if(waiting&&(overlap||planToday||matured||!signals.length))group='waiting';
  else if(e.available&&(overlap||planToday||matured))group='ready';
  else if(!e.available&&(overlap||planToday||matured))group='blocked';
  else if(e.available&&t.container.kind!=='inbox'&&!signals.length)group='optional';
  else if(t.container.kind==='inbox')hidden.inbox++;
  else hidden.notYet++;
  if(group){row.attention.group=group;groups[group].push(t.id);}
 }
 // A future effective start hides the task until it arrives, including deadline reminders.
 // Other blockers can still carry a deadline reminder; forecast keeps all real dates.
 // An explicit future plan supersedes an already-arrived defer date, never the deadline.
 const currentRows=rows.filter(t=>{
  const e=t.effective,notStarted=e.deferDate&&epoch(e.deferDate,tz)>now,due=e.dueDate&&epoch(e.dueDate,tz,true)<hi;
  const reason=notStarted?null:due?'due':!e.available||t.attention.pool?null:e.plannedDate?(epoch(e.plannedDate,tz)<=now?'plan':null):e.deferDate&&epoch(e.deferDate,tz)<=now?'defer':null;
  t.attention.currentReason=reason;return !!reason;
 });
 const currentRank=t=>t.attention.currentReason==='due'?epoch(t.effective.dueDate,tz,true):epoch(t.effective.plannedDate||t.effective.deferDate,tz);
 const currentIds=currentRows.sort((a,b)=>Number(b.attention.currentReason==='due')-Number(a.attention.currentReason==='due')||currentRank(a)-currentRank(b)||a.order-b.order||a.id.localeCompare(b.id)).map(t=>t.id);
 const map=new Map(rows.map(t=>[t.id,t])),rank=id=>{const t=map.get(id);return t.effective.dueDate?epoch(t.effective.dueDate,tz,true):t.plannedDate?epoch(t.plannedDate,tz):t.effective.deferDate?epoch(t.effective.deferDate,tz):Infinity;};
 for(const ids of Object.values(groups))ids.sort((a,b)=>rank(a)-rank(b)||map.get(a).order-map.get(b).order||a.localeCompare(b));
 events.sort((a,b)=>a.date.localeCompare(b.date)||(['due','plan','defer'].indexOf(a.type)-['due','plan','defer'].indexOf(b.type))||rank(a.taskId)-rank(b.taskId));
 return {date:day,asOf:new Date(now).toISOString(),timezone:tz,tasks:rows,currentIds,groups,events,pools,hidden,primaryCount:currentIds.length,reviewDueCount:pools.filter(p=>p.reviewDue).length};
}
