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
async function fixture(t,execute=async()=>({text:'完成'}),useCodex=false){
  const root=await mkdtemp(join(tmpdir(),'ksf-ai-workbench-')),store=join(root,'store');await mkdir(store);
  const manifest={schemaVersion:1,minCoreVersion:'0.3.0',dataStores:[],sdkVersion:1,id:'com.example.ai',version:'1.0.0',name:'AI acceptance',description:'Synthetic service bridge acceptance',window:{entry:'frontend/index.js'},backend:{runtime:'node',lifecycle:'on-demand',entry:'backend/index.mjs'},permissions:[]};
  const bytes=encodePackage(manifest,{'frontend/index.js':file('export function mount(){}'),'backend/index.mjs':file("export function activate(ctx){return{call(method,params){return ctx.services.call('ai',method,params)}}}")});
  const entry={manifest,package:{url:'com.example.ksfapp',sha256:checksum(bytes),size:bytes.length}};await writeFile(join(store,'com.example.ksfapp'),bytes);await writeFile(join(store,'index.json'),JSON.stringify({protocol:'ksf-app-registry-v1',apps:[entry]}));
  const wb=createWorkbenchHTTP(root,{applications:{storeDirectory:store,defaultSource:null},ai:{pollMs:10,executors:{'openai-responses-v1':{execute},codex:{execute}}}});
  const server=createServer((req,res)=>{void wb.handle(req,new URL(req.url,'http://localhost'),(status,body,type)=>{res.writeHead(status,{'content-type':type??'application/json'});res.end(body);}).then(handled=>{if(!handled){res.writeHead(404);res.end();}});});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await wb.close();await rm(root,{recursive:true,force:true});});
  const url=`http://127.0.0.1:${server.address().port}`;
  const session=(await(await fetch(url+'/api/workbench/session')).json()).data;
  async function post(path,input,headers={}){return fetch(url+path,{method:'POST',headers:{origin:url,'x-ksf-token':session.token,'content-type':'application/json',...headers},body:JSON.stringify(input)});}
  async function call(instance,method,params){const response=await post('/api/apps/call',{instanceId:instance.id,method,params});const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error.message),result.error);return result.data;}
  await wb.ai.config('connections',{revision:0,items:[useCodex?{id:'api',kind:'codex',enabled:true,executablePath:process.execPath,concurrency:1}:{id:'api',kind:'api',enabled:true,protocolId:'openai-responses-v1',baseURL:'https://example.invalid/v1',credentialRef:'env:SYNTHETIC',concurrency:1}]});
  await wb.ai.config('profiles',{revision:0,items:[{id:'test',executorId:'api',model:'synthetic',enabled:true,timeoutMs:2000,maxAttempts:1,retryDelayMs:0,maxInputBytes:1000000,maxOutputBytes:4096}]});
  await wb.applications.install({trusted:true,sourceId:'builtin',appId:manifest.id,version:manifest.version,digest:entry.package.sha256});
  const launch=()=>wb.applications.launch(manifest.id,entry.package.sha256);
  return {wb,url,session,post,call,launch};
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
