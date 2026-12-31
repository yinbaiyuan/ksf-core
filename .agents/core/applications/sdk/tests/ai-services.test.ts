import test from 'node:test';
import assert from 'node:assert/strict';
import {createAIServiceClient} from '../src/ai-services.ts';
import {createAIClient,type AIServiceDescription} from '../src/ai-tasks.ts';

const limits={maxInputBytes:1024,maxOutputBytes:1024,timeoutMs:1000,maxAttempts:1};
const description:AIServiceDescription={contractVersion:'ai-task-v1',limits:{requestBytes:1024,textMaterialBytes:1024,uploadBytes:1024},profiles:[{id:'api-summary',executorId:'remote',kind:'api',protocolId:'openai-responses-v1',model:'synthetic',capabilities:['text','json'],limits},{id:'cli-summary',executorId:'local',kind:'codex',model:null,capabilities:['text','json'],limits}]};
function fixture(action:(service:string,method:string,params:unknown[])=>unknown=()=>({available:true})){
 const calls:{service:string;method:string;params:unknown[]}[]=[];
 const client=createAIServiceClient({services:{async call<T>(service:string,method:string,params:unknown[]=[]):Promise<T>{calls.push({service,method,params});return (service==='ai'&&method==='describe'?description:await action(service,method,params)) as T;}}});
 return {client,calls};
}
test('discovery returns API, CLI and Desktop choices without starting a task or conversation',async()=>{
 const f=fixture(),catalog=await f.client.describe();assert.deepEqual(catalog.targets.map(x=>x.provider),['api','codex-cli','codex-desktop']);assert.equal(catalog.targets[0].id,'task:api-summary');assert.equal(catalog.targets[2].kind,'conversation');assert.equal(catalog.targets[2].available,true);assert.deepEqual(catalog.issues,[]);assert.deepEqual(f.calls.map(x=>x.method).sort(),['check','describe']);
});
test('capability and kind filters keep JSON workflows on task routes and avoid Desktop checks',async()=>{
 const f=fixture();assert.equal((await f.client.describe({kind:'task',capabilities:['json']})).targets.length,2);assert.deepEqual(f.calls.map(x=>x.service),['ai']);
 f.calls.length=0;assert.equal((await f.client.describe({kind:'conversation',capabilities:['interactive']})).targets[0].id,'codex-desktop');assert.deepEqual(f.calls.map(x=>x.service),['codex-conversations']);
 assert.equal((await f.client.describe({capabilities:['audio-transcription']})).targets.length,0);
});
test('Desktop permission denial and offline state leave task choices usable and visible reasons',async()=>{
 for(const denied of [true,false]){const f=fixture(()=>{if(denied)throw Object.assign(Error('应用未声明会话权限'),{code:'APP_PERMISSION_REQUIRED'});return {available:false,code:'CODEX_OFFLINE',message:'Desktop 未运行'};});const result=await f.client.describe();assert.equal(result.targets.length,3);assert.equal(result.targets[2].available,false);assert.equal(result.issues[0].code,denied?'APP_PERMISSION_REQUIRED':'CODEX_OFFLINE');assert.equal(f.calls.length,2);}
});
test('task discovery failure does not hide an available Desktop; old catalog metadata is not guessed',async()=>{
 for(const response of ['failure','old']){const calls:string[]=[];const client=createAIServiceClient({services:{async call<T>(service:string):Promise<T>{calls.push(service);if(service==='codex-conversations')return {available:true} as T;if(response==='failure')throw Object.assign(Error('任务服务离线'),{code:'AI_OFFLINE'});return {profiles:[{id:'unknown',capabilities:['text']}]} as T;}}});const result=await client.describe();assert.equal(result.targets.length,1);assert.equal(result.targets[0].id,'codex-desktop');assert.equal(result.issues[0].code,response==='old'?'AI_SERVICE_CATALOG_UNSUPPORTED':'AI_OFFLINE');assert.equal(calls.length,2);}
});
test('selection sends exactly the chosen contract with stable IDs, raw text and distinct result kinds',async()=>{
 const f=fixture((service)=>service==='ai'?{aiTaskId:'task-one',status:'queued'}:{operationId:'operation-one',status:'queued'});
 const request={contractVersion:'ai-task-v1' as const,idempotencyKey:'stable-business-task',instruction:'原文\r\n',inputs:[],outputSpec:{format:'text' as const}};
 const one=await f.client.start({kind:'task',profileId:'cli-summary',request});assert.equal(one.kind,'task');assert.deepEqual(f.calls[0],{service:'ai',method:'submit',params:[{...request,profileId:'cli-summary'}]});
 const conversation={operationId:'stable-conversation-operation',project:{name:'虚构业务',scope:'current' as const},text:'原始业务请求\r\n'};
 const two=await f.client.start({kind:'conversation',request:conversation});assert.equal(two.kind,'conversation');assert.deepEqual(f.calls[1],{service:'codex-conversations',method:'create',params:[conversation]});assert.equal(f.calls.length,2);
});
test('selected Desktop failure or unknown delivery never falls back to CLI/API or invents a new ID',async()=>{
 const f=fixture(()=>{throw Object.assign(Error('待核对原回执'),{code:'CODEX_OUTCOME_UNKNOWN'});});await assert.rejects(f.client.start({kind:'conversation',request:{operationId:'original-operation',project:{name:'虚构',scope:'current'},text:'input'}}),{code:'CODEX_OUTCOME_UNKNOWN'});assert.equal(f.calls.length,1);assert.equal(f.calls[0].service,'codex-conversations');
 await assert.rejects(f.client.start({kind:'desktop'} as any),{code:'AI_SERVICE_SELECTION_INVALID'});await assert.rejects(f.client.start(null as any),{code:'AI_SERVICE_SELECTION_INVALID'});assert.equal(f.calls.length,1);
});


test('generation carries per-field choices and drains the final page before completion',async()=>{
 const client=createAIClient({services:{async call<T>(service:string,method:string,params:unknown[]=[]):Promise<T>{
   assert.equal(service,'ai');
   if(method==='submit'){
     const request=JSON.parse(JSON.stringify(params[0]));
     assert.deepEqual(request.generation,{defaults:{model:'a',reasoningEffort:'low'},model:'b'});
     return {aiTaskId:'run'} as T;
   }
   assert.equal(method,'events');
   const more=params[1]===0;
   return {afterSeq:more?1:3,hasMore:more,events:more?[{seq:1,type:'dispatched',attemptId:'try'}]:[{seq:2,type:'text-delta',text:'x',attemptId:'try'},{seq:3,type:'succeeded'}],snapshot:{aiTaskId:'run',status:'succeeded',revision:3}} as T;
 }}},{model:'a',reasoningEffort:'low'});
 const job=await client.generate({profileId:'base',model:'b',idempotencyKey:'key',instruction:'text',inputs:[],outputSpec:{format:'text'}});
 const types=[];
 for await(const event of client.generationEvents(job.aiTaskId))types.push(event.type);
 assert.deepEqual(types,['started','text-delta','completed']);
});

test('unknown cancellation stays unknown and final-only output never produces fake deltas',async()=>{
 for(const [snapshot,expected] of [[{status:'failed',error:{outcomeUnknown:true}},'unknown'],[{status:'cancelled',stopState:'unknown'},'unknown'],[{status:'cancelled',stopState:'confirmed',error:{outcomeUnknown:true}},'unknown'],[{status:'succeeded',output:{value:'final'}},'completed']] as const){
   const client=createAIClient({services:{async call<T>():Promise<T>{return {afterSeq:1,hasMore:false,events:[{seq:1}],snapshot:{...snapshot,revision:1,aiTaskId:'run'}} as T;}}});
   const types=[];
   for await(const event of client.generationEvents('run'))types.push(event.type);
   assert.deepEqual(types,[expected]);
 }
});

test('abort stops in-flight, buffered and terminal events without cancelling the task',async()=>{
  for(const stopAfter of [0,1,2]){
    const controller=new AbortController(),methods:string[]=[],seen:string[]=[];
    const client=createAIClient({services:{async call<T>(_service:string,method:string):Promise<T>{
      methods.push(method);
      if(stopAfter===0)controller.abort();
      return {afterSeq:2,events:[{seq:1,type:'dispatched',attemptId:'a'},{seq:2,type:'text-delta',attemptId:'a',text:'x'}],
        snapshot:{aiTaskId:'run',status:'succeeded',revision:2}} as T;
    }}});
    for await(const event of client.generationEvents('run',{signal:controller.signal})){
      seen.push(event.type);
      if(seen.length===stopAfter)controller.abort();
    }
    assert.deepEqual(seen,['started','text-delta'].slice(0,stopAfter));
    assert.deepEqual(methods,['events']);
  }
});

test('abort ends polling cleanly without a second request',async()=>{
  const controller=new AbortController();
  let calls=0;
  const client=createAIClient({services:{async call<T>():Promise<T>{
    calls++;
    return {afterSeq:1,events:[{seq:1}],snapshot:{aiTaskId:'run',status:'running',revision:1}} as T;
  }}});
  const watch=client.watch('run',{signal:controller.signal});
  await watch.next();
  const next=watch.next();
  setTimeout(()=>controller.abort(),5);
  assert.equal((await next).done,true);
  assert.equal(calls,1);
});

test('context draft export, version checks and restore are local and detached',async()=>{
  const {createContextBuilder}=await import('../src/ai-tasks.ts');
  const source={kind:'text' as const,role:'访谈摘录',source:'A',version:'2',range:'首段',text:'原文'};
  const builder=createContextBuilder('重写').add(source);
  source.text='不应回写';
  const saved=builder.export();
  assert.equal(saved.blocks[0].kind==='text'&&saved.blocks[0].text,'原文');
  const restored=createContextBuilder(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.changes({A:'3'}),[{index:0,source:'A',previous:'2',current:'3'}]);
  restored.replace(0,{...source,version:'3'}).instruction('改写');
  assert.deepEqual(restored.changes({A:'3'}),[]);
  assert.deepEqual(builder.export(),saved);
  assert.throws(()=>builder.replace(1,source),RangeError);
});

test('missing session on page restore never falls back to independent generation',async()=>{
  let calls=0;
  const ai=createAIClient({services:{async call<T>():Promise<T>{calls++;throw Error('unexpected');}}});
  for(const id of [undefined,null,'',' ']){
    await assert.rejects(ai.sessions.previewTurn(id as string,{instruction:'继续',blocks:[]},
      {profileId:'p',idempotencyKey:'k',outputSpec:{format:'text'}}),{code:'AI_SESSION_NOT_FOUND'});
  }
  assert.equal(calls,0);
});

test('note rejects a conflicting session before crossing the bridge',async()=>{
  const calls:unknown[]=[];
  const ai=createAIClient({services:{async call<T>(_service:string,method:string,params:unknown[]):Promise<T>{
    calls.push([method,params]);return {} as T;
  }}});
  for(const kind of ['summary','conclusion'] as const){
    const note={kind,throughTurn:1,text:'记录'};
    const foreign={...note,sessionId:'B'};
    await assert.rejects(ai.sessions.note('A',foreign),{code:'AI_SESSION_CONFLICT'});
    await ai.sessions.note('A',note);
  }
  assert.deepEqual(calls,['summary','conclusion'].map(kind=>['session',['note',{sessionId:'A',kind,throughTurn:1,text:'记录'}]]));
});

test('both preview paths freeze presentation and nested submission data without freezing the draft',async()=>{
  const ai=createAIClient({services:{async call<T>():Promise<T>{
    return {instruction:'原稿',blocks:[{text:'原文'}],prompt:'输入'} as T;
  }}});
  const draft={instruction:'原稿',blocks:[{kind:'text' as const,role:'base',source:'A',version:'2',text:'原文'}]};
  const opts={profileId:'p',idempotencyKey:'k',outputSpec:{format:'text' as const}};
  for(const p of [await ai.previewContext(draft,opts),await ai.sessions.previewTurn('A',draft,opts)]){
    assert.throws(()=>Object.assign(p,{instruction:'新稿'}),TypeError);
    assert.throws(()=>Object.assign(p.blocks[0],{text:'新文'}),TypeError);
    assert.throws(()=>Object.assign(p.request.draft.blocks[0],{text:'新文'}),TypeError);
    assert.ok(Object.isFrozen(p.request.options.outputSpec));
  }
  draft.blocks[0].text='新文';
});

test('Agent once never repeats an operation if the original acknowledgement was lost',async()=>{
 let pending=false,receipt:unknown,count=0;
 const {client:{agent}}=fixture((_,method,[action,value])=>{
  assert.equal(method,'agent');assert.equal(action,'operation');
  const data=value as {receipt?:unknown};
  if(data.receipt)receipt=data.receipt;
  if(receipt)return {state:'done',receipt};
  if(pending)return {state:'pending'};
  pending=true;return {state:'reserved'};
 });
 const perform=async()=>{count++;throw Error('lost')};
 await assert.rejects(agent.once('r1','pay',1,perform),/lost/);
 await assert.rejects(agent.once('r2','pay',1,perform),{code:'AI_AGENT_UNKNOWN'});
 await agent.reconcileOperation('r2','pay',1,'verified');
 assert.equal(await agent.once('r3','pay',1,perform),'verified');
 assert.equal(count,1);
});

test('generation reconnects at the last consumed event even mid-page and filters overlap',async()=>{
  const cursors:number[]=[];
  const snapshot={aiTaskId:'run',revision:4,status:'succeeded'};
  const client=createAIClient({services:{async call<T>(_s:string,m:string,p:unknown[]=[]){
    assert.equal(m,'events');
    cursors.push(p[1] as number);
    if(cursors.length===2)throw Object.assign(Error('offline'),{code:'ECONNRESET'});
    return {snapshot,afterSeq:4,events:[{seq:1,type:'dispatched',attemptId:'a'},
      {seq:2,type:'text-delta',attemptId:'a',text:'a'},{seq:3,type:'text-delta',attemptId:'a',text:'b'},
      {seq:4,type:'succeeded'}]} as T;
  }}});
  let afterSeq=0, text='';
  for(let n=0;n<2;n++){
    for await(const e of client.generationEvents('run',{afterSeq})){
      assert.ok(e.afterSeq>afterSeq);
      afterSeq=e.afterSeq;
      if(e.type==='text-delta')text+=e.text;
      if(!n && text)break;
    }
  }
  assert.deepEqual(cursors,[0,2,2]);
  assert.equal(afterSeq,4);
  assert.equal(text,'ab');
});
test('abort detaches from a stalled read and a late failure cannot restart it',async()=>{
  let count=0, reject!:(e:Error)=>void;
  const c=new AbortController();
  const client=createAIClient({services:{call<T>(){count++;return new Promise<T>((_,r)=>{reject=r;});}}});
  const next=client.watch('run',{signal:c.signal}).next();
  c.abort();
  assert.equal((await next).done,true);
  reject(Error('late'));
  assert.equal(count,1);
});
test('watch rejects event gaps, stalls, cross-task replies and non-transient errors',async()=>{
  const snapshot={aiTaskId:'run',revision:2,status:'succeeded'};
  for(const patch of [{events:[{seq:2}]},{afterSeq:0,events:[],hasMore:true},
    {snapshot:{...snapshot,aiTaskId:'other'}},{afterSeq:3},{hasMore:true}]){
    const client=createAIClient({services:{async call<T>(){return {snapshot,events:[{seq:1},{seq:2}],afterSeq:2,...patch} as T;}}});
    await assert.rejects(client.watch('run').next(),/任务/);
  }
  for(const code of ['AI_ACCESS_DENIED','ETIMEDOUT']){
    let calls=0;
    const client=createAIClient({services:{async call<T>():Promise<T>{calls++;throw Object.assign(Error('bad'),{code});}}});
    await assert.rejects(client.watch('run',{reconnectAttempts:1}).next(),{code});
    assert.equal(calls,code==='ETIMEDOUT'?2:1);
  }
});

test('summary continuation preserves the selected note and stream choice in the sealed request',async()=>{
  const client=createAIClient({services:{async call<T>(_s:string,m:string,p:unknown[]=[]){
    assert.equal(m,'previewContext');
    assert.deepEqual(p[0],{sessionId:'session',summaryId:'note',draft:{instruction:'next',blocks:[]},
      options:{profileId:'p',idempotencyKey:'k',stream:true,outputSpec:{format:'text'},generation:{defaults:{},model:undefined,reasoningEffort:undefined}}});
    return {snapshotId:'sealed'} as T;
  }}});
  const p=await client.sessions.previewFromSummary('session','note',{instruction:'next',blocks:[]},
    {profileId:'p',idempotencyKey:'k',stream:true,outputSpec:{format:'text'}});
  assert.equal(p.request.summaryId,'note');
  assert.ok(Object.isFrozen(p.request));
});

test('Desktop creation can queue without reporting real-time IPC',async()=>{
 const f=fixture((_,method,args)=> {
   assert.equal(method,'check');
   assert.deepEqual(args,[{intent:'create'}]);
   return {available:true,transport:'desktop-queue'};
 });
 const result=await f.client.describe({kind:'conversation'});
 assert.equal(result.targets[0].available,true);
 assert.equal(result.targets[0].kind==='conversation' && result.targets[0].transport,'desktop-queue');
 assert.ok(!result.targets[0].capabilities.includes('interactive'));
});
