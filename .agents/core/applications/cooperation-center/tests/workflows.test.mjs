import {fileURLToPath} from 'node:url';import {after} from 'node:test';import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,realpath,rm,readFile,mkdir,writeFile,cp} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID,createHash} from 'node:crypto';
import {buildApplication} from '../../sdk/build.mjs';import {createCoreHost} from '../../../runtime/src/services/core-host.js';
import {fieldValues,inputFields} from '../../sdk/server/workflow-contract.mjs';
const APP='com.ksf.cooperation-center',PROVIDER='com.example.workflow-provider',op=()=>randomUUID();
let built,packageDirectory;after(async()=>{if(packageDirectory)await rm(packageDirectory,{recursive:true,force:true});});async function packages(){if(!built)built=(async()=>{
 const store=packageDirectory=await mkdtemp(join(tmpdir(),'ksf-workflow-packages-')),sources=join(store,'sources'),app=join(sources,'cooperation-center'),provider=join(sources,'provider');
 await mkdir(sources);const filter=path=>!/(?:^|[\\/])(?:node_modules|[.]build|[.]git)(?:[\\/]|$)/.test(path);
 await cp(fileURLToPath(new URL('..',import.meta.url)),app,{recursive:true,filter});
 await cp(fileURLToPath(new URL('../../sdk/server',import.meta.url)),join(sources,'sdk/server'),{recursive:true});
 await mkdir(join(store,'runtime/web'),{recursive:true});await cp(fileURLToPath(new URL('../../../runtime/web/tsconfig.json',import.meta.url)),join(store,'runtime/web/tsconfig.json'));
 await cp(fileURLToPath(new URL('../../sdk/templates/workflow-provider',import.meta.url)),provider,{recursive:true,filter});
 await buildApplication(app,{storeDirectory:store,quiet:true});await buildApplication(provider,{storeDirectory:store,quiet:true});return store;
})();return built;}
async function until(fn,predicate=x=>!!x){for(let i=0;i<220;i++){const r=await fn();if(predicate(r))return r;await new Promise(r=>setTimeout(r,100));}throw Error('等待实际后台链路超时');}
async function fixture(t,aiOptions={}){const store=await packages(),roots=await Promise.all([1,2].map(async()=>realpath(await mkdtemp(join(tmpdir(),'ksf-workflow-instance-'))))),hosts=roots.map(root=>createCoreHost(root,{ai:aiOptions,applications:{defaultSource:null,storeDirectory:store}}));
 t.after(async()=>{await Promise.all(hosts.map(h=>h.close()));await Promise.all(roots.map(r=>rm(r,{recursive:true,force:true})));});t.diagnostic('packages built; starting hosts');hosts.forEach(h=>h.start());const comm=await Promise.all(hosts.map(h=>h.communication));await Promise.all(comm.map(c=>c.configure({enabled:true,host:'127.0.0.1',port:0,discovery:false})));const nodes=await Promise.all(comm.map(c=>c.snapshot()));
 for(const [i,j] of [[0,1],[1,0]]){await comm[i].trust({identity:nodes[j].identity,fingerprint:nodes[j].identity.fingerprint,host:'127.0.0.1',port:nodes[j].listener.port});await comm[i].grant({appId:APP,channel:'lan.message.v1',peers:[nodes[j].identity.nodeId],activation:true});}
 for(const h of hosts){await h.applications.snapshot();const bytes=await readFile(join(store,PROVIDER+'-1.0.0.ksfapp')),review=await h.applications.prepareImport(bytes,'workflow.ksfapp');await h.applications.installImport({importId:review.importId,digest:review.package.sha256,trusted:true});}
 t.diagnostic('providers installed');
 const a=hosts[0],b=hosts[1],peer=nodes[1].identity.nodeId,bRelease=(await b.applications.snapshot()).installed.find(a=>a.id===APP).active,bWindow=await b.applications.launch(APP,bRelease.digest,{kind:'window'});
 async function catalog(){await a.applications.invoke(APP,'peer.offers.refresh',{peerId:peer});return until(()=>a.applications.invoke(APP,'peer.offers',{peerId:peer}),c=>c.supported&&c.syncedAt);}
 t.diagnostic('refreshing peer offers');await catalog();t.diagnostic('fixture ready');return {a,b,hosts,roots,peer,bWindow,catalog};
}

test('packaged A flow -> B new workflow -> completion callback resumes the original wait once',async t=>{const f=await fixture(t),{a,b,peer}=f;
 // Force the receiver's durable completion to precede the sender's durable ACK.
 // Reading a completed run must never be used as an ACK barrier.
 const originalInvoke=a.applications.invokeWorkflow;let releaseAck,received;const ackGate=new Promise(r=>{releaseAck=r;}),receiverCommitted=new Promise(r=>{received=r;});let held=false;
 a.applications.invokeWorkflow=async(...args)=>{const result=await originalInvoke(...args);if(args[1]==='workflow.signal'&&!held){held=true;received();await ackGate;}return result;};
 try{
 t.diagnostic('reading workflow catalog');const flows=await b.applications.call(f.bWindow.id,'workflow.catalog'),flow=flows.flows.find(x=>x.id==='text-normalize');assert.ok(flow);const state=await b.applications.call(f.bWindow.id,'offer.list');const offerId=op();
 await b.applications.call(f.bWindow.id,'offer.save',{operationId:op(),ifRevision:state.revision,offerId,name:'文本工作流',description:'整理输入文本',inputs:'目标与材料',outputs:'整理稿',instructions:'',handling:'workflow',delivery:'auto',scope:null,published:true,inputFields:flow.inputs,workflow:{appId:flow.appId,packageDigest:flow.packageDigest,workflowId:flow.id,revision:flow.revision,fixedInputs:{},outputMapping:{summary:'summary',materials:'materials'}}});
 const catalog=await until(()=>f.catalog(),c=>c.offers.some(o=>o.offerId===offerId));assert.ok(catalog.features.includes('workflow-offers-v1'));assert.ok(!JSON.stringify(catalog).includes(flow.packageDigest));assert.ok(!JSON.stringify(catalog).includes('fixedInputs'));
 const materialBytes=Buffer.from('只通过业务字段转交的材料'),materialDigest=createHash('sha256').update(materialBytes).digest('hex'),materialHome=join(f.roots[0],'.agents/user-data/applications/data',PROVIDER,'materials');await mkdir(materialHome,{recursive:true});await writeFile(join(materialHome,materialDigest),materialBytes);const extraMaterial={digest:materialDigest,name:'字段材料.txt',size:materialBytes.length,mediaType:'text/plain'};
 t.diagnostic('creating A workflow');const run=await a.applications.invoke(PROVIDER,'run.create',{runId:op()}),waitId=op(),taskId=op();await a.applications.invoke(PROVIDER,'run.request',{runId:run.runId,waitId,taskId,operationId:op(),peerId:peer,offerId,offerRevision:1,goal:'中文流程闭环',offerInputs:{references:[extraMaterial],style:'简洁',humanReview:false}});
 const finished=await until(()=>a.applications.invoke(PROVIDER,'run.get',{runId:run.runId}),r=>r.status==='completed');assert.equal(finished.continuations,1);assert.equal(finished.waits[0].taskId,taskId);assert.equal(finished.waits[0].outcome,'completed');assert.equal(finished.waits[0].delivery.materials.length,1);const deliveredBytes=await readFile(join(f.roots[0],'.agents/user-data/applications/data',PROVIDER,'materials',finished.waits[0].delivery.materials[0].digest));assert.ok(deliveredBytes.toString().includes(materialBytes.toString()));
 await receiverCommitted;const pending=await a.applications.invoke(APP,'task.get',{taskId});assert.equal(pending.status,'completed');assert.notEqual(pending.callback.state,'acknowledged');
 releaseAck();const task=await until(()=>a.applications.invoke(APP,'task.get',{taskId}),t=>t.callback.state==='acknowledged');assert.equal(task.status,'completed');assert.equal(task.callback.state,'acknowledged');assert.equal(task.deliveries.length,1);
 const bTask=await b.applications.invoke(APP,'task.get',{taskId});assert.equal(bTask.workflowOrigin,undefined);assert.equal(bTask.runs.filter(r=>r.kind==='workflow').length,1);
 // Duplicate business receipt is matched to its original event, even after flow completion.
 const event={eventId:finished.waits[0].receivedEventId,runId:run.runId,waitId,taskId,sourcePeerId:peer,outcome:'completed',delivery:finished.waits[0].delivery};
 const duplicate=await a.applications.invokeWorkflow(PROVIDER,'workflow.signal',event,{requesterAppId:APP});assert.equal(duplicate.duplicate,true);assert.equal((await a.applications.invoke(PROVIDER,'run.get',{runId:run.runId})).continuations,1);
 }finally{releaseAck();a.applications.invokeWorkflow=originalInvoke;}
});
test('paused A flow accepts result without progressing; parallel manual tasks can return in reverse order',async t=>{const f=await fixture(t),{a,b,peer}=f;t.diagnostic('creating A workflow');const run=await a.applications.invoke(PROVIDER,'run.create',{runId:op()}),ids=[op(),op()];
 for(let i=0;i<2;i++)await a.applications.invoke(PROVIDER,'run.request',{runId:run.runId,waitId:'wait-'+i,taskId:ids[i],operationId:op(),peerId:peer,goal:'人工任务 '+i});await a.applications.invoke(PROVIDER,'run.pause',{runId:run.runId});
 for(const taskId of [...ids].reverse()){const task=await until(()=>b.applications.invoke(APP,'task.list',{view:'accepted'}),r=>r.tasks.some(t=>t.id===taskId));const found=task.tasks.find(t=>t.id===taskId);const summary='手动成果 '+taskId;const {hash}=await import('../lib/store.mjs');const {contentDigest}=await import('../lib/tasks.mjs');await b.applications.call(f.bWindow.id,'task.deliver',{operationId:op(),taskId,revision:found.revision,summary,materials:[],confirmDigest:hash({summary,materials:[],content:contentDigest(found)})});}
 const paused=await until(()=>a.applications.invoke(PROVIDER,'run.get',{runId:run.runId}),r=>r.waits.every(w=>w.state==='received'));assert.equal(paused.status,'paused');assert.equal(paused.continuations,0);const resumed=await a.applications.invoke(PROVIDER,'run.resume',{runId:run.runId});assert.equal(resumed.status,'completed');assert.equal(resumed.continuations,2);
});

test('API results resume the original workflow and unsupported CLI grants are blocked at publication',async t=>{
 for(const provider of ['api','codex-cli']){let calls=0;const execute=async()=>{calls++;return {text:JSON.stringify({status:'completed',summary:'合成 Agent 成果',reason:''})};};const f=await fixture(t,{pollMs:10,executors:{'openai-responses-v1':{execute},codex:{execute}}});
  const connection=provider==='api'?{id:'worker',kind:'api',enabled:true,protocolId:'openai-responses-v1',baseURL:'https://example.invalid/v1',credentialRef:'env:SYNTHETIC_TEST_ONLY',concurrency:1}:{id:'worker',kind:'codex',enabled:true,executablePath:process.execPath,concurrency:1};
  await f.b.ai.config('connections',{revision:0,items:[connection]});await f.b.ai.config('profiles',{revision:0,items:[{id:'writer',executorId:'worker',enabled:true,model:'synthetic',timeoutMs:10000,maxAttempts:1,retryDelayMs:0,maxInputBytes:1048576,maxOutputBytes:4096}]});
  const state=await f.b.applications.call(f.bWindow.id,'offer.list'),offerId=op();const publish=()=>f.b.applications.call(f.bWindow.id,'offer.save',{operationId:op(),ifRevision:state.revision,offerId,name:'Agent 示例',description:'由 Agent 处理',inputs:'目标',outputs:'成果',instructions:'',handling:'auto',delivery:'auto',scope:{capability:'draft',profileId:'writer',shell:false,network:false,writeBack:false},target:{provider},published:true});
  if(provider==='codex-cli'){
    await assert.rejects(publish(),/App Server|AI_CAPABILITY_UNSUPPORTED/);
    const unchanged=await f.b.applications.call(f.bWindow.id,'offer.list');
    assert.equal(unchanged.revision,state.revision);
    assert.equal(calls,0);
    continue;
  }
  await publish();await until(()=>f.catalog(),c=>c.offers.some(o=>o.offerId===offerId));
  const run=await f.a.applications.invoke(PROVIDER,'run.create',{runId:op()});await f.a.applications.invoke(PROVIDER,'run.request',{runId:run.runId,waitId:op(),taskId:op(),operationId:op(),peerId:f.peer,offerId,offerRevision:1,goal:'Agent 回调原流程'});const done=await until(()=>f.a.applications.invoke(PROVIDER,'run.get',{runId:run.runId}),r=>r.status==='completed');assert.equal(done.continuations,1);assert.equal(done.waits[0].delivery.summary,'合成 Agent 成果');assert.equal(calls,1);
 }
});
test('lost callback acknowledgement survives A host restart without advancing the original wait twice',async t=>{
 const f=await fixture(t),run=await f.a.applications.invoke(PROVIDER,'run.create',{runId:op()}),taskId=op(),original=f.a.applications.invokeWorkflow;let lost=false;
 f.a.applications.invokeWorkflow=async(...args)=>{const r=await original(...args);if(args[1]==='workflow.signal'&&!lost){lost=true;throw Object.assign(Error('synthetic acknowledgement loss'),{code:'SYNTHETIC_ACK_LOST'});}return r;};
 await f.a.applications.invoke(PROVIDER,'run.request',{runId:run.runId,waitId:op(),taskId,operationId:op(),peerId:f.peer,goal:'回调丢失后重启'});const row=await until(()=>f.b.applications.invoke(APP,'task.list',{view:'accepted'}),r=>r.tasks.some(t=>t.id===taskId));const task=row.tasks.find(t=>t.id===taskId);const summary='重启前成果';const {hash}=await import('../lib/store.mjs'),{contentDigest}=await import('../lib/tasks.mjs');await f.b.applications.call(f.bWindow.id,'task.deliver',{operationId:op(),taskId,revision:task.revision,summary,materials:[],confirmDigest:hash({summary,materials:[],content:contentDigest(task)})});
 await until(()=>Promise.resolve(lost));await f.a.close();const restored=createCoreHost(f.roots[0],{applications:{defaultSource:null,storeDirectory:await packages()}});f.hosts[0]=restored;restored.start();
 await until(()=>restored.applications.invoke(APP,'task.get',{taskId}),r=>r.callback?.state==='acknowledged');const completed=await restored.applications.invoke(PROVIDER,'run.get',{runId:run.runId});assert.equal(completed.continuations,1);assert.equal(completed.status,'completed');
});
test('declined and cancelled task outcomes follow separate original wait branches',async t=>{
 const f=await fixture(t),run=await f.a.applications.invoke(PROVIDER,'run.create',{runId:op()}),ids=[op(),op()];for(let i=0;i<2;i++)await f.a.applications.invoke(PROVIDER,'run.request',{runId:run.runId,waitId:'branch-'+i,taskId:ids[i],operationId:op(),peerId:f.peer,goal:'终止分支 '+i});
 for(let i=0;i<2;i++){const rows=await until(()=>f.b.applications.invoke(APP,'task.list',{view:'accepted'}),r=>r.tasks.some(t=>t.id===ids[i]));const task=rows.tasks.find(t=>t.id===ids[i]);await f.b.applications.call(f.bWindow.id,'task.action',{operationId:op(),taskId:task.id,revision:task.revision,action:i===0?'decline':'cancel'});}
 const ended=await until(()=>f.a.applications.invoke(PROVIDER,'run.get',{runId:run.runId}),r=>r.status==='completed');assert.deepEqual(ended.waits.map(w=>w.outcome),['declined','cancelled']);assert.equal(ended.continuations,2);
});

test('workflow internal review requires its real window and B delivery remains a separate confirmation',async t=>{
 const f=await fixture(t),flows=await f.b.applications.call(f.bWindow.id,'workflow.catalog'),flow=flows.flows[0],state=await f.b.applications.call(f.bWindow.id,'offer.list'),offerId=op();
 await f.b.applications.call(f.bWindow.id,'offer.save',{operationId:op(),ifRevision:state.revision,offerId,name:'流程人工复核',description:'复核后 B 提交',inputs:'目标',outputs:'整理稿',instructions:'',handling:'workflow',delivery:'confirm',scope:null,published:true,inputFields:flow.inputs.filter(x=>x.key!=='humanReview'),workflow:{appId:flow.appId,packageDigest:flow.packageDigest,workflowId:flow.id,revision:flow.revision,fixedInputs:{humanReview:true},outputMapping:{summary:'summary',materials:'materials'}}});await until(()=>f.catalog(),c=>c.offers.some(o=>o.offerId===offerId));
 const aRun=await f.a.applications.invoke(PROVIDER,'run.create',{runId:op()}),taskId=op();await f.a.applications.invoke(PROVIDER,'run.request',{runId:aRun.runId,waitId:op(),taskId,operationId:op(),peerId:f.peer,offerId,offerRevision:1,goal:'两层人工确认',offerInputs:{style:'简洁'}});
 const task=await until(()=>f.b.applications.invoke(APP,'task.get',{taskId}).catch(()=>({runs:[]})),t=>t.runs?.[0]?.lastStatus==='waiting'),runId=task.runs[0].runId,run=await f.b.applications.invoke(PROVIDER,'run.get',{runId});assert.equal(task.status,'waiting');
 await assert.rejects(f.b.applications.invoke(PROVIDER,'run.review',{runId,revision:run.revision}),/人工复核/);
 const release=(await f.b.applications.snapshot()).installed.find(x=>x.id===PROVIDER).active,window=await f.b.applications.launch(PROVIDER,release.digest,{kind:'window'});await assert.rejects(f.b.applications.call(window.id,'run.review',{runId,revision:run.revision-1}),/成果已变化/);await f.b.applications.call(window.id,'run.review',{runId,revision:run.revision});
 const ready=await until(()=>f.b.applications.invoke(APP,'task.get',{taskId}),t=>t.status==='ready_to_submit');assert.equal((await f.a.applications.invoke(PROVIDER,'run.get',{runId:aRun.runId})).continuations,0);await assert.rejects(f.b.applications.invoke(APP,'task.deliver',{operationId:op(),taskId,revision:ready.revision,summary:ready.draft.summary,materials:ready.draft.materials}),/窗口确认/);
 await f.b.applications.call(f.bWindow.id,'task.deliver',{operationId:op(),taskId,revision:ready.revision,summary:ready.draft.summary,materials:ready.draft.materials,confirmDigest:ready.submissionDigest});assert.equal((await until(()=>f.a.applications.invoke(PROVIDER,'run.get',{runId:aRun.runId}),r=>r.status==='completed')).continuations,1);
});

test('expired original run retains its completed task and pending callback without creating another run',async t=>{
 const f=await fixture(t),run=await f.a.applications.invoke(PROVIDER,'run.create',{runId:op()}),taskId=op();
 await assert.rejects(f.a.applications.invoke(APP,'workflow.request',{workflowOrigin:{appId:PROVIDER},taskId}),/受控宿主/);
 await f.a.applications.invoke(PROVIDER,'run.request',{runId:run.runId,waitId:op(),taskId,operationId:op(),peerId:f.peer,goal:'原流程失效后交付'});await f.a.applications.invokeWorkflow(PROVIDER,'workflow.cancel',{runId:run.runId,operationId:op()},{requesterAppId:APP});
 const rows=await until(()=>f.b.applications.invoke(APP,'task.list',{view:'accepted'}),r=>r.tasks.some(t=>t.id===taskId)),task=rows.tasks.find(t=>t.id===taskId),summary='正常交付';const {hash}=await import('../lib/store.mjs'),{contentDigest}=await import('../lib/tasks.mjs');await f.b.applications.call(f.bWindow.id,'task.deliver',{operationId:op(),taskId,revision:task.revision,summary,materials:[],confirmDigest:hash({summary,materials:[],content:contentDigest(task)})});
 const completed=await until(()=>f.a.applications.invoke(APP,'task.get',{taskId}),t=>t.status==='completed'&&t.callback?.state==='queued'&&t.callback.error);assert.match(completed.callback.error,/原流程已结束/);const old=await f.a.applications.invoke(PROVIDER,'run.get',{runId:run.runId});assert.equal(old.status,'cancelled');assert.equal(old.continuations,0);
});
