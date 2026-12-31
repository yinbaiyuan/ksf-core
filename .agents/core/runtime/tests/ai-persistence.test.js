import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdir,mkdtemp,cp,rm,rename,writeFile,readFile,access} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {createAITaskService} from '../src/ai-tasks/service.js';
import {createAIClient} from '../../applications/sdk/src/ai-tasks.ts';
import {fail} from '../src/ai-tasks/schema.js';

const a={appId:'writer'},b={appId:'editor'};
const conn={id:'main',kind:'codex',enabled:true,executablePath:process.execPath};
const profile={id:'p',executorId:'main',enabled:true,model:'fake',timeoutMs:10000,maxAttempts:1,retryDelayMs:0,maxInputBytes:4096,maxOutputBytes:4096};
const request=(key,id='p')=>({idempotencyKey:key,profileId:id,instruction:key,inputs:[],context:{deliveryTarget:'copy'},outputSpec:{format:'text'}});
async function until(check){
  for(let n=0;n<300;n++){const r=await check();if(r)return r;await wait(15)}
  assert.fail('condition timed out');
}
async function setup(t,execute=async()=>({text:'candidate'}),connections=[conn]){
  const temp=await mkdtemp(join(tmpdir(),'ksf-p3-')),root=join(temp,'root');
  await mkdir(root);
  const instances=[];
  let clock=Date.now();
  const open=(dir=root)=>{
    const service=createAITaskService(dir,{pollMs:20,now:()=>clock,executors:{codex:{execute}}});
    instances.push(service);return service;
  };
  t.after(async()=>{for(const ai of instances)await ai.close();await rm(temp,{recursive:true,force:true})});
  const ai=open();
  await ai.config('connections',{revision:0,items:connections});
  await ai.config('profiles',{revision:0,items:connections.map((c,i)=>({...profile,id:i?'other':'p',executorId:c.id}))});
  return {ai,open,temp,root,home:join(root,'.agents/user-data/ai'),advance:ms=>clock+=ms};
}
const client=(ai,app=a)=>createAIClient({services:{call:(_,method,args)=>ai[method](app,...args)}});
async function finish(c,job){
  return until(async()=>{const t=await c.get(job.aiTaskId);return ['failed','succeeded'].includes(t.status)&&t});
}

test('P3: copy migration validates result, fails closed and permits offline rollback',async t=>{
  const f=await setup(t),c=client(f.ai);
  const job=await finish(c,await c.generate(request('copy')));
  await f.ai.close();
  const copy=join(f.temp,'copy'),home=join(copy,'.agents/user-data/ai');
  await cp(f.root,copy,{recursive:true});
  for(const name of ['index.sqlite','index-v1.json'])await rm(join(home,name));
  const file=join(home,'results',job.aiTaskId+'.json'),original=await readFile(file);
  await writeFile(file,'{}');
  const bad=f.open(copy);
  await assert.rejects(bad.start(),{code:'AI_STORAGE_INVALID'});await bad.close();
  await assert.rejects(access(join(home,'index-v1.json')));
  await writeFile(file,original);
  const migrated=f.open(copy);
  assert.equal((await client(migrated).lookup('copy')).aiTaskId,job.aiTaskId);
  await migrated.close();
  assert.deepEqual(await readFile(file),original);
  await rm(join(home,'index.sqlite'));
  const broken=f.open(copy);
  await assert.rejects(broken.start(),{code:'AI_STORAGE_INVALID'});await broken.close();
  assert.equal((await client(f.open()).lookup('copy')).output.value,'candidate');
});

test('P3: missing last turn blocks continuation and reuse of the accepted key',async t=>{
  const f=await setup(t),c=client(f.ai),{sessionId}=await c.sessions.create();
  let last;
  for(const idempotencyKey of ['one','two']){
    const preview=await c.sessions.previewTurn(sessionId,{instruction:'go',blocks:[]},{profileId:'p',idempotencyKey,outputSpec:{format:'text'}});
    last=await finish(c,await c.submitContext(preview));
  }
  await f.ai.close();
  await rename(join(f.home,'tasks',last.aiTaskId+'.json'),join(f.temp,'held'));
  const restored=client(f.open());
  assert.equal((await restored.sessions.get(sessionId)).historyComplete,false);
  await assert.rejects(restored.lookup('two'),{code:'AI_STORAGE_INVALID'});
  await assert.rejects(restored.generate(request('two')),{code:'AI_STORAGE_INVALID'});
  await assert.rejects(restored.sessions.previewTurn(sessionId,{instruction:'go',blocks:[]},{profileId:'p',idempotencyKey:'more',outputSpec:{format:'text'}}),{code:'AI_SESSION_HISTORY_INVALID'});
});

test('P3: delivery survives lost ack and receiver disk full, automatic redelivery never regenerates',async t=>{
  let calls=0;
  const f=await setup(t,async()=>{calls++;return {text:'draft'}}),c=client(f.ai);
  const job=await finish(c,await c.generate(request('once'))),id=job.aiTaskId;
  const mailbox=c.deliveries,other=client(f.ai,b).deliveries;
  assert.deepEqual(await other.pending(),[]);
  await assert.rejects(other.claim(id),{code:'AI_TASK_NOT_FOUND'});
  await assert.rejects(other.acknowledge(job.delivery),{code:'AI_TASK_NOT_FOUND'});
  await assert.rejects(mailbox.acknowledge({...job.delivery,deliveryId:'wrong'}),{code:'AI_DELIVERY_CONFLICT'});
  await assert.rejects(mailbox.receive(id,async()=>{throw Object.assign(Error('disk full'),{code:'ENOSPC'})}),{code:'ENOSPC'});
  const save=async item=>writeFile(join(f.temp,item.deliveryId),item.result.value,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e});
  await save(await mailbox.claim(id));await f.ai.close();
  const restored=f.open(),inbox=client(restored).deliveries;
  assert.equal((await inbox.pending({target:'copy'})).length,1);
  assert.equal((await inbox.pending({target:'other'})).length,0);
  const errors=[];
  const stop=inbox.startReceiver({target:'copy',onError:e=>errors.push(e)},save);
  await until(async()=>!(await inbox.pending()).length);await stop();
  assert.deepEqual(errors,[]);assert.equal(calls,1);
  const ack=await inbox.acknowledge(job.delivery);await restored.close();
  const after=client(f.open());
  assert.deepEqual((await after.get(id)).delivery,ack);
  assert.deepEqual(await after.deliveries.acknowledge(job.delivery),ack);
  assert.equal(await readFile(join(f.temp,ack.deliveryId),'utf8'),'draft');
  assert.equal((await after.get(id)).execution.attempts.length,1);
});

test('P3: shared aliases, fair rotation, live reduction and default capacity',async t=>{
  const running=[],order=[];
  const f=await setup(t,async({task,signal})=>{
    order.push(task.appId);
    await new Promise(resolve=>{running.push(resolve);signal.addEventListener('abort',resolve)});return {text:'ok'};
  },[conn,{...conn,id:'alias'}]);
  const {ai}=f;
  const config=await ai.config('connections');assert.equal(config.items[0].concurrency,4);
  await assert.rejects(ai.config('connections',{revision:1,items:[{...conn,concurrency:9}]}));
  await ai.config('connections',{revision:1,items:config.items.map(c=>({...c,concurrency:1}))});
  for(let i=0;i<6;i++)await client(ai).generate(request('a'+i));
  for(let i=0;i<2;i++)await client(ai,b).generate(request('b'+i,'other'));
  await ai.config('connections',{revision:2,items:config.items});await until(()=>order.length>=4);await ai.tick();
  assert.deepEqual(order,['writer','editor','writer','editor']);
  await ai.config('connections',{revision:3,items:config.items.map(c=>({...c,concurrency:1}))});
  running.splice(0,3).forEach(resolve=>resolve());
  await until(()=>ai.runtimeStatus().active===1);await ai.tick();
  assert.equal(order.length,4);
  for(let i=5;i<=8;i++){running.shift()();await until(()=>order.length===i)}
  running.shift()();await until(()=>ai.runtimeStatus().active===0);
  assert.equal((await ai.inspect()).tasks.filter(x=>x.status==='succeeded').length,8);
});

test('P3: repeated refusal pauses across restart and successful probe resumes',async t=>{
  let count=0;
  const f=await setup(t,async()=>{if(++count<=3)throw fail('AI_CLI_REFUSED','refused');return {text:'ok'}},[{...conn,concurrency:1}]);
  const c=client(f.ai);
  for(let n=0;n<3;n++)assert.equal((await finish(c,await c.generate(request('no'+n)))).status,'failed');
  const queued=await c.generate(request('later'));await f.ai.tick();assert.equal(count,3);
  assert.equal((await f.ai.inspect()).pauses[0].reason,'AI_CLI_REFUSED');await f.ai.close();
  const ai=f.open();await ai.start();await ai.tick();assert.equal(count,3);
  f.advance(61000);await ai.tick();assert.equal((await finish(client(ai),queued)).status,'succeeded');
  assert.equal(count,4);assert.deepEqual((await ai.inspect()).pauses,[]);
});

test('P3: cleanup protects unresolved, undelivered and referenced records',async t=>{
  const f=await setup(t),c=client(f.ai),jobs=[];
  for(const key of ['keep','pending','clear']){
    const job=await finish(c,await c.generate(request(key)));jobs.push(job);
    const attemptId=job.execution.attempts[0].attemptId;
    await writeFile(join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json'),
      JSON.stringify({schemaVersion:1,aiTaskId:job.aiTaskId,attemptId,result:{text:'candidate'}}));
    if(key!=='pending')await c.deliveries.acknowledge(job.delivery);
  }
  const p=await c.previewContext({instruction:'quote',blocks:[{kind:'result',aiTaskId:jobs[0].aiTaskId}]},{profileId:'p',idempotencyKey:'quote',outputSpec:{format:'text'}});
  await finish(c,await c.submitContext(p));f.advance(8*86400000);
  const plan=await f.ai.cleanTemporary();
  assert.deepEqual(plan.files,[jobs[2].execution.attempts[0].attemptId+'.receipt.json']);
  assert.deepEqual((await f.ai.cleanTemporary({dryRun:false})).files,plan.files);
  assert.deepEqual((await f.ai.cleanTemporary()).files,[]);
  assert.equal((await c.readResult(jobs[2].aiTaskId)).value,'candidate');
});

test('P3: crash after result publication before final task commit recovers without an executor call',async t=>{
  let calls=0;
  const running=Promise.withResolvers(),release=Promise.withResolvers();
  const f=await setup(t,async()=>{calls++;running.resolve();await release.promise;return {text:'saved'}});
  const c=client(f.ai),job=await c.generate(request('publish'));
  await running.promise;
  const file=join(f.home,'tasks',job.aiTaskId+'.json'),db=join(f.home,'index.sqlite');
  const before=await readFile(file),index=await readFile(db);
  release.resolve();
  await finish(c,job);await f.ai.close();
  // Reconstruct a writer killed after the result rename.
  await writeFile(file,before);await writeFile(db,index);
  const restored=client(f.open()),item=await restored.deliveries.claim(job.aiTaskId);
  assert.equal(item.result.value,'saved');assert.equal(calls,1);
  assert.equal((await restored.get(job.aiTaskId)).execution.attempts.length,1);
});

test('P3: queued task resumes once after restart, unconfirmed attempt never replays or gets cleaned',async t=>{
  let calls=0;
  const f=await setup(t,async()=>{
    if(++calls===1)throw fail('AI_EXECUTION_UNKNOWN','lost',{outcomeUnknown:true});
    return {text:'queued'};
  },[{...conn,concurrency:1}]);
  const c=client(f.ai),unknown=await c.generate(request('unknown'));
  await until(async()=>(await c.get(unknown.aiTaskId)).status==='reconciling');
  const queued=await c.generate(request('queued'));await f.ai.close();
  const ai=f.open(),restored=client(ai);
  assert.equal((await restored.lookup('queued')).status,'queued');
  await ai.tick();assert.equal(calls,1);
  await ai.config('connections',{revision:1,items:[{...conn,concurrency:2}]});
  const done=await finish(restored,queued);assert.equal(done.execution.attempts.length,1);
  assert.equal((await restored.get(unknown.aiTaskId)).status,'reconciling');
  f.advance(9*86400000);
  assert.ok((await ai.cleanTemporary()).protectedIds.includes(unknown.aiTaskId));
  assert.equal(calls,2);
});

test('P3 review: index failure after file commit cannot dispatch until reconciled',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  let calls=0;
  const f=await setup(t,async()=>{calls++;return {text:'done'}});
  const db=new DatabaseSync(join(f.home,'index.sqlite'));
  try{
    db.exec("CREATE TRIGGER no_space BEFORE INSERT ON tasks WHEN NEW.revision=1 BEGIN SELECT RAISE(ABORT,'disk full'); END");
    await assert.rejects(client(f.ai).generate(request('file-only')));
    await f.ai.tick();
    assert.equal(calls,0);
    assert.equal(f.ai.runtimeStatus().error?.code,'AI_INDEX_WRITE_FAILED');
  }finally{db.exec('DROP TRIGGER no_space');db.close()}
  await f.ai.close();
  const c=client(f.open());
  const accepted=await c.lookup('file-only');
  assert.ok(accepted);await finish(c,accepted);
  assert.equal((await c.generate(request('file-only'))).aiTaskId,accepted.aiTaskId);
  assert.equal(calls,1);
});

test('P3 review: retryable failure without exit confirmation cannot consume another attempt',async t=>{
  let calls=0;
  const f=await setup(t,async()=>{
    calls++;throw fail('AI_RATE_LIMITED','retry',{retryable:true,stopConfirmed:false});
  });
  await f.ai.config('profiles',{revision:1,items:[{...profile,maxAttempts:2}]});
  const c=client(f.ai),job=await c.generate(request('retry'));
  await until(async()=>(await c.get(job.aiTaskId)).execution.attempts[0]?.finishedAt);
  await f.ai.tick();
  const state=await c.get(job.aiTaskId);
  assert.equal(state.status,'reconciling');assert.equal(calls,1);
  await f.ai.close();
  const restored=f.open();await restored.start();await restored.tick();
  assert.equal((await client(restored).get(job.aiTaskId)).execution.attempts.length,1);
});

test('P3 review: stale receipt cannot confirm exit or release another task',async t=>{
  const {createCodexExecutor}=await import('../src/ai-tasks/executors/codex.js');
  const f=await setup(t);
  const id='test-attempt',runtime=join(f.root,'.agents/runtime-data/ai');
  const path=join(runtime,id+'.receipt.json');
  const task={aiTaskId:'original'};
  const check=()=>createCodexExecutor().recover({task,attemptId:id,store:{runtime}});
  await writeFile(path,'{');assert.equal(await check(),null);
  for(const data of [{aiTaskId:'other',result:{text:'bad'}},{aiTaskId:'original'},
    {aiTaskId:'original',error:{code:'AI_CLI_FAILED',message:'lost',stopConfirmed:'false'}}]){
    await writeFile(path,JSON.stringify({schemaVersion:1,attemptId:id,...data}));
    assert.equal(await check(),null);
  }
  await writeFile(path,JSON.stringify({schemaVersion:1,attemptId:id,aiTaskId:'original',result:{text:'ok'}}));
  assert.equal((await check()).read().text,'ok');
});

test('P3 review: a changed execution file list is rejected before claim and confirmation',async t=>{
  const f=await setup(t),c=client(f.ai);
  const job=await finish(c,await c.generate(request('verify')));
  const path=join(f.home,'results',job.aiTaskId+'.json');
  const original=JSON.parse(await readFile(path,'utf8'));
  await writeFile(path,JSON.stringify({...original,executionFiles:[{name:'different'}]}));
  await assert.rejects(c.deliveries.claim(job.aiTaskId),{code:'AI_STORAGE_INVALID'});
  await assert.rejects(c.deliveries.acknowledge(job.delivery),{code:'AI_STORAGE_INVALID'});
  assert.equal((await c.deliveries.pending()).length,1);
});

test('P3 review: clearing redundant evidence requires an intact result and matching owner',async t=>{
  const f=await setup(t),c=client(f.ai);
  const job=await finish(c,await c.generate(request('protect')));
  await c.deliveries.acknowledge(job.delivery);
  const attemptId=job.execution.attempts[0].attemptId;
  const receipt=join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json');
  await writeFile(receipt,JSON.stringify({attemptId,aiTaskId:'different'}));
  f.advance(8*86400000);
  assert.deepEqual((await f.ai.cleanTemporary({dryRun:false})).files,[]);
  await writeFile(receipt,JSON.stringify({schemaVersion:1,attemptId,aiTaskId:job.aiTaskId,result:{text:'candidate'}}));
  await rm(join(f.home,'results',job.aiTaskId+'.json'));
  const plan=await f.ai.cleanTemporary({dryRun:false});
  assert.ok(plan.protectedIds.includes(job.aiTaskId));
  await access(receipt);
});

test('P3 review: same revision with a different attempt cannot silently replace the indexed attempt',async t=>{
  const f=await setup(t,async()=>{throw fail('AI_EXECUTION_FAILED','failed')});
  const c=client(f.ai),job=await finish(c,await c.generate(request('attempt')));
  await f.ai.close();
  const path=join(f.home,'tasks',job.aiTaskId+'.json'),data=JSON.parse(await readFile(path,'utf8'));
  data.attempts[0].attemptId='different';
  await writeFile(path,JSON.stringify(data));
  await assert.rejects(f.open().start(),{code:'AI_STORAGE_INVALID'});
});

test('P3 review: crash between refusal and pause update cannot reset the cooldown',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  let calls=0;
  const f=await setup(t,async()=>{calls++;throw fail('AI_CLI_REFUSED','slow down')});
  const c=client(f.ai);
  for(let n=0;n<2;n++)await finish(c,await c.generate(request('refuse'+n)));
  const db=new DatabaseSync(join(f.home,'index.sqlite'));
  try{
    db.exec("CREATE TRIGGER fail_pause BEFORE INSERT ON pauses BEGIN SELECT RAISE(ABORT,'interrupt'); END");
    await c.generate(request('third'));
    await until(()=>f.ai.runtimeStatus().error);
  }finally{db.exec('DROP TRIGGER fail_pause');db.close()}
  await f.ai.close();
  const ai=f.open();
  const later=await client(ai).generate(request('after-crash'));
  await ai.tick();
  assert.equal(calls,3);
  assert.equal((await client(ai).get(later.aiTaskId)).status,'queued');
  assert.equal((await ai.inspect()).pauses[0].refusals,3);
});

test('P3 review: background receiver keeps the registered target when caller options change',async t=>{
  const f=await setup(t),c=client(f.ai);
  const item=await finish(c,await c.generate({...request('other'),context:{deliveryTarget:'different'}}));
  const options={target:'copy',intervalMs:250,onError:assert.fail};
  const saved=[];
  const stop=c.deliveries.startReceiver(options,async x=>{saved.push(x.aiTaskId)});
  options.target='different';
  await wait(360);await stop();
  assert.deepEqual(saved,[]);
  assert.equal((await c.get(item.aiTaskId)).delivery.status,'pending');
});

test('P3: queued model cannot change across restart under the same task identity',async t=>{
  const f=await setup(t,async()=>{throw fail('AI_EXECUTION_UNKNOWN','lost',{outcomeUnknown:true})},[{...conn,concurrency:1}]);
  const c=client(f.ai),busy=await c.generate(request('busy'));
  await until(async()=>(await c.get(busy.aiTaskId)).status==='reconciling');
  const job=await c.generate(request('model'));
  await f.ai.close();
  const path=join(f.home,'tasks',job.aiTaskId+'.json'),task=JSON.parse(await readFile(path));
  assert.equal(task.status,'queued');
  task.snapshot.profile.model='changed';
  await writeFile(path,JSON.stringify(task));
  await assert.rejects(f.open().start(),{code:'AI_STORAGE_INVALID'});
});

for(const fault of ['missing file','changed exit flag','missing exit flag']){
  test('P3: cancellation cannot free unresolved capacity after '+fault,async t=>{
    const f=await setup(t,async()=>{throw fail('AI_EXECUTION_UNKNOWN','lost',{outcomeUnknown:true})},[{...conn,concurrency:1}]);
    const c=client(f.ai),job=await c.generate(request('lost'));
    await until(async()=>(await c.get(job.aiTaskId)).status==='reconciling');
    await c.cancel(job.aiTaskId);
    await f.ai.close();
    const path=join(f.home,'tasks',job.aiTaskId+'.json'),task=JSON.parse(await readFile(path));
    assert.equal(task.attempts[0].stopConfirmed,false);
    if(fault==='missing file')await rm(path);
    else{
      if(fault==='changed exit flag')task.attempts[0].stopConfirmed=true;
      else delete task.attempts[0].stopConfirmed;
      await writeFile(path,JSON.stringify(task));
    }
    await assert.rejects(f.open().start(),{code:'AI_STORAGE_INVALID'});
  });
}

test('P3: cold cleanup preview preserves eligible files until explicit execution',async t=>{
  const f=await setup(t),c=client(f.ai),job=await finish(c,await c.generate(request('preview')));
  await c.deliveries.acknowledge(job.delivery);
  const attemptId=job.execution.attempts[0].attemptId,name=attemptId+'.receipt.json';
  const path=join(f.root,'.agents/runtime-data/ai',name);
  await writeFile(path,JSON.stringify({aiTaskId:job.aiTaskId,attemptId}));
  await f.ai.close();f.advance(8*86400000);
  const ai=f.open();
  assert.deepEqual((await ai.cleanTemporary()).files,[name]);
  await access(path);
  assert.deepEqual((await ai.cleanTemporary({dryRun:false})).files,[name]);
  await assert.rejects(access(path),{code:'ENOENT'});
});

test('P3: v1 upgrade rolls back on conflict and preserves the original acknowledgement',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  const f=await setup(t),c=client(f.ai),job=await finish(c,await c.generate(request('upgrade')));
  const ack=await c.deliveries.acknowledge(job.delivery);
  await f.ai.close();
  const file=join(f.home,'tasks',job.aiTaskId+'.json'),data=JSON.parse(await readFile(file));
  delete data.snapshotDigest;
  await writeFile(file,JSON.stringify(data));
  const path=join(f.home,'index.sqlite'),db=new DatabaseSync(path);
  db.exec("ALTER TABLE tasks DROP COLUMN execution_digest; ALTER TABLE tasks DROP COLUMN exit_pending; PRAGMA user_version=1; UPDATE tasks SET app='other'");
  db.close();
  const bad=f.open();
  await assert.rejects(bad.start(),{code:'AI_STORAGE_INVALID'});await bad.close();
  const check=new DatabaseSync(path);
  assert.equal(check.prepare('PRAGMA user_version').get().user_version,1);
  check.prepare('UPDATE tasks SET app=?').run(a.appId);check.close();
  for(let n=0;n<2;n++){
    const ai=f.open(),restored=client(ai);
    assert.deepEqual((await restored.lookup('upgrade')).delivery,ack);
    assert.deepEqual(await restored.deliveries.pending(),[]);
    await ai.close();
  }
  data.snapshot.profile.model='unexpected';
  await writeFile(file,JSON.stringify(data));
  await assert.rejects(f.open().start(),{code:'AI_STORAGE_INVALID'});
});

test('P3: missing referencing task suspends cleanup until restored',async t=>{
  const f=await setup(t),c=client(f.ai),job=await finish(c,await c.generate(request('source')));
  await c.deliveries.acknowledge(job.delivery);
  const attemptId=job.execution.attempts[0].attemptId;
  const path=join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json');
  await writeFile(path,JSON.stringify({aiTaskId:job.aiTaskId,attemptId}));
  const preview=await c.previewContext({instruction:'cite',blocks:[{kind:'result',aiTaskId:job.aiTaskId}]},{profileId:'p',idempotencyKey:'cite',outputSpec:{format:'text'}});
  const later=await finish(c,await c.submitContext(preview));
  await f.ai.close();f.advance(8*86400000);
  const source=join(f.home,'tasks',later.aiTaskId+'.json'),held=join(f.temp,'held');
  await rename(source,held);
  const ai=f.open();await ai.start();await access(path);
  assert.equal((await ai.activity({})).incomplete,true);
  assert.equal((await ai.storage()).incomplete,true);
  await ai.close();
  await rename(held,source);
  const restored=f.open();await restored.start();await access(path);
  assert.ok((await restored.cleanTemporary()).protectedIds.includes(job.aiTaskId));
});

test('P3: executor metadata cannot overwrite attempt identity and exit evidence',async t=>{
  const f=await setup(t,async({record})=>{
    await record({attemptId:'foreign',stopConfirmed:true,workerPid:301});
    throw fail('AI_EXECUTION_UNKNOWN','lost',{outcomeUnknown:true,stopConfirmed:false,
      execution:{executionOutcome:'completed',stopConfirmed:true,attemptId:'foreign'}});
  });
  const c=client(f.ai),job=await c.generate(request('metadata'));
  const state=await until(async()=>{const s=await c.get(job.aiTaskId);return s.execution.attempts[0]?.workerPid&&s});
  assert.notEqual(state.execution.attempts[0].attemptId,'foreign');
  await until(async()=>(await c.get(job.aiTaskId)).status==='reconciling');
  await f.ai.close();
  const attempt=(await client(f.open()).get(job.aiTaskId)).execution.attempts[0];
  assert.equal(attempt.workerPid,301);
  assert.equal(attempt.stopConfirmed,false);
  assert.equal(attempt.executionOutcome,'unknown');
});

test('P3: concurrent refusals retain order after index failure and restart',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  const gates=[];
  let calls=0;
  const f=await setup(t,async()=>{
    calls++;
    const gate=Promise.withResolvers();gates.push(gate);
    await gate.promise;throw fail('AI_CLI_REFUSED','limit');
  });
  const c=client(f.ai);
  for(let i=0;i<3;i++)await c.generate(request('parallel-'+i));
  await until(()=>gates.length===3);
  const db=new DatabaseSync(join(f.home,'index.sqlite'));
  try{
    db.exec("CREATE TRIGGER interrupted BEFORE INSERT ON pauses BEGIN SELECT RAISE(ABORT,'interrupt'); END");
    gates[0].resolve();
    await until(()=>f.ai.runtimeStatus().error);
    db.exec('DROP TRIGGER interrupted');
  }finally{db.close();for(const gate of gates)gate.resolve()}
  await f.ai.close();
  const ai=f.open();
  assert.equal((await ai.inspect()).pauses[0]?.refusals,3);
  const later=await client(ai).generate(request('wait'));
  await ai.tick();
  assert.equal(calls,3);
  assert.equal((await client(ai).get(later.aiTaskId)).status,'queued');
});

test('P3: published result recovered after crash ends the refusal streak',async t=>{
  let calls=0;
  const running=Promise.withResolvers(),release=Promise.withResolvers();
  const f=await setup(t,async()=>{
    if(++calls!==3)throw fail('AI_CLI_REFUSED','limit');
    running.resolve();await release.promise;return {text:'ok'};
  });
  const c=client(f.ai);
  for(const key of ['first','second'])await finish(c,await c.generate(request(key)));
  const job=await c.generate(request('third'));
  await running.promise;
  const file=join(f.home,'tasks',job.aiTaskId+'.json'),db=join(f.home,'index.sqlite');
  const before=await readFile(file),index=await readFile(db);
  release.resolve();await finish(c,job);await f.ai.close();
  await writeFile(file,before);await writeFile(db,index);
  const ai=f.open(),restored=client(ai);
  assert.equal((await restored.lookup('third')).status,'succeeded');
  await finish(restored,await restored.generate(request('fourth')));
  assert.deepEqual((await ai.inspect()).pauses,[]);
  assert.equal(calls,4);
});

test('P3: invalid identity marker never permits rebuilding a lost acknowledgement database',async t=>{
  const f=await setup(t),c=client(f.ai);
  const job=await finish(c,await c.generate(request('acknowledged')));
  await c.deliveries.acknowledge(job.delivery);await f.ai.close();
  const db=join(f.home,'index.sqlite');
  await rename(db,join(f.temp,'held-db'));
  await writeFile(join(f.home,'index-v1.json'),'null');
  await assert.rejects(f.open().start(),{code:'AI_STORAGE_INVALID'});
  await assert.rejects(access(db),{code:'ENOENT'});
});

test('P3: unavailable results directory retains supervisor evidence for exact recovery',async t=>{
  const {createCodexExecutor}=await import('../src/ai-tasks/executors/codex.js');
  let calls=0;
  const f=await setup(t,async({task,attemptId,store})=>{
    calls++;
    const result={text:'original'};
    await writeFile(join(store.runtime,attemptId+'.receipt.json'),
      JSON.stringify({schemaVersion:1,aiTaskId:task.aiTaskId,attemptId,result}));
    await rename(join(store.home,'results'),join(f.temp,'held'));
    await writeFile(join(store.home,'results'),'unavailable');
    return result;
  });
  const job=await client(f.ai).generate(request('publication'));
  await until(()=>f.ai.runtimeStatus().active===0&&f.ai.runtimeStatus().queued===0);
  const error=f.ai.runtimeStatus().error;
  await f.ai.close();
  await rm(join(f.home,'results'));
  await rename(join(f.temp,'held'),join(f.home,'results'));
  assert.ok(['ENOTDIR','ENOENT','EACCES','EPERM'].includes(error?.code));
  const ai=createAITaskService(f.root,{pollMs:20,executors:{codex:{
    recover:createCodexExecutor().recover,execute:async()=>{calls++;throw Error('unexpected replay')}
  }}});
  try{
    const c=client(ai),done=await finish(c,job);
    assert.equal(done.status,'succeeded');
    assert.equal((await c.deliveries.claim(job.aiTaskId)).result.value,'original');
    assert.equal(done.execution.attempts.length,1);
    assert.equal(calls,1);
  }finally{await ai.close()}
});

test('P3: restart preserves equal-time FIFO and the last application served',async t=>{
  const order=[];
  const f=await setup(t,async({task})=>{
    const key=task.request.idempotencyKey;
    if(key.startsWith('prior'))throw fail('AI_RATE_LIMITED','hold queue');
    order.push(key);return {text:'ok'};
  },[{...conn,concurrency:1}]);
  const c=client(f.ai);
  for(let i=0;i<3;i++)await finish(c,await c.generate(request('prior'+i)));
  await f.ai.close();
  const holding=f.open(),keys=[];
  for(let i=0;i<6;i++){
    for(const app of [a,b])await client(holding,app).generate(request(app.appId+i));
    keys.push(b.appId+i,a.appId+i);
  }
  await holding.close();
  assert.deepEqual(order,[]);
  f.advance(120000);
  const restored=f.open();await restored.start();
  await until(()=>order.length===12);
  assert.deepEqual(order,keys);
});

test('P3: a malformed local owner without a nonce is never reaped',async t=>{
  const {hostname}=await import('node:os');
  const f=await setup(t);await f.ai.close();
  const file=join(f.root,'.agents/runtime-data/ai/writer.lock');
  const invalid=JSON.stringify({hostname:hostname(),schemaVersion:1,pid:2147483647});
  await writeFile(file,invalid);
  await assert.rejects(f.open().start(),{code:'AI_SERVICE_BUSY'});
  assert.equal(await readFile(file,'utf8'),invalid);
});

test('P3: concurrent processes recovering a stale writer leave exactly one owner', {timeout:15000}, async t=>{
  const {spawn,spawnSync}=await import('node:child_process');
  const {once}=await import('node:events');
  const {hostname}=await import('node:os');
  const f=await setup(t);await f.ai.close();
  const file=join(f.root,'.agents/runtime-data/ai/writer.lock');
  const pid=spawnSync(process.execPath,['-e','']).pid;
  await writeFile(file,JSON.stringify({hostname:hostname(),schemaVersion:1,pid,nonce:crypto.randomUUID()}));
  const moduleURL=new URL('../src/ai-tasks/store.js',import.meta.url).href;
  const script=`
    import {createAIStore} from ${JSON.stringify(moduleURL)};
    try{
      const store=await createAIStore(process.argv[1]);
      process.on('disconnect',()=>store.close());
      process.send('owner');
    }catch(e){process.send(e.code);process.disconnect()}
  `;
  const children=Array.from({length:4},()=>spawn(process.execPath,['--input-type=module','-e',script,f.root],
    {stdio:['ignore','ignore','inherit','ipc']}));
  const exits=children.map(child=>once(child,'exit'));
  try{
    const replies=await Promise.all(children.map(child=>once(child,'message').then(([value])=>value)));
    assert.deepEqual([...replies].sort(),['AI_SERVICE_BUSY','AI_SERVICE_BUSY','AI_SERVICE_BUSY','owner']);
    const lock=JSON.parse(await readFile(file));
    assert.equal(children[replies.indexOf('owner')].pid,lock.pid);
    await assert.rejects(f.open().start(),{code:'AI_SERVICE_BUSY'});
  }finally{
    for(const child of children)if(child.connected)child.disconnect();
    await Promise.all(exits);
  }
  await f.open().start();
});

test('P3: receiver advances past a failed page and retries only the pending delivery after restart',async t=>{
  let calls=0;
  const f=await setup(t,async()=>({text:String(++calls)})),c=client(f.ai);
  for(let i=0;i<51;i++)await c.generate(request('page-'+i));
  await until(()=>f.ai.runtimeStatus().active===0&&f.ai.runtimeStatus().queued===0);
  const first=await c.deliveries.pending({target:'copy'});
  assert.equal(first.length,50);
  const failed=first[0],saved=new Set(),errors=[];
  const stop=c.deliveries.startReceiver({target:'copy',intervalMs:250,onError:(_,id)=>errors.push(id)},async item=>{
    if(item.aiTaskId===failed.aiTaskId)throw Error('temporarily unavailable');
    saved.add(item.deliveryId);
  });
  try{await until(()=>saved.size===50)}finally{await stop()}
  assert.ok(errors.length>0&&errors.every(id=>id===failed.aiTaskId));
  await f.ai.close();
  const restored=client(f.open());
  assert.deepEqual(await restored.deliveries.pending(),[failed]);
  const ack=await restored.deliveries.receive(failed.aiTaskId,async item=>{saved.add(item.deliveryId)});
  assert.equal(ack.status,'delivered');
  assert.deepEqual(await restored.deliveries.pending(),[]);
  assert.equal(saved.size,51);assert.equal(calls,51);
});

test('P5: three tasks, four attempts, two apps, private payloads and partial token coverage',async t=>{
  let tries=0;
  const f=await setup(t,async({task,signal})=>{
    f.advance(30);
    if(task.appId===b.appId)throw fail('AI_AUTH_REQUIRED','private-error');
    if(task.request.idempotencyKey==='stop'){
      if(!signal.aborted)await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
      return {text:'private-late'};
    }
    if(!tries++)throw fail('AI_TRANSIENT','private-body',{retryable:true});
    return {text:'private-output',usage:{inputTokens:12,outputTokens:5}};
  },[conn,{...conn,id:'alias',concurrency:7}]);
  await f.ai.config('profiles',{revision:1,items:[{...profile,maxAttempts:2}]});
  const c=client(f.ai),d=client(f.ai,b);
  const input=key=>({...request(key),instruction:'private-instruction',context:{name:'private-title'}});
  const first=await finish(c,await c.generate(input('retry')));
  assert.equal(first.status,'succeeded');
  await finish(d,await d.generate(input('auth')));
  const stop=await c.generate(input('stop'));
  await until(async()=> (await c.get(stop.aiTaskId)).status==='running');
  const live=await f.ai.activity({});
  assert.equal(live.pools.length,1);
  assert.equal(live.pools[0].limit,4);
  assert.equal(live.pools[0].running,1);
  const reply=await f.ai.monitorCancel(stop.aiTaskId,live.current[0].version);
  assert.equal(reply.status,'cancelled');
  await until(async()=> (await c.get(stop.aiTaskId)).stopState==='confirmed');
  const r=await f.ai.activity({hours:1});
  assert.deepEqual([r.total.tasks,r.total.attempts,r.total.succeeded,r.total.failed,r.total.cancelled],[3,4,1,1,1]);
  assert.deepEqual([r.total.inputTokens,r.total.outputTokens,r.total.covered,r.total.peak],[12,5,1,1]);
  assert.equal(r.apps.length,2);
  assert.equal(r.trend.reduce((n,x)=>n+x.tasks,0),3);
  assert.equal(r.history.find(x=>x.appId===b.appId).issue,'登录失效');
  assert.doesNotMatch(JSON.stringify([r,reply,await f.ai.monitorSnapshot()]),/private-|executablePath|credentialRef/);
  const one=await f.ai.activity({appId:b.appId});
  assert.equal(one.total.inputTokens,null);
  assert.equal(one.total.tasks,1);
  assert.equal(one.history.length,1);
  f.advance(3600001);
  assert.equal((await f.ai.activity({hours:1})).total.tasks,0);
  assert.equal((await f.ai.activity({hours:24})).total.tasks,3);
});

test('P5: pausing dispatch keeps running work and accepts queued tasks; resume is versioned',async t=>{
  const calls=[];
  let finishFirst;
  const f=await setup(t,async({task})=>{
    calls.push(task.request.idempotencyKey);
    if(calls.length===1)await new Promise(resolve=>{finishFirst=resolve});
    return {text:'OK'};
  });
  const c=client(f.ai);
  const first=await c.generate(request('first'));
  await until(()=>finishFirst);
  const {dispatchVersion}=await f.ai.activity({});
  await f.ai.controlDispatch(true,dispatchVersion);
  finishFirst();
  const second=await c.generate(request('second'));
  await finish(c,first);await f.ai.tick();
  assert.deepEqual(calls,['first']);
  const paused=await f.ai.activity({});
  assert.equal(paused.pools[0].queued,1);
  await assert.rejects(f.ai.controlDispatch(false,dispatchVersion),{code:'MONITOR_STALE'});
  await f.ai.controlDispatch(false,paused.dispatchVersion);
  await finish(c,second);await f.ai.tick();
  assert.deepEqual(calls,['first','second']);
});

test('P5: cleanup estimate is bound to eligible files and does not include unconfirmed deliveries',async t=>{
  const f=await setup(t),c=client(f.ai);
  const jobs=[];
  for(const key of ['safe','protected']){
    const job=await finish(c,await c.generate(request(key)));
    jobs.push(job);
    const attemptId=job.execution.attempts[0].attemptId;
    await writeFile(join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json'),JSON.stringify({attemptId,aiTaskId:job.aiTaskId}));
  }
  await c.deliveries.acknowledge(jobs[0].delivery);
  f.advance(8*86400000);
  const plan=await f.ai.storage();
  assert.equal(plan.count,1);assert.ok(plan.cleanable>0);assert.equal(plan.protectedCount,1);assert.equal(plan.protectedBy['结果未收稿'],1);
  assert.equal(plan.apps.find(r=>r.appId===a.appId).cleanable,plan.cleanable);
  await assert.rejects(f.ai.storage('stale'),{code:'AI_CLEANUP_STALE'});
  assert.deepEqual(await f.ai.storage(plan.version),{removed:1,bytes:plan.cleanable});
  assert.equal((await f.ai.storage()).cleanable,0);
  assert.equal((await c.deliveries.pending()).length,1);
});

test('P5: statistics include history beyond 100 and do not count touching attempts twice',async()=>{
  const {activityReport}=await import('../src/ai-tasks/activity.js');
  const now=Date.now();
  const rows=Array.from({length:115},(_,n)=>{
    const at=new Date(now-1000+n).toISOString(),end=new Date(now-999+n).toISOString();
    return {aiTaskId:String(n),appId:n%2?'a':'b',revision:1,status:'succeeded',snapshot:{connection:conn,profile},
      timestamps:{receivedAt:at,updatedAt:end},attempts:[{startedAt:at,finishedAt:end,stopConfirmed:true,usage:{inputTokens:0}}]};
  });
  const result=activityReport(rows,[],null,now,{});
  assert.equal(result.history.length,100);
  assert.equal(result.total.tasks,115);
  assert.equal(result.total.peak,1);
  assert.equal(result.total.covered,0);
  assert.equal(result.total.inputTokens,0);
  assert.equal(result.total.outputTokens,null);
  assert.equal(result.total.runMs,1);
  assert.throws(()=>activityReport(rows,[],null,now,{hours:-1}),{code:'MONITOR_ARGUMENT'});
});

test('P5: local diagnosis uses only version and login, never starts model execution',{skip:process.platform!=='darwin'},async t=>{
  const {createCodexExecutor}=await import('../src/ai-tasks/executors/codex.js');
  const dir=await mkdtemp(join(tmpdir(),'ksf-p5-cli-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const executablePath=join(dir,'fake'),log=join(dir,'fake.log');
  await writeFile(executablePath,'#!/bin/sh\necho "$*" >> "$0.log"\ncase "$*" in\n--version) echo codex-cli 0.178.0;;\n"login status") echo "Logged in using ChatGPT";;\n*) exit 1;;\nesac\n',{mode:0o700});
  const cli=createCodexExecutor();
  const result=await cli.check({connection:{executablePath},env:{HOME:dir}});
  assert.equal(result.cliVersion,'codex-cli 0.178.0');
  assert.equal(await readFile(log,'utf8'),'--version\nlogin status\n');
  await writeFile(executablePath,'#!/bin/sh\necho "codex-cli 0.0.1"\n');
  await assert.rejects(cli.check({connection:{executablePath},env:{HOME:dir}}),{code:'AI_CLI_VERSION_UNSUPPORTED'});
});

test('P5 review: a stop remains valid through stream deltas but not through a state transition',async t=>{
  let send;
  const f=await setup(t,async({progress,signal})=>{
    send=progress;
    if(!signal.aborted)await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
    return {text:'late'};
  }), c=client(f.ai);
  const {dispatchVersion}=await f.ai.activity({});
  await f.ai.controlDispatch(true,dispatchVersion);
  const job=await c.generate(request('stream-stop'));
  const queued=await f.ai.activity({});
  await f.ai.controlDispatch(false,queued.dispatchVersion);
  await until(()=>send);
  await assert.rejects(f.ai.monitorCancel(job.aiTaskId,queued.current[0].version),{code:'MONITOR_STALE'});
  const version=(await f.ai.activity({})).current[0].version;
  await send('increment');
  assert.equal((await f.ai.monitorSnapshot()).tasks[0].version,version);
  assert.equal((await f.ai.monitorCancel(job.aiTaskId,version)).status,'cancelled');
  await assert.rejects(f.ai.monitorCancel(job.aiTaskId,version),{code:'MONITOR_STALE'});
});

test('P5 review: held dispatch still expires queued work at its deadline',async t=>{
  let calls=0;
  const f=await setup(t,async()=>{calls++;return {text:'late'}}),c=client(f.ai);
  await f.ai.controlDispatch(true,(await f.ai.activity({})).dispatchVersion);
  const job=await c.generate({...request('expires'),deadlineAt:new Date(Date.now()+5000).toISOString()});
  f.advance(6000);
  await f.ai.tick();
  assert.equal((await c.get(job.aiTaskId)).error?.code,'AI_DEADLINE_EXCEEDED');
  assert.equal((await f.ai.activity({})).pools[0].queued,0);
  assert.equal(calls,0);
});

test('P5 review: a session belongs to the creating app before the first task; count grant files separately',async t=>{
  const f=await setup(t);
  await client(f.ai).sessions.create();
  const grants=join(f.root,'.agents/runtime-data/ai/execution-grants');
  await mkdir(grants,{recursive:true});
  await writeFile(join(grants,'rules.json'),'{}');
  const plan=await f.ai.storage();
  assert.ok(plan.apps.find(r=>r.appId===a.appId)?.sessions>0);
  assert.ok(plan.apps.find(r=>!r.appId)?.runtime>=2);
  assert.equal(plan.count,0);
});

test('P5 review: diagnostics settle without a polling page and a changed model needs reconfirmation',async t=>{
  const {readConfigFile}=await import('../src/configuration/storage.js');
  let calls=0;
  const f=await setup(t,async()=>{calls++;return {text:'OK'}});
  const caller={appId:'ksf.ai-diagnostics'};
  const versions=()=>Object.fromEntries(['profiles','connections'].map(k=>[k,readConfigFile(f.root,'.agents/user-data/ai/'+k+'.json').etag]));
  const before=versions();
  const input={...request('probe'),contractVersion:'ai-task-v1',limits:{maxAttempts:1}};
  const job=await f.ai.submitProbe(caller,input,before);
  await finish(client(f.ai,caller),job);
  assert.equal((await f.ai.get(caller,job.aiTaskId)).delivery.status,'delivered');
  await f.ai.config('profiles',{revision:1,items:[{...profile,model:'new'}]});
  assert.equal((await f.ai.submitProbe(caller,input,before)).aiTaskId,job.aiTaskId);
  await assert.rejects(f.ai.submitProbe(caller,{...input,idempotencyKey:'changed'},before),{code:'CONFIG_CONFLICT'});
  const latest=versions();
  await f.ai.config('connections',{revision:1,items:[{...conn,concurrency:2}]});
  await assert.rejects(f.ai.submitProbe(caller,{...input,idempotencyKey:'changed'},latest),{code:'CONFIG_CONFLICT'});
  assert.equal(calls,1);
  await f.ai.close();
  const restarted=f.open();
  assert.equal((await restarted.get(caller,job.aiTaskId)).delivery.status,'delivered');
});

test('P5 second: a late success from before a cooldown cannot reopen the shared pool',async t=>{
  let finishOld,releaseProbe;
  const f=await setup(t,async({task})=>{
    const key=task.request.idempotencyKey;
    if(key==='old')await new Promise(r=>{finishOld=r});
    if(key==='trial')await new Promise(r=>{releaseProbe=r});
    if(key.startsWith('refused'))throw fail('AI_CLI_REFUSED','synthetic');
    return {text:'ok'};
  });
  const c=client(f.ai),old=await c.generate(request('old'));
  await until(()=>finishOld);
  for(let i=0;i<3;i++)await finish(c,await c.generate(request('refused'+i)));
  const paused=(await f.ai.activity({})).pools[0];
  assert.ok(paused.pausedUntil);
  f.advance(61000);finishOld();await finish(c,old);
  const state=(await f.ai.activity({})).pools[0];
  assert.equal(state.probe,true);
  const probe=await c.generate(request('trial'));await until(()=>releaseProbe);
  try{
    const waiting=await c.generate(request('waiting'));
    await f.ai.tick();
    assert.equal((await c.get(waiting.aiTaskId)).status,'queued');
  }finally{releaseProbe()}
  await finish(c,probe);
  assert.equal((await f.ai.activity({})).pools[0].pausedUntil,null);
});

test('P5 second: peak includes simultaneous live attempts even at their start instant',async()=>{
  const {activityReport}=await import('../src/ai-tasks/activity.js');
  const now=Date.now(),at=new Date(now).toISOString();
  const rows=['a','b'].map(id=>({aiTaskId:id,appId:id,status:'running',snapshot:{connection:conn,profile},
    timestamps:{receivedAt:at,updatedAt:at},attempts:[{startedAt:at,stopConfirmed:false,executionOutcome:'running'}]}));
  const r=activityReport(rows,[conn],{pool:()=>1,status:()=>[]},now);
  assert.equal(r.pools[0].running,2);
  assert.equal(r.total.peak,2);
  assert.equal(r.total.runMs,0);
});

test('P5 second: recently completed long-running jobs stay in the 100-row history',async()=>{
  const {activityReport}=await import('../src/ai-tasks/activity.js');
  const now=Date.now(),time=n=>new Date(now+n).toISOString();
  const rows=Array.from({length:105},(_,n)=>{
    const at=time(-1000+n),end=time(n===0?0:-500+n);
    return {aiTaskId:String(n),appId:'a',status:'succeeded',snapshot:{connection:conn,profile},
      timestamps:{receivedAt:at,finishedAt:end,updatedAt:end},attempts:[{startedAt:at,finishedAt:end,stopConfirmed:true}]};
  });
  const r=activityReport(rows,[],null,now);
  assert.equal(r.history[0].id,'0');
  assert.equal(r.total.tasks,105);
});

test('P5 second: cleanup cannot erase evidence when its task file disappeared after estimation',async t=>{
  const f=await setup(t),c=client(f.ai);
  const job=await finish(c,await c.generate(request('evidence')));
  await c.deliveries.acknowledge(job.delivery);
  const attemptId=job.execution.attempts[0].attemptId;
  const path=join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json');
  await writeFile(path,JSON.stringify({attemptId,aiTaskId:job.aiTaskId}));
  f.advance(8*86400000);
  const plan=await f.ai.storage();
  assert.equal(plan.count,1);
  const saved=join(f.home,'tasks',job.aiTaskId+'.json');
  await rename(saved,saved+'.offline');
  await assert.rejects(f.ai.storage(plan.version),{code:'AI_CLEANUP_STALE'});
  await access(path);
  const next=await f.ai.storage();
  assert.equal(next.count,0);
  await rename(saved+'.offline',saved);
  assert.equal((await f.ai.storage()).count,1);
});

test('P5 second: changing evidence while keeping its size and timestamp invalidates the estimate',async t=>{
  const {utimes}=await import('node:fs/promises');
  const f=await setup(t),c=client(f.ai);
  const job=await finish(c,await c.generate(request('replacement')));
  await c.deliveries.acknowledge(job.delivery);
  const attemptId=job.execution.attempts[0].attemptId;
  const path=join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json');
  const replace=async text=>{
    await writeFile(path,JSON.stringify({attemptId,aiTaskId:job.aiTaskId,result:{text}}));
    await utimes(path,1700000000,1700000000);
  };
  await replace('aaa');
  f.advance(8*86400000);
  const plan=await f.ai.storage();
  assert.equal(plan.count,1);
  await replace('bbb');
  await assert.rejects(f.ai.storage(plan.version),{code:'AI_CLEANUP_STALE'});
  await access(path);
});

test('P5 second: local checks reject a changed executable before starting or reporting a check',async t=>{
  const {readConfigFile}=await import('../src/configuration/storage.js');
  const f=await setup(t);
  await f.ai.close();
  let calls=0,finish;
  const ai=createAITaskService(f.root,{executors:{codex:{check(){calls++;return new Promise(r=>{finish=r})}}}});
  // Release the second SQLite handle before setup removes its directory on Windows.
  try {
    const version=()=>readConfigFile(f.root,'.agents/user-data/ai/connections.json').etag;
    const before=version();
    const job=ai.checkConnection('main',before);
    await until(()=>finish);
    await ai.config('connections',{revision:1,items:[{...conn,executablePath:'/alternate'}]});
    finish({ready:true,message:'OK'});
    await assert.rejects(job,{code:'CONFIG_CONFLICT'});
    await assert.rejects(ai.checkConnection('main',before),{code:'CONFIG_CONFLICT'});
    assert.equal(calls,1);
  } finally {
    await ai.close();
  }
});

test('P5 third: local CLI login check uses the same isolated file login as execution',{skip:process.platform!=='darwin'},async t=>{
  const {createCodexExecutor}=await import('../src/ai-tasks/executors/codex.js');
  const dir=await mkdtemp(join(tmpdir(),'ksf-p5-login-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const executablePath=join(dir,'fake'),auth=join(dir,'auth.json');
  const check=()=>createCodexExecutor().check({connection:{executablePath,codexHome:dir},env:{HOME:dir}});
  await writeFile(executablePath,`#!/bin/sh
case "$*" in
--version) echo codex-cli 0.178.0;;
"login status")
  if [ ! -L "$CODEX_HOME/auth.json" ]; then echo "Logged in using ChatGPT"; exit 0; fi
  [ -f "$CODEX_HOME/auth.json" ] || exit 1
  cat "$CODEX_HOME/auth.json";;
*) exit 1;;
esac
`,{mode:0o700});
  await assert.rejects(check(),{code:'AI_AUTH_REQUIRED'});
  await writeFile(auth,'Not logged in using ChatGPT');
  await assert.rejects(check(),{code:'AI_AUTH_REQUIRED'});
  await writeFile(auth,'Logged in using ChatGPT');
  assert.equal((await check()).ready,true);
});

test('P5 third: cancelled tasks keep late evidence for seven days after confirmed exit',async t=>{
  let release;
  const f=await setup(t,async()=>{await new Promise(r=>{release=r});return {text:'late'}});
  const c=client(f.ai),job=await c.generate(request('late-stop'));
  await until(()=>release);
  const cancelled=await f.ai.cancel(a,job.aiTaskId);
  f.advance(8*86400000);
  release();
  await until(async()=>(await c.get(job.aiTaskId)).stopState==='confirmed');
  const attemptId=cancelled.execution.attempts[0].attemptId;
  const path=join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json');
  await writeFile(path,JSON.stringify({attemptId,aiTaskId:job.aiTaskId}));
  assert.equal((await f.ai.storage()).count,0);
  await f.ai.close();
  const restored=f.open();await restored.start();await access(path);
  f.advance(7*86400000);
  const plan=await restored.storage();
  assert.equal(plan.count,1);
  assert.equal((await restored.storage(plan.version)).removed,1);
});

test('P5 third: restart does not count offline hours as known execution time or expose malformed legacy models',async t=>{
  let release;
  const f=await setup(t,async({record})=>{
    await record({actualModel:{payload:'private-model'}});
    await new Promise(r=>{release=r});return {text:'late'};
  });
  const c=client(f.ai),job=await c.generate(request('lost'));
  await until(()=>release);
  const file=join(f.home,'tasks',job.aiTaskId+'.json'),db=join(f.home,'index.sqlite');
  const task=await readFile(file),index=await readFile(db);
  await f.ai.cancel(a,job.aiTaskId);release();await f.ai.close();
  await writeFile(file,task);await writeFile(db,index);
  f.advance(4*3600000);
  const restored=f.open();await restored.start();
  const r=await restored.activity({});
  assert.equal(r.current[0].status,'reconciling');
  assert.equal(r.pools[0].running,1);
  assert.deepEqual([r.total.runCount,r.total.runMs,r.current[0].runMs],[0,null,null]);
  assert.doesNotMatch(JSON.stringify([r,await restored.monitorSnapshot(),await restored.adminGet(job.aiTaskId)]),/private-model/);
});

test('P5 third: a recovered receipt releases capacity without adding time spent waiting for evidence',async t=>{
  let calls=0;
  const f=await setup(t,async()=>{calls++;throw fail('AI_EXECUTION_UNKNOWN','lost',{outcomeUnknown:true})});
  const c=client(f.ai),job=await c.generate(request('late-evidence'));
  await until(async()=>(await c.get(job.aiTaskId)).status==='reconciling');
  await f.ai.close();
  const restored=createAITaskService(f.root,{now:()=>Date.now()+4*3600000,executors:{codex:{
    execute(){calls++;throw new Error('must not execute again')},
    async recover(){return {settled:true,read:()=>({text:'late',usage:{inputTokens:6,outputTokens:2}})}},
  }}});
  try{
    await restored.start();await restored.tick();
    const result=await finish(client(restored),job);
    assert.equal(result.output.value,'late');
    const r=await restored.activity({});
    assert.equal(calls,1);
    assert.deepEqual([r.pools[0].running,r.total.succeeded,r.total.inputTokens],[0,1,6]);
    assert.deepEqual([r.total.runCount,r.total.runMs,r.history[0].runMs],[0,null,null]);
  }finally{await restored.close()}
});

for(const end of ['cancelled','deadline']){
  test('P5 fourth: late receipt resolves uncertainty after '+end+' without publishing output',async t=>{
    let calls=0;
    const f=await setup(t,async()=>{
      calls++;
      throw fail('AI_EXECUTION_UNKNOWN','lost',{outcomeUnknown:true,usage:{inputTokens:14,outputTokens:3}});
    });
    const c=client(f.ai),job=await c.generate({...request('settled-'+end),deadlineAt:new Date(Date.now()+60000).toISOString()});
    await until(async()=>(await c.get(job.aiTaskId)).status==='reconciling');
    if(end==='cancelled')await f.ai.monitorCancel(job.aiTaskId,(await f.ai.activity({})).current[0].version);
    f.advance(65000);
    await f.ai.tick();
    const before=await c.get(job.aiTaskId);
    assert.equal(before.status,end==='deadline'?'failed':'cancelled');
    assert.equal(before.error.outcomeUnknown,true);
    assert.equal((await f.ai.activity({})).pools[0].running,1);
    await f.ai.close();
    const attemptId=before.execution.attempts[0].attemptId;
    const path=join(f.root,'.agents/runtime-data/ai',attemptId+'.receipt.json');
    await writeFile(path,JSON.stringify({schemaVersion:1,attemptId,aiTaskId:job.aiTaskId,result:{text:'must stay private'}}));
    const {createCodexExecutor}=await import('../src/ai-tasks/executors/codex.js');
    const restored=createAITaskService(f.root,{now:()=>Date.now()+65000,executors:{codex:{
      recover:createCodexExecutor().recover,execute(){calls++;throw Error('no replay')},
    }}});
    try{
      await restored.start();await restored.tick();
      const after=await until(async()=>{const r=await restored.get(a,job.aiTaskId);return r.execution.attempts[0].stopConfirmed&&r});
      assert.equal(after.status,before.status);
      assert.equal(after.output,null);
      assert.equal(after.delivery,null);
      assert.equal(calls,1);
      assert.equal(after.error?.outcomeUnknown??false,false);
      assert.equal(after.error?.code,end==='deadline'?'AI_DEADLINE_EXCEEDED':undefined);
      assert.equal(after.execution.attempts[0].errorCode,undefined);
      const report=await restored.activity({});
      assert.deepEqual([report.total.unresolved,report.total.failed,report.total.cancelled],[0,Number(end==='deadline'),Number(end==='cancelled')]);
      assert.equal(report.total.inputTokens,14);
      assert.equal(report.history[0].issue,end==='deadline'?'超时':null);
      assert.equal((await restored.storage()).protectedCount,0);
    }finally{await restored.close()}
    f.advance(8*86400000);
    const next=f.open();await next.start();
    await assert.rejects(access(path),{code:'ENOENT'});
  });
}

test('P5 fourth: cancelling a queued retry keeps the attempt error out of the cancellation status',async t=>{
  const f=await setup(t,async()=>{throw fail('AI_RATE_LIMITED','retry',{retryable:true})});
  await f.ai.config('profiles',{revision:1,items:[{...profile,maxAttempts:2,retryDelayMs:60000}]});
  const c=client(f.ai),job=await c.generate(request('cancel-retry'));
  await until(async()=>(await c.get(job.aiTaskId)).status==='retry_wait');
  await f.ai.monitorCancel(job.aiTaskId,(await f.ai.activity({})).current[0].version);
  const result=await c.get(job.aiTaskId);
  assert.equal(result.status,'cancelled');
  assert.equal(result.execution.attempts[0].errorCode,'AI_RATE_LIMITED');
  assert.equal(result.error,null);
  assert.equal((await f.ai.activity({})).history[0].issue,null);
});

test('P5 fifth: time coverage separates an unknown peak from idle and reserved capacity',async()=>{
  const {activityReport}=await import('../src/ai-tasks/activity.js');
  const now=Date.now(),at=new Date(now-1000).toISOString(),end=new Date(now).toISOString();
  const rows=['reconciling','succeeded','running'].map((status,id)=>({
    aiTaskId:String(id),appId:id===2?'editor':'writer',status,snapshot:{connection:conn,profile},
    timestamps:{receivedAt:at,updatedAt:end,...(id===1?{finishedAt:end}:{})},
    attempts:[{startedAt:at,executionOutcome:id===2?'running':'unknown',stopConfirmed:id===1,
      ...(id===1?{recoveredFromReceipt:true,finishedAt:end}:{})}]}));
  const report=activityReport(rows,[conn],{pool:()=>1,status:()=>[]},now);
  assert.deepEqual([report.pools[0].running,report.pools[0].pendingExit],[2,1]);
  const writer=report.apps.find(x=>x.appId==='writer');
  assert.deepEqual([writer.peak,writer.timedAttempts,writer.attempts],[null,0,2]);
  assert.deepEqual([report.total.peak,report.total.timedAttempts,report.total.attempts],[1,1,3]);
  assert.equal(report.trend[0].peak,0);
  assert.equal(report.trend.at(-1).timedAttempts,1);
});

test('P5 fifth: a partial reconciliation cannot erase previously reported counters',async t=>{
  const f=await setup(t,async()=>{throw fail('AI_EXECUTION_UNKNOWN','lost',{
    outcomeUnknown:true,usage:{inputTokens:17,outputTokens:null,source:'codex'}})});
  const c=client(f.ai),job=await c.generate(request('partial-recovery'));
  await until(async()=>(await c.get(job.aiTaskId)).status==='reconciling');
  await f.ai.close();
  const service=createAITaskService(f.root,{executors:{codex:{
    async recover(){return {settled:true,read:()=>({text:'done',usage:{inputTokens:null,outputTokens:6,source:'codex'}})}},
  }}});
  try{
    await service.start();await service.tick();
    const result=await finish(client(service),job);
    const {total}=await service.activity({});
    assert.deepEqual([total.attempts,total.inputTokens,total.outputTokens,total.covered],[1,17,6,1]);
    assert.equal(result.usage.inputTokens,17);
  }finally{await service.close()}
  const next=f.open();await next.start();
  assert.equal((await next.activity({})).total.inputTokens,17);
});

test('Missing indexed artifact isolates one task while retaining the key, receipt and other applications',async t=>{
  let calls=0;
  const f=await setup(t,async()=>{calls++;return {text:'ok'}});
  const c=client(f.ai),job=await finish(c,await c.generate(request('archive')));
  await c.deliveries.acknowledge(job.delivery);
  await f.ai.close();
  const file=join(f.home,'results',job.aiTaskId+'.json');
  await rename(file,file+'.held');
  const next=f.open(),owner=client(next);
  await next.start();
  await assert.rejects(owner.lookup('archive'),{code:'AI_STORAGE_INVALID'});
  await assert.rejects(owner.generate(request('archive')),{code:'AI_STORAGE_INVALID'});
  const other=client(next,b);
  assert.equal((await finish(other,await other.generate(request('archive')))).status,'succeeded');
  assert.equal(calls,2);
  await next.close();
  await rename(file+'.held',file);
  assert.equal((await client(f.open()).lookup('archive')).delivery.status,'delivered');
});
