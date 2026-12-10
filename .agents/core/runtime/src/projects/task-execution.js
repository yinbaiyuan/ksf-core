import {fail} from './governance/model.js';

// Compatibility only. Task-wide chat ownership was retired in favour of parallel
// work on numbered documents. No claim files are read, created or modified.
export function executionStatus(_root,taskRef){
  return {supported:false,mode:'parallel',task:typeof taskRef==='string'?{path:taskRef}:null,claim:null,blocked:false};
}
export function taskExecution(root,{action,taskRef}={}){
  if(!['acquire','check','release','takeover','status'].includes(action))fail('INVALID_ARGUMENTS','执行兼容入口需要有效action。');
  return {complete:true,...executionStatus(root,taskRef),deprecated:true,message:'任务支持多聊天并行，无需取得、检查或释放独占。'};
}
