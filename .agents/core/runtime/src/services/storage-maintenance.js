import { Worker, parentPort, workerData, isMainThread } from 'node:worker_threads';
import { randomUUID } from 'node:crypto';
import { localStorage, storageSummary, setAutomatic, restoreBuild } from '../applications/local-retention.js';
import { browse, storageSelection, revealItem } from './storage-browser.js';
import { workspaceStorage } from './workspace-storage.js';
import { problem } from './workbench-common.js';

// Decode and hash large packages off the HTTP thread. No UI-supplied paths.
if(!isMainThread && workerData?.ksfStorage===true) {
  const {root,input}=workerData;
  try {
    const report=input.operation==='browse'?await browse(root):
      ['estimate','remove'].includes(input.operation)?await storageSelection(root,input):
      await localStorage(root,{apply:input.operation==='compact',expected:input.operation==='compact'?input.token:undefined});
    parentPort.postMessage({report});
  } catch(error) {
    parentPort.postMessage({error:error.code??'STORAGE_FAILED'});
  }
}
const running=new Set(), previews=new Map();
export async function manageStorage(root,input) {
  if(['workspace','workspace-list','workspace-preview','workspace-trash','workspace-reveal'].includes(input.operation))return workspaceStorage(root,input);
  if(input.operation==='summary')return storageSummary(root);
  if(running.has(root))throw problem('STORAGE_BUSY','正在整理或扫描，请稍后重试。',409);
  if(input.operation==='reveal')return revealItem(root,input);
  if(input.operation==='policy')return setAutomatic(root,input.enabled);
  if(input.operation==='restore')return restoreBuild(root,input.id,input.digest);
  if(input.operation==='remove'){
    const pending=previews.get(root);
    if(!pending||pending.ticket!==input.ticket||pending.expires<Date.now()||input.confirmed!==true)
      throw problem('STORAGE_CHANGED','确认已失效，请重新选择。',409);
    previews.delete(root);
    input={...pending,operation:'remove'};
  }else if(input.operation==='compact'?typeof input.token!=='string'||!/^[a-f0-9]{64}$/.test(input.token):
           !['preview','estimate','browse'].includes(input.operation))
    throw problem('INVALID_ARGUMENTS','请先重新扫描。');
  running.add(root);
  try {
    const report=await new Promise((resolve,reject)=>{
      const worker=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{ksfStorage:true,root,input}});
      worker.once('message',({report,error})=>error?reject(problem(error,'内容已变化或无法核实，请重新扫描。',409)):resolve(report));
      worker.once('error',reject);
      worker.once('exit',()=>reject(problem('STORAGE_INTERRUPTED','扫描中断，请重新核对。',500)));
    });
    if(input.operation==='estimate'){
      const ticket=randomUUID();
      previews.set(root,{ticket,signature:report.signature,category:input.category,retain:input.retain===true,keys:[...input.keys],expires:Date.now()+120000});
      return {ticket,count:report.count,size:report.size};
    }
    return report;
  } finally {running.delete(root);}
}
