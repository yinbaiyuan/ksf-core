// Keep browser-local images out of the instance's desktop preferences.
const legacyDatabase='ksf-workbench-wallpaper-v1';
export let database=legacyDatabase;
export function bindWallpaperStore(instance:string,legacy:boolean){
 // Preserve an established gallery only for the browser that used the old host.
 database=legacyDatabase+':'+instance;
 try{
  const key=legacyDatabase+':owner';
  const binding=legacyDatabase+':binding:'+instance;
  if(!localStorage.getItem(binding)){
   if(legacy&&!localStorage.getItem(key))localStorage.setItem(key,instance);
   localStorage.setItem(binding,localStorage.getItem(key)===instance?'legacy':'separate');
  }
  if(localStorage.getItem(binding)==='legacy'&&localStorage.getItem(key)===instance)database=legacyDatabase;
 }catch{/* Storage restrictions must never mix two instances. */}
}
export type Entry={id:string;label:string;thumbnail:string};
export type Job={key:string;label:string;started:number;groupId:string|null};
export type Choices=Map<string,string|Blob>;
type Records={active?:string|Blob;choices:Choices;gallery:Entry[];job?:Job};
type Edit<T>=(data:Records,store:IDBObjectStore)=>T;

// Read selection and gallery in the same transaction as every guarded write.
// Full-size PNGs live under their own keys, never read the whole pool.
export function transact<T>(mode:IDBTransactionMode,edit:Edit<T>):Promise<T>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(database,1);
  req.onupgradeneeded=()=>req.result.createObjectStore('wallpaper');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   try{
    const tx=db.transaction('wallpaper',mode),store=tx.objectStore('wallpaper');
    const active=store.get('active'),choices=store.get('choices'),gallery=store.get('gallery'),job=store.get('job');
    let result:T;
    job.onsuccess=()=>{
     try{result=edit({active:active.result,choices:choices.result??new Map(),gallery:gallery.result??[],job:job.result},store);}
     catch(error){tx.abort();reject(error);}
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error);
   }catch(error){reject(error);}finally{db.close();}
  };
 });
}

// Only reconcile deleted desktops against a confirmed configuration. Switching
// desktops or changing the layout in a draft must never discard a local photo.
export function reconcileWallpapers(choices:Choices,legacy:string|Blob|undefined,ids:string[]){
 const kept=new Set(ids);
 const next=new Map(choices);
 for(const id of choices.keys())if(!kept.has(id))next.delete(id);
 if(legacy!==undefined)for(const id of ids)if(!next.has(id))next.set(id,legacy);
 return next;
}

export function readWallpaper(groupId:string,confirmedIds?:string[]){
 return transact(confirmedIds?'readwrite':'readonly',({active:legacy,choices,gallery,job},store)=>{
  if(confirmedIds){
   const next=reconcileWallpapers(choices,legacy,confirmedIds);
   if(legacy!==undefined||next.size!==choices.size)store.put(next,'choices');
   if(legacy!==undefined)store.delete('active');
   choices=next;
   if(job){
    // Old jobs have no target. A null target explicitly means gallery only.
    const id=job.groupId===undefined?groupId:job.groupId;
    const target=id&&confirmedIds.includes(id)?id:null;
    if(target!==job.groupId){
     job={...job,groupId:target};
     store.put(job,'job');
    }
   }
  }
  const active=choices.get(groupId)??legacy;
  const entry=gallery.find(item=>item.id===active);
  return {active,choices,gallery,job,entry,photo:entry?store.get(entry.id):undefined};
 });
}

export function saveChoice(groupId:string,value:Blob|string){
 return transact('readwrite',({gallery,choices,job},store)=>{
  if(typeof value==='string'&&value.startsWith('ai-')&&!gallery.some(item=>item.id===value))return false;
  choices.set(groupId,value);
  store.put(choices,'choices');
  // A later manual choice wins. Still collect the generated image in the pool.
  if(job?.groupId===groupId)store.put({...job,groupId:null},'job');
  return true;
 });
}

export function removeEntry(id:string){
 return transact('readwrite',({gallery,choices},store)=>{
  if([...choices.values()].includes(id)||!id.startsWith('ai-')||!gallery.some(item=>item.id===id))return false;
  store.delete(id);
  store.put(gallery.filter(item=>item.id!==id),'gallery');
  return true;
 });
}

export function finishJob(key:string,image?:{blob:Blob;entry:Entry}){
 return transact('readwrite',({gallery,choices,job},store)=>{
  if(job?.key!==key)return false;
  if(image){
   store.put(image.blob,image.entry.id);
   store.put([image.entry,...gallery],'gallery');
   if(job.groupId){
    choices.set(job.groupId,image.entry.id);
    store.put(choices,'choices');
   }
  }
  store.delete('job');
  return true;
 });
}
