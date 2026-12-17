// Opt-in offline CLI protocol check. No real auth file, account or model endpoint.
import {createServer} from 'node:http';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {runCodex} from '../src/ai-tasks/executors/codex-run.js';
const binary=process.env.KSF_TEST_CODEX_PATH;
assert(binary && process.platform==='darwin','Set KSF_TEST_CODEX_PATH to a local macOS 0.178.0 binary');
const root=await mkdtemp(join(tmpdir(),'ksf-local-provider-'));
let received;
const server=createServer(async(req,res)=>{
  let text='';
  for await (const chunk of req) text+=chunk;
  received=JSON.parse(text);
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const send=(type,data)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...data})+'\n\n');
  const item={phase:'final_answer',id:'msg_1',type:'message',role:'assistant',content:[]};
  send('response.created',{response:{id:'r1'}});
  const intro={id:'msg_0',type:'message',role:'assistant',content:[]};
  send('response.output_item.added',{output_index:0,item:intro});
  send('response.output_text.delta',{item_id:intro.id,output_index:0,content_index:0,delta:'preview'});
  await new Promise(resolve=>setTimeout(resolve,300));
  intro.phase='commentary';intro.content=[{type:'output_text',text:'preview'}];
  send('response.output_item.done',{output_index:0,item:intro});
  if (received.input && JSON.stringify(received.input).includes('UNMARKED')) delete item.phase;
  send('response.output_item.added',{output_index:1,item});
  for (const delta of ['hel','lo']) {
    send('response.output_text.delta',{item_id:item.id,output_index:1,content_index:0,delta});
    if (delta==='hel') await new Promise(resolve=>setTimeout(resolve,450));
  }
  item.content=[{type:'output_text',text:'hello'}];
  send('response.output_item.done',{output_index:1,item});
  send('response.completed',{response:{id:'r1',status:'completed',output:[intro,item]}});
  res.end();
});
try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  await mkdir(join(root,'.codex'));
  for (const dir of [root,join(root,'.codex')]) await writeFile(join(dir,'AGENTS.md'),'P1CANARY');
  const wrapper=join(root,'local');
  const provider='model_providers.mock={name="local",base_url="http://127.0.0.1:'+server.address().port+'/v1",wire_api="responses",request_max_retries=0,stream_max_retries=0}';
  await writeFile(wrapper,`#!${process.execPath}
import {spawnSync} from 'node:child_process';
const args=process.argv.slice(2);
if(args[0]==='login'){console.log('Logged in using ChatGPT');process.exit(0);}
if(args.includes('app-server'))args.unshift('-c','model_provider="mock"','-c',${JSON.stringify(provider)});
process.exit(spawnSync(${JSON.stringify(binary)},args,{stdio:'inherit'}).status??1);
`,{mode:0o700});
  for (const unmarked of [false,true]) {
    const deltas=[];
    const result=await runCodex({model:'gpt-6.3-astra',reasoningEffort:'low',prompt:unmarked?'P1_EXPLICIT UNMARKED':'P1_EXPLICIT',executablePath:wrapper,maxOutputBytes:4096},
      {onDelta:x=>deltas.push(x),env:{PATH:process.env.PATH,HOME:root},signal:AbortSignal.timeout(15000)});
    assert(received);
    assert.deepEqual(deltas,unmarked?['hello']:['hel','lo']);
    assert.equal(result.execution.streamMode,'delta');
    assert.equal(received.tools?.length??0,0);
    assert(!JSON.stringify(received).includes('P1CANARY'));
    assert(JSON.stringify(received.input).includes('P1_EXPLICIT'));
    assert.equal(received.model,'gpt-6.3-astra');
    assert.equal(received.reasoning.effort,'low');
    assert.equal(result.text.trim(),'hello');
    console.log({unmarked,deltas,tools:0,canary:false,model:received.model,effort:received.reasoning.effort,stream:result.execution.streamMode});
  }
  // Also inspect the input actually seen by the mock provider after SDK composition.
  const {createWorkbenchAI}=await import('../src/services/ai-tasks.js');
  const {createAIClient}=await import('../../applications/sdk/src/ai-tasks.ts');
  const service=createWorkbenchAI(root,{env:{HOME:root,PATH:process.env.PATH},pollMs:20});
  try {
    await service.config('connections',{revision:0,items:[{id:'local',kind:'codex',enabled:true,executablePath:wrapper,concurrency:1}]});
    await service.config('profiles',{revision:0,items:[{id:'test',executorId:'local',enabled:true,model:'gpt-6.3-astra',
      reasoningEffort:'low',timeoutMs:15000,maxAttempts:1,retryDelayMs:0,maxInputBytes:65536,maxOutputBytes:4096}]});
    const ai=createAIClient({services:{call:(_,method,args)=>service[method]({appId:'offline'},...args)}});
    const {sessionId}=await ai.sessions.create();
    const opts=idempotencyKey=>({idempotencyKey,profileId:'test',outputSpec:{format:'text'}});
    async function run(preview) {
      received=null;
      const job=await ai.submitContext(preview);
      for await (const event of ai.generationEvents(job.aiTaskId,{intervalMs:250})) {
        if(event.type==='failed')assert.fail(event.task.error.message);
      }
      assert.equal((await ai.readResult(job.aiTaskId)).value.trim(),'hello');
      assert.equal(received.tools?.length??0,0);
      assert(!JSON.stringify(received).includes('P1CANARY'));
      return JSON.stringify(received.input);
    }
    const base={kind:'text',source:'A',version:'2',role:'base',text:'BASE_A2'};
    await run(await ai.sessions.previewTurn(sessionId,{instruction:'OLD_DIRECTION',blocks:[base]},opts('first')));
    const next=await run(await ai.sessions.previewTurn(sessionId,{instruction:'REVISE',blocks:[]},opts('next')));
    assert(next.includes('OLD_DIRECTION') && next.includes('BASE_A2') && next.includes('hello'));
    const {notes}=await ai.sessions.note(sessionId,{kind:'conclusion',throughTurn:2,text:'KEEP_TITLE'});
    const rewrite=await run(await ai.previewContext({instruction:'REWRITE',blocks:[base,
      {kind:'session',sessionId,select:'conclusions',ids:[notes[0].id]}]},opts('rewrite')));
    assert(rewrite.includes('BASE_A2') && rewrite.includes('KEEP_TITLE') && !rewrite.includes('OLD_DIRECTION'));
    assert.equal((await ai.sessions.history(sessionId)).length,2);
    console.log({sessionTurns:2,independentRewrite:true,tools:0,canary:false});
  } finally { await service.close(); }
  // Bypass service preflight here to verify the native input error mapping.
  received=null;
  await assert.rejects(runCodex({model:'gpt-6.3-astra',prompt:'a'.repeat(1048577),executablePath:wrapper,maxOutputBytes:4096},
    {env:{PATH:process.env.PATH,HOME:root},signal:AbortSignal.timeout(15000)}),{code:'AI_INPUT_TOO_LARGE'});
  assert.equal(received,null);
  console.log({oversizedPrompt:'AI_INPUT_TOO_LARGE',reachedProvider:false});
} finally {
  server.close();
  await rm(root,{recursive:true,force:true});
}
