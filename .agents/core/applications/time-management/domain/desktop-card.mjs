import {attention} from './attention.mjs';
import {appointmentRange} from './appointments.mjs';
import {at,addDays,epoch} from './dates.mjs';
import {inboxSnapshot} from './inbox.mjs';

/** A small projection of the same attention rules. No separate desktop priority. */
export function desktopOverview(repo,now=Date.now()){
 if(!repo.store.get('timetable','personal'))return {initialized:false,asOf:new Date(now).toISOString()};
 const all=repo.all();
 const view=attention(all,now),tz=view.timezone,projects=new Map(all.projects.map(p=>[p.id,p.name]));
 const byId=new Map(view.tasks.map(t=>[t.id,t]));
 const tasks=view.currentIds.map(id=>{const t=byId.get(id);return {id:t.id,name:t.name,flagged:t.flagged===true,version:t._version,status:t.status,projectName:projects.get(t.effective.projectId)||null,
  noProject:t.effective.projectId===all.settings.organization.roles.noProject,
  overdue:t.attention.currentReason==='due'&&epoch(t.effective.dueDate,tz,true)<now,
  estimatedMinutes:t.estimatedMinutes,reason:t.attention.currentReason,date:t.effective[t.attention.currentReason==='due'?'dueDate':t.attention.currentReason==='plan'?'plannedDate':'deferDate'],blocked:t.effective.reasons};});
 const lo=epoch(at(view.date,'00:00',tz),tz),hi=epoch(at(addDays(view.date,1),'00:00',tz),tz);
 const allAppointments=all.timetable.busyBlocks.filter(b=>b.state==='active').map(b=>{
  const r=appointmentRange(b,tz),task=b.source?.taskId?all._maps.tasks.get(b.source.taskId):null;
  return {id:b.id,title:task?.name||b.title||b.name||'日程',taskId:task?.id||null,...r,ongoing:r.start<=now&&now<r.end};
 });
 // Match forecast's unfiltered today bucket: one task once, including linked
 // all-day/cross-day appointments; independent appointments are not fake tasks.
 const todayIds=new Set(view.events.filter(e=>e.date===view.date).map(e=>e.taskId));
 for(const b of allAppointments)if(b.start<hi&&b.end>lo&&byId.has(b.taskId))todayIds.add(b.taskId);
 const todayTasks=[...todayIds].map(id=>byId.get(id)).filter(Boolean),inbox=inboxSnapshot(all);
 const counts={inbox:inbox.count,todayFlagged:todayTasks.filter(t=>t.flagged===true).length,todayTodo:todayTasks.length,todayDue:new Set(view.events.filter(e=>e.type==='due'&&e.date===view.date).map(e=>e.taskId)).size};
 const appointments=allAppointments.filter(b=>b.start<hi&&b.end>Math.max(lo,now)).sort((a,b)=>Number(b.ongoing)-Number(a.ongoing)||Number(b.allDay)-Number(a.allDay)||a.start-b.start||a.id.localeCompare(b.id));
 return {initialized:true,date:view.date,timezone:tz,asOf:view.asOf,revision:repo.store.revision?.()??null,counts,tasks,taskCount:tasks.length,appointments:appointments.slice(0,2),appointmentCount:appointments.length};
}
