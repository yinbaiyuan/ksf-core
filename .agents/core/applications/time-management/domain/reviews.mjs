import {hash} from './storage.mjs';
import {at,addDays,epoch,localDay,need} from './dates.mjs';
import {projectId,effective} from './model.mjs';

export const FUTURE_ROLES=['week','month','quarter','year'];
export const reviewable=p=>['active','onHold'].includes(p.status);
/** A review is due on its local calendar day, including today, never tomorrow. */
export function reviewDue(p,tz,now=Date.now()){
 return reviewable(p)&&!!p.nextReviewDate&&epoch(p.nextReviewDate,tz)<epoch(at(addDays(localDay(now,tz),1),'00:00',tz),tz);
}
export function reviewQueue(all,now=Date.now()){
 const tz=all.timetable.timezone;
 return all.projects.filter(p=>reviewDue(p,tz,now)).sort((a,b)=>epoch(a.nextReviewDate,tz)-epoch(b.nextReviewDate,tz)||a.order-b.order||a.id.localeCompare(b.id));
}
/** Complete review scope is independent of availability, search, collapse, and paging. */
export function reviewSnapshot(all,id,now=Date.now()){
 const p=all.projects.find(p=>p.id===id),tz=all.timetable.timezone;
 need(p,'项目不存在','NOT_FOUND');
 const map=all._maps?.tasks||new Map(all.tasks.map(t=>[t.id,t]));
 const tasks=all.tasks.filter(t=>t.status==='active'&&projectId(t,map)===id),ids=new Set(tasks.map(t=>t.id)),ancestors=new Map();
 for(const t of tasks){let cur=t;while(cur.container.kind==='task'){cur=map.get(cur.container.id);need(cur,'父任务不存在','INVALID_REFERENCE');if(!ids.has(cur.id))ancestors.set(cur.id,cur);}}
 const order=(a,b)=>a.order-b.order||a.id.localeCompare(b.id),context=[...ancestors.values()].sort(order);
 const snapshotToken=hash({schema:1,project:[p.id,p._version],tasks:[...tasks,...context].map(t=>[t.id,t._version]).sort(([a],[b])=>a.localeCompare(b)),timezone:tz,date:localDay(now,tz)});
 return {project:p,items:tasks.sort(order).map(t=>({...t,effective:effective(t,all,tz,now)})),ancestors:context.map(t=>({...t,effective:effective(t,all,tz,now)})),reviewedTaskIds:tasks.map(t=>t.id).sort(),snapshotToken,date:localDay(now,tz),timezone:tz,reviewDue:reviewDue(p,tz,now),reviewable:reviewable(p)};
}
export function futureWorkspace(all,now=Date.now()){
 const tz=all.timetable.timezone,map=all._maps?.tasks||new Map(all.tasks.map(t=>[t.id,t])),roles=all.settings.organization.roles;
 const dueProjects=reviewQueue(all,now),pinnedIds=new Set(FUTURE_ROLES.map(role=>roles[role])),visibleIds=new Set([...pinnedIds,...dueProjects.map(p=>p.id)]);
 const tasks=all.tasks.filter(t=>t.status==='active'&&visibleIds.has(projectId(t,map)));
 const pools=FUTURE_ROLES.map(role=>{const p=all.projects.find(p=>p.id===roles[role]);return {role,id:p.id,name:p.name,nextReviewDate:p.nextReviewDate,reviewDue:reviewDue(p,tz,now),ids:tasks.filter(t=>projectId(t,map)===p.id).map(t=>t.id)};});
 const projects=[...pools.map(p=>({...p,pinned:true})),...dueProjects.filter(p=>!pinnedIds.has(p.id)).map(p=>({id:p.id,name:p.name,nextReviewDate:p.nextReviewDate,reviewDue:true,pinned:false,role:null,ids:tasks.filter(t=>projectId(t,map)===p.id).map(t=>t.id)}))];
 const included=new Set(tasks.map(t=>t.id)),ancestors=new Map();for(const t of tasks){let cur=t;while(cur.container.kind==='task'){cur=map.get(cur.container.id);if(!included.has(cur.id))ancestors.set(cur.id,cur);}}
 return {ancestors:[...ancestors.values()].map(t=>({...t,effective:effective(t,all,tz,now)})),date:localDay(now,tz),timezone:tz,pools,projects,itemCount:tasks.length,tasks:tasks.map(t=>({...t,effective:effective(t,all,tz,now)})),dueProjects,total:pools.reduce((n,p)=>n+p.ids.length,0)};
}
