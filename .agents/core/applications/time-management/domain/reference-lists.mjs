/** Reusable prompts are ordinary content; only explicit capture creates a task. */
import path from 'node:path';
import {base,task,id,now,projectId,validateAll} from './model.mjs';
import {clone,hash} from './storage.mjs';
import {need} from './dates.mjs';
import {referenceIndex} from './reference-structure.mjs';
const CATEGORY='reference-list',ALIASES='机器/参考清单来源.json',SYNC='机器/同步状态.json';
const clean=x=>{const v=clone(x);delete v._version;return v;};
export const isReferenceList=x=>x?.category===CATEGORY;
export function validateList(x){
 need(typeof x.name==='string'&&x.name.trim()&&typeof x.note==='string','清单需要标题与说明');need(Array.isArray(x.items)&&typeof x.archived==='boolean','清单需要条目与归档状态');
 const map=new Map();for(const i of x.items){need(Object.keys(i).every(k=>['id','parentId','name','note','archived','order'].includes(k)),'参考条目仅保存提示信息，不使用任务字段');need(i&&typeof i.id==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(i.id)&&!map.has(i.id),'条目ID缺失或重复');need(typeof i.name==='string'&&i.name.trim()&&typeof i.note==='string'&&typeof i.archived==='boolean'&&Number.isFinite(i.order),'条目内容无效');map.set(i.id,i);}
 for(const i of x.items){const seen=new Set([i.id]);let p=i.parentId;while(p!=null){need(map.has(p),'父条目不存在');need(!seen.has(p),'清单层级不能循环','CYCLE');seen.add(p);p=map.get(p).parentId;}}
 if(x.review){need(typeof x.review.roundId==='string'&&Array.isArray(x.review.seenIds)&&Array.isArray(x.review.skippedIds),'浏览进度无效');for(const k of ['seenIds','skippedIds'])need(x.review[k].every(id=>map.has(id))&&new Set(x.review[k]).size===x.review[k].length,'浏览进度引用无效');need(x.review.currentItemId==null||map.has(x.review.currentItemId),'当前条目不存在');}
}
export const referenceAlias=(repo,kind,id)=>repo.store.json(ALIASES)?.[kind]?.[id]||null;
export function listReferences(repo){return repo.store.list('records').filter(r=>isReferenceList(r.data)).map(r=>({id:r.data.id,name:r.data.name,note:r.data.note,archived:!!r.data.archived,count:r.data.items.length,activeCount:referenceIndex(r.data.items).active.length,modified:r.data.modified,_version:r.version}));}
export function getReference(repo,id){const r=repo.get('records',id);need(isReferenceList(r.data),'不是参考清单');validateList(r.data);const data=r.data,archive=data.sourceArchive?repo.store.json(data.sourceArchive):null;return {data:{...data,linkedTasks:repo.all().tasks.filter(t=>t.referenceSource?.listId===id).map(t=>({id:t.id,name:t.name,status:t.status,itemId:t.referenceSource.itemId,plannedDate:t.plannedDate})),sourceHistory:archive?{project:archive.project.data,items:archive.tasks.map(t=>t.data)}:null},versions:{[id]:r.version}};}
function conversion(repo,project){const all=repo.all(),p=all.projects.find(x=>x.id===project);need(p,'项目不存在','NOT_FOUND');need(!repo.protected('projects',project,all),'核心流程项目不能转成清单','CORE_OBJECT_READ_ONLY');const ts=all.tasks.filter(t=>projectId(t,all._maps.tasks)===project),ids=new Set(ts.map(t=>t.id));need(!ts.some(t=>t.schedule||t.progress.length||t.plannedDate),'存在执行安排或推进，请先保留为真实任务','HAS_ACTIVE_WORK');const settings=all.settings;need(!(settings.matching.items||[]).some(i=>i.conditions?.projectId===project)&&!(settings.views.savedViews||[]).some(v=>v.filter?.projectId===project),'项目仍被偏好或视图引用，请先调整引用','REFERENCED_OBJECT');need(!Object.values(settings.views.focusByDate||{}).flat().some(id=>ids.has(id)),'清单里仍有当天重点，请先移出重点','REFERENCED_OBJECT');need(!all.tasks.some(t=>!ids.has(t.id)&&t.returnTo&&(t.returnTo.id===project||ids.has(t.returnTo.id))),'其他任务仍以此为返回位置','REFERENCED_OBJECT');
 const sync=repo.store.json(SYNC),aliases=repo.store.json(ALIASES)||{projects:{},tasks:{}};const token=hash({project:p,tasks:ts,sync,connection:settings.connection,aliases});return {all,p,ts,sync,aliases,token};}
export async function referenceCall(app,method,input){const repo=app.repo,store=repo.store,{operationId,ifMatch,source,...args}=input;
 if(method==='referenceLists.list')return {data:{items:listReferences(repo)},versions:{}};
 if(method==='referenceLists.get')return getReference(repo,args.id);
 if(method==='referenceLists.convertProject'&&args.preview){const c=conversion(repo,args.projectId);return {data:{preview:true,projectId:c.p.id,name:c.p.name,total:c.ts.length,completed:c.ts.filter(t=>t.status==='completed').length,previewToken:c.token,remoteProjectId:c.sync?.links.projects[c.p.id]?.remoteId||null},versions:{[c.p.id]:c.p._version}};}
 if(method==='referenceLists.convertProject'){
  const prior=store.receipt(operationId);if(prior){need(prior.payload===hash({operationId,op:method,args:input}),'同一操作编号对应不同内容','OPERATION_CONFLICT');return {...prior.result,replayed:true};}
  need(typeof operationId==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(operationId),'转换需要稳定操作编号');
  // Backup and capture the exact accepted baseline before a recoverable journal can remove anything.
  const c=conversion(repo,args.projectId);need(c.token===args.previewToken&&c.p._version===ifMatch,'转换预览后内容有变化，请重新预览','CONFLICT');need(!store.json('机器/活动同步.json'),'同步仍在运行，请等原作业结束','BUSY');
  const backup=store.backup(path.join(path.dirname(store.root),'备份',operationId),operationId);
  return store.transaction({operationId,op:method,args:input},tx=>{
   const latest=conversion(repo,args.projectId);need(latest.token===args.previewToken,'转换预览已过期，原件保留','CONFLICT');need(!store.json('机器/活动同步.json'),'同步仍在运行','BUSY');const {p,ts,all,aliases}=latest,sync=clone(latest.sync);
   const list={...base('record',p.name),category:CATEGORY,items:ts.map(t=>({id:t.id,parentId:t.container.kind==='task'?t.container.id:null,name:t.name,note:t.note,order:t.order,archived:false})),archived:false,review:null,sourceArchive:'机器/参考清单归档/'+p.id+'.json'};list.note=p.note;validateList(list);
   const archive={schemaVersion:1,convertedAt:now(),operationId,backup:backup.path,listId:list.id,project:repo.get('projects',p.id),tasks:ts.map(t=>repo.get('tasks',t.id)),syncLinks:{projects:{},tasks:{}},connection:repo.get('settings','connection')};
   const remoteId=sync?.links.projects[p.id]?.remoteId;aliases.projects[p.id]={listId:list.id};
   for(const t of ts){aliases.tasks[t.id]={listId:list.id,itemId:t.id};if(sync?.links.tasks[t.id]){archive.syncLinks.tasks[t.id]=sync.links.tasks[t.id];delete sync.links.tasks[t.id];}}
   if(sync?.links.projects[p.id]){archive.syncLinks.projects[p.id]=sync.links.projects[p.id];delete sync.links.projects[p.id];}
   const conn=all.settings.connection,excluded=new Set(conn.excludedRemoteProjectIds||[]);if(remoteId)excluded.add(remoteId);const next={...clean(conn),remoteProjectIds:conn.remoteProjectIds.filter(id=>id!==remoteId),localProjectIds:conn.localProjectIds.filter(id=>id!==p.id),excludedRemoteProjectIds:[...excluded]};
   if(sync){const moved=new Set([p.id,...ts.map(t=>t.id)]);need(!sync.pending.some(x=>moved.has(x.localId)),'来源仍有未知原生写入，请先核对','PENDING_RECONCILIATION');sync.conflicts=sync.conflicts.filter(x=>!moved.has(x.localId));tx.machine(SYNC,sync);}
   tx.put('records',list,'missing');tx.put('settings',next,conn._version);tx.machine(list.sourceArchive,archive);tx.machine(ALIASES,aliases);
   tx.remove('projects',p.id,p._version);for(const t of ts)tx.remove('tasks',t.id,t._version);
   return {data:{listId:list.id,converted:ts.length,sourceProjectId:p.id,backup:backup.path,excludedRemoteProjectId:remoteId||null}};
  });
 }
 return store.transaction({operationId,op:method,args:input},tx=>{
  need(repo.all().timetable,'请先初始化','NOT_INITIALIZED');
  if(method==='referenceLists.create'){const x={...base('record',args.name),category:CATEGORY,items:args.items||[],review:null,archived:false};x.note=args.note||'';validateList(x);tx.put('records',x,'missing');return {data:x};}
  const current=repo.get('records',args.id);need(current.version===ifMatch,'清单已变化，输入已保留，请重读合并','CONFLICT');const x=current.data;need(isReferenceList(x),'不是参考清单');validateList(x);
  if(method==='referenceLists.update'){need(args.patch&&typeof args.patch==='object','需要修改内容');for(const k of Object.keys(args.patch))need(['name','note','items','review','archived'].includes(k),'清单字段不可修改：'+k);const oldIds=new Set(x.items.map(i=>i.id));if(args.patch.items)need([...oldIds].every(id=>args.patch.items.some(i=>i.id===id)),'条目请使用归档，保留已有来源引用');Object.assign(x,args.patch,{modified:now()});validateList(x);tx.put('records',x,current.version);return {data:x};}
  need(method==='referenceLists.capture','清单操作不存在','UNSUPPORTED_CAPABILITY');const item=x.items.find(i=>i.id===args.itemId);need(item,'条目不存在','NOT_FOUND');const t=task(args.name?.trim()||item.name);t.note=args.note||'';t.referenceSource={listId:x.id,itemId:item.id};const all=repo.all();all.tasks.push(t);validateAll(all);tx.put('tasks',t,'missing');return {data:t,events:[{taskId:t.id,before:null,after:{status:t.status},referenceSource:t.referenceSource,source:source||'explicit-capture'}]};
 });
}
