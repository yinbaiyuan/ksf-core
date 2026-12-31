import {appServerSource} from './helpers/app-server.js';
import {writeNodeExecutable} from './helpers/platform.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdtemp,writeFile,rm,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorkbenchAI } from '../src/services/ai-tasks.js';
test('C09/C14 fixture: killed service leaves a supervised CLI receipt; restart reconciles instead of replaying',{skip:process.platform!=='darwin'},async t=>{
  const root=await mkdtemp(join(tmpdir(),'ksf-ai-crash-')),path=join(root,'codex');let restored;
  writeNodeExecutable(path,appServerSource({threadId:'crash-fixture',scenario:'hang'}),{containChildren:true});
  const child=fork(fileURLToPath(new URL('./ai-recovery-child.mjs',import.meta.url)),[root,path],{execArgv:[],stdio:['ignore','ignore','ignore','ipc']});
  t.after(async()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');await restored?.close();await rm(root,{recursive:true,force:true});});
  let id;
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('child did not start')),5000);child.on('message',message=>{if(message.aiTaskId)id=message.aiTaskId;if(message.running){clearTimeout(timer);resolve();}});child.on('error',reject);});
  await new Promise(resolve=>{child.once('exit',resolve);child.kill('SIGKILL');});
  restored=createWorkbenchAI(root,{pollMs:10});let task;const end=Date.now()+6000;
  do{task=await restored.get({appId:'example.crash'},id);if(task.status==='failed')break;await new Promise(r=>setTimeout(r,20));}while(Date.now()<end);
  assert.equal(task.status,'failed',JSON.stringify(task));assert.equal(task.execution.attempts.length,1);assert.equal(task.execution.attempts[0].stopConfirmed,true);assert.ok(task.revision>=4);
  const disk=JSON.parse(await readFile(join(root,'.agents/user-data/ai/tasks',id+'.json'),'utf8'));assert.ok(disk.events.some(event=>event.type==='recovery-required'));assert.equal(disk.events.filter(event=>event.type==='dispatched').length,1);
});

test('agy crash holds a live group, then releases its slot without replay even after cancellation',
  {skip:process.platform!=='darwin',timeout:15000},async t=>{
  const root=await mkdtemp(join(tmpdir(),'ksf-agy-crash-'));
  const path=join(root,'agy'), caller={appId:'example.crash'};
  const pause=()=>new Promise(r=>setTimeout(r,30));
  async function until(check){
    for(let i=0;i<150;i++){if(await check())return;await pause()}
    assert.fail('fixture did not settle');
  }
  writeNodeExecutable(path,`#!/usr/bin/env node
const fs=require('node:fs'),root=${JSON.stringify(root)};
if(process.argv[2]==='models'){console.log('gemini-test Test');process.exit(0)}
let buf='';
process.stdin.on('data',c=>buf+=c).on('end',()=>{
  fs.appendFileSync(root+'/launched','P');
  if(buf.includes('synthetic')){
    const timer=setInterval(()=>{if(fs.existsSync(root+'/release'))process.exit(0)},20);
    setTimeout(()=>process.exit(2),12000);
    return;
  }
  console.log(JSON.stringify({event:'init',conversation_id:'s',init:{model:'gemini-test',permission_mode:'request-review'}}));
  console.log(JSON.stringify({event:'result',result:{conversation_id:'s',status:'SUCCESS',response:'ok'}}));
});`);
  const child=fork(fileURLToPath(new URL('./ai-recovery-child.mjs',import.meta.url)),[root,path,'agy'],
    {execArgv:[],stdio:['ignore','ignore','ignore','ipc']});
  let restored;
  t.after(async()=>{
    if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
    await writeFile(join(root,'release'),'');
    await restored?.close();
    await rm(root,{recursive:true,force:true});
  });
  const launches=()=>readFile(join(root,'launched'),'utf8').catch(()=>'');
  await until(async()=>await launches()==='P');
  await new Promise(r=>{child.once('exit',r);child.kill('SIGKILL')});
  restored=createWorkbenchAI(root,{pollMs:15});
  const first=await restored.lookup(caller,'crash-fixture');
  assert.equal(first.status,'reconciling');
  assert.equal((await restored.cancel(caller,first.aiTaskId)).stopState,'unknown');
  const second=await restored.submit(caller,{contractVersion:'ai-task-v1',idempotencyKey:'next',profileId:'text',
    instruction:'next',inputs:[],outputSpec:{format:'text'}});
  await restored.tick();
  assert.equal((await restored.get(caller,second.aiTaskId)).status,'queued');
  await writeFile(join(root,'release'),'');
  await until(async()=>(await restored.get(caller,second.aiTaskId)).status==='succeeded');
  const old=await restored.get(caller,first.aiTaskId);
  assert.equal(old.stopState,'confirmed');
  assert.equal(old.error.outcomeUnknown,true);
  assert.equal(await launches(),'PP');
});

test('lost Codex receipt only releases a tracked, stopped attempt and never reports success',async t=>{
  const {createCodexExecutor}=await import('../src/ai-tasks/executors/codex.js');
  const runtime=await mkdtemp(join(tmpdir(),'ksf-codex-receipt-'));
  t.after(()=>rm(runtime,{recursive:true,force:true}));
  const {recover}=createCodexExecutor();
  const attemptId='empty-receipt',attempt={attemptId};
  const task={aiTaskId:'task',attempts:[attempt]};
  const check=()=>recover({task,store:{runtime},attemptId});
  assert.equal(await check(),null);
  attempt.codexTracking=1;
  attempt.workerPid=process.pid;
  assert.equal(await check(),null);
  delete attempt.workerPid;
  const outcome=await check();
  assert.equal(outcome.settled,true);
  assert.throws(outcome.read,{code:'AI_EXECUTION_UNKNOWN',stopConfirmed:true,outcomeUnknown:true});
  const result={text:'sealed'};
  await writeFile(join(runtime,attemptId+'.receipt.json'),JSON.stringify({schemaVersion:1,aiTaskId:'task',attemptId,result}));
  assert.deepEqual((await check()).read(),result);
});
