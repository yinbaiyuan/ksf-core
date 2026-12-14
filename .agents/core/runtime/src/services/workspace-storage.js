import {Worker,parentPort,workerData} from 'node:worker_threads';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import {problem} from './workbench-common.js';
import {createWorkspaceIndex} from './workspace-index.js';

if(workerData?.workspaceStorage){
  const index=createWorkspaceIndex(workerData.root);
  parentPort.on('message',({id,input})=>{
    if(input.operation==='workspace-list'&&input.copies===true&&index.overview.at){
      const work=index.audit();
      const first=work.next();
      // Return progress promptly, then interleave directory comparisons with browsing.
      if(!first.done)setImmediate(async ()=>{for(const _ of work)await yieldTurn();});
    }
    try {parentPort.postMessage({id,result:index.action(input),overview:index.overview.at?index.overview:undefined});}
    catch {parentPort.postMessage({id,failed:true});}
  });
  let last=0;
  for(const progress of index.scan()){
    if(Date.now()-last>300){
      parentPort.postMessage({progress:{...progress,...index.overview}});
      last=Date.now();
    }
    await yieldTurn();
  }
  parentPort.postMessage({overview:index.overview});
}

// One transient index per instance. Neither the file list nor confirmations go to disk.
const sessions=new Map();
const changed=()=>problem('STORAGE_CHANGED','目录或所选内容已变化，或无法核实。请重新扫描后再试。',409);
function start(root){
  const worker=new Worker(new URL(import.meta.url),{workerData:{workspaceStorage:true,root},execArgv:[]});
  const state={worker,progress:{visited:0,seen:0},sequence:0};
  sessions.set(root,state);
  function stop(){
    clearTimeout(state.timer);
    if(sessions.get(root)===state)sessions.delete(root);
    state.pending?.reject(changed());
    state.pending=null;
    worker.terminate();
  }
  state.stop=stop;
  state.touch=()=>{
    clearTimeout(state.timer);
    state.timer=setTimeout(stop,15*60*1000);
    state.timer.unref();
  };
  worker.on('message',({progress,overview,id,result,failed})=>{
    if(progress)state.progress=progress;
    if(overview)state.overview=overview;
    if(id&&state.pending?.id===id){
      const pending=state.pending;
      worker.unref();
      state.pending=null;
      if(failed)pending.reject(changed());
      else pending.resolve(result);
    }
  });
  worker.on('error',()=>{state.error=true;});
  worker.on('exit',()=>{state.error=true;state.pending?.reject(changed());state.pending=null;});
  worker.unref();
  return state;
}
export function workspaceStorage(root,input){
  let state=sessions.get(root);
  if(input.operation==='workspace'){
    if(input.refresh&&state&&!state.pending&&(state.overview||state.error)){
      state.stop();state=null;
    }
    state??=start(root);
    state.touch();
    if(state.error)throw problem('STORAGE_INTERRUPTED','扫描中断，请重新扫描。',500);
    return state.overview??state.progress;
  }
  if(!state||state.error)throw changed();
  if(state.pending)throw problem('STORAGE_BUSY','正在核对目录，请稍后再试。',409);
  state.touch();
  return new Promise((resolve,reject)=>{
    const id=++state.sequence;
    state.pending={id,resolve,reject};
    state.worker.ref();
    state.worker.postMessage({id,input});
  });
}
