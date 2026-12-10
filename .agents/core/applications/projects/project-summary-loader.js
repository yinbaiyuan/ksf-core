const loaders=new WeakMap();
const idle=callback=>typeof globalThis.requestIdleCallback==='function'
 ?globalThis.requestIdleCallback(callback,{timeout:300}):setTimeout(callback,0);
const key=project=>JSON.stringify([project.scope,project.name]);

// One in-memory cache per window SDK. Only visible subscribers can queue work.
export function createProjectSummaryLoader({load,concurrency=3,maxAge=30000,now=Date.now,schedule=idle}){
 const entries=new Map(),queue=[];let active=0,scheduled=false,disposed=false;
 function invalidate(entry,clear=false){entry.version++;entry.issue='';if(clear){entry.value=null;entry.loadedVersion=-1;}}
 function entryFor(project){
  const id=key(project);let entry=entries.get(id);
  if(!entry){entry={name:project.name,scope:project.scope,expectedId:project.id??null,value:null,issue:'',version:0,loadedVersion:-1,attemptedVersion:-1,externalRevision:0,updatedAt:0,queued:false,running:false,listeners:new Set()};entries.set(id,entry);}
  if(project.id&&project.id!==entry.expectedId){
   if(entry.expectedId||entry.value&&entry.value.projectId!==project.id)invalidate(entry,true);
   entry.expectedId=project.id;
  }
  // Bound cache growth without evicting visible or in-flight entries.
  if(entries.size>256)for(const [oldKey,old]of entries){if(entries.size<=256)break;if(old!==entry&&!old.listeners.size&&!old.running&&!old.queued)entries.delete(oldKey);}
  return entry;
 }
 const needed=entry=>!disposed&&entry.listeners.size>0&&!entry.running&&entry.loadedVersion!==entry.version&&entry.attemptedVersion!==entry.version;
 const snapshot=entry=>({value:entry.value,issue:entry.issue,loading:entry.listeners.size>0&&(entry.running||entry.queued||needed(entry))});
 const emit=entry=>{const state=snapshot(entry);for(const listener of entry.listeners)listener(state);};
 function plan(){if(disposed||scheduled||!queue.length)return;scheduled=true;schedule(drain);}
 function enqueue(entry){if(needed(entry)&&!entry.queued){entry.queued=true;queue.push(entry);}plan();}
 function drain(){
  scheduled=false;if(disposed)return;
  while(active<concurrency&&queue.length){
   const entry=queue.shift();entry.queued=false;if(!needed(entry))continue;
   const version=entry.version,expectedId=entry.expectedId;
   entry.running=true;entry.attemptedVersion=version;active++;emit(entry);
   Promise.resolve().then(()=>load({name:entry.name,scope:entry.scope,expectedId})).then(value=>{
    if(disposed||version!==entry.version)return;
    if(entry.expectedId&&value.projectId!==entry.expectedId){
     if(expectedId!==entry.expectedId)invalidate(entry,true);
     else entry.issue='项目身份已变化，请刷新后重试';
     return;
    }
    entry.value=value;entry.loadedVersion=version;entry.updatedAt=now();entry.issue='';
   },error=>{if(!disposed&&version===entry.version)entry.issue=error?.message||'任务进度暂不可读取';}).finally(()=>{
    active--;entry.running=false;if(disposed)return;enqueue(entry);emit(entry);plan();
   });
  }
 }
 return {
  peek(project){return snapshot(entryFor(project));},
  watch(project,revision,listener){
   if(disposed)return()=>{};const entry=entryFor(project);
   if(revision>entry.externalRevision){entry.externalRevision=revision;invalidate(entry);}
   else if(entry.value&&entry.loadedVersion===entry.version&&now()-entry.updatedAt>=maxAge)invalidate(entry);
   entry.listeners.add(listener);enqueue(entry);listener(snapshot(entry));
   return()=>{entry.listeners.delete(listener);};
  },
  retry(project){if(disposed)return;const entry=entryFor(project);invalidate(entry);enqueue(entry);emit(entry);},
  dispose(){disposed=true;queue.length=0;for(const entry of entries.values())entry.listeners.clear();entries.clear();}
 };
}
export function projectSummaryLoader(sdk){
 let loader=loaders.get(sdk);if(!loader){loader=createProjectSummaryLoader({load:params=>sdk.call('catalog.summary',params)});loaders.set(sdk,loader);}return loader;
}
