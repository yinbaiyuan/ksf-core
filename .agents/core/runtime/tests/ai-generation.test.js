import {appServerSource} from './helpers/app-server.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile, mkdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {writeNodeExecutable} from './helpers/platform.js';
import {createWorkbenchAI} from '../src/services/ai-tasks.js';
import {supportedCodexVersion} from '../src/ai-tasks/executors/codex-compatibility.js';
import {outputValue} from '../src/ai-tasks/schema.js';

const caller = {appId:'example.generation'};
const request = (instruction, extra={}) => ({
  contractVersion:'ai-task-v1',idempotencyKey:instruction,profileId:'base',instruction,
  inputs:[{kind:'text',text:'explicit-only'}],outputSpec:{format:'text'},generation:{},...extra,
});
const json = {format:'json',schema:{type:'object',properties:{v:{type:['string','null']}},required:['v'],additionalProperties:false}};
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function finish(ai,id) {
  for(let i=0;i<500;i++) {
    const task=await ai.get(caller,id);
    if(!['queued','running','retry_wait'].includes(task.status) && task.stopState!=='pending') return task;
    await delay(20);
  }
  assert.fail('task never settled');
}
async function fixture(t,login=true,paths={}) {
  const root=await mkdtemp(join(tmpdir(),'ksf-ai-generation-'));
  paths.root=root;
  const home=join(root,'.codex');
  await mkdir(home);
  await writeFile(join(home,'AGENTS.md'),'UNREFERENCED-CANARY');
  await writeFile(join(home,'auth.json'),'synthetic');
  const executablePath=writeNodeExecutable(join(root,'fixture'),appServerSource({login,scenario:paths.scenario??'generate'}));
  const ai=createWorkbenchAI(root,{pollMs:10,env:{...process.env,HOME:root,OPENAI_API_KEY:'canary'}});
  t.after(async()=>{await ai.close();await rm(root,{recursive:true,force:true});});
  await ai.config('connections',{revision:0,items:[{id:'cli',kind:'codex',enabled:true,executablePath,concurrency:1}]});
  await ai.config('profiles',{revision:0,items:['base','second'].map(id=>({id,model:paths.useDefault?undefined:id,executorId:'cli',enabled:true,reasoningEffort:'low',maxAttempts:paths.maxAttempts??1,retryDelayMs:0,timeoutMs:8000,maxInputBytes:paths.maxInputBytes??65536,maxOutputBytes:paths.maxOutputBytes??4096}))});
  return ai;
}

test('only the selected App Server build is admitted',()=>{
  const v='codex-cli 0.178.0';
  assert(supportedCodexVersion(v,'darwin'));
  for(const other of [v+'-alpha','codex-cli 0.178.1','codex-cli 0.179.0'])assert(!supportedCodexVersion(other,'darwin'));
  assert(!supportedCodexVersion(v,'win32'));
  assert.deepEqual(outputValue('{"v":null}',json,128),{v:null});
});
const mac={skip:process.platform!=='darwin'};
test('isolated generation, precedence, real deltas, no invented usage',mac,async t=>{
  const ai=await fixture(t);
  const task=await ai.submit(caller,request('delta',{generation:{defaults:{model:'second',reasoningEffort:'medium'},reasoningEffort:'high'}}));
  const final=await finish(ai,task.aiTaskId);
  assert.equal(final.status,'succeeded',JSON.stringify(final.error));
  assert.equal(final.execution.model,'second');
  assert.equal(final.execution.reasoningEffort,'high');
  assert.equal(final.execution.attempts[0].actualModel,'second');
  assert.equal(final.execution.attempts[0].actualReasoningEffort,'high');
  assert.equal(final.validation,'passed');
  assert.equal(final.usage,null);
  assert.equal(final.execution.attempts[0].streamMode,'delta');
  const {events}=await ai.events(caller,task.aiTaskId);
  assert.equal(events.filter(e=>e.type==='text-delta').map(e=>e.text).join(''),'真实');
  await assert.rejects(ai.events({appId:'other'},task.aiTaskId),{code:'AI_TASK_NOT_FOUND'});
  await assert.rejects(ai.submit(caller,request('no',{generation:{model:'unlisted'}})),{code:'AI_MODEL_UNAVAILABLE'});
  await assert.rejects(ai.submit(caller,request('no',{executionGrant:{}})),{code:'AI_CAPABILITY_UNSUPPORTED'});
  const {aiTaskId}=await ai.submit(caller,request('empty',{outputSpec:json}));
  const empty=await finish(ai,aiTaskId);
  assert.deepEqual(empty.output.value,{v:null});
  assert.equal(empty.execution.model,'base');
  assert.equal(empty.execution.reasoningEffort,'low');
  assert.equal(empty.execution.attempts[0].streamMode,'final-only');
  assert(!(await ai.events(caller,aiTaskId)).events.some(e=>e.type==='text-delta'));
});
test('failure classes preserve diagnostics without raw messages',mac,async t=>{
  const ai=await fixture(t);
  for(const [mode,code] of Object.entries({wrongTurn:'AI_CLI_PROTOCOL_INVALID',invalid:'AI_OUTPUT_JSON_INVALID',wrong:'AI_OUTPUT_SCHEMA_MISMATCH',missing:'AI_OUTPUT_MISSING',tool:'AI_TOOL_UNSUPPORTED',model:'AI_MODEL_UNAVAILABLE',refused:'AI_CLI_REFUSED',wait:'AI_EXECUTION_TIMEOUT'})) {
    const task=await ai.submit(caller,request(mode,{outputSpec:json,limits:{timeoutMs:mode==='wait'?1000:8000}}));
    const final=await finish(ai,task.aiTaskId);
    assert.equal(final.error?.code,code,JSON.stringify(final));
    assert.equal(final.output,null);
    if(['refused','wait'].includes(mode)){
      const attempt=final.execution.attempts[0];
      assert.equal(attempt.actualModel,'base');
      assert.equal(attempt.actualReasoningEffort,'low');
      assert.equal(attempt.usage.inputTokens,70);
      assert.equal(attempt.usage.outputTokens,20);
      assert.deepEqual(final.usage,attempt.usage);
    }
    assert(!JSON.stringify(final).includes('private-info'));
  }
});
test('login failure prevents execution',mac,async t=>{
  const ai=await fixture(t,false);
  const task=await ai.submit(caller,request('auth'));
  assert.equal((await finish(ai,task.aiTaskId)).error.code,'AI_AUTH_REQUIRED');
});
test('cancel exposes pending before confirmed exit',mac,async t=>{
  const paths={};
  const ai=await fixture(t,true,paths);
  const {aiTaskId}=await ai.submit(caller,request('wait'));
  for(let i=0;i<200;i++){
    if((await ai.get(caller,aiTaskId)).execution.attempts[0]?.nativeSessionId)break;
    await delay(20);
  }
  assert.equal((await ai.cancel(caller,aiTaskId)).stopState,'pending');
  const stopped=await finish(ai,aiTaskId);
  assert.equal(stopped.stopState,'confirmed');
  assert.equal(stopped.usage.inputTokens,70);
  assert.equal(stopped.execution.attempts[0].usage.outputTokens,20);
  assert.equal(await readFile(join(paths.root,'interrupt'),'utf8'),'ack');
});
test('server loss after a message without turn completion never commits or replays it',mac,async t=>{
  const ai=await fixture(t);
  const {aiTaskId}=await ai.submit(caller,request('crash'));
  const final=await finish(ai,aiTaskId);
  assert.equal(final.status,'failed');
  assert.equal(final.error.outcomeUnknown,true);
  assert.equal(final.execution.attempts[0].executionOutcome,'unknown');
  assert.equal(final.execution.attempts[0].stopConfirmed,true);
  assert.equal(final.usage.inputTokens,70);
  await ai.cancel(caller,aiTaskId);
  const next=await ai.submit(caller,request('next'));
  assert.equal((await finish(ai,next.aiTaskId)).status,'succeeded');
  assert.equal(final.error.code,'AI_EXECUTION_UNKNOWN');
  assert.equal(final.output,null);
  assert.equal(final.execution.attempts.length,1);
  assert.equal((await ai.submit(caller,request('crash'))).aiTaskId,aiTaskId);
});
for(const [scenario,code] of [['wrongModel','AI_MODEL_CONFLICT'],['wrongEffort','AI_REASONING_CONFLICT']]){
  test('no turn is submitted on '+scenario,mac,async t=>{
    const paths={scenario};
    const ai=await fixture(t,true,paths);
    const task=await ai.submit(caller,request('conflict'));
    const final=await finish(ai,task.aiTaskId);
    assert.equal(final.status,'failed');
    assert.equal(final.error.code,code);
    assert.equal(final.usage,null);
    const [row]=(await ai.activity({})).history;
    assert.equal(row.issue,'模型配置');
    assert.equal(row.reasoningEffort,scenario==='wrongEffort'?'medium':'low');
    assert.equal(row.model,scenario==='wrongModel'?'other':'base');
    await assert.rejects(readFile(join(paths.root,'submitted')),{code:'ENOENT'});
  });
}
for(const mode of ['comment','late'])test(mode+' commentary is excluded from preview and committed text',mac,async t=>{
  const ai=await fixture(t);
  const task=await ai.submit(caller,request(mode));
  const final=await finish(ai,task.aiTaskId);
  const {events}=await ai.events(caller,task.aiTaskId);
  assert.equal(final.output.value,'完成');
  assert.deepEqual(events.filter(x=>x.type==='text-delta').map(x=>x.text),['完成']);
});
for(const useDefault of [true,false])test('mid-turn reroute records the provider choice, default='+useDefault,mac,async t=>{
  const ai=await fixture(t,true,{useDefault,maxAttempts:2});
  const task=await ai.submit(caller,request('reroute'));
  const final=await finish(ai,task.aiTaskId);
  const [attempt]=final.execution.attempts;
  assert.equal(final.execution.attempts.length,1);
  assert.equal(final.execution.model,useDefault?null:'base');
  assert.equal(attempt.actualModel,'other');
  assert.deepEqual(attempt.modelReroutes,[{fromModel:useDefault?'default':'base',toModel:'other'}]);
  assert.ok(final.warnings.includes('AI_MODEL_REROUTED'));
  if(useDefault)assert.equal(final.status,'succeeded');
  else {
    assert.equal(final.error.code,'AI_MODEL_CONFLICT');
    assert.equal(final.output,null);
  }
});
for(const cancel of [true,false])test('interrupt ack without terminal turn, cancel='+cancel,mac,async t=>{
  const paths={maxAttempts:2};
  const ai=await fixture(t,true,paths);
  const {aiTaskId}=await ai.submit(caller,request('lost',{limits:{timeoutMs:cancel?8000:2000}}));
  if(cancel){
    for(let n=0;n<200;n++){
      if((await ai.events(caller,aiTaskId)).events.some(e=>e.type==='text-delta'))break;
      await delay(20);
    }
    await ai.cancel(caller,aiTaskId);
  }
  const final=await finish(ai,aiTaskId);
  assert.equal(await readFile(join(paths.root,'interrupt'),'utf8'),'ack');
  assert.equal(final.status,cancel?'cancelled':'failed');
  if(cancel)assert.equal(final.stopState,'confirmed');
  assert.equal(final.error.outcomeUnknown,true);
  assert.equal(final.execution.attempts.length,1);
  assert.equal(final.execution.attempts[0].executionOutcome,'unknown');
  assert.equal(final.execution.attempts[0].stopConfirmed,true);
  assert.equal(final.output,null);
  const next=await ai.submit(caller,request('next'));
  assert.equal((await finish(ai,next.aiTaskId)).status,'succeeded');
});
for(const mode of ['usage','partial'])test('retry usage uses latest thread totals once, '+mode,mac,async t=>{
  const ai=await fixture(t,true,{maxAttempts:2});
  const {aiTaskId}=await ai.submit(caller,request(mode,{outputSpec:json}));
  const final=await finish(ai,aiTaskId);
  assert.equal(final.status,'succeeded',JSON.stringify(final.error));
  assert.equal(final.execution.attempts.length,2);
  assert.equal(final.execution.attempts[0].lastRequestUsage.inputTokens,70);
  assert.equal(final.execution.attempts[0].usage.inputTokens,170);
  assert.equal(final.usage.inputTokens,mode==='usage'?340:170);
  assert.equal(final.usage.outputTokens,mode==='usage'?80:40);
  assert.equal(final.usage.partial,mode==='partial');
  assert.equal(final.usage.cost,null);
});
test('business keys round trip through submit and lookup before and after restart',mac,async t=>{
  const paths={};
  const ai=await fixture(t,true,paths);
  const ids=new Map();
  for(const key of ['draft:A:v2','文案A2','a'.repeat(129),'b'.repeat(256)]){
    const {aiTaskId}=await ai.submit(caller,request('ok',{idempotencyKey:key}));
    assert.equal((await finish(ai,aiTaskId)).status,'succeeded');
    assert.equal((await ai.lookup(caller,key)).aiTaskId,aiTaskId);
    ids.set(key,aiTaskId);
  }
  for(const key of ['', 'z'.repeat(257)]){
    await assert.rejects(ai.lookup(caller,key),{code:'AI_REQUEST_INVALID'});
    await assert.rejects(ai.submit(caller,request('ok',{idempotencyKey:key})),{code:'AI_REQUEST_INVALID'});
  }
  await ai.close();
  const reopened=createWorkbenchAI(paths.root);
  try{
    for(const [key,id] of ids){
      assert.equal((await reopened.lookup(caller,key)).aiTaskId,id);
      assert.equal(await reopened.lookup({appId:'other'},key),null);
    }
  }finally{await reopened.close();}
});
test('completed turn survives timeout while reaping its private server',mac,async t=>{
  const ai=await fixture(t);
  const {aiTaskId}=await ai.submit(caller,request('slowClose',{limits:{timeoutMs:1300}}));
  const final=await finish(ai,aiTaskId);
  assert.equal(final.status,'succeeded',JSON.stringify(final.error));
  assert.equal(final.output.value,'done');
  const [a]=final.execution.attempts;
  assert.equal(a.completedInTime,true);
  assert.equal(a.stopConfirmed,true);
  assert.ok(Date.parse(a.finishedAt)-a.turnCompletedAt>=1300);
});
test('preflight counts assembled Unicode input and rejects before queueing',mac,async t=>{
  const ai=await fixture(t,true,{maxInputBytes:16*1024*1024});
  assert.equal((await ai.describe(caller)).profiles[0].limits.maxPromptChars,1048576);
  async function ref(text){
    const {materialId,sha256}=await ai.register(caller,{name:'a',mimeType:'text/plain'},text);
    return {kind:'material',materialId,sha256};
  }
  const ascii=await ref('a'.repeat(524288)),emoji=await ref('🌅'.repeat(131072));
  for(const n of [2,17]){
    const key='oversize'+n;
    await assert.rejects(ai.submit(caller,request(key,{inputs:Array(n).fill(ascii)})),{code:'AI_INPUT_TOO_LARGE'});
    assert.equal(await ai.lookup(caller,key),null);
  }
  const inputs=[{kind:'text',text:'explicit-only'},...Array(5).fill(emoji)];
  const a=await ai.submit(caller,request('unicode',{inputs}));
  assert.equal((await finish(ai,a.aiTaskId)).status,'succeeded');
});
test('long text is independent of chunk size and protocol and text limits stay distinct',mac,async t=>{
  const ai=await fixture(t,true,{maxOutputBytes:524288});
  for(const mode of ['fine','coarse']){
    const a=await ai.submit(caller,request(mode));
    const final=await finish(ai,a.aiTaskId);
    assert.equal(final.status,'succeeded',JSON.stringify(final.error));
    assert.equal(final.output.value,'字'.repeat(40000));
    const {events}=await ai.events(caller,a.aiTaskId);
    assert.equal(events.filter(x=>x.type==='text-delta').map(x=>x.text).join(''),final.output.value);
  }
  for(const [mode,code] of [['coarse','AI_OUTPUT_INVALID'],['frameLimit','AI_CLI_FRAME_LIMIT'],['streamLimit','AI_CLI_STREAM_LIMIT']]){
    const a=await ai.submit(caller,request(mode,{idempotencyKey:code,limits:{maxOutputBytes:4096}}));
    assert.equal((await finish(ai,a.aiTaskId)).error.code,code);
  }
});

test('a copied profile with a Chinese ID survives discovery, submission and execution',mac,async t=>{
  const ai=await fixture(t);
  const {revision,items}=await ai.config('profiles');
  const profileId='codex-6.3-Astra-中';
  const copy={...items[0],id:profileId,model:'gpt-6.3-astra',reasoningEffort:'medium'};
  await ai.config('profiles',{revision,items:[...items,copy]});
  const after=await ai.config('profiles');
  assert.deepEqual(after.items,[...items,copy]);
  assert.ok((await ai.describe(caller)).profiles.some(p=>p.id===profileId));
  const task=await ai.submit(caller,request('success',{profileId}));
  const result=await finish(ai,task.aiTaskId);
  assert.equal(result.status,'succeeded');
  assert.equal(result.execution.profileId,profileId);
  assert.equal(result.execution.attempts[0].actualModel,copy.model);
  assert.equal(result.execution.attempts[0].actualReasoningEffort,'medium');
});

// P1–P5: follow the same session turn through the SDK, queue, App Server and management surfaces.
test('queued session keeps its selection through rename, deletion, restart and delivery',mac,async t=>{
  const {createAIClient}=await import('../../applications/sdk/src/ai-tasks.ts');
  const {executionLabel,taskState}=await import('../../applications/sdk/src/ai-task-ui.ts');
  const paths={};
  const ai=await fixture(t,true,paths);
  const sdkFor=service=>createAIClient({services:{call:(_,method,params)=>service[method](caller,...params)}});
  const sdk=sdkFor(ai);
  const {sessionId}=await sdk.sessions.create();
  const {revision,items}=await ai.config('profiles');
  const plan={...items[0],id:'文案-中',reasoningEffort:'medium'};
  const added=await ai.config('profiles',{revision,items:[plan,items[1]]});
  const draft={instruction:'改稿',blocks:[{kind:'text',role:'base',source:'A',version:'2',text:'explicit-only'}]};
  const options={profileId:plan.id,idempotencyKey:'joint',outputSpec:{format:'text'},reasoningEffort:'xhigh'};
  const preview=await sdk.sessions.previewTurn(sessionId,draft,options);
  assert.equal(preview.reasoningEffort,'xhigh');
  const stale=await sdk.previewContext(draft,{...options,idempotencyKey:'stale'});
  await ai.controlDispatch(true,(await ai.activity({})).dispatchVersion);
  const job=await sdk.submitContext(preview);
  assert.equal(taskState(job).label,'排队中');
  const changed={...plan,model:'second',reasoningEffort:'high'};
  const edited=await ai.config('profiles',{revision:added.revision,items:[changed]});
  await assert.rejects(sdk.submitContext(stale),{code:'AI_CONTEXT_CHANGED'});
  const next=await sdk.previewContext(draft,{...options,reasoningEffort:undefined,idempotencyKey:'next'});
  assert.deepEqual([next.model,next.reasoningEffort],['second','high']);
  const renamed=await ai.config('profiles',{revision:edited.revision,items:[{...changed,id:'文案-高'}]});
  await assert.rejects(sdk.submitContext(next),{code:'AI_PROFILE_UNAVAILABLE'});
  await ai.config('profiles',{revision:renamed.revision,items:[]});
  assert.equal((await sdk.describe()).profiles.length,0);
  assert.equal((await sdk.submitContext(preview)).aiTaskId,job.aiTaskId);
  const queued=await ai.activity({});
  assert.equal(queued.current.length,1);
  await ai.controlDispatch(false,queued.dispatchVersion);
  const done=await finish(ai,job.aiTaskId);
  assert.equal(done.status,'succeeded',JSON.stringify(done.error));
  assert.equal(done.execution.attempts[0].actualReasoningEffort,'xhigh');
  assert.equal(executionLabel(done.execution),'base · 推理强度 超高（xhigh） · 尝试 1 次');
  await ai.close();
  const restored=createWorkbenchAI(paths.root,{env:{...process.env,HOME:paths.root}});
  try {
    const page=sdkFor(restored);
    assert.equal((await page.lookup('joint')).aiTaskId,job.aiTaskId);
    assert.equal((await page.contextSnapshot(job.aiTaskId)).snapshotId,preview.snapshotId);
    assert.equal((await page.sessions.history(sessionId)).length,1);
    await assert.rejects(restored.get({appId:'foreign'},job.aiTaskId),{code:'AI_TASK_NOT_FOUND'});
    let deliveries=0;
    for(let i=0;i<2;i++)await page.deliveries.receive(job.aiTaskId,async()=>{deliveries++});
    assert.equal(deliveries,1);
    const report=await restored.activity({});
    assert.deepEqual([report.total.tasks,report.total.attempts,report.total.succeeded],[1,1,1]);
    for(const row of [queued.current[0],report.history[0],await restored.adminGet(job.aiTaskId),(await restored.monitorSnapshot()).tasks[0]]){
      assert.deepEqual([row.profileId,row.model,row.reasoningEffort],[plan.id,'base','xhigh']);
      assert.doesNotMatch(JSON.stringify(row),/explicit-only|synthetic-session/);
    }
  } finally { await restored.close(); }
});

test('expired supervision deadline cannot send a turn even when cancellation IPC is late',mac,async t=>{
  const {runCodex}=await import('../src/ai-tasks/executors/codex-run.js');
  const paths={};
  const ai=await fixture(t,true,paths);
  const {executablePath}=(await ai.config('connections')).items[0];
  const env={PATH:process.env.PATH,HOME:paths.root};
  const spec={executablePath,prompt:'explicit-only',maxOutputBytes:4096,generationDeadline:Date.now()-1};
  await assert.rejects(runCodex(spec,{env}),{code:'AI_EXECUTION_TIMEOUT'});
  // Simulate the budget expiring during the handshake, before the parent sends an interrupt.
  spec.generationDeadline=Date.now()+10000;
  await assert.rejects(runCodex(spec,{env,onIdentity:info=>{
    if(info.pid)spec.generationDeadline=Date.now()-1;
  }}),error=>error.code==='AI_EXECUTION_TIMEOUT' && error.execution?.turnCompletedAt===null &&
    error.execution?.nativeSessionId==='synthetic-session' && error.execution.turnId==null);
});


test('a catalog model ID survives explicit SDK selection and an App Server receipt',mac,async t=>{
  const ai=await fixture(t);
  const {items,revision}=await ai.config('profiles');
  const model='provider/model:v1+test';
  await ai.config('profiles',{revision,items:[items[0],{...items[1],model}]});
  const task=await ai.submit(caller,request('explicit-model',{generation:{model}}));
  const result=await finish(ai,task.aiTaskId);
  assert.equal(result.status,'succeeded');
  assert.equal(result.execution.attempts[0].actualModel,model);
  assert.equal((await ai.activity({})).history[0].model,model);
  await assert.rejects(ai.submit(caller,request('invalid-model',{generation:{model:'line\nbreak'}})),{code:'AI_REQUEST_INVALID'});
});

import {samplePNG} from './helpers/image.js';
import {createAIClient} from '../../applications/sdk/src/ai-tasks.ts';

const clientFor=ai=>createAIClient({services:{call:(_,method,params)=>ai[method](caller,...JSON.parse(JSON.stringify(params)))}});
const picture=instruction=>({instruction,idempotencyKey:instruction,profileId:'base',inputs:[]});
async function enableImages(ai){
  const {items,revision}=await ai.config('profiles');
  await ai.config('profiles',{revision,items:items.map(p=>({...p,imageTimeoutMs:10000}))});
}
test('image via App Server: opt-in, PNG, delivery, reference in session and durable recovery',mac,async t=>{
  const paths={scenario:'image'},ai=await fixture(t,true,paths),sdk=clientFor(ai);
  const bytes=await samplePNG();
  await writeFile(join(paths.root,'sample.png'),bytes);
  await assert.rejects(sdk.generateImage(picture('first')),{code:'AI_CAPABILITY_UNSUPPORTED'});
  await enableImages(ai);
  assert.ok((await sdk.describe()).profiles.find(x=>x.id==='base').capabilities.includes('image'));
  const {aiTaskId:id}=await sdk.generateImage(picture('first'));
  const task=await finish(ai,id);
  assert.equal(task.status,'succeeded',JSON.stringify(task.error));
  assert.equal(task.execution.attempts[0].imageStage,'saved');
  assert.equal(task.outputFormat,'image');
  const receipt=join(paths.root,'.agents/runtime-data/ai',task.execution.attempts[0].attemptId+'.receipt.json');
  assert.equal(task.output.value.size,bytes.length);
  const projection=await ai.adminGet(id);
  assert.equal(projection.outputFormat,'image');
  assert.deepEqual(projection.image,{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),size:bytes.length});
  for(const key of ['request','output','path','imageBase64'])assert.ok(!(key in projection));
  assert.equal(task.output.value.width,bytes.readUInt32BE(16));
  assert.equal((await sdk.generateImage(picture('first'))).aiTaskId,id);
  assert.deepEqual(Buffer.from(await sdk.readImage(id)),bytes);
  const other={appId:'example.other'};
  await assert.rejects(ai.readImageChunk(other,id),{code:'AI_TASK_NOT_FOUND'});
  await assert.rejects(ai.readImageChunk(caller,id,bytes.length),{code:'AI_REQUEST_INVALID'});
  await assert.rejects(ai.submit(other,request('other',{outputSpec:{format:'image',referenceTaskId:id}})),{code:'AI_TASK_NOT_FOUND'});
  let deliveries=0;
  for(let i=0;i<2;i++)await sdk.deliveries.receive(id,async item=>{
    assert.deepEqual(item.result.value,task.output.value); deliveries++;
  });
  assert.equal(deliveries,1);
  const {sessionId}=await sdk.sessions.create();
  const preview=await sdk.sessions.previewTurn(sessionId,{instruction:'reference path-only',blocks:[]},
    {profileId:'base',idempotencyKey:'next',outputSpec:{format:'image',referenceTaskId:id}});
  const next=await sdk.submitContext(preview);
  const final=await finish(ai,next.aiTaskId);
  assert.equal(final.status,'succeeded',JSON.stringify(final.error));
  assert.equal(final.output.value.sha256,task.output.value.sha256);
  const record=await sdk.contextSnapshot(next.aiTaskId);
  assert.equal(record.imageReference.id,id);
  const json=JSON.stringify([await sdk.events(id),await sdk.sessions.history(sessionId),record,await ai.inspect()]);
  assert.ok(!json.includes('iVBORw0KGgo')&&!json.includes('generated_images'));
  await ai.close();
  const reopened=createWorkbenchAI(paths.root,{env:{HOME:paths.root,PATH:process.env.PATH}});
  try{
    assert.ok(!(await readFile(receipt,'utf8')).includes('imageBase64'));
    const app=clientFor(reopened);
    assert.deepEqual(Buffer.from(await app.readImage(id)),bytes);
    await writeFile(join(paths.root,'.agents/user-data/ai/results',id+'.png'),Buffer.alloc(bytes.length));
    await assert.rejects(app.readImage(id),{code:'AI_STORAGE_INVALID'});
    await assert.rejects(app.readResult(id),{code:'AI_STORAGE_INVALID'});
  }finally{await reopened.close();}
});
test('image failures never auto-retry, accept foreign paths or leak into text',mac,async t=>{
  const paths={scenario:'image',maxAttempts:3},ai=await fixture(t,true,paths),sdk=clientFor(ai);
  await writeFile(join(paths.root,'sample.png'),await samplePNG());
  await enableImages(ai);
  for(const [mode,code] of Object.entries({'no-image':'AI_OUTPUT_MISSING',corrupt:'AI_OUTPUT_INVALID',duplicate:'AI_OUTPUT_INVALID',outside:'AI_OUTPUT_INVALID',unexpected:'AI_TOOL_UNSUPPORTED'})){
    const job=mode==='unexpected'?await ai.submit(caller,request(mode)):await sdk.generateImage(picture(mode));
    const task=await finish(ai,job.aiTaskId);
    assert.equal(task.error?.code,code,mode+' '+JSON.stringify(task.error));
    assert.equal(task.execution.attempts.length,1);
    assert.equal(task.output,null);
  }
  const {aiTaskId:id}=await sdk.generateImage(picture('hold'));
  for(let i=0;i<100&&(await sdk.get(id)).execution.attempts.at(-1)?.imageStage!=='generating';i++)await delay(20);
  assert.equal((await sdk.get(id)).execution.attempts.at(-1)?.imageStage,'generating');
  await sdk.cancel(id);
  assert.equal((await finish(ai,id)).status,'cancelled');
  await assert.rejects(sdk.readImage(id),{code:'AI_RESULT_UNAVAILABLE'});
  const timed=await sdk.generateImage({...picture('hold-timeout'),limits:{timeoutMs:1500}});
  const stopped=await finish(ai,timed.aiTaskId);
  assert.equal(stopped.status,'failed');
  assert.equal(stopped.error.code,'AI_EXECUTION_TIMEOUT');
  assert.equal(stopped.execution.attempts.length,1);
  assert.equal(stopped.output,null);
});

test('PNG validation rejects invalid framing, CRC and size limits',async()=>{
  const {decodeImage}=await import('../src/ai-tasks/image.js');
  const bytes=await samplePNG(),encoded=bytes.toString('base64');
  assert.deepEqual(decodeImage(encoded).bytes,bytes);
  assert.throws(()=>decodeImage(encoded,bytes.length-1),{code:'AI_OUTPUT_INVALID'});
  const changed=Buffer.from(bytes);
  changed[20]^=1;
  for(const bad of [changed,bytes.subarray(0,-1),Buffer.concat([bytes,Buffer.alloc(1)])]){
    assert.throws(()=>decodeImage(bad.toString('base64')),{code:'AI_OUTPUT_INVALID'});
  }
});

test('wallpaper SDK job uses an isolated caller, recovers by key, reads PNG and acknowledges delivery',mac,async t=>{
  const {wallpaperRequest}=await import('../src/services/wallpaper-request.js');
  const {wallpaperPrompt}=await import('../src/services/wallpaper-prompts.js');
  const paths={scenario:'image'},ai=await fixture(t,true,paths);
  await enableImages(ai);
  const bytes=await samplePNG();
  await writeFile(join(paths.root,'sample.png'),bytes);
  const sdk=createAIClient({services:{call:(_,method,params)=>wallpaperRequest(ai,{method,params,confirm:method==='submit'})}});
  const profile=(await sdk.describe()).profiles.find(p=>p.capabilities.includes('image'));
  const input={idempotencyKey:crypto.randomUUID(),profileId:profile.id,inputs:[],instruction:wallpaperPrompt};
  const {aiTaskId:id}=await sdk.generateImage(input);
  assert.equal((await sdk.generateImage(input)).aiTaskId,id);
  assert.equal((await sdk.lookup(input.idempotencyKey)).aiTaskId,id);
  await assert.rejects(ai.get(caller,id),{code:'AI_TASK_NOT_FOUND'});
  let task=await sdk.get(id);
  for(let i=0;i<400&&['queued','running'].includes(task.status);i++){await delay(25);task=await sdk.get(id);}
  assert.equal(task.status,'succeeded',JSON.stringify(task.error));
  assert.deepEqual(Buffer.from(await sdk.readImage(id)),bytes);
  assert.equal((await sdk.deliveries.acknowledge(task.delivery)).status,'delivered');
});
