import {convertDateMode} from '../domain/dates.mjs';
/** UI requests share one serial lane; a failure never poisons subsequent work. */
export function serialQueue(){let tail=Promise.resolve(),pending=0;const enqueue=work=>{pending++;const result=tail.then(work).finally(()=>{pending--;});tail=result.catch(()=>{});return result;};enqueue.pending=()=>pending;return enqueue;}
export function changedFields(base,patch,latest){return Object.keys(patch).filter(key=>JSON.stringify(base?.[key]??null)!==JSON.stringify(latest[key]??null)&&JSON.stringify(patch[key]??null)!==JSON.stringify(latest[key]??null));}
export function rebaseDraftValue(current,latest,version,originVersion){
 const equal=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null),merge=local=>{const value={...latest};for(const key of Object.keys(local)){if(!equal(local[key],current.base[key]))value[key]=local[key];}return value;},value=merge(current.value),conflicts=[];
 for(const key of Object.keys(current.value))if(!equal(current.value[key],current.base[key])&&!equal(latest[key],current.base[key])&&!equal(latest[key],current.value[key]))conflicts.push(key);
 const history=current.history?{...current.history,past:current.history.past.map(merge),future:current.history.future.map(merge),group:null}:undefined;
 return {base:latest,value,version,originVersion,conflicts,...(history?{history}:{})};
}

export function requestDraftKeys(method,args,opts={}){
 const keys=[];if(opts.draftKey)keys.push(opts.draftKey);
 if(method==='tasks.create'&&!opts.draftKey)keys.push('capture:'+(args.container?.id||'inbox'));
 if(method==='referenceLists.capture')keys.push('reference-capture:'+args.id+':'+args.itemId);
 if(method==='tasks.progress')keys.push('progress:'+args.id);
 if(method==='records.create'&&args.category==='review')keys.push('review:'+args.date);
 if(method.endsWith('.update')&&args.patch){const kind=method.split('.')[0];for(const field of Object.keys(args.patch))keys.push('instant:'+kind+':'+args.id+':'+field);if(kind==='tasks'&&'note'in args.patch)keys.push('note:'+args.id);if(kind==='tasks'&&'name'in args.patch)keys.push('inline-name:'+args.id);}
 return [...new Set(keys)];
}
export function requestDraftSnapshots(method,args,opts,drafts){
 return Object.fromEntries(requestDraftKeys(method,args,opts).filter(k=>drafts[k]).map(key=>{
  const snapshot={...drafts[key]};let value=snapshot.value;
  if(key===opts.draftKey&&opts.draftValue)value=opts.draftValue;
  else if(key.startsWith('instant:')&&args.patch){const field=key.split(':').at(-1);value={value:args.patch[field]};}
  else if(key.startsWith('note:')&&args.patch)value={note:args.patch.note};
  else if(key.startsWith('inline-name:')&&args.patch)value={name:args.patch.name};
  else if(method==='tasks.create')value={name:args.name};
  else if(method==='tasks.progress')value={text:args.text,minutes:args.actualMinutes==null?'':String(args.actualMinutes)};
  return [key,{...snapshot,value}];
 }));
}

/** A field's second confirmation waits for the first receipt and uses its confirmed base.
 * A failed/unknown save blocks already queued dependent edits until an explicit retry. */
export function fieldCommitQueue(initial,save){
 let confirmed=initial,blocked=null;const lane=serialQueue();
 return {submit(value,{retry=false,baseOverride}={}){return lane(async()=>{
  if(blocked&&!retry)throw blocked;
  if(retry)blocked=null;
  const base=baseOverride===undefined?confirmed:baseOverride;
  if(JSON.stringify(value??null)===JSON.stringify(base??null))return {value:confirmed,unchanged:true};
  try{const out=await save(value,base);confirmed=out.value;return out;}catch(e){blocked=e;throw e;}
 });},accept(value){if(!lane.pending()&&!blocked)confirmed=value;},pending:lane.pending};
}

/** A receipt acknowledges only the submitted text; typing added meanwhile is retained. */
export function mergeConfirmedDraft(draft,submitted,confirmed,version){
 if(!draft)return null;
 if(JSON.stringify(draft.value)===JSON.stringify(submitted))return null;
 const value={...confirmed};for(const field of Object.keys(draft.value))if(JSON.stringify(draft.value[field])!==JSON.stringify(submitted[field]))value[field]=draft.value[field];
 return {base:confirmed,value,version,conflicts:[]};
}

/** Shared recovery storage merges unrelated window drafts; conflicting text is never overwritten. */
export function mergeWorkspaceSession(base={},local={},remote={}){
 const drafts={...(remote.drafts||{})},b=base.drafts||{},l=local.drafts||{},r=remote.drafts||{},equal=(x,y)=>JSON.stringify(x??null)===JSON.stringify(y??null);
 for(const key of new Set([...Object.keys(b),...Object.keys(l)])){
  if(equal(b[key],l[key]))continue;
  if(!equal(b[key],r[key])&&!equal(l[key],r[key]))throw Error('另一窗口也修改了同一份草稿，当前输入已保留，请先在原窗口核对。');
  if(key in l)drafts[key]=l[key];else delete drafts[key];
 }
 let unknown=remote.unknown||null;if(!equal(base.unknown,local.unknown)){if(!equal(base.unknown,remote.unknown)&&!equal(local.unknown,remote.unknown))throw Error('另一窗口有待核对的操作，两个操作记录均保留，请分别核对。');unknown=local.unknown||null;}
 return {...remote,...local,drafts,unknown,date:equal(base.date,local.date)?remote.date:local.date,ui:{...remote.ui,...local.ui}};
}

/** Local snapshots are causally ordered, even while their durable receipts are pending.
 * Only a changed store etag is a remote change; merge it against the latest acknowledged state. */
export function workspaceSessionWriter(initial,initialEtag,store){
 let confirmedLocal=initial,confirmed=initial,etag=initialEtag;const lane=serialQueue();
 return {enqueue(value){return lane(async()=>{
  let candidate=mergeWorkspaceSession(confirmedLocal,value,confirmed),out;
  try{out=await store.write(candidate,etag);}catch(error){
   const latest=await store.read();if(latest.etag===etag)throw error;
   candidate=mergeWorkspaceSession(confirmed,candidate,latest.value||{});
   out=await store.write(candidate,latest.etag);
  }
  etag=out.etag;confirmed=candidate;confirmedLocal=value;return candidate;
 });},pending:lane.pending};
}

/** A queued date edit may still contain the representation from before a mode switch.
 * Compare the same wall clocks in the current task mode; real date changes still conflict. */
export function prepareTaskDatePatch(base,patch,latest,tz){
 if(typeof latest.shouldUseFloatingTimeZone!=='boolean')return {base,patch,latest};
 const b={...base},p={...patch},l={...latest};
 for(const key of ['deferDate','plannedDate','dueDate'])if(Object.hasOwn(patch,key)){
  if(Object.hasOwn(base,key))b[key]=convertDateMode(base[key],latest.shouldUseFloatingTimeZone,tz);
  p[key]=convertDateMode(patch[key],latest.shouldUseFloatingTimeZone,tz);
  l[key]=convertDateMode(latest[key],latest.shouldUseFloatingTimeZone,tz);
 }
 return {base:b,patch:p,latest:l};
}

/** Multiple objects progress independently; a multi-resource operation joins all owners. */
export function resourceQueue(){const tails=new Map();let count=0;const enqueue=(keys,work)=>{keys=[...new Set(keys)].sort();count++;const result=Promise.all(keys.map(k=>tails.get(k)||Promise.resolve())).then(work).finally(()=>{count--;for(const key of keys)if(tails.get(key)===settled)tails.delete(key);});const settled=result.catch(()=>{});for(const key of keys)tails.set(key,settled);return result;};enqueue.pending=()=>count;return enqueue;}
/** Collapse superseded draft snapshots; explicit flush is part of window close protection. */
export function coalescedSessionWriter(writer,delay=100){let latest=null,timer=null,running=null;const waiters=[];async function flush(){if(timer){clearTimeout(timer);timer=null;}if(running){await running;return latest?flush():undefined;}if(!latest)return;const value=latest;latest=null;const current=waiters.splice(0);running=writer.enqueue(value);try{const out=await running;for(const w of current)w.resolve(out);return out;}catch(e){for(const w of current)w.reject(e);throw e;}finally{running=null;if(latest&&!timer)timer=setTimeout(()=>void flush().catch(()=>{}),delay);}}return {enqueue(value){latest=value;const promise=new Promise((resolve,reject)=>waiters.push({resolve,reject}));if(!timer&&!running)timer=setTimeout(()=>void flush().catch(()=>{}),delay);return promise;},flush,pending:()=>Number(!!latest)+Number(!!running)};}
