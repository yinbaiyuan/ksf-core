import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeNodeExecutable} from './helpers/platform.js';
import {createWorkbenchAI} from '../src/services/ai-tasks.js';
import {createAIServiceClient} from '../../applications/sdk/src/ai-services.ts';
const script=`#!/usr/bin/env node
const args=process.argv.slice(2);
if(args[0]==='models'){console.log('gemini-test Test\\nclaude-test Hidden\\ngemini-other Other');process.exit(0)}
if(process.env.KSF_SECRET || args.some(s=>s.includes('canary')) || !args.includes('--sandbox') ||
 !args.includes('--disable-slash-commands') || !args.includes('--no-server') || !args.some(a=>a.includes('command(*)')))process.exit(2);
let raw=''; process.stdin.on('data',c=>raw+=c).on('end',()=>{
 const prompt=JSON.parse(raw).message.content;
 const model=args[args.indexOf('--model')+1];
 const conversation_id='abc';
 const emit=o=>console.log(JSON.stringify(o));
 emit({event:'init',conversation_id,init:{model,permission_mode:'request-review'}});
 if(prompt.includes('preview'))emit({event:'step_update',step_update:{step_type:'agent_response',conversation_id,text_delta:model,state:'DONE'}});
 if(prompt.includes('wait-forever'))return setInterval(()=>{},1000);
 if(prompt.includes('missing-result'))return;
 const end={event:'result',result:{conversation_id,status:prompt.includes('fail-result')?'ERROR':'SUCCESS',response:model,structured_output:{total:43}}};
 emit(end);if(prompt.includes('duplicate-result'))emit(end);
});`;
test('agy SDK discovery, stdin, explicit model, schema, rejection and cancellation',async t=>{
 const root=await mkdtemp(join(tmpdir(),'agy-test-'));
 const executablePath=writeNodeExecutable(join(root,'agy'),script);
 const ai=createWorkbenchAI(root,{pollMs:10,env:{...process.env,KSF_SECRET:'private'}});
 t.after(async()=>{await ai.close();await rm(root,{recursive:true,force:true})});
 const caller={appId:'example.agy'};
 const client=createAIServiceClient({services:{call:(s,m,p)=>ai[m](caller,...JSON.parse(JSON.stringify(p)))}});
 await ai.config('connections',{revision:0,items:[{id:'local',kind:'agy',executablePath,concurrency:1,enabled:true}]});
 const {models}=await ai.checkConnection('local',undefined,true);
 assert.deepEqual(models.map(m=>m.model),['gemini-test','gemini-other']);
 await ai.config('profiles',{revision:0,items:models.map(({model})=>({id:model,model,enabled:true,executorId:'local',timeoutMs:8000,maxAttempts:1,retryDelayMs:0,maxInputBytes:4096,maxOutputBytes:1024}))});
 assert.equal((await ai.describe(caller)).profiles.length,0);
 const catalog=await client.describe({kind:'task'});
 assert.deepEqual(catalog.targets.map(t=>t.provider),['agy-cli','agy-cli']);
 const submit=(key,extra={})=>client.tasks.generate({instruction:key,idempotencyKey:key,profileId:'gemini-test',model:'gemini-other',inputs:[{kind:'text',text:'canary'}],outputSpec:{format:'text'},...extra});
 assert.equal((await client.describe({kind:'task',capabilities:['stream']})).targets.length,2);
 await assert.rejects(submit('invalid-stream',{stream:1}),{code:'AI_REQUEST_INVALID'});
 await assert.rejects(submit('image-stream',{stream:true,outputSpec:{format:'image'}}),{code:'AI_CAPABILITY_UNSUPPORTED'});
 const preview=await submit('preview',{stream:true});
 const events=[];
 for await(const event of client.tasks.generationEvents(preview.aiTaskId,{intervalMs:250}))events.push(event);
 assert.deepEqual(events.map(e=>e.type),['started','text-delta','completed']);
 assert.equal(events[1].text,(await client.tasks.readResult(preview.aiTaskId)).value);
 assert.equal(events[0].attemptId,events[1].attemptId);
 async function finish(task){
  for(let i=0;i<450;i++){
   const t=await client.tasks.get(task.aiTaskId);
   if(!['running','queued','retry_wait'].includes(t.status)&&t.stopState!=='pending')return t;
   await new Promise(r=>setTimeout(r,20));
  }
  assert.fail('timeout');
 }
 const first=await finish(await submit('plain'));
 assert.equal(first.status,'succeeded',JSON.stringify(first.error));
 assert.equal((await client.tasks.readResult(first.aiTaskId)).value,'gemini-other');
 const j=await finish(await submit('json',{outputSpec:{format:'json',schema:{type:'object',properties:{total:{type:'integer'}},required:['total'],additionalProperties:false}}}));
 assert.deepEqual((await client.tasks.readResult(j.aiTaskId)).value,{total:43});
 await assert.rejects(submit('unknown',{model:'gemini-unlisted'}),{code:'AI_MODEL_UNAVAILABLE'});
 for(const key of ['missing-result','duplicate-result','fail-result'])assert.equal((await finish(await submit(key))).status,'failed');
 const wait=await submit('wait-forever');
 await new Promise(r=>setTimeout(r,300));
 await client.tasks.cancel(wait.aiTaskId);
 assert.equal((await finish(wait)).status,'cancelled');
});

test('long agy messages preserve multilingual text and reject unbounded segmentation',async()=>{
 const {splitTask,agyPartBytes}=await import('../src/ai-tasks/executors/agy-vision.js');
 const input='x'.repeat(agyPartBytes-1)+'🌙'.repeat(60000)+'末尾';
 const pieces=splitTask(input);
 assert.equal(pieces.join(''),input);
 assert.ok(pieces.length===3&&pieces.every(p=>Buffer.byteLength(p)<=agyPartBytes));
 assert.throws(()=>splitTask('a'.repeat(10*agyPartBytes+1)),{code:'AI_INPUT_TOO_LARGE'});
});

test('agy preflight includes JSON escaping, caps segments, and retains failed usage',async t=>{
  const root=await mkdtemp(join(tmpdir(),'agy-account-'));
  const executablePath=writeNodeExecutable(join(root,'agy'),`#!/usr/bin/env node
if(process.argv[2]==='models'){console.log('gemini-test Test');process.exit(0)}
let n=0;
const emit=v=>console.log(JSON.stringify({jsonrpc:'2.0',...v}));
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const {id,method}=JSON.parse(line);
 let result={};
 if(method==='initialize')result.protocolVersion=1;
 if(method==='session/new')result={sessionId:'s',models:{availableModels:[{modelId:'gemini-test'}]},modes:{currentModeId:'default'}};
 if(method==='session/prompt'){
   n++;
   emit({method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:n===3?'OK':'ACK'}}}});
   result={stopReason:'end_turn',usage:{inputTokens:100,outputTokens:10,totalTokens:110,cachedReadTokens:5}};
 }
 emit({id,result});
});`);
  const ai=createWorkbenchAI(root,{pollMs:10});
  t.after(async()=>{await ai.close();await rm(root,{recursive:true,force:true})});
  const caller={appId:'example.parts'};
  const client=createAIServiceClient({services:{call:(_,m,p)=>ai[m](caller,...JSON.parse(JSON.stringify(p)))}});
  await ai.config('connections',{revision:0,items:[{id:'local',kind:'agy',executablePath,concurrency:1,enabled:true}]});
  const base={id:'plan',model:'gemini-test',executorId:'local',timeoutMs:8000,maxAttempts:1,retryDelayMs:0,maxInputBytes:1310720,maxOutputBytes:4096,enabled:true};
  await ai.config('profiles',{revision:0,items:[base,{...base,id:'other',model:'gemini-other'}]});
  const c=client.tasks;
  const req=(idempotencyKey,text)=>({profileId:'plan',instruction:'test',idempotencyKey,outputSpec:{format:'text'},inputs:[{kind:'text',text}]});
  const q=req('escape','"'.repeat(80000));
  const pre=await c.previewTask(q);
  assert.equal(pre.contextBudget.plannedSegments,2);
  assert.ok(pre.warnings.includes('AI_CONTEXT_SEGMENTED'));
  assert.equal(await c.lookup('escape'),null);
  assert.equal((await client.describe({operation:'session',kind:'task'})).targets.length,0);
  assert.equal((await client.describe({operation:'generate',kind:'task'})).targets.length,2);
  await assert.rejects(c.generate({...q,model:'gemini-other',strictProfile:true}),{code:'AI_PROFILE_MISMATCH'});
  assert.ok((await c.previewTask({...q,model:'gemini-other'})).warnings.includes('AI_MODEL_OVERRIDE_INHERITS_PROFILE'));
  await assert.rejects(c.generate({...q,limits:{maxSegments:1}}),{code:'AI_INPUT_TOO_LARGE'});
  await assert.rejects(c.generate(req('excess','"'.repeat(750000))),{code:'AI_INPUT_TOO_LARGE'});
  assert.equal(await c.lookup('excess'),null);
  async function run(q){
    const job=await c.generate(q);
    for await(const event of c.generationEvents(job.aiTaskId,{intervalMs:250}))if(event.task)return event.task;
  }
  const bad=await run(req('partial','a'.repeat(450000)));
  assert.equal(bad.error.code,'AI_CONTEXT_INCOMPLETE');
  assert.equal(bad.execution.attempts[0].failedPart,3);
  assert.equal(bad.usage.partial,true);assert.equal(bad.usage.inputTokens,300);
  assert.equal(bad.execution.attempts[0].cachedReadTokens,15);
  const ok=await run({...req('two','a'.repeat(300000)),limits:{maxOutputBytes:2}});
  assert.equal(ok.output.value,'OK');assert.equal(ok.execution.attempts[0].contextParts,3);
});
