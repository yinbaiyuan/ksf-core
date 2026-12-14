import {randomUUID} from 'node:crypto';
import {clone,hash} from './storage.mjs';
import {need,fail} from './dates.mjs';
import {validateAll,now} from './model.mjs';
import {validateList} from './reference-lists.mjs';
import {nativeReferences} from './history-native.mjs';
import {HISTORY,HISTORY_FACTS,RETRACTIONS,SYNC,entryKey,historyIndex,historyStatus,applyDifferences,same} from './history-store.mjs';
const leaseKey='机器/活动同步.json';
const clean=x=>{const v=clone(x);delete v._version;return v;};
function currentEntry(store,input,direction){const index=historyIndex(store);need(input.ifMatch===hash(index),'操作历史已在别处改变，请刷新后重试','HISTORY_CHANGED');const id=index.ids[direction==='undo'?index.cursor-1:index.cursor];need(id&&id===input.targetId,'待撤销的操作已改变，请刷新后重试','HISTORY_CHANGED');const entry=store.json(entryKey(id));need(entry,'历史记录不可用，请保留现场','CORRUPT_RECORD');return {index,entry};}
function assertDependencies(all,removed,records){for(const {kind,id}of removed){
 const tasks=all.tasks,settings=all.settings;
 let used=kind==='tasks'?tasks.some(t=>t.container.kind==='task'&&t.container.id===id||t.returnTo?.kind==='task'&&t.returnTo.id===id)||Object.values(settings.views.focusByDate||{}).flat().includes(id)||all.timetable.busyBlocks.some(b=>b.state==='active'&&b.source?.taskId===id):kind==='projects'?tasks.some(t=>t.container.kind==='project'&&t.container.id===id||t.returnTo?.kind==='project'&&t.returnTo.id===id)||Object.values(settings.organization.roles||{}).includes(id)||(settings.connection.localProjectIds||[]).includes(id):kind==='tags'?all.tags.some(t=>t.parentId===id)||[...tasks,...all.projects].some(t=>t.tagIds.includes(id))||Object.values(settings.organization.classificationTags||{}).includes(id)||(settings.organization.protectedTagIds||[]).includes(id):kind==='records'?tasks.some(t=>t.referenceSource?.listId===id):false;
 if(records.some(r=>(r.refs||[]).some(ref=>ref.id===id)))used=true;
 need(!used,'此对象已有新的引用，未撤销；请保留新修改并跳过此步，或先处理引用','HISTORY_CONFLICT');
}}
async function preflightNative(app,entry,direction){if(!app.sync||direction!=='undo')return {};const removed=entry.objects.filter(r=>r.changes.some(c=>!c.path.length&&!c.before.exists&&c.after.exists));const s=app.sync.state(),mapped=removed.filter(r=>s.links[r.kind]?.[r.id]);if(!mapped.length)return {};
 const guards={},retired=Object.values(app.repo.store.json(RETRACTIONS)||{}).filter(x=>x.desired==='withdrawn').map(x=>x.kind+':'+x.remoteId),references=(kind,x,target)=>!!x&&(target.kind==='tags'?x.tagIds?.includes(target.id)||kind==='tags'&&x.parentId===target.id:kind==='tasks'&&x.container?.kind===(target.kind==='projects'?'project':'task')&&x.container.id===target.id);
 const [tasks,tags,projects]=await Promise.all([app.sync.all('tasks.list'),app.sync.all('tags.list'),app.sync.all('projects.list')]);
 for(const r of mapped){const link=s.links[r.kind][r.id],rid=link.remoteId,raw=(r.kind==='tasks'?tasks:r.kind==='tags'?tags:projects).find(x=>x.id===rid);need(raw,'原生对象已移除，请先核对同步','HISTORY_CONFLICT');
  const actual=app.sync.values(s,r.kind,raw,app.repo.get('timetable','personal').data.timezone,(k,id)=>Object.entries(s.links[k]).find(([,l])=>l.remoteId===id)?.[0]),base=clone(link.base);for(const field of link.localOnlyFields||[]){delete actual[field];delete base[field];}need(same(actual,base),'OmniFocus对象已有新修改，未撤回；请先同步并核对','HISTORY_CONFLICT');
  const allowed=new Set(retired);for(const row of entry.objects){const link=s.links[row.kind]?.[row.id];if(!link)continue;const before=app.repo.store.get(row.kind,row.id)?.data,after=applyDifferences(before,row.changes,direction,{kind:row.kind,id:row.id});if(!after||references(row.kind,before,r)&&!references(row.kind,after,r))allowed.add(row.kind+':'+link.remoteId);}
  need(nativeReferences(r.kind,rid,{tasks,tags,projects}).every(id=>allowed.has(id)),'OmniFocus中已有新的关联，未撤销此对象；请先同步并核对','HISTORY_CONFLICT');guards[r.kind+':'+r.id]={originalNative:raw,allowedReferences:[...allowed]};
 }
 return guards;
}
function retireObjects(store,tx,entry,rows,direction,sync,guards){const retired=store.json(RETRACTIONS)||{};let changed=false;
 for(const row of rows){if(!['tasks','projects','tags'].includes(row.kind))continue;const key=row.kind+':'+row.id,link=sync?.links?.[row.kind]?.[row.id],old=retired[key];
  // Only undo/redo of creations retracts native objects. A project-to-list conversion keeps its source.
  const creation=entry.objects.find(r=>r.kind===row.kind&&r.id===row.id)?.changes.some(c=>!c.path.length&&!c.before.exists&&c.after.exists);
  if(!creation)continue;
  if(row.after===undefined&&link){retired[key]={...(old||{}),kind:row.kind,id:row.id,remoteId:link.remoteId,link:clone(link),originalNative:clone(guards?.[key]?.originalNative||link.raw),allowedReferences:guards?.[key]?.allowedReferences||[],desired:'withdrawn',phase:'pending',operationId:entry.id};sync.omitted??={};sync.omitted[row.kind]??={};sync.omitted[row.kind][link.remoteId]={localId:row.id,historyRetraction:true,operationId:entry.id};delete sync.links[row.kind][row.id];changed=true;}
  else if(row.after!==undefined&&old){retired[key]={...old,desired:'restored',phase:old.phase==='pending'&&!old.withdrawnNative?'done':'pending'};sync.links[row.kind][row.id]=clone(old.link);if(sync.omitted?.[row.kind]?.[old.remoteId]?.historyRetraction)delete sync.omitted[row.kind][old.remoteId];changed=true;}
 }
 if(changed){tx.machine(RETRACTIONS,retired);tx.machine(SYNC,sync);}
 return changed&&Object.values(retired).some(x=>x.phase!=='done');
}
export async function historyCall(app,method,input){const store=app.repo.store;if(method==='history.get')return {data:store.snapshot?store.snapshot(()=>historyStatus(store)):historyStatus(store)};
 need(typeof input.operationId==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(input.operationId),'撤销需要稳定操作编号');const request={...input,op:method},prior=store.receipt(input.operationId);if(prior){need(prior.payload===hash(request),'同一操作编号对应不同内容','OPERATION_CONFLICT');return {...prior.result,replayed:true};}
 const direction=method==='history.skip'?input.direction:method.split('.')[1];need(['undo','redo'].includes(direction),'历史方向无效');
 app.historyQueue??=Promise.resolve();const run=async()=>{
  const replay=store.receipt(input.operationId);if(replay){need(replay.payload===hash(request),'同一操作编号对应不同内容','OPERATION_CONFLICT');return {...replay.result,replayed:true};}
  app.historyRunning=true;const leaseId='history:'+randomUUID();let acquired=false;
  try{
   if(app.sync?.current)await app.sync.promise;
   if(app.automatic?.inflight)await app.automatic.inflight;
   store.transaction({operationId:leaseId+':acquire'},tx=>{const lease=store.json(leaseKey);if(lease){let dead=false;try{process.kill(lease.pid,0);}catch(e){dead=e.code==='ESRCH';}need(dead,'同步或撤销正在执行，请稍后重试','BUSY');}need(!store.json(SYNC)?.pending?.length,'有原生写入结果待核对，请先核对原操作','PENDING_RECONCILIATION');tx.machine(leaseKey,{jobId:leaseId,pid:process.pid,history:true});return {data:{acquired:true}};});acquired=true;
   const {entry:preview}=currentEntry(store,input,direction),guards=method!=='history.skip'?await preflightNative(app,preview,direction):{};
   return store.transaction(request,tx=>{
    need(store.json(leaseKey)?.jobId===leaseId,'撤销执行占用已改变','BUSY');const {index,entry}=currentEntry(store,input,direction);
    if(method==='history.skip'){index.ids.splice(direction==='undo'?index.cursor-1:index.cursor,1);if(direction==='undo')index.cursor--;index.revision++;tx.machine(HISTORY,index);tx.machine(entryKey(entry.id),{...entry,skipped:true});return {data:{skipped:true,direction,label:entry.label,targetId:entry.id}};}
    const rows=entry.objects.map(row=>{const current=tx.get(row.kind,row.id);return {...row,before:current?.data,version:current?.version||'missing',after:applyDifferences(current?.data,row.changes,direction,{kind:row.kind,id:row.id})};});
    const all=app.repo.all(),records=store.list('records').map(r=>r.data);
    for(const row of rows){if(row.after&&row.kind!=='settings')row.after.modified=now();if(row.kind==='settings'){if(row.after)all.settings[row.id]=row.after;else delete all.settings[row.id];}else if(row.kind==='timetable')all.timetable=row.after;else if(row.kind==='records'){const i=records.findIndex(x=>x.id===row.id);if(i>=0)records.splice(i,1);if(row.after){records.push(row.after);if(row.after.category==='reference-list')validateList(row.after);}}else{all[row.kind]=all[row.kind].filter(x=>x.id!==row.id);if(row.after)all[row.kind].push(row.after);}}
    assertDependencies(all,rows.filter(r=>r.after===undefined),records);
    try{delete all._maps;validateAll(all);}catch(e){throw fail('HISTORY_CONFLICT','相关内容已有新的依赖，整步未改变：'+e.message);}
    let sync=store.json(SYNC);for(const machine of entry.machine){const value=machine.key===SYNC?sync:store.json(machine.key),next=applyDifferences(value,machine.changes,direction,{key:machine.key});if(machine.key===SYNC)sync=next;else tx.machine(machine.key,next??null);}
    for(const row of rows)if(row.after===undefined)tx.remove(row.kind,row.id,row.version);else tx.put(row.kind,clean(row.after),row.version);
    if(entry.machine.some(x=>x.key===SYNC))tx.machine(SYNC,sync);
    const nativePending=retireObjects(store,tx,entry,rows,direction,sync,guards);let restoreQueued=false;for(const row of rows)if(['tasks','projects','tags'].includes(row.kind)&&row.after&&sync?.links?.[row.kind]?.[row.id]){sync.links[row.kind][row.id].historyRestore=true;restoreQueued=true;}if(restoreQueued)tx.machine(SYNC,sync);
    const facts=store.json(HISTORY_FACTS)||{disabled:[]},disabled=new Set(facts.disabled);if(direction==='undo')disabled.add(entry.operationId);else disabled.delete(entry.operationId);tx.machine(HISTORY_FACTS,{disabled:[...disabled]});
    index.cursor+=direction==='undo'?-1:1;index.revision++;tx.machine(HISTORY,index);
    return {data:{direction,label:entry.label,targetId:entry.id,nativePending},history:{direction,id:entry.id,label:entry.label}};
   });
  }finally{if(acquired)store.transaction({operationId:leaseId+':release'},tx=>{if(store.json(leaseKey)?.jobId===leaseId)tx.machine(leaseKey,null);return {data:{released:true}};});app.historyRunning=false;}
 };
 const promise=app.historyQueue.then(run,run);app.historyQueue=promise.catch(()=>{});return promise;
}
