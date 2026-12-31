import {resolve} from 'node:path';
import {homedir} from 'node:os';
import {realpathSync} from 'node:fs';
import {sha256} from './schema.js';

const refused=new Set(['AI_CLI_REFUSED','AI_AUTH_REQUIRED','AI_RATE_LIMITED','AI_PROVIDER_REJECTED','AI_PROVIDER_REFUSED']);
export function scheduler(index,env,now,history=[]){
  const last=new Map(),breakers=new Map(index.pauses().map(x=>[x.pool,x]));
  let sequence=0;
  // Connection aliases using the same managed authentication directory share a pool.
  function pool(c){
    if(c.kind==='agy')return 'agy:local';
    if(c.kind!=='codex')return 'api:'+c.id;
    let path=resolve(c.codexHome||resolve(env.HOME||homedir(),'.codex'));
    try{path=realpathSync(path)}catch{ /* An unconfigured home still shares the default pool. */ }
    return 'codex:'+sha256(process.platform==='win32'?path.toLowerCase():path);
  }
  const groupKey=t=>pool(t.snapshot.connection)+':'+t.appId;
  // Directory enumeration and wall-clock milliseconds cannot encode queue order.
  for(const t of history){
    sequence=Math.max(sequence,t.acceptedOrder??0,t.dispatchOrder??0);
    if(t.dispatchOrder){
      const key=groupKey(t);
      last.set(key,Math.max(last.get(key)??0,t.dispatchOrder));
    }
  }
  const byAcceptance=(a,b)=>(a.acceptedOrder??0)-(b.acceptedOrder??0)||
    a.timestamps.receivedAt.localeCompare(b.timestamps.receivedAt);
  function ordered(tasks){
    const groups=new Map();
    for(const task of tasks){
      if(!['queued','retry_wait'].includes(task.status)){
        continue;
      }
      if(task.status==='retry_wait'&&task.retryAt>now()&&!(Date.parse(task.request.deadlineAt)<=now()))continue;
      const key=groupKey(task);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(task);
    }
    const rows=[];
    for(const [key,group] of groups){
      group.sort(byAcceptance);
      group.forEach((task,i)=>rows.push({task,i,last:last.get(key)??0}));
    }
    return rows.sort((a,b)=>a.i-b.i||a.last-b.last||byAcceptance(a.task,b.task)).map(x=>x.task);
  }
  function capacity(tasks,connections){
    const slots=new Map(),enabled=new Map();
    for(const c of connections){
      if(!c.enabled)continue;
      const id=pool(c),state=breakers.get(id);
      enabled.set(c.id,id);
      const cap=state?.until_ms>now()?0:state?.until_ms?1:8;
      slots.set(id,Math.min(slots.get(id)??cap,c.concurrency??4));
    }
    for(const t of tasks){
      if(t.attempts.at(-1)?.stopConfirmed!==false)continue;
      const id=pool(t.snapshot.connection);
      slots.set(id,(slots.get(id)??0)-1);
    }
    return task=>{
      const c=task.snapshot.connection,id=pool(c);
      if(enabled.get(c.id)!==id||!(slots.get(id)>0))return false;
      slots.set(id,slots.get(id)-1);
      return true;
    };
  }
  function change(task){
    if(task.status==='cancelled')return;
    const id=pool(task.snapshot.connection),prev=breakers.get(id);
    if(!refused.has(task.error?.code)){
      // Old in-flight work can finish after the cooldown, but only a new trial
      // dispatched after that cooldown can establish that the pool has recovered.
      if(prev&&(!prev.until_ms||(task.status==='succeeded'&&
        Date.parse(task.attempts.at(-1)?.startedAt)>=prev.until_ms))){
        return {pool:id,refusals:0};
      }
      return;
    }
    const count=(prev?.refusals??0)+1,until=count>=3?now()+60000:0;
    return {pool:id,reason:task.error.code,until_ms:until,refusals:count};
  }
  function applied(change){
    if(!change)return;
    if(change.refusals)breakers.set(change.pool,change);
    else breakers.delete(change.pool);
  }
  return {pool,ordered,capacity,change,applied,
    nextOrder:()=>++sequence,
    dispatched:t=>last.set(groupKey(t),t.dispatchOrder),
    status:()=>[...breakers.values()].filter(x=>x.until_ms).map(x=>({...x,probeAllowed:now()>=x.until_ms}))};
}
