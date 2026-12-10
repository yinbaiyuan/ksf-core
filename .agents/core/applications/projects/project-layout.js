import {discoveryId} from './project-discovery.js';
const fields=new Set(['objectsCollapsed','objectsWidth','filesWidth','catalogCollapsed','documentMode']);
export const validDocumentMode=value=>['live','source','split','preview'].includes(value);
export function validCatalogCollapsed(value){return value===undefined||!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length<=4096&&Object.entries(value).every(([id,collapsed])=>discoveryId(id)&&typeof collapsed==='boolean');}
const merge=(a,b)=>({...a,...b,...(a.catalogCollapsed||b.catalogCollapsed?{catalogCollapsed:{...a.catalogCollapsed,...b.catalogCollapsed}}:{})});
export function validProjectLayout(value){
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(value).every(([key,v])=>fields.has(key)&&(key==='documentMode'?validDocumentMode(v):key==='catalogCollapsed'?v!==undefined&&validCatalogCollapsed(v):key==='objectsCollapsed'?typeof v==='boolean':Number.isFinite(v)&&v>=1&&v<=10000));
}

/** Display preferences are shared across new windows; patches never replace other preferences. */
export function createProjectLayout(sdk){
 let state={value:{},ready:false,issue:'',saving:false},pending={},inFlight={},timer=null,job=null,disposed=false,generation=0;
 const listeners=new Set();
 const emit=patch=>{state={...state,...patch};if(!disposed)for(const listener of listeners)listener();};
 async function flush(){
  clearTimeout(timer);
  if(job){await job;if(state.issue)return false;return flush();}
  if(!Object.keys(pending).length)return true;
  job=(async()=>{
   emit({saving:true,issue:''});
   try{
    while(Object.keys(pending).length){const patch=pending;pending={};inFlight=patch;try{await sdk.call('preferences.layout',patch);}catch(error){pending=merge(patch,pending);throw error;}finally{inFlight={};}}
   }catch(error){emit({issue:'布局尚未保存：'+error.message});}
   finally{emit({saving:false});}
  })();
  await job;job=null;return !state.issue&&!Object.keys(pending).length;
 }
 function adopt(preferences){const value={...preferences.projectLayout,...(preferences.projectCatalogCollapsed!==undefined?{catalogCollapsed:preferences.projectCatalogCollapsed}:{})};if(!validProjectLayout(value))throw Error('显示设置格式无效，原记录已保留。');emit({value:merge(merge(value,inFlight),pending),ready:true,issue:''});}
 return {
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},getSnapshot:()=>state,
  adopt,
  async load(){try{adopt(await sdk.call('preferences.read'));}catch(error){emit({issue:'布局设置无法读取：'+error.message});}},
  update(patch){if(!state.ready||!validProjectLayout(patch))return;const changed=Object.fromEntries(Object.entries(patch).filter(([key,value])=>key==='catalogCollapsed'?Object.entries(value).some(([id,v])=>state.value.catalogCollapsed?.[id]!==v):state.value[key]!==value));if(!Object.keys(changed).length)return;generation++;pending=merge(pending,changed);emit({value:merge(state.value,changed),issue:''});clearTimeout(timer);timer=setTimeout(()=>void flush(),180);},
  flush,getGeneration:()=>generation,
  dispose(){disposed=true;clearTimeout(timer);listeners.clear();},
 };
}
