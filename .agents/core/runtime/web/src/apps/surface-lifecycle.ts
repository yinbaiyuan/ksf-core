/** Share pending and successful assets across cards and windows. A browser
 * can cache a failed import or coalesce retries with a timed-out stylesheet.
 * Change only the failed URL on the next request, keeping the same release. */
export function createSurfaceAssetCache<T extends {ready:Promise<unknown>}>(create:(source:string)=>T){
  const entries=new Map<string,T>();
  const failures=new Map<string,number>();
  function get(url:string){
    const cached=entries.get(url);
    if(cached)return cached;
    const attempt=failures.get(url)??0;
    const source=attempt?url+(url.includes('?')?'&':'?')+'ksf_retry='+attempt:url;
    const entry=create(source);
    entries.set(url,entry);
    void entry.ready.catch(()=>{
      if(entries.get(url)!==entry)return;
      entries.delete(url);
      failures.set(url,attempt+1);
    });
    return entry;
  }
  function release(url:string,entry:T){
    // An old surface may release its reference after another one retried.
    if(entries.get(url)===entry)entries.delete(url);
  }
  return {get,release};
}

/** Cards may fetch both resources at launch. Windows can depend on CSS during module evaluation. */
export async function loadSurfaceModule<T>(
  kind:'window'|'card',
  styles:Promise<unknown>,
  load:()=>Promise<T>,
  disposed:()=>boolean,
):Promise<T|undefined> {
  if(kind==='card'){
    const [module]=await Promise.all([load(),styles]);
    return module;
  }
  await styles;
  if(!disposed())return load();
}

/** A slow cleanup blocks replacement; its deadline reports failure without releasing the old lease. */
export async function waitForSurfaceCleanup(previous:Promise<unknown>|undefined,timeoutMs=10000){
 if(!previous)return;let timer:ReturnType<typeof setTimeout>|undefined;
 try{await Promise.race([previous,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error('旧界面仍在清理，请稍后重试；持续失败可重新载入工作台。'),{code:'APP_CLEANUP_TIMEOUT'})),timeoutMs);})]);}finally{clearTimeout(timer);}
}
