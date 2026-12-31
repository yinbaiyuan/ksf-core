import {join} from 'node:path';
import {lstat,rm} from 'node:fs/promises';
import {readJSON,taskRecord} from './store.js';
import {completionTime} from './activity.js';
import {deliveryId} from './task-index.js';
import {requireAI,terminal,clone,sha256} from './schema.js';

export function receipt(store,t){
  if(t.status!=='succeeded')return null;
  const confirmedAt=store.index.confirmed(t.aiTaskId)??null;
  return {aiTaskId:t.aiTaskId,deliveryId:deliveryId(t),confirmedAt,
    ...(t.appId.startsWith('ksf.key.')&&t.request.context?.deliveryTarget==='http-write'?{channel:'http-write'}:{}),status:confirmedAt?'delivered':'pending'};
}
export function mailbox({start,callerCheck,own,readResult,coordinator,iso,storage}){
  return async (caller,action,input={})=>{
    callerCheck(caller);await start();
    const store=storage();
    return coordinator.run('state',async()=>{
      if(action==='pending'){
        const rows=[];
        for(const t of store.tasks.values()){
          if(t.appId!==caller.appId||t.status!=='succeeded'||store.index.confirmed(t.aiTaskId))continue;
          if(input.target!==undefined&&t.request.context?.deliveryTarget!==input.target)continue;
          if(input.after&&t.aiTaskId<=input.after)continue;
          rows.push(t);
        }
        return rows.sort((a,b)=>a.aiTaskId<b.aiTaskId?-1:1).slice(0,50).map(t=>receipt(store,t));
      }
      const task=own(caller,input.aiTaskId);
      const info=receipt(store,task);
      requireAI(info,'AI_RESULT_UNAVAILABLE','还没有可交付结果。');
      if(action==='claim')return {...info,context:clone(task.request.context??{}),result:await readResult(caller,task.aiTaskId)};
      requireAI(action==='ack'&&input.deliveryId===info.deliveryId,'AI_DELIVERY_CONFLICT','交付编号与任务不匹配。');
      if(!info.confirmedAt){
        await readResult(caller,task.aiTaskId);
        store.index.acknowledge(task,iso());
      }
      return receipt(store,task);
    });
  };
}

// Only redundant supervisor files are disposable. No traversal of business paths.
export async function cleanup(store,now,dryRun,verifyResult,{allowed,reasons=new Map(),fingerprints}={}){
  // An absent task may reference another task whose evidence must survive.
  if(store.index.incomplete)return {dryRun,files:[],protectedIds:[...store.tasks.keys()]};
  const protectedIds=new Set(),files=[];
  function protect(id,reason){
    protectedIds.add(id);
    if(!reasons.has(id))reasons.set(id,reason);
  }
  for(const task of store.tasks.values()){
    if(task.error?.outcomeUnknown||task.attempts.some(a=>!a.stopConfirmed||a.executionOutcome==='unknown'))
      protect(task.aiTaskId,'执行中或待核对');
    else if(!terminal(task.status))protect(task.aiTaskId,'队列或执行中');
    else if(task.status==='succeeded'&&!store.index.confirmed(task.aiTaskId))protect(task.aiTaskId,'结果未收稿');
    else if(task.builder?.sessionId)protect(task.aiTaskId,'会话关联');
    if(task.snapshot.imageReference)protect(task.snapshot.imageReference.id,'被图片任务引用');
    for(const b of task.builder?.blocks??[])if(b.kind==='result')protect(b.source,'被其他任务引用');
  }
  for(const task of store.tasks.values()){
    if(protectedIds.has(task.aiTaskId))continue;
    // Cancellation can precede the final supervisor receipt by days.
    const settled=Date.parse(completionTime(task));
    const since=Math.max(settled,Date.parse(store.index.confirmed(task.aiTaskId)??task.timestamps.finishedAt));
    if(!(now-since>=7*86400000))continue;
    if(task.status==='succeeded'){
      try{await verifyResult(store,task)}
      catch{protect(task.aiTaskId,'结果校验未通过');continue}
    }
    let verified=false;
    for(const a of task.attempts){
      if(!/^[a-f0-9-]{36}$/.test(a.attemptId))continue;
      for(const suffix of ['.spec.json','.receipt.json']){
        const name=a.attemptId+suffix;
        if(allowed&&!allowed.has(name))continue;
        const path=join(store.runtime,name);
        const stat=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e});
        if(!stat?.isFile())continue;
        const evidence=await readJSON(path,null).catch(()=>null);
        if(evidence?.aiTaskId!==task.aiTaskId||evidence.attemptId!==a.attemptId)continue;
        if(!verified){
          const saved=await readJSON(join(store.home,'tasks',task.aiTaskId+'.json'),null).catch(()=>null);
          if(!saved||JSON.stringify(saved)!==JSON.stringify(taskRecord(task))){
            protect(task.aiTaskId,'任务原件缺失或已变化');
            break;
          }
          verified=true;
        }
        if(allowed||fingerprints){
          const digest=sha256(JSON.stringify(evidence));
          if(allowed&&allowed.get(name)!==digest)continue;
          fingerprints?.set(name,digest);
        }
        if(!dryRun)await rm(path);
        files.push(name);
      }
    }
  }
  return {dryRun,files,protectedIds:[...protectedIds]};
}
