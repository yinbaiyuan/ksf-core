import {differences,applyDifferences} from './history-store.mjs';
/** Local deletion of ordinary definitions. Native originals are never deleted implicitly. */
import {clone,hash,canonical} from './storage.mjs';
import {need} from './dates.mjs';
import {validateAll,projectId,now} from './model.mjs';
export const SYNC_STATE='机器/同步状态.json';
const archiveKey=id=>'机器/对象删除/'+encodeURIComponent(id)+'.json';
const clean=x=>{const r=clone(x);delete r._version;return r;};
const same=(a,b)=>canonical(a??null)===canonical(b??null);

// A removed native definition stays excluded on future explicit imports. References
// to it are projected into the retained local task/tag structure, not dangling IDs.
export function visibleNative(kind,raw,state){
 const omitted=state?.omitted||{},x=clone(raw),tagParent=id=>{const seen=new Set();while(id&&omitted.tags?.[id]){need(!seen.has(id),'已删除标签的来源关系循环','CYCLE');seen.add(id);id=omitted.tags[id].parentRemoteId||null;}return id;};
 if(kind==='tags')x.parentId=tagParent(x.parentId);
 else {x.tagIds=(x.tagIds||[]).filter(id=>!omitted.tags?.[id]);if(kind==='tasks'&&omitted.projects?.[x.projectId]){if(x.parentId===x.projectId)x.parentId=null;x.projectId=null;}}
 return x;
}
function unlocked(repo,kind,id,all){need(['tasks','projects','tags'].includes(kind),'对象类型无效');need(all[kind].some(x=>x.id===id),'对象不存在','NOT_FOUND');need(!repo.protected(kind,id,all),'核心流程对象暂不可删除','PROTECTED_OBJECT');}
function idle(repo,state){const lease=repo.store.json('机器/活动同步.json');if(lease){let dead=false;try{process.kill(lease.pid,0);}catch(e){dead=e.code==='ESRCH';}need(dead,'同步正在进行，请结束后再删除或撤销','BUSY');}need(!state?.pending?.length,'有同步写入结果待核对，请先核对原操作','PENDING_RECONCILIATION');}
function deletionPlan(repo,kind,id){
 const all=repo.all();unlocked(repo,kind,id,all);const row=all[kind].find(x=>x.id===id),state=repo.store.json(SYNC_STATE),changes=[],counts={tasks:0,children:0,assignments:0,views:0,preferences:0};
 const change=(k,x,patch)=>{const prior=changes.find(c=>c.kind===k&&c.id===x.id),data={...(prior?.after||clean(x)),...patch};if(prior)prior.after=data;else if(!same(clean(x),data))changes.push({kind:k,id:x.id,before:clean(x),after:data,version:x._version||repo.get(k,x.id).version});};
 if(kind==='projects'){
  const tasks=all.tasks.filter(t=>projectId(t,all._maps.tasks)===id);counts.tasks=tasks.length;
  let order=Math.max(-1,...all.tasks.filter(t=>t.container.kind==='inbox').map(t=>t.order));
  const roots=tasks.filter(t=>t.container.kind==='project').sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
  for(const t of all.tasks){const patch={};if(roots.includes(t)){patch.container={kind:'inbox'};patch.order=++order;}if(t.returnTo?.kind==='project'&&t.returnTo.id===id)patch.returnTo=null;if(Object.keys(patch).length)change('tasks',t,patch);}
 }else if(kind==='tags'){
  const children=all.tags.filter(t=>t.parentId===id).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));counts.children=children.length;
  const next=all.tags.filter(t=>t.parentId===row.parentId&&t.order>row.order).sort((a,b)=>a.order-b.order)[0],gap=next?next.order-row.order:children.length+1;
  children.forEach((t,i)=>change('tags',t,{parentId:row.parentId,order:row.order+gap*(i+1)/(children.length+1)}));
  for(const k of ['tasks','projects'])for(const t of all[k])if(t.tagIds.includes(id)){counts.assignments++;change(k,t,{tagIds:t.tagIds.filter(x=>x!==id)});}
 }
 if(kind==='tasks'){
  const children=all.tasks.filter(t=>t.container.kind==='task'&&t.container.id===id||t.returnTo?.kind==='task'&&t.returnTo.id===id);
  need(!children.length,'任务仍有子任务或返回引用，请先处理相关任务','DEPENDENT_OBJECTS');counts.tasks=1;
  const tt=repo.get('timetable','personal'),blocks=tt.data.busyBlocks.filter(b=>b.source?.taskId!==id);counts.appointments=tt.data.busyBlocks.length-blocks.length;
  if(counts.appointments)change('timetable',{...tt.data,_version:tt.version},{busyBlocks:blocks});
  for(const r of repo.store.list('records'))if((r.data.refs||[]).some(ref=>ref.id===id))change('records',{...r.data,_version:r.version},{refs:r.data.refs.filter(ref=>ref.id!==id)});
 }
 const field=kind==='projects'?'projectId':kind==='tags'?'tagId':'taskId',matching=repo.get('settings','matching'),views=repo.get('settings','views'),connection=repo.get('settings','connection');
 const items=matching.data.items.filter(x=>x.conditions?.[field]!==id);counts.preferences=matching.data.items.length-items.length;if(counts.preferences)change('settings',{...matching.data,_version:matching.version},{items});
 if(kind==='tasks'){
  const focusByDate=Object.fromEntries(Object.entries(views.data.focusByDate).map(([day,ids])=>[day,ids.filter(x=>x!==id)]));
  if(!same(focusByDate,views.data.focusByDate))change('settings',{...views.data,_version:views.version},{focusByDate});
 }
 const savedViews=views.data.savedViews.filter(x=>x.filter?.[field]!==id);counts.views=views.data.savedViews.length-savedViews.length;if(counts.views)change('settings',{...views.data,_version:views.version},{savedViews});
 if(kind==='projects'){
  const remoteId=state?.links?.projects?.[id]?.remoteId,patch={localProjectIds:connection.data.localProjectIds.filter(x=>x!==id),remoteProjectIds:connection.data.remoteProjectIds.filter(x=>x!==remoteId)};
  change('settings',{...connection.data,_version:connection.version},patch);
 }
 const token=hash({kind,id,version:row._version,changes,settings:[matching.version,views.version,connection.version],sync:state});
 return {all,row,state,changes,counts,token};
}
function applyRows(all,changes,kind,id,restoring=false,target){
 if(restoring)all[kind].push(clean(target));else all[kind]=all[kind].filter(x=>x.id!==id);
 for(const x of changes){if(x.kind==='settings')all.settings[x.id]=clean(restoring?x.before:x.after);else if(x.kind==='timetable')all.timetable=clean(restoring?x.before:x.after);else if(x.kind!=='records')Object.assign(all[x.kind].find(t=>t.id===x.id),clean(restoring?x.before:x.after));}
 validateAll(all);
}
export function objectDeletionCall(app,method,input){
 const repo=app.repo,[kind,action]=method.split('.'),{operationId,ifMatch,source,...args}=input,request={operationId,op:method,args,ifMatch,source};
 if(action==='deletePreview'){
  const read=()=>{const p=deletionPlan(repo,kind,args.id);return {data:{kind,id:p.row.id,name:p.row.name,counts:p.counts,linked:!!p.state?.links?.[kind]?.[args.id],previewToken:p.token},versions:{[args.id]:p.row._version}};};return repo.store.snapshot?repo.store.snapshot(read):read();
 }
 return repo.store.transaction(request,tx=>{
  if(action==='delete'){
   need(args.confirmed===true,'删除需要明确确认');const p=deletionPlan(repo,kind,args.id);idle(repo,p.state);
   need(ifMatch===p.row._version&&args.previewToken===p.token,'对象或相关内容已有变化，请重新确认删除范围','CONFLICT');
   const projectTaskIds=kind==='projects'?new Set(p.all.tasks.filter(t=>projectId(t,p.all._maps.tasks)===args.id).map(t=>t.id)):new Set();
   const changes=p.changes.map(x=>({...x,after:{...x.after,...(x.kind==='settings'?{}:{modified:now()})}}));applyRows(p.all,changes,kind,args.id);
   const state=clone(p.state),syncUndo={link:state?.links?.[kind]?.[args.id]||null,omitted:null,scopes:[],conflicts:[]};
   if(state){
    const link=syncUndo.link;if(link){state.omitted??={};state.omitted[kind]??={};syncUndo.omitted=state.omitted[kind][link.remoteId]||null;state.omitted[kind][link.remoteId]={localId:args.id,parentRemoteId:kind==='tags'&&p.row.parentId?state.links.tags[p.row.parentId]?.remoteId||null:null,operationId};delete state.links[kind][args.id];}
    if(kind==='projects')for(const t of p.all.tasks.filter(t=>projectTaskIds.has(t.id))){
     const l=state.links.tasks[t.id];if(l){syncUndo.scopes.push({id:t.id,before:l.scope});l.scope='inbox';}
    }
    syncUndo.conflicts=(state.conflicts||[]).filter(x=>x.kind===kind&&x.localId===args.id);state.conflicts=(state.conflicts||[]).filter(x=>!(x.kind===kind&&x.localId===args.id));state.state='pending';tx.machine(SYNC_STATE,state);
   }
   for(const x of changes)tx.put(x.kind,x.after,x.version);tx.remove(kind,args.id,p.row._version);
   const archive={kind,id:args.id,name:p.row.name,target:clean(p.row),changes,syncUndo,syncAfterHash:hash(state),at:now(),restored:false};tx.machine(archiveKey(operationId),archive);
   return {data:{deleted:true,kind,id:args.id,name:p.row.name,counts:p.counts,deletionOperationId:operationId}};
  }
  need(action==='restore','删除接口无效');const archive=repo.store.json(archiveKey(args.deletionOperationId));need(archive&&archive.kind===kind,'删除记录不存在','NOT_FOUND');need(!archive.restored,'此删除已经撤销','CONFLICT');need(!repo.store.get(kind,archive.id),'同一对象已经存在，未覆盖内容','CONFLICT');
  const state=repo.store.json(SYNC_STATE);idle(repo,state);
  const changes=archive.changes.map(x=>({...x,before:same(repo.get(x.kind,x.id).data,x.after)?x.before:applyDifferences(repo.get(x.kind,x.id).data,differences(x.before,x.after),'undo',{kind:x.kind,id:x.id})}));
  const all=repo.all();applyRows(all,changes,kind,archive.id,true,archive.target);
  for(const x of changes)tx.put(x.kind,x.before,repo.get(x.kind,x.id).version);tx.put(kind,archive.target,'missing');
  if(state){const u=archive.syncUndo;if(u.link){need(!state.links[kind][archive.id]&&state.omitted?.[kind]?.[u.link.remoteId]?.operationId===args.deletionOperationId,'对应关系有新修改，未覆盖','HISTORY_CONFLICT');state.links[kind][archive.id]=u.link;if(u.omitted)state.omitted[kind][u.link.remoteId]=u.omitted;else delete state.omitted[kind][u.link.remoteId];}for(const x of u.scopes)if(state.links.tasks[x.id]){need(state.links.tasks[x.id].scope==='inbox','任务同步归属已改变，未覆盖','HISTORY_CONFLICT');state.links.tasks[x.id].scope=x.before;}state.conflicts.push(...u.conflicts);state.state='pending';tx.machine(SYNC_STATE,state);}
  tx.machine(archiveKey(args.deletionOperationId),{...archive,restored:true,restoreOperationId:operationId});return {data:{restored:true,kind,id:archive.id,name:archive.name}};
 });
}
