import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,rename,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {canonical,sha256} from '../src/ai-tasks/schema.js';
import {createAITaskService} from '../src/ai-tasks/service.js';

const a={appId:'draft.a'},b={appId:'draft.b'};
const base={kind:'text',role:'base',source:'A',version:'2',text:'原稿'};
const input=(key,sessionId,blocks=[base])=>({
  sessionId,draft:{instruction:'改稿'+key,blocks},
  options:{profileId:'base',idempotencyKey:key,outputSpec:{format:'text'}}
});
async function setup(t,execute=async()=>({text:'回答'})){
  const root=await mkdtemp(join(tmpdir(),'ksf-context-'));
  const open=()=>createAITaskService(root,{pollMs:10,executors:{codex:{execute}}});
  const ai=open();
  t.after(async()=>{await ai.close();await rm(root,{recursive:true,force:true});});
  await ai.config('connections',{revision:0,items:[{id:'cli',kind:'codex',enabled:true,executablePath:process.execPath,concurrency:1}]});
  await ai.config('profiles',{revision:0,items:[{id:'base',executorId:'cli',enabled:true,model:'test',timeoutMs:3000,
    maxAttempts:1,retryDelayMs:0,maxInputBytes:4096,maxOutputBytes:4096}]});
  const {sessionId}=await ai.session(a,'create');
  return {ai,sessionId,open,root};
}
async function done(ai,id){
  for(let i=0;i<150;i++){
    const task=await ai.get(a,id);
    if(['succeeded','failed','cancelled'].includes(task.status))return task;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.fail('task did not settle');
}
async function send(ai,req){
  const preview=await ai.previewContext(a,req);
  return done(ai,(await ai.submitContext(a,req,preview.snapshotId)).aiTaskId);
}

test('preview seals input, history and config, while retries find the original task',async t=>{
  const {ai,sessionId}=await setup(t);
  const req=input('one',sessionId),next=input('two',sessionId);
  const first=await ai.previewContext(a,req),stale=await ai.previewContext(a,next);
  assert.equal(await ai.lookup(a,'one'),null);
  const changed=input('one',sessionId,[{...base,text:'新稿'}]);
  await assert.rejects(ai.submitContext(a,changed,first.snapshotId),{code:'AI_CONTEXT_CHANGED'});
  const job=await ai.submitContext(a,req,first.snapshotId);
  assert.equal((await done(ai,job.aiTaskId)).status,'succeeded');
  await assert.rejects(ai.submitContext(a,next,stale.snapshotId),{code:'AI_CONTEXT_CHANGED'});
  const newer=await ai.previewContext(a,next);
  const config=await ai.config('profiles');
  await ai.config('profiles',{revision:1,items:[{...config.items[0],model:'other'}]});
  await assert.rejects(ai.submitContext(a,next,newer.snapshotId),{code:'AI_CONTEXT_CHANGED'});
  await ai.session(a,'end',{sessionId});
  assert.equal((await ai.submitContext(a,req,first.snapshotId)).aiTaskId,job.aiTaskId);
  await assert.rejects(ai.previewContext(a,next),{code:'AI_SESSION_ENDED'});
  assert.equal((await ai.session(a,'history',{sessionId})).length,1);
});

test('only selected messages, notes and results are available within the owning app',async t=>{
  const {ai,sessionId}=await setup(t);
  const task=await send(ai,input('one',sessionId));
  const select=(select,ids)=>input('independent',undefined,[{kind:'session',sessionId,select,ids}]);
  const req=select('messages',['1.assistant']);
  const preview=await ai.previewContext(a,req);
  assert.match(preview.prompt,/回答/);
  assert.doesNotMatch(preview.prompt,/原稿|改稿one/);
  await assert.rejects(ai.previewContext(a,select('summary',['missing'])),{code:'AI_CONTEXT_UNAVAILABLE'});
  const {notes}=await ai.session(a,'note',{sessionId,kind:'summary',throughTurn:1,text:'一轮摘要'});
  assert.match((await ai.previewContext(a,select('summary',[notes[0].id]))).prompt,/一轮摘要/);
  await assert.rejects(ai.previewContext(a,select('conclusions',[notes[0].id])),{code:'AI_CONTEXT_UNAVAILABLE'});
  const result=input('ref',undefined,[{kind:'result',aiTaskId:task.aiTaskId}]);
  assert.match((await ai.previewContext(a,result)).prompt,/回答/);
  assert.deepEqual(await ai.session(b,'list'),[]);
  for(const action of ['get','history','end','note'])await assert.rejects(ai.session(b,action,{sessionId}),{code:'AI_SESSION_NOT_FOUND'});
  for(const draft of [req,input('foreign',sessionId)])await assert.rejects(ai.previewContext(b,draft),{code:'AI_SESSION_NOT_FOUND'});
  await assert.rejects(ai.contextSnapshot(b,task.aiTaskId),{code:'AI_TASK_NOT_FOUND'});
  await assert.rejects(ai.previewContext(b,result),{code:'AI_TASK_NOT_FOUND'});
  await assert.rejects(ai.previewContext(a,input('big',undefined,[base,{...base,source:'超长附件',text:'字'.repeat(1400)}])),
    {code:'AI_INPUT_TOO_LARGE',message:/超长附件/});
});

test('concurrent turns serialize, cancellation does not end a session and failed drafts stay out of history',async t=>{
  let started;
  const running=new Promise(resolve=>{started=resolve;});
  const {ai,sessionId}=await setup(t,async({task,signal})=>{
    if(task.request.idempotencyKey==='bad')return {text:''};
    if(task.request.idempotencyKey!=='wait')return {text:'好'};
    started();
    await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
    return {text:'不应采用'};
  });
  const wait=input('wait',sessionId),other=input('other',sessionId);
  const p=await ai.previewContext(a,wait),q=await ai.previewContext(a,other);
  const first=ai.submitContext(a,wait,p.snapshotId);
  await assert.rejects(ai.submitContext(a,other,q.snapshotId),{code:'AI_SESSION_BUSY'});
  const {aiTaskId}=await first;
  await running;
  await assert.rejects(ai.session(a,'end',{sessionId}),{code:'AI_SESSION_BUSY'});
  assert.equal((await ai.session(a,'get',{sessionId})).activeTaskId,aiTaskId);
  await ai.cancel(a,aiTaskId); await waitForStop(ai,aiTaskId);
  assert.equal((await send(ai,input('bad',sessionId))).status,'failed');
  const preview=await ai.previewContext(a,other);
  assert.equal(preview.turn,3);
  assert.equal(preview.historyCount,0);
  assert.doesNotMatch(preview.prompt,/不应采用|改稿bad|改稿wait/);
  assert.equal((await send(ai,other)).status,'succeeded');
  assert.deepEqual((await ai.session(a,'history',{sessionId})).map(t=>t.status),['cancelled','failed','succeeded']);
});

test('restart recovers ordered history and snapshot without any native thread',async t=>{
  const {ai,sessionId,open}=await setup(t);
  const task=await send(ai,input('first',sessionId));
  const snap=await ai.contextSnapshot(a,task.aiTaskId);
  await ai.close();
  const restored=open();
  try {
    const [session]=await restored.session(a,'list');
    assert.equal(session.sessionId,sessionId);
    assert.equal(session.recovery,'snapshot-replay');
    assert.match(session.notice,/独立线程/);
    assert.deepEqual(await restored.contextSnapshot(a,task.aiTaskId),snap);
    const next=input('second',sessionId,[]);
    assert.match((await restored.previewContext(a,next)).prompt,/改稿first.*原稿.*回答/);
    assert.equal((await send(restored,next)).turn,2);
    assert.equal((await restored.session(a,'history',{sessionId})).length,2);
  } finally { await restored.close(); }
});

test('an independent preview pins full history, while explicitly chosen messages remain reusable',async t=>{
  const {ai,sessionId}=await setup(t);
  await send(ai,input('first',sessionId));
  const full=input('full',undefined,[{kind:'session',sessionId,select:'history'}]);
  const one=input('one',undefined,[{kind:'session',sessionId,select:'messages',ids:['1.user']}]);
  const p=await ai.previewContext(a,full),q=await ai.previewContext(a,one);
  assert.equal(p.blocks[0].throughTurn,1);
  await send(ai,input('second',sessionId,[]));
  await assert.rejects(ai.submitContext(a,full,p.snapshotId),{code:'AI_CONTEXT_CHANGED'});
  const task=await ai.submitContext(a,one,q.snapshotId);
  await done(ai,task.aiTaskId);
  assert.equal((await ai.session(a,'get',{sessionId})).turnCount,2);
  const snapshot=await ai.contextSnapshot(a,task.aiTaskId);
  assert.doesNotMatch(snapshot.blocks[0].text,/second/);
});

test('pending stop holds only its own session until executor exit, even with two slots',async t=>{
  let start,release;
  const started=new Promise(r=>{start=r}),hold=new Promise(r=>{release=r});
  const {ai,sessionId}=await setup(t,async({task})=>{
    if(task.request.idempotencyKey==='slow'){start();await hold;}
    return {text:'完成'};
  });
  const c=await ai.config('connections');
  await ai.config('connections',{revision:c.revision,items:[{...c.items[0],concurrency:2}]});
  try{
    const req=input('slow',sessionId),next=input('next',sessionId);
    const p=await ai.previewContext(a,req),q=await ai.previewContext(a,next);
    const {aiTaskId}=await ai.submitContext(a,req,p.snapshotId);
    await started;
    assert.equal((await ai.cancel(a,aiTaskId)).stopState,'pending');
    assert.equal((await ai.session(a,'get',{sessionId})).activeTaskId,aiTaskId);
    await assert.rejects(ai.session(a,'end',{sessionId}),{code:'AI_SESSION_BUSY'});
    await assert.rejects(ai.previewContext(a,next),{code:'AI_SESSION_BUSY'});
    await assert.rejects(ai.submitContext(a,next,q.snapshotId),{code:'AI_SESSION_BUSY'});
    assert.equal(await ai.lookup(a,'next'),null);
    const other=await ai.session(a,'create');
    assert.equal((await send(ai,input('parallel',other.sessionId))).status,'succeeded');
    release();
    await waitForStop(ai,aiTaskId);
    assert.equal((await send(ai,next)).turn,2);
    assert.equal((await ai.session(a,'end',{sessionId})).status,'ended');
  }finally{release();}
});

async function waitForStop(ai,id){
  for(let n=0;n<150;n++){
    if((await ai.get(a,id)).stopState==='confirmed')return;
    await new Promise(r=>setTimeout(r,10));
  }
  assert.fail('stop not confirmed');
}

test('out-of-order notes retain their order but cover the latest selected turn',async t=>{
  const {ai,sessionId}=await setup(t);
  for(const i of [1,2,3])await send(ai,input(String(i),sessionId));
  for(const throughTurn of [2,1,3])await ai.session(a,'note',{sessionId,throughTurn,kind:'conclusion',text:String(throughTurn)});
  const {notes}=await ai.session(a,'get',{sessionId});
  const p=await ai.previewContext(a,input('rewrite',undefined,[{kind:'session',sessionId,select:'conclusions',ids:notes.slice(0,2).map(n=>n.id)}]));
  assert.equal(p.blocks[0].throughTurn,2);
  assert.deepEqual(JSON.parse(p.blocks[0].text).map(n=>n.throughTurn),[2,1]);
});

test('block count reports the first excess source including automatic history',async t=>{
  const {ai,sessionId}=await setup(t);
  const blocks=Array.from({length:65},(_,i)=>({...base,source:'稿件'+(i+1)}));
  assert.equal((await ai.previewContext(a,input('ok',undefined,blocks.slice(0,64)))).blocks.length,64);
  await assert.rejects(ai.previewContext(a,input('big',undefined,blocks)),{code:'AI_INPUT_TOO_LARGE',message:/稿件65/});
  await send(ai,input('first',sessionId));
  await assert.rejects(ai.previewContext(a,input('big',sessionId,blocks.slice(0,64))),{code:'AI_INPUT_TOO_LARGE',message:/稿件64/});
});

for(const fault of ['missing','duplicate'])test('restart isolates '+fault+' session turns without renumbering',async t=>{
  const {ai,root,sessionId,open}=await setup(t);
  const first=await send(ai,input('one',sessionId));
  const second=await send(ai,input('two',sessionId));
  const next=input('next',sessionId),preview=await ai.previewContext(a,next);
  await ai.close();
  const path=join(root,'.agents/user-data/ai/tasks',first.aiTaskId+'.json');
  const original=await readFile(path,'utf8');
  if(fault==='missing')await rename(path,join(root,'held.json'));
  else {
    // Keep a valid per-task digest to isolate the cross-record invariant.
    const task=JSON.parse(original);
    task.builder.turn=2;
    task.builderDigest=sha256(canonical([task.aiTaskId,task.appId,task.requestDigest,task.builder]));
    await writeFile(path,JSON.stringify(task));
  }
  const restored=open();
  try{
    const state=await restored.session(a,'get',{sessionId});
    assert.equal(state.historyComplete,false);
    assert.match(state.notice,/不能续写/);
    assert.equal((await restored.contextSnapshot(a,second.aiTaskId)).turn,2);
    const invalid={code:'AI_SESSION_HISTORY_INVALID'};
    await assert.rejects(restored.previewContext(a,next),invalid);
    await assert.rejects(restored.submitContext(a,next,preview.snapshotId),invalid);
    await assert.rejects(restored.previewContext(a,input('ref',undefined,[{kind:'session',sessionId,select:'history'}])),invalid);
    await assert.rejects(restored.session(a,'note',{sessionId,throughTurn:2,kind:'conclusion',text:'test'}),invalid);
    assert.equal(await restored.lookup(a,'next'),null);
    const other=await restored.session(a,'create');
    assert.equal((await send(restored,input('other',other.sessionId))).turn,1);
  }finally{await restored.close();}
  assert.equal((await readFile(join(root,'.agents/user-data/ai/tasks',second.aiTaskId+'.json'),'utf8')).includes(second.aiTaskId),true);
  await writeFile(path,original);
  const repaired=open();
  try{
    assert.equal((await repaired.session(a,'get',{sessionId})).historyComplete,true);
    assert.equal((await send(repaired,next)).turn,3);
  }finally{await repaired.close();}
});

test('context accepts the SDK empty methodRefs option without enabling method resolution',async t=>{
  const {ai,sessionId}=await setup(t);
  const req=input('methods',sessionId);
  req.options.methodRefs=[];
  assert.equal((await send(ai,req)).status,'succeeded');
  const unsupported=input('method-selection',sessionId);
  unsupported.options.methodRefs=['implicit'];
  await assert.rejects(ai.previewContext(a,unsupported),{code:'AI_CAPABILITY_UNSUPPORTED'});
  assert.equal((await ai.session(a,'history',{sessionId})).length,1);
});

test('explicit summary replaces only covered turns and keeps the original history',async t=>{
  const {ai,sessionId}=await setup(t);
  await send(ai,input('old',sessionId));
  const note=await ai.session(a,'note',{sessionId,kind:'summary',text:'pinned',throughTurn:1});
  await send(ai,input('tail',sessionId));
  const req={...input('again',sessionId),summaryId:note.notes[0].id};
  const preview=await ai.previewContext(a,req);
  assert.match(preview.prompt,/pinned/);
  assert.match(preview.prompt,/改稿tail/);
  assert.doesNotMatch(preview.prompt,/改稿old/);
  assert.equal(preview.contextBudget.source,'unknown');
  assert.equal(preview.contextBudget.effectiveTokens,null);
  await assert.rejects(ai.previewContext(a,{...req,summaryId:'missing'}),{code:'AI_CONTEXT_UNAVAILABLE'});
  await send(ai,req);
  assert.match((await ai.previewContext(a,input('all',sessionId))).prompt,/改稿old/);
});

test('summary refresh takes only saved prefix and bounded successful tail',async t=>{
  const {ai,sessionId}=await setup(t);
  const {createAIClient}=await import('../../applications/sdk/src/ai-tasks.ts');
  const client=createAIClient({services:{call:(_,method,params)=>ai[method](a,...JSON.parse(JSON.stringify(params)))}});
  const opts=idempotencyKey=>({profileId:'base',idempotencyKey,outputSpec:{format:'text'}});
  const s=client.sessions;
  const sendPreview=async pre=>done(ai,(await client.submitContext(pre)).aiTaskId);
  await sendPreview(await s.previewTurn(sessionId,{instruction:'a'.repeat(3000),blocks:[]},opts('first')));
  const note=(await s.note(sessionId,{kind:'summary',text:'previous',throughTurn:1})).notes[0];
  for(const key of ['second','third']){
    await sendPreview(await s.previewFromSummary(sessionId,note.id,{instruction:key+'b'.repeat(1100),blocks:[]},opts(key)));
  }
  await assert.rejects(s.previewSummary(sessionId,opts('full')),{code:'AI_INPUT_TOO_LARGE'});
  const next=await s.previewSummary(sessionId,opts('short'),{summaryId:note.id,throughTurn:2});
  assert.equal(next.blocks[0].throughTurn,2);
  assert.match(next.prompt,/previous/);assert.match(next.prompt,/second/);
  assert.doesNotMatch(next.prompt,/third|aaaaaa/);
  await assert.rejects(s.previewSummary(sessionId,opts('bad'),{summaryId:note.id,throughTurn:6}),{code:'AI_CONTEXT_UNAVAILABLE'});
  assert.equal((await s.history(sessionId)).length,3);
});

test('large streamed inputs preserve durable text without rewriting per fragment',async t=>{
  const {ai,open}=await setup(t,async({progress})=>{
    for(let i=0;i<32;i++)await progress('x');
    return {text:'x'.repeat(32)};
  });
  const p=await ai.config('profiles');
  await ai.config('profiles',{revision:p.revision,items:[{...p.items[0],maxInputBytes:1000000}]});
  const t1=await ai.submit(a,{contractVersion:'ai-task-v1',profileId:'base',idempotencyKey:'large',
    stream:true,inputs:[],instruction:'a'.repeat(900000),outputSpec:{format:'text'}});
  const final=await done(ai,t1.aiTaskId);
  assert.equal(final.status,'succeeded');
  await ai.close();
  const restored=open();
  try{
    const page=await restored.events(a,t1.aiTaskId);
    const items=page.events.filter(e=>e.type==='text-delta');
    assert.ok(items.length>=2&&items.length<10);
    assert.equal(items.map(e=>e.text).join(''),final.output.value);
    assert.equal(page.afterSeq,final.revision);
  }finally{await restored.close()}
});
