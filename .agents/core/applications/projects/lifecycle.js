import {randomId} from '@ksf/sdk/random-id';
const knownFailure=e=>['PROJECT_CONFLICT','PROJECT_GOVERNANCE_CONFLICT','PROJECT_ARCHIVE_BLOCKED','PROJECT_TRANSITION_PREVIEW_REQUIRED','PROJECT_TRANSITION_OPERATION','PROJECT_NOT_FOUND','PROJECT_DESTINATION_EXISTS','PROJECT_TRANSITION_INPUT','PROJECT_GOVERNANCE_INVALID','PROJECT_LOCKED','PROJECT_RESOURCE_UNSUPPORTED','PROJECT_TRANSITION_REASON'].includes(e.code);
export function createProjectLifecycle({sdk,hasDrafts=()=>false,onChanged,storage=globalThis.sessionStorage,delay=250}){
 const listeners=new Set(),key=sdk.appId+':lifecycle:'+sdk.instanceId;
 let receiptCorrupt=false;
 let state={open:false,selected:null,reason:'',preview:null,pending:null,checking:false,busy:false,error:''},snapshot=null,alive=true,revision=0,timer;
 const emit=()=>{snapshot=null;for(const fn of listeners)fn();};
 function persist(){if(receiptCorrupt)return false;try{if(state.pending)storage?.setItem(key,JSON.stringify({version:2,selected:state.selected,reason:state.reason,pending:state.pending}));else storage?.removeItem(key);return true;}catch{state.error='无法保存操作编号，尚未发起新的操作，请保持窗口并重试。';return false;}}
 function drafts(){if(!hasDrafts())return false;state.error='当前窗口还有未保存内容，请先返回项目保存，再重新检查。';emit();return true;}
 async function inspect(){
  clearTimeout(timer);if(!alive||!state.open||state.pending||state.busy||receiptCorrupt)return;if(drafts())return;
  const turn=++revision;state={...state,checking:true,error:'',preview:null};emit();
  try{const preview=await sdk.call('lifecycle.preview',{...state.selected,data:{reason:state.reason}});if(alive&&turn===revision)state.preview=preview;}
  catch(e){if(alive&&turn===revision)state.error=e.message;}
  finally{if(alive&&turn===revision){state.checking=false;emit();}}
 }
 async function execute(kind){
  if(!alive||state.busy||state.checking||receiptCorrupt||drafts())return;
  if(state.pending?.recoveryId){state.error='操作中断，需要Agent按恢复编号 '+state.pending.recoveryId+' 核对；原请求已保留。';emit();return;}
  const existingPending=state.pending;
  if(!state.pending){
   const p=state.preview;if(!p||kind==='pause'&&!p.pauseRequest||kind!=='pause'&&!p.allowed)return;
   const operationId='project_'+randomId().replace(/[^A-Za-z0-9]/g,'');
   state.pending={kind,method:'lifecycle.'+kind,params:{...state.selected,data:{...(kind==='pause'?p.pauseRequest:p.requestData),operationId,requestedAt:new Date().toISOString()}}};
  }
  state.busy=true;state.error='';if(!persist()){state.busy=false;if(!existingPending)state.pending=null;emit();return;}emit();const pending=state.pending;
  try{
   const value=await sdk.call(pending.method,pending.params);if(!alive)return;
   const result={...value,project:{title:state.preview?.project?.title||state.selected?.title||state.selected?.name,...value.project}};
   state.pending=null;persist();state.busy=false;
   if(pending.kind==='pause'){state.preview=null;try{await onChanged?.({...result,paused:true},state.selected.name);}catch{state.error='项目已暂停，页面暂未刷新；请重新检查。';}await inspect();return;}
   const name=state.selected.name;state.open=false;state.preview=null;revision++;emit();
   // A confirmed move must not become an unknown write just because view refresh fails.
   try{await onChanged?.(result,name);}catch(e){state.error='操作已完成，页面刷新失败：'+e.message;emit();}
  }catch(e){if(!alive)return;state.error=e.message+(e.recoveryId?'；操作尚未完成，请保留窗口，并让Agent按恢复编号 '+e.recoveryId+' 核对。':'');if(e.recoveryId&&state.pending)state.pending.recoveryId=e.recoveryId;if(!e.recoveryId&&knownFailure(e)){state.pending=null;state.preview=null;}persist();}
  finally{if(alive){state.busy=false;emit();}}
 }
 try{
  const saved=JSON.parse(storage?.getItem(key)??'null');if(saved?.pending){
   if(saved.version!==undefined&&saved.version!==2)throw Error('未知回执版本');
   state={...state,open:true,selected:saved.selected,reason:saved.reason??'',pending:saved.version===2?saved.pending:{kind:saved.selected?.scope==='current'?'archive':'restore',method:'lifecycle.'+(saved.selected?.scope==='current'?'archive':'restore'),params:{...saved.selected,data:saved.pending}}};
   const held=state.pending,selection=state.selected;
   if(!selection||typeof selection.name!=='string'||!selection.name||/[\/\\\x00-\x1f]/.test(selection.name)||!['current','archived'].includes(selection.scope)||!['pause','archive','restore'].includes(held.kind)||held.method!=='lifecycle.'+held.kind||held.params?.name!==selection.name||held.params?.scope!==selection.scope||selection.scope!==(held.kind==='restore'?'archived':'current')||!held.params.data||!/^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/.test(held.params.data.operationId??''))throw Error('损坏的操作记录');
   if(state.pending?.recoveryId)state.error='有中断操作待恢复，请让Agent按恢复编号 '+state.pending.recoveryId+' 核对；原请求已保留。';
  }
 }catch{receiptCorrupt=true;state={...state,open:true,receiptIssue:true,error:'此前的操作记录无法读取，原记录已保留，请交给Agent核对。'};}
 return{
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getSnapshot(){return snapshot??={...state,operation:state.selected?.scope==='archived'?'restore':'archive'};},
  open(p){if(!p||state.busy||receiptCorrupt)return;if(!state.pending){revision++;state={...state,open:true,selected:p,reason:'',preview:null,error:''};emit();void inspect();}else{state.open=true;emit();}},
  setReason(value){if(state.busy||state.pending)return;revision++;state.reason=value;state.preview=null;state.checking=false;emit();clearTimeout(timer);timer=setTimeout(inspect,delay);},
  inspect,pause:()=>execute('pause'),commit:()=>execute(state.selected?.scope==='archived'?'restore':'archive'),
  close(){if(state.busy||state.pending||receiptCorrupt)return false;clearTimeout(timer);revision++;state.open=false;state.checking=false;emit();return true;},
  dismiss(){if(!state.open)return true;if(state.busy||state.pending||receiptCorrupt)return false;clearTimeout(timer);revision++;state.open=false;state.checking=false;emit();return true;},
  dispose(){persist();alive=false;clearTimeout(timer);revision++;listeners.clear();}
 };
}
