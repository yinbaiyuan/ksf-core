/** In-flight reads are shared by card instances, never saved as business data. */
const reads=new Map(),subscribers=new Set();
export function announceCardChange(){reads.clear();for(const fn of subscribers)fn();}
export function subscribeCardChanges(fn){subscribers.add(fn);return()=>subscribers.delete(fn);}
export async function cardRead(sdk,force=false){
 const key=sdk.appId,old=reads.get(key);
 if(!force&&old&&Date.now()-old.at<1000)return old.promise;
 const entry={at:Date.now(),promise:request(sdk,'desktop.overview')};reads.set(key,entry);
 try{return await entry.promise;}catch(e){if(reads.get(key)===entry)reads.delete(key);throw e;}
}
export async function request(sdk,method,input={}){
 const out=await sdk.call(method,input);
 const error=out?.errors?.[0],knownCodes=new Set(['CONFLICT','INVALID_INPUT','INVALID_ARGUMENTS','INVALID_STATE','NOT_FOUND','UNSUPPORTED_CAPABILITY','BUSY','UNSUPPORTED_REPETITION']);
 if(out?.ok!==true)throw Object.assign(new Error(error?.message||'未收到可核对的结果'),{code:error?.code||'OUTCOME_UNKNOWN',known:out?.ok===false&&knownCodes.has(error?.code)});
 return out;
}
/** Invalidation during a read discards its stale result and queues one fresh read. */
export function serialCardRefresh(read,accept,reject){
 let running=null,generation=0,again=false,disposed=false;
 function refresh(force=false){
  if(disposed)return Promise.resolve();
  if(running){if(force){generation++;again=true;}return running;}
  const token=generation;
  running=(async()=>{try{const out=await read(force);if(!disposed&&token===generation)accept(out);}catch(e){if(!disposed&&token===generation)reject(e);}finally{running=null;if(again&&!disposed){again=false;await refresh(true);}}})();
  return running;
 }
 return {refresh,dispose(){disposed=true;generation++;}};
}
export function cardRoute({taskId,date,appointmentId,capture=false,scope}={}){
 const q=new URLSearchParams({tmIntent:globalThis.crypto.randomUUID(),tmView:scope==='inbox'?'tasks':date?'forecast':'today'});
 if(['inbox','todayFlagged','todayTodo','todayDue'].includes(scope))q.set('tmScope',['todayFlagged','todayDue'].includes(scope)?'todayTodo':scope);if(date)q.set('tmDate',date);if(taskId)q.set('tmTask',taskId);if(appointmentId)q.set('tmAppointment',appointmentId);if(capture)q.set('tmAction','capture');
 return '?'+q;
}
export function cardNavigation(search){
 const q=new URLSearchParams(search),intent=q.get('tmIntent');if(!intent)return null;
 const rawScope=q.get('tmScope'),scope=['todayFlagged','todayDue'].includes(rawScope)?'todayTodo':['inbox','todayTodo'].includes(rawScope)?rawScope:null;
 return {intent,scope,page:scope==='inbox'?'tasks':q.get('tmView')==='forecast'?'forecast':'today',date:/^\d{4}-\d{2}-\d{2}$/.test(q.get('tmDate')||'')?q.get('tmDate'):null,taskId:q.get('tmTask'),appointmentId:q.get('tmAppointment'),capture:q.get('tmAction')==='capture'};
}

/** Card filters belong to one viewing session; stale launch intents must not replay on reopen. */
export function restoreCardNavigation(value){
 const ui=value?.ui;if(!ui?.forecastCardScope)return value;
 return {...value,ui:{...ui,forecastCardScope:null,handledCardIntent:ui.handledCardIntent||ui.cardNavigationIntent||null}};
}
export function shouldApplyCardNavigation(next,handled){return Boolean(next?.intent&&next.intent!==handled);}

/** Navigation only: business objects, drafts and saved display preferences stay intact. */
export function cardNavigationPatch(next){
 if(!next||next.capture)return {};
 return {
  handledCardIntent:next.intent,forecastCardScope:null,
  ...(next.date?{forecastBucket:next.date,forecastMonth:next.date.slice(0,7)+'-01'}:{}),
  ...(next.scope?{cardNavigationIntent:next.intent,selectedTask:null,inspectorOpen:false,inspectorKind:null,displayOpen:false,taskCreation:null}:{}),
  ...(next.scope==='inbox'?{taskScope:'inbox',inboxView:'all',taskProject:'',taskTag:'',directoryVisible:true}:{}),
  ...(['todayFlagged','todayTodo','todayDue'].includes(next.scope)?{forecastCardScope:'todayTodo'}:{}),
  ...(next.taskId?{selectedTask:next.taskId,inspectorOpen:true,inspectorKind:'task'}:{}),
  ...(next.appointmentId?{independentAppointmentRequest:{id:next.appointmentId,at:Date.now()}}:{})
 };
}

/** Persist the exact completion request before sending. Unknown results only query its receipt. */
export function cardCompletion(sdk,onChange=()=>{}){
 const key='attention-card-operation:'+sdk.surfaceId;let pending=null,etag=null,ready=false,busy=false,initializing=null;
 async function persist(value){
  if(sdk.durableSession){const out=await sdk.durableSession.write(key,{recordVersion:1,value:{pending:value},ifMatch:etag});etag=out.etag;}
  else sdk.session.set(key,{pending:value});
  pending=value;onChange();
 }
 async function init(){if(ready)return;if(initializing)return initializing;initializing=(async()=>{try{const out=sdk.durableSession?await sdk.durableSession.read(key,1):{record:{value:sdk.session.get(key)},etag:null};etag=out.etag;pending=out.record?.value?.pending||null;ready=true;onChange();}finally{initializing=null;}})();return initializing;}
 async function settle(out){if(out?.data?.id!==pending?.input.id||out?.data?.status!=='completed'||typeof out?.versions?.[pending.input.id]!=='string')throw Object.assign(new Error('完成回执不完整，请核对原操作'),{code:'OUTCOME_UNKNOWN'});await persist(null);announceCardChange();return out;}
 return {init,get pending(){return pending;},get busy(){return busy;},get ready(){return ready;},
  async complete(task){if(!ready||busy||pending)throw new Error('请先核对上一笔操作');busy=true;onChange();try{
   const input={id:task.id,ifMatch:task.version,operationId:'card-'+crypto.randomUUID(),source:{type:'user',statement:'本人在桌面卡片勾选完成'}};
   await persist({method:'tasks.complete',input,name:task.name});
   let out;try{out=await request(sdk,'tasks.complete',input);}catch(e){if(e.known)await persist(null);throw e;}
   return await settle(out);
  }finally{busy=false;onChange();}},
  async recover(){if(!ready||busy||!pending)return;busy=true;onChange();try{
   const r=await request(sdk,'operations.get',{id:pending.input.operationId});if(!r.data?.result)throw new Error('尚未取得完整回执，保留原操作编号');return await settle(r.data.result);
  }finally{busy=false;onChange();}}
 };
}
