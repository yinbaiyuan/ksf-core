import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { createWorkbenchHTTP } from '../src/services/workbench-http.js';
import { encodePackage, checksum } from '../src/applications/protocol.js';
const file=text=>{const bytes=Buffer.from(text);return{content:bytes.toString('base64'),sha256:checksum(bytes),mode:0o644};};
const request={contractVersion:'ai-task-v1',idempotencyKey:'one',profileId:'test',instruction:'整理虚构材料',inputs:[],outputSpec:{format:'text'}};
async function fixture(t,execute=async()=>({text:'完成'}),useCodex=false,agentOptions,cli){
  const root=await mkdtemp(join(tmpdir(),'ksf-ai-workbench-')),store=join(root,'store');await mkdir(store);
  const manifest={schemaVersion:1,minCoreVersion:'0.3.0',dataStores:[],sdkVersion:1,id:'com.example.ai',version:'1.0.0',name:'AI acceptance',description:'Synthetic service bridge acceptance',window:{entry:'frontend/index.js'},backend:{runtime:'node',lifecycle:'on-demand',entry:'backend/index.mjs'},permissions:agentOptions?['ai','background']:[]};
  const build=manifest=>encodePackage(manifest,{'frontend/index.js':file('export function mount(){}'),'backend/index.mjs':file("export function activate(ctx){return{call(method,params){if(method==='agent.completed')return ctx.services.call('ai','agent',['archive',{sessionId:params.sessionId}]);return ctx.services.call('ai',method,params)}}}")});
  const bytes=build(manifest);
  const entry={manifest,package:{url:'com.example.ksfapp',sha256:checksum(bytes),size:bytes.length}};await writeFile(join(store,'com.example.ksfapp'),bytes);await writeFile(join(store,'index.json'),JSON.stringify({protocol:'ksf-app-registry-v1',apps:[entry]}));
  const wb=createWorkbenchHTTP(root,{applications:{storeDirectory:store,defaultSource:null},ai:{...agentOptions,pollMs:10,executors:{'openai-responses-v1':{execute},codex:{execute}}}});
  const server=createServer((req,res)=>{void wb.handle(req,new URL(req.url,'http://localhost'),(status,body,type)=>{res.writeHead(status,{'content-type':type??'application/json'});res.end(body);}).then(handled=>{if(!handled){res.writeHead(404);res.end();}});});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await wb.close();await rm(root,{recursive:true,force:true});});
  const url=`http://127.0.0.1:${server.address().port}`;
  const session=(await(await fetch(url+'/api/workbench/session')).json()).data;
  async function post(path,input,headers={}){return fetch(url+path,{method:'POST',headers:{origin:url,'x-ksf-token':session.token,'content-type':'application/json',...headers},body:JSON.stringify(input)});}
  async function call(instance,method,params){const response=await post('/api/apps/call',{instanceId:instance.id,method,params});const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error.message),result.error);return result.data;}
  await wb.ai.config('connections',{revision:0,items:[useCodex?{id:'api',kind:'codex',enabled:true,executablePath:cli??process.execPath,concurrency:1}:{id:'api',kind:'api',enabled:true,protocolId:'openai-responses-v1',baseURL:'https://example.invalid/v1',credentialRef:'env:SYNTHETIC',concurrency:1}]});
  await wb.ai.config('profiles',{revision:0,items:[{id:'test',executorId:'api',model:cli?undefined:'synthetic',enabled:true,timeoutMs:2000,maxAttempts:1,retryDelayMs:0,maxInputBytes:1000000,maxOutputBytes:4096}]});
  await wb.applications.install({trusted:true,sourceId:'builtin',appId:manifest.id,version:manifest.version,digest:entry.package.sha256});
  const launch=()=>wb.applications.launch(manifest.id,entry.package.sha256);
  async function upgrade(){
    manifest.version='1.1.0';
    const next=build(manifest);
    entry.package.sha256=checksum(next);
    entry.package.size=next.length;
    await writeFile(join(store,entry.package.url),next);
    await writeFile(join(store,'index.json'),JSON.stringify({protocol:'ksf-app-registry-v1',apps:[entry]}));
    await wb.applications.install({trusted:true,sourceId:'builtin',appId:manifest.id,version:manifest.version,digest:entry.package.sha256});
  }
  return {wb,url,session,post,call,launch,upgrade};
}
test('C15/C16: installed v2 app binds its identity, submits asynchronously and recovers after closing its window',async t=>{
  let finish,seen;const f=await fixture(t,async({task})=>{seen=task.caller;return new Promise(resolve=>{finish=resolve;});});const instance=await f.launch();const accepted=await f.call(instance,'submit',[request]);assert.equal(accepted.status,'queued');
  const deadline=Date.now()+3000;while(!finish&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10));assert.equal(seen.appId,'com.example.ai');assert.equal(seen.version,'1.0.0');assert.match(seen.releaseDigest,/^[a-f0-9]{64}$/);
  await f.wb.applications.release(instance.id);finish({text:'窗口关闭后完成'});let task;
  do{task=(await f.wb.ai.inspect()).tasks[0];if(task.status==='succeeded')break;await new Promise(r=>setTimeout(r,10));}while(Date.now()<deadline);
  const reopened=await f.launch();const result=await f.call(reopened,'get',[accepted.aiTaskId]);assert.equal(result.status,'succeeded');assert.equal(result.output.value,'窗口关闭后完成');
  const [delivery]=await f.call(reopened,'delivery',['pending',{}]);
  assert.equal(delivery.aiTaskId,accepted.aiTaskId);
  assert.equal((await f.call(reopened,'delivery',['claim',delivery])).result.value,'窗口关闭后完成');
  assert.equal((await f.call(reopened,'delivery',['ack',delivery])).status,'delivered');
  assert.deepEqual(await f.call(reopened,'delivery',['pending',{}]),[]);
  await assert.rejects(f.call(reopened,'submit',[{...request,appId:'forged'}]),{code:'AI_REQUEST_INVALID'});
});
test('C18: streaming material upload is separate from JSON calls and requires a valid managed application lease',async t=>{
  const f=await fixture(t),instance=await f.launch();const bytes=Buffer.alloc(1200000,5);const params=new URLSearchParams({instanceId:instance.id,name:'synthetic.wav'});
  const response=await fetch(f.url+'/api/ai/material-upload?'+params,{method:'POST',headers:{origin:f.url,'x-ksf-token':f.session.token,'content-type':'audio/wav'},body:bytes});assert.equal(response.status,201);assert.equal((await response.json()).data.size,bytes.length);
  await f.wb.applications.release(instance.id);const expired=await fetch(f.url+'/api/ai/material-upload?'+params,{method:'POST',headers:{origin:f.url,'x-ksf-token':f.session.token,'content-type':'audio/wav'},body:Buffer.from('x')});assert.equal(expired.status,410);
});
test('AI configuration requires a workbench session; old application services and capabilities remain available',async t=>{
  const f=await fixture(t);assert.ok(f.session.capabilities.includes('applications-v1'));assert.ok(f.session.capabilities.includes('ai-tasks-v1'));
  const forbidden=await fetch(f.url+'/api/ai/config',{method:'POST',headers:{'content-type':'application/json'},body:'{"kind":"profiles"}'});assert.equal(forbidden.status,403);
  const config=await f.post('/api/ai/config',{kind:'profiles'});assert.equal(config.status,200);assert.equal((await config.json()).data.items[0].id,'test');
  const inspect=await f.post('/api/ai/inspect',{});assert.equal(inspect.status,200);assert.deepEqual((await inspect.json()).data.tasks,[]);
});

test('Context Builder keeps five A2 turns across app closure and rewrites with only selected opinions',async t=>{
  const {createAIClient,createContextBuilder,draftFromSnapshot}=await import('../../applications/sdk/src/ai-tasks.ts');
  const {codexPrompt}=await import('../src/ai-tasks/executors/codex.js');
  const prompts=[];
  const f=await fixture(t,async({task,store})=>{
    prompts.push(await codexPrompt(task,store));
    return {text:'候选'+prompts.length};
  },true);
  let instance=await f.launch();
  const ai=createAIClient({services:{call:(_,method,params)=>f.call(instance,method,params)}});
  const {sessionId}=await ai.sessions.create();
  const base={kind:'text',role:'base',source:'A',version:'2',text:'A2 底稿'};
  const builder=createContextBuilder('改稿').add(base);
  const saved=builder.export();
  builder.replace(0,{...base,version:'3',text:'A3 变更'});
  assert.equal(createContextBuilder(saved).changes({A:'3'})[0].previous,'2');
  const options=n=>({profileId:'test',idempotencyKey:'A2:'+n,outputSpec:{format:'text'}});
  for(let i=1;i<=5;i++){
    const draft=i===1?saved:{instruction:'第'+i+'轮',blocks:i===2?[{...base,role:'reference',source:'B',range:'开头',text:'B 开头'}]:[]};
    const preview=await ai.sessions.previewTurn(sessionId,draft,options(i));
    assert.equal(prompts.length,i-1);
    assert.match(preview.prompt,/A2 底稿/);
    assert.doesNotMatch(preview.prompt,/A3 变更/);
    if(i>1)assert.ok(preview.prompt.includes('候选'+(i-1)));
    if(i>=2)assert.match(preview.prompt,/B 开头/);
    const job=await ai.submitContext(preview);
    await f.wb.applications.release(instance.id);
    instance=await f.launch();
    for await(const e of ai.generationEvents(job.aiTaskId)) if(e.type==='failed')assert.fail(e.task.error.message);
    assert.equal(prompts[i-1],preview.prompt);
    assert.equal(job.turn,i);
    const snapshot=await ai.contextSnapshot(job.aiTaskId);
    assert.equal(snapshot.snapshotId,preview.snapshotId);
    const replay=await ai.previewContext(draftFromSnapshot(snapshot),options('copy'+i));
    assert.equal(replay.prompt,preview.prompt);
  }
  const summary=await ai.sessions.previewSummary(sessionId,options('summary'));
  assert.equal(summary.blocks[0].throughTurn,5);
  assert.equal(summary.sessionId,undefined);
  const state=await ai.sessions.note(sessionId,{kind:'conclusion',throughTurn:5,text:'保留开头'});
  const rewrite=createContextBuilder(saved).add({kind:'session',sessionId,select:'conclusions',ids:[state.notes[0].id]});
  const preview=await ai.previewContext(rewrite.export(),options('重写'));
  assert.doesNotMatch(preview.prompt,/候选|B 开头/);
  assert.match(preview.prompt,/保留开头/);
  const job=await ai.submitContext(preview);
  for await(const event of ai.generationEvents(job.aiTaskId)) if(event.type==='failed')assert.fail(event.task.error.message);
  assert.equal(prompts[5],preview.prompt);
  assert.equal((await ai.sessions.history(sessionId)).length,5);
  assert.equal((await ai.sessions.end(sessionId)).status,'ended');
});

test('P5 second: management APIs return summaries, while the submitting app retains its result',async t=>{
  const f=await fixture(t,async({task})=>{
    if(task.request.idempotencyKey==='bad')throw Object.assign(new Error('private-error'),{code:'AI_AUTH_REQUIRED'});
    return {text:'private-answer',execution:{detail:'private-metadata'}};
  });
  const app=await f.launch();
  for(const key of ['ok','bad']){
    const {aiTaskId}=await f.call(app,'submit',[{...request,idempotencyKey:key,context:{name:'private-title'}}]);
    let task;
    for(let i=0;i<100;i++){
      task=await f.call(app,'get',[aiTaskId]);
      if(['succeeded','failed'].includes(task.status))break;
      await new Promise(r=>setTimeout(r,15));
    }
    if(key==='ok')assert.equal(task.output.value,'private-answer');
    else assert.equal(task.error.message,'private-error');
    const row=(await (await f.post('/api/ai/task',{aiTaskId})).json()).data;
    assert.equal(row.aiTaskId,aiTaskId);
    assert.equal(row.status,task.status);
    assert.doesNotMatch(JSON.stringify(row),/private-|credentialRef/);
  }
  const summary=(await (await f.post('/api/ai/inspect',{})).json()).data;
  assert.equal(summary.tasks.length,2);
  assert.doesNotMatch(JSON.stringify(summary),/private-|credentialRef|env:SYNTHETIC|example.invalid/);
});

import {samplePNG} from './helpers/image.js';
import {createAIClient} from '../../applications/sdk/src/ai-tasks.ts';

test('image PNG: installed app reads original bytes over the managed bridge after reopening',async t=>{
  const bytes=await samplePNG();
  const f=await fixture(t,async()=>({imageBase64:bytes.toString('base64')}),true);
  const {items,revision}=await f.wb.ai.config('profiles');
  await f.wb.ai.config('profiles',{revision,items:items.map(x=>({...x,imageTimeoutMs:30000}))});
  let instance=await f.launch();
  const sdk=createAIClient({services:{call:(_,method,params)=>f.call(instance,method,params)}});
  const {aiTaskId:id}=await sdk.generateImage({profileId:'test',idempotencyKey:'sample',instruction:'sample',inputs:[]});
  await f.wb.applications.release(instance.id);
  instance=await f.launch();
  for await(const event of sdk.generationEvents(id,{intervalMs:250})){
    if(event.task)assert.equal(event.task.status,'succeeded',JSON.stringify(event.task.error));
  }
  assert.equal((await sdk.readResult(id)).value.size,bytes.length);
  assert.deepEqual(Buffer.from(await sdk.readImage(id)),bytes);
});

test('installed app needs a distinct grant; closed window receives a headless agent.completed notification',async t=>{
  let finish;
  const f=await fixture(t,undefined,true,{openAgent:async()=>({
    threadId:'test-thread',turn:()=>new Promise(resolve=>{finish=resolve}),close:async()=>{}
  })});
  const instance=await f.launch(),appId=instance.appId;
  await assert.rejects(f.call(instance,'agent',['create',{}]),{code:'AI_AGENT_PERMISSION'});
  const resp=await f.post('/api/ai/agent',{action:'grant',ifMatch:null,allow:true,appId,network:false,write:false});
  assert.equal(resp.status,200);
  const {sessionId}=await f.call(instance,'agent',['create',{readOnly:true,network:false,ksf:false}]);
  const {runId}=await f.call(instance,'agent',['submit',{sessionId,wake:true,instruction:'test'}]);
  await f.wb.applications.release(instance.id);
  for(let n=0;n<200&&!finish;n++)await new Promise(done=>setTimeout(done,20));
  finish('{"text":"ready"}');
  for(let n=0;n<200;n++){
    const [session]=await f.wb.ai.agent({appId},'list');
    if(session.archived)break;
    await new Promise(done=>setTimeout(done,20));
  }
  const reopened=await f.launch();
  const [session]=await f.call(reopened,'agent',['list']);
  const run=await f.call(reopened,'agent',['get',{runId}]);
  assert.equal(run.text,'ready');assert.equal(run.wakeFailed,undefined);
  assert.equal(session.archived,true);
});

test('installed app → SDK → real Codex steer → background wake → collect after relaunch',{skip:!process.env.KSF_TEST_AGENT_CLI},async t=>{
  const {createAIClient}=await import('../../applications/sdk/src/ai-tasks.ts');
  const f=await fixture(t,undefined,true,{},process.env.KSF_TEST_AGENT_CLI);
  let instance=await f.launch();
  const appId=instance.appId;
  const agent=createAIClient({services:{call:(_,method,args)=>f.call(instance,method,args)}}).agent;
  assert.equal((await f.post('/api/ai/agent',{action:'grant',ifMatch:null,allow:true,appId})).status,200);
  const {sessionId}=await agent.create({network:false,readOnly:true,ksf:false,limited:true});
  const {runId}=await agent.submit({sessionId,wake:true,timeoutMs:60000,instruction:'请先用 shell 执行 sleep 3。若收到补充材料，请只将其中的 code 作为 text 交付，否则 text 返回 empty。'});
  for(let n=0;n<150;n++){
    const r=await agent.get(runId);
    if(r.finishedAt)assert.fail(r.error??r.status);
    if(r.events.some(e=>e.type==='started'))break;
    await new Promise(done=>setTimeout(done,200));
  }
  const code=String(Date.now());
  await agent.steer(runId,'以这份补充材料为准',[{data:{code}}]);
  await f.wb.applications.release(instance.id);
  for(let n=0;n<350;n++){
    const [s]=await f.wb.ai.agent({appId},'list');
    if(s.archived)break;
    await new Promise(done=>setTimeout(done,200));
  }
  instance=await f.launch();
  const result=await agent.get(runId);
  assert.equal(result.text,code,result.error);
  assert.equal((await agent.list())[0].archived,true);
  assert.equal((await agent.history(sessionId)).length,1);
});

test('installed app upgrade preserves its own Agent session, event cursor and adopted file',async t=>{
  const f=await fixture(t,undefined,true,{openAgent:async({run,session,emit})=>({
    threadId:'same-thread',close:async()=>{},
    async turn(){
      if(session.threadId && run.instruction==='continue')return JSON.stringify({text:session.threadId});
      for(let i=0;i<52;i++)emit('message','m'+i);
      await writeFile(join(run.outDir,'doc.txt'),'content');
      return '{}';
    }
  })});
  let instance=await f.launch();
  const {createAIClient}=await import('../../applications/sdk/src/ai-tasks.ts');
  const agent=createAIClient({services:{call:(_,method,args)=>f.call(instance,method,args)}}).agent;
  assert.equal((await f.post('/api/ai/agent',{action:'grant',ifMatch:null,allow:true,appId:instance.appId})).status,200);
  assert.deepEqual((await agent.describe()).map(g=>[g.connectionId,g.available,g.write,g.profileIds]),[['api',true,false,['test']]]);
  const {sessionId}=await agent.create({network:false,readOnly:true,ksf:false});
  const r=await agent.submit({sessionId,instruction:'start',output:{files:[{name:'doc.txt'}]}});
  const seen=[];
  for await(const e of agent.subscribe(r.runId))if(e.type==='message')seen.push(e.data);
  assert.equal(seen.length,52);
  const adopted=[];
  await assert.rejects(agent.copyFiles(r.runId,async()=>{throw Error('storage full')}),/storage full/);
  assert.equal((await agent.get(r.runId)).acceptedAt,undefined);
  const saved=await agent.copyFiles(r.runId,async(name,bytes)=>{adopted.push([name,Buffer.from(bytes).toString()])});
  assert.deepEqual(adopted,[['doc.txt','content']]);
  await agent.ack(r.runId,saved);
  await f.wb.applications.release(instance.id);
  await f.upgrade();
  instance=await f.launch();
  assert.ok((await agent.get(r.runId)).acceptedAt);
  assert.equal((await agent.run({sessionId,instruction:'continue'})).text,'same-thread');
});

test('installed app selects Gemini through SDK and receives independent agy results',
  {skip:!process.env.KSF_AGY_LIVE_PATH},async t=>{
    const f=await fixture(t);
    const {createAIServiceClient}=await import('../../applications/sdk/src/ai-services.ts');
    const instance=await f.launch();
    const client=createAIServiceClient({services:{call:(service,method,params)=>f.call(instance,method,params)}});
    const agy={id:'agy-local',kind:'agy',enabled:true,concurrency:1,executablePath:process.env.KSF_AGY_LIVE_PATH};
    const before=await f.wb.ai.config('connections');
    await f.wb.ai.config('connections',{revision:before.revision,items:[...before.items,agy]});
    const {models}=await f.wb.ai.checkConnection(agy.id,undefined,true);
    const selected=process.env.KSF_AGY_LIVE_MODELS.split(',');
    const items=selected.map(model=>{
      assert(models.some(m=>m.model===model));
      return {id:model,model,executorId:agy.id,enabled:true,maxAttempts:1,timeoutMs:120000,retryDelayMs:0,maxInputBytes:524288,maxOutputBytes:65536};
    });
    await f.wb.ai.config('profiles',{revision:1,items});
    const {targets}=await client.describe({kind:'task'});
    assert.equal(targets.length,2);
    for(const [i,target] of targets.entries()){
      assert.equal(target.provider,'agy-cli');
      const outputSpec=i?{format:'json',schema:{type:'object',properties:{total:{type:'integer'}},required:['total'],additionalProperties:false}}:{format:'text'};
      const input={profileId:target.profileId,model:target.model,strictProfile:true,idempotencyKey:'agy-'+i,
        instruction:i?'计算材料中的灯具总数，返回 total 整数。':'计算材料中的灯具总数，只输出阿拉伯数字。',
        inputs:[{kind:'text',text:'主卧19盏，客厅24盏'}],outputSpec};
      const preview=await client.tasks.previewTask(input);
      assert.equal(preview.contextBudget.plannedSegments,1);
      assert.equal(await client.tasks.lookup(input.idempotencyKey),null);
      let task=await client.tasks.generate(input);
      const deadline=Date.now()+130000;
      while(['queued','running','retry_wait'].includes(task.status)&&Date.now()<deadline){
        await new Promise(r=>setTimeout(r,250));task=await client.tasks.get(task.aiTaskId);
      }
      assert.equal(task.status,'succeeded',JSON.stringify(task.error));
      assert.equal(task.execution.attempts[0].actualModel,target.model);
      const {value}=await client.tasks.readResult(task.aiTaskId);
      assert.deepEqual(i?value:value.trim(),i?{total:43}:'43');
      t.diagnostic(JSON.stringify({model:target.model,taskId:task.aiTaskId,value,usage:task.usage}));
    }
  });

test('installed app can discover, estimate and generate on a fixed Responses profile',async t=>{
  const f=await fixture(t);
  const instance=await f.launch();
  const {createAIServiceClient}=await import('../../applications/sdk/src/ai-services.ts');
  const client=createAIServiceClient({services:{call:(s,m,p)=>f.call(instance,m,p)}});
  const {targets}=await client.describe({kind:'task',operation:'generate'});
  assert.equal(targets[0].provider,'api');
  assert.equal((await client.describe({kind:'task',operation:'session'})).targets.length,0);
  const {contractVersion,...input}=request;
  const pre=await client.tasks.previewTask(input);
  assert.equal(pre.profileId,input.profileId);
  assert.equal(await client.tasks.lookup(input.idempotencyKey),null);
  const job=await client.tasks.generate(input);
  for await(const e of client.tasks.generationEvents(job.aiTaskId,{intervalMs:250})){
    if(e.task)assert.equal(e.task.output.value,'完成');
  }
  await assert.rejects(client.tasks.generate({...input,idempotencyKey:'override',model:'other'}));
});
