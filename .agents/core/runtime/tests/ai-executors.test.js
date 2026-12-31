import {appServerSource} from './helpers/app-server.js';
import {writeNodeExecutable,testEndpoint} from './helpers/platform.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAITaskService } from '../src/ai-tasks/service.js';
import { createResponsesExecutor } from '../src/ai-tasks/executors/api-text.js';
import { createCodexExecutor } from '../src/ai-tasks/executors/codex.js';
import { runCodex } from '../src/ai-tasks/executors/codex-run.js';
import fsPromises from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { createTranscriptionExecutor } from '../src/ai-tasks/executors/api-transcription.js';

const caller={appId:'example.adapter'};
const connection={id:'api',kind:'api',enabled:true,protocolId:'openai-responses-v1',baseURL:'https://example.invalid/v1',credentialRef:'env:SYNTHETIC_AI_KEY',concurrency:1};
const profile={id:'test',executorId:'api',enabled:true,model:'synthetic-model',timeoutMs:2000,maxAttempts:1,retryDelayMs:10,maxInputBytes:1000000,maxOutputBytes:4096};
const request=(extra={})=>({contractVersion:'ai-task-v1',idempotencyKey:'one',profileId:'test',instruction:'仅整理输入',inputs:[{kind:'text',text:'虚构材料'}],outputSpec:{format:'text'},...extra});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(service,id,status='succeeded',budgetMs=5000){const end=Date.now()+budgetMs;let task;do{task=await service.get(caller,id);if(task.status===status)return task;if(['failed','reconciling'].includes(task.status)&&task.status!==status)assert.fail(JSON.stringify(task));await delay(10);}while(Date.now()<end);assert.fail('timeout '+JSON.stringify(task));}
async function fixture(t,{fetcher,kind='api',executablePath,protocolId='openai-responses-v1',environment={SYNTHETIC_AI_KEY:'fixture-never-persist'},timeoutMs=profile.timeoutMs}={}){
  const root=await mkdtemp(join(tmpdir(),'ksf-ai-adapter-'));
  const service=createAITaskService(root,{pollMs:10,env:{...process.env,...environment},executors:{'openai-responses-v1':createResponsesExecutor({fetcher}),'openai-transcription-v1':createTranscriptionExecutor({fetcher}),codex:createCodexExecutor()}});
  t.after(async()=>{await service.close();await rm(root,{recursive:true,force:true});});
  await service.config('connections',{revision:0,items:[kind==='api'?{...connection,protocolId}:{id:'api',kind:'codex',enabled:true,executablePath,concurrency:1}]});
  await service.config('profiles',{revision:0,items:[{...profile,timeoutMs}]});return{root,service};
}
const response=body=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
test('C11/C12 fixture: Responses maps complete text, identity and usage without saving raw reasoning or credentials',async t=>{
  let submitted;const f=await fixture(t,{fetcher:async(url,options)=>{assert.equal(url,'https://example.invalid/v1/responses');assert.equal(options.redirect,'error');submitted=JSON.parse(options.body);return response({id:'resp_fixture',status:'completed',model:'actual-fixture',usage:{input_tokens:12,output_tokens:3},output:[{type:'reasoning',summary:[{text:'must-not-be-saved'}]},{type:'message',content:[{type:'output_text',text:'完成'}]}]});}});
  const accepted=await f.service.submit(caller,request());const done=await wait(f.service,accepted.aiTaskId);assert.equal(done.output.value,'完成');assert.equal(done.usage.inputTokens,12);assert.equal(done.execution.attempts[0].providerResponseId,'resp_fixture');assert.equal(submitted.store,false);assert.deepEqual(submitted.tools,[]);
  const disk=await readFile(join(f.root,'.agents/user-data/ai/tasks',accepted.aiTaskId+'.json'),'utf8');assert.ok(!disk.includes('must-not-be-saved'));assert.ok(!disk.includes('fixture-never-persist'));
});
for(const [name,body,code] of [['refusal',{status:'completed',output:[{type:'message',content:[{type:'refusal',refusal:'raw'}]}]},'AI_PROVIDER_REFUSED'],['incomplete',{status:'incomplete',output:[]},'AI_OUTPUT_INCOMPLETE'],['tool',{status:'completed',output:[{type:'function_call',name:'unsafe'}]},'AI_TOOL_UNSUPPORTED'],['protocol',{hello:'world'},'AI_PROTOCOL_INVALID']]){
  test('C11/C12 fixture: '+name+' never becomes an empty success',async t=>{const f=await fixture(t,{fetcher:async()=>response(body)});const accepted=await f.service.submit(caller,request());const done=await wait(f.service,accepted.aiTaskId,'failed');assert.equal(done.error.code,code);assert.equal(done.output,null);});
}
test('C12 fixture: lost POST response is unknown and never blindly retried',async t=>{
  let calls=0;const f=await fixture(t,{fetcher:async()=>{calls++;throw new Error('raw network token=fixture-never-persist');}});const accepted=await f.service.submit(caller,request());const done=await wait(f.service,accepted.aiTaskId,'failed');assert.equal(done.error.outcomeUnknown,true);assert.equal(done.execution.attempts[0].stopConfirmed,true);assert.equal(done.error.code,'AI_EXECUTION_UNKNOWN');assert.ok(!JSON.stringify(done).includes('fixture-never-persist'));await delay(50);assert.equal(calls,1);
});
test('API auth failure is known and safe; missing environment credentials cause no network request',async t=>{
  let calls=0;const f=await fixture(t,{environment:{SYNTHETIC_AI_KEY:''},fetcher:async()=>{calls++;return new Response('',{status:401});}});const accepted=await f.service.submit(caller,request());const done=await wait(f.service,accepted.aiTaskId,'failed');assert.equal(done.error.code,'AI_AUTH_REQUIRED');assert.equal(calls,0);assert.equal(done.execution.attempts[0].stopConfirmed,true);
});
test('transcription adapter uses multipart audio and leaves unsupported speaker/timestamp data null',async t=>{
  let submitted;const f=await fixture(t,{protocolId:'openai-transcription-v1',fetcher:async(url,options)=>{assert.equal(url,'https://example.invalid/v1/audio/transcriptions');submitted=options.body;return response({text:'虚构转写'});}});
  const audio=await f.service.upload(caller,{name:'test.wav',mimeType:'audio/wav'},[Buffer.from('synthetic-no-real-audio')]);
  const accepted=await f.service.submit(caller,request({inputs:[{kind:'material',materialId:audio.materialId,sha256:audio.sha256}],requirements:['audio-transcription'],outputSpec:{format:'json',schema:{type:'object',additionalProperties:false,properties:{text:{type:'string'},segments:{type:'null'},speakers:{type:'null'}},required:['text','segments','speakers']}}}));
  const done=await wait(f.service,accepted.aiTaskId);assert.deepEqual(done.output.value,{text:'虚构转写',segments:null,speakers:null});assert.equal(submitted.get('model'),'synthetic-model');assert.equal(submitted.get('file').name,'test.wav');assert.equal(done.warnings.length,1);
});
async function fakeCLI(t,mode='success'){
  const dir=await mkdtemp(join(tmpdir(),'ksf-fake-cli-'));t.after(()=>rm(dir,{recursive:true,force:true}));const path=join(dir,'codex');
  const source=appServerSource({scenario:mode});
  return writeNodeExecutable(path,source);
}
test('C13 fixture: managed CLI worker decodes completion, saves final output and strips raw reasoning',{skip:process.platform!=='darwin'},async t=>{
  const executablePath=await fakeCLI(t);const f=await fixture(t,{kind:'codex',executablePath,timeoutMs:30000});const accepted=await f.service.submit(caller,request());const done=await wait(f.service,accepted.aiTaskId,'succeeded',15000);assert.equal(done.output.value,'完成');assert.equal(done.execution.attempts[0].nativeSessionId,'synthetic-session');assert.match(done.execution.attempts[0].cliVersion,/0.178.0/);assert.equal(done.usage.inputTokens,10);
  const data=await readFile(join(f.root,'.agents/user-data/ai/tasks',done.aiTaskId+'.json'),'utf8');assert.ok(!data.includes('private-synthetic-reasoning'));
});
test('C14 fixture: cancellation stops only the owned worker and reports actual settlement separately',{skip:process.platform!=='darwin'},async t=>{
  const executablePath=await fakeCLI(t,'hang');const f=await fixture(t,{kind:'codex',executablePath,timeoutMs:30000});const accepted=await f.service.submit(caller,request());
  // A PID is published before a native launcher has started its CLI child.
  // Observe the CLI's own event before testing cancellation of active work.
  const readyBy=Date.now()+15000;let running;do{running=await f.service.get(caller,accepted.aiTaskId);if(running.execution.attempts[0]?.nativeSessionId)break;await delay(10);}while(Date.now()<readyBy);
  assert.equal(running.execution.attempts[0]?.nativeSessionId,'synthetic-session');assert.ok(running.execution.attempts[0].pid);
  const cancelled=await f.service.cancel(caller,accepted.aiTaskId);assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.execution.attempts[0].stopConfirmed,false);
  const stoppedBy=Date.now()+10000;let settled;do{settled=await f.service.get(caller,accepted.aiTaskId);if(settled.execution.attempts[0].stopConfirmed)break;await delay(10);}while(Date.now()<stoppedBy);
  assert.equal(settled.execution.attempts[0].stopConfirmed,true);assert.equal(settled.output,null);
});
for(const phase of ['before preparation','during preparation'])test('cancelled CLI never launches '+phase,{skip:process.platform!=='darwin'},async t=>{
  const executablePath=await fakeCLI(t),controller=new AbortController();let identities=0;
  const original=fsPromises.mkdtemp;let release,ready;
  const gate=new Promise(resolve=>{release=resolve;}),entered=new Promise(resolve=>{ready=resolve;});
  if(phase==='before preparation')controller.abort();
  else {
    fsPromises.mkdtemp=async(...args)=>{const directory=await original(...args);if(String(args[0]).includes('ksf-ai-codex-')){t.after(()=>rm(directory,{recursive:true,force:true}));ready();await gate;}return directory;};
    syncBuiltinESMExports();
  }
  const pending=runCodex({executablePath,prompt:'synthetic cancellation',maxOutputBytes:4096},{signal:controller.signal,onIdentity:async()=>{identities++;}});
  try {
    if(phase==='during preparation'){await Promise.race([entered,pending.then(()=>assert.fail('CLI finished before the preparation barrier.'))]);controller.abort();release();}
    await assert.rejects(pending,{code:'AI_EXECUTION_TIMEOUT'});
    assert.equal(identities,0,'A cancelled preparation must not spawn a CLI process.');
  } finally {release();fsPromises.mkdtemp=original;syncBuiltinESMExports();await pending.catch(()=>{});}
});

test('P5 third: incomplete Responses still account for usage and the reported model',async t=>{
  const f=await fixture(t,{fetcher:async()=>response({status:'incomplete',model:'served-model',
    usage:{input_tokens:19,output_tokens:4},output:[]})});
  const job=await f.service.submit(caller,request());
  const done=await wait(f.service,job.aiTaskId,'failed');
  assert.equal(done.error.code,'AI_OUTPUT_INCOMPLETE');
  const {total,history}=await f.service.activity({});
  assert.deepEqual([total.inputTokens,total.outputTokens,total.covered,history[0].model],[19,4,1,'served-model']);
});

test('P5 third: malformed upstream metadata cannot become monitor fields',async t=>{
  const f=await fixture(t,{fetcher:async()=>response({status:'completed',model:{text:'private-model'},
    usage:{input_tokens:{text:'private-tokens'},output_tokens:4},
    output:[{type:'message',content:[{type:'output_text',text:'ok'}]}]})});
  const job=await f.service.submit(caller,request());
  const done=await wait(f.service,job.aiTaskId);
  const report=await f.service.activity({});
  assert.equal(report.history[0].model,profile.model);
  assert.deepEqual([report.total.inputTokens,report.total.outputTokens,report.total.covered],[null,4,0]);
  assert.doesNotMatch(JSON.stringify([done.usage,report,await f.service.monitorSnapshot(),await f.service.adminGet(job.aiTaskId)]),/private-/);
});

test('Codex settings list only visible models, page through metadata and never start a turn',{skip:process.platform!=='darwin'},async t=>{
  const executablePath=await fakeCLI(t,'catalog');
  const f=await fixture(t,{kind:'codex',executablePath});
  const {models}=await f.service.checkConnection('api',undefined,true);
  assert.deepEqual(models.map(m=>m.model),['first','second']);
  assert.deepEqual(models[0],{model:'first',name:'First',isDefault:true,efforts:['medium','xhigh','persistent'],defaultEffort:'medium'});
  assert.equal(models[1].isDefault,false);
});

test('Codex expanded effort survives configuration, dispatch and receipt',{skip:process.platform!=='darwin'},async t=>{
  const executablePath=await fakeCLI(t);
  const f=await fixture(t,{kind:'codex',executablePath,timeoutMs:30000});
  await f.service.config('profiles',{revision:1,items:[{...profile,timeoutMs:30000,reasoningEffort:'ultra'}]});
  const task=await f.service.submit(caller,request({generation:{reasoningEffort:'persistent'}}));
  const done=await wait(f.service,task.aiTaskId,'succeeded',15000);
  assert.equal(done.execution.attempts[0].actualReasoningEffort,'persistent');
});

test('an unknown 503 releases the only local API slot without retrying the POST',async t=>{
  let calls=0;
  const f=await fixture(t,{fetcher:async()=>++calls===1?new Response(null,{status:503}):
    response({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'ok'}]}]})});
  const first=await f.service.submit(caller,request());
  const lost=await wait(f.service,first.aiTaskId,'failed');
  assert.equal(lost.error.outcomeUnknown,true);
  assert.equal(lost.execution.attempts[0].stopConfirmed,true);
  assert.equal((await f.service.submit(caller,request())).aiTaskId,first.aiTaskId);
  const next=await f.service.submit(caller,request({idempotencyKey:'next'}));
  assert.equal((await wait(f.service,next.aiTaskId)).status,'succeeded');
  assert.equal(calls,2);
});
