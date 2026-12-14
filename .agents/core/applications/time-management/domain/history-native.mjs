/** Native compensation uses the existing durable sync outbox; no native object is deleted. */
import {clone,canonical} from './storage.mjs';
import {need} from './dates.mjs';
import {RETRACTIONS,SYNC} from './history-store.mjs';
const sameContent=(a,b)=>{const scrub=x=>Object.fromEntries(Object.entries(x||{}).filter(([k])=>!['modified','_scope','completed','completionDate','dropDate','status','available','effectiveFlagged','effectiveDueDate','effectiveDeferDate','effectivePlannedDate'].includes(k)));return canonical(scrub(a))===canonical(scrub(b));};
const nativeStatus=(kind,raw)=>kind==='tasks'?(raw.completed?'completed':raw.dropDate?'dropped':'active'):({Active:'active',Done:'completed',Dropped:'dropped',OnHold:'onHold'}[raw.status]||'active');
export function nativeReferences(kind,id,snapshot){const {tasks,tags,projects}=snapshot,rows=[];if(kind==='projects')for(const t of tasks)if(t.projectId===id)rows.push('tasks:'+t.id);if(kind==='tasks')for(const t of tasks)if(t.parentId===id)rows.push('tasks:'+t.id);if(kind==='tags'){for(const t of tags)if(t.parentId===id)rows.push('tags:'+t.id);for(const k of ['tasks','projects'])for(const x of snapshot[k])if((x.tagIds||[]).includes(id))rows.push(k+':'+x.id);}return rows;}
export function acknowledgeRetraction(service,s,pending,raw,tx){const items=service.repo.store.json(RETRACTIONS)||{},key=pending.retraction.key,item=items[key];need(item&&item.desired===pending.retraction.desired,'撤回目标已改变，请保留原回执核对','CONFLICT');const wanted=item.desired==='withdrawn'?'dropped':nativeStatus(item.kind,item.originalNative);need(nativeStatus(item.kind,raw)===wanted,'原生撤回状态尚不符合预期，保留原操作','VERIFICATION_FAILED');
 item.phase='done';item.error=null;if(item.desired==='withdrawn')item.withdrawnNative=clone(raw);else{const link=s.links[item.kind][item.id];need(link,'恢复对应关系缺失','CORRUPT_RECORD');link.raw=clone(raw);const values=service.values(s,item.kind,raw,service.repo.get('timetable','personal').data.timezone,(k,rid)=>Object.entries(s.links[k]).find(([,l])=>l.remoteId===rid)?.[0]);if(item.kind==='tasks')link.base.lifecycle=values.lifecycle;else link.base.status=values.status;item.link=clone(link);}
 items[key]=item;s.pending=s.pending.filter(p=>p.id!==pending.id);tx.machine(RETRACTIONS,items);tx.machine(SYNC,s);
}
export async function syncRetractions(service,s,job){const store=service.repo.store;let snapshot;for(const [key,item]of Object.entries(store.json(RETRACTIONS)||{})){
 if(item.phase==='done')continue;need(!s.pending.some(p=>p.retraction?.key===key),'撤回结果待核对，先核对原操作','PENDING_RECONCILIATION');
 const raw=await service.bridge(item.kind+'.get',{id:item.remoteId}),baseline=item.desired==='withdrawn'?item.originalNative:item.withdrawnNative||item.originalNative;
 need(sameContent(raw,baseline),'OmniFocus对象有新修改，撤回已停下，请核对：'+(raw.name||item.id),'HISTORY_CONFLICT');
 if(item.desired==='withdrawn'){snapshot??={tasks:await service.all('tasks.list'),tags:await service.all('tags.list'),projects:await service.all('projects.list')};const allowed=new Set([...(item.allowedReferences||[]),...Object.values(store.json(RETRACTIONS)||{}).filter(x=>x.desired==='withdrawn').map(x=>x.kind+':'+x.remoteId)]);need(nativeReferences(item.kind,item.remoteId,snapshot).every(id=>allowed.has(id)),'OmniFocus有新的关联，撤回已停下，请先核对','HISTORY_CONFLICT');}
 const wanted=item.desired==='withdrawn'?'dropped':nativeStatus(item.kind,item.originalNative),status=nativeStatus(item.kind,raw);
 let pending={id:'no-write',retraction:{key,desired:item.desired}};
 if(status!==wanted){const action=item.kind==='tasks'?(wanted==='dropped'?'drop':wanted==='completed'?'complete':'reopen'):'update',args={id:item.remoteId,...(item.kind!=='tags'?{ifModified:raw.modified}:{}),...(item.kind==='tasks'?(action==='complete'?{date:item.originalNative.completionDate}:{}):{patch:{status:item.desired==='withdrawn'?'Dropped':item.originalNative.status||'Active'}})},expected=item.kind==='tasks'?{lifecycle:{status:wanted,completionDate:wanted==='completed'?item.originalNative.completionDate:null,dropDate:null}}:{status:wanted};
  const result=await service.write(s,job,item.kind,item.id,action,args,expected,item.link.scope,{retraction:{key,desired:item.desired,remoteId:item.remoteId}});pending=s.pending.find(p=>p.id===result._pendingId);need(pending,'撤回回执缺失','OUTCOME_UNKNOWN');
 }
 const actual=await service.bridge(item.kind+'.get',{id:item.remoteId});store.transaction({operationId:'history-native-ack:'+job.id+':'+key},tx=>{acknowledgeRetraction(service,s,pending,actual,tx);return {data:{compensated:true,kind:item.kind,id:item.id}};});
 }return s;
}
