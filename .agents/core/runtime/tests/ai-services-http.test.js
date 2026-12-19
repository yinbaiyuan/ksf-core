import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createWorkbenchHTTP} from '../src/services/workbench-http.js';

function fixture(available=true,ai){
 let checks=0;
 const host={ai,files:{instanceId:'synthetic-instance'},control:{publish(){}},draining:()=>false,codexConversations:{async check(caller){checks++;assert.equal(caller.appId,'ksf.workbench');return {available,contractVersion:'codex-conversations-v1',platform:'darwin',...(available?{executable:'/synthetic/Desktop/codex',permissions:{id:'existing-profile',stateProfileBlock:'must-not-leak'}}:{code:'CODEX_OFFLINE',message:'Desktop 尚未运行'})};}}};
 const http=createWorkbenchHTTP('/synthetic',{host});
 async function request(path,method='GET',body={},headers={}){let result;const stream=Readable.from(method==='POST'?[Buffer.from(JSON.stringify(body))]:[]);stream.method=method;stream.headers={'content-type':'application/json',...headers};await http.handle(stream,new URL(path,'http://127.0.0.1:9999'),(status,text)=>{result={status,...JSON.parse(text)};});return result;}
 return {request,checks:()=>checks,setAvailable:value=>{available=value;}};
}
test('Desktop status requires POST and the current workbench session; it exposes only read-only health fields',async()=>{
 const f=fixture();assert.equal((await f.request('/api/ai/desktop')).status,405);assert.equal((await f.request('/api/ai/desktop','POST',{},{})).status,403);assert.equal(f.checks(),0);
 const session=await f.request('/api/workbench/session'),headers={origin:'http://127.0.0.1:9999','x-ksf-token':session.data.token};
 assert.equal((await f.request('/api/ai/desktop','POST',{method:'create'},headers)).status,400);assert.equal(f.checks(),0);
 const result=await f.request('/api/ai/desktop','POST',{},headers);assert.equal(result.status,200);assert.equal(result.data.available,true);assert.equal(result.data.permissionProfile,'existing-profile');assert.match(result.data.checkedAt,/^20/);assert.doesNotMatch(JSON.stringify(result),/must-not-leak|stateProfileBlock/);assert.equal(f.checks(),1);
});
test('Desktop offline is an explicit state and a later check can recover without submitting a model turn',async()=>{
 const f=fixture(false),session=await f.request('/api/workbench/session'),headers={origin:'http://127.0.0.1:9999','x-ksf-token':session.data.token};const result=await f.request('/api/ai/desktop','POST',{},headers);assert.equal(result.status,200);assert.equal(result.data.available,false);assert.equal(result.data.code,'CODEX_OFFLINE');assert.equal(result.data.executable,undefined);assert.equal(f.checks(),1);f.setAvailable(true);const recovered=await f.request('/api/ai/desktop','POST',{},headers);assert.equal(recovered.data.available,true);assert.equal(recovered.data.code,undefined);assert.equal(f.checks(),2);
});

test('P5: probe requires confirmation and never forwards private prompts or raw output',async()=>{
 const submitted=[];
 const ai={submitProbe:async(c,r,versions)=>{submitted.push({c,r,versions});return {aiTaskId:'probe',status:'queued'}},
   get:async()=>({status:'succeeded',aiTaskId:'probe',output:{value:'secret'}})};
 const f=fixture(true,ai);
 const session=await f.request('/api/workbench/session'),headers={origin:'http://127.0.0.1:9999','x-ksf-token':session.data.token};
 const post=body=>f.request('/api/ai/probe','POST',body,headers);
 const input={operationId:'aaaa0000-0000-0000-0000-000000000000',profileId:'p',instruction:'private'};
 assert.equal((await post(input)).status,400);
 assert.equal(submitted.length,0);
 assert.equal((await post({...input,confirm:true})).status,400);
 const versions={connections:'a'.repeat(64),profiles:'b'.repeat(64)};
 assert.equal((await post({...input,confirm:true,versions})).data.status,'queued');
 assert.deepEqual(submitted[0].versions,versions);
 assert.deepEqual((await post({aiTaskId:'probe'})).data,{aiTaskId:'probe',status:'succeeded'});
 assert.equal(submitted.length,1);
 assert.equal(submitted[0].r.instruction,'Reply only with OK.');
 assert.equal(submitted[0].r.limits.maxAttempts,1);
 assert.equal((await f.request('/api/ai/storage','POST',{operation:'clean'},headers)).status,400);
});

test('P5 second: workbench checks require the displayed connection revision',async()=>{
 const checked=[];
 const f=fixture(true,{async checkConnection(...args){checked.push(args);return {ready:true}}});
 const session=await f.request('/api/workbench/session');
 const headers={origin:'http://127.0.0.1:9999','x-ksf-token':session.data.token};
 const post=input=>f.request('/api/ai/check','POST',input,headers);
 assert.equal((await post({executorId:'main'})).status,400);
 const ifMatch='1'.repeat(64);
 assert.equal((await post({executorId:'main',ifMatch})).status,200);
 const models=input=>f.request('/api/ai/models','POST',input,headers);
 assert.equal((await models({executorId:'main'})).status,400);
 assert.equal((await models({executorId:'main',ifMatch})).status,200);
 assert.deepEqual(checked,[['main',ifMatch],['main',ifMatch,true]]);
});

test('P5 third: diagnostics follow the original task through recovery and pending cancellation',async()=>{
 const states=[
   {status:'reconciling',error:{outcomeUnknown:true}},
   {status:'succeeded',output:{value:'private'}},
   {status:'cancelled',stopState:'pending'},
   {status:'cancelled',stopState:'confirmed'},
   {status:'failed',error:{outcomeUnknown:true}},
 ];
 const f=fixture(true,{async get(caller,aiTaskId){
   assert.equal(caller.appId,'ksf.ai-diagnostics');
   return {aiTaskId,...states.shift()};
 }});
 const session=await f.request('/api/workbench/session');
 const headers={origin:'http://127.0.0.1:9999','x-ksf-token':session.data.token};
 for(const [status,pending] of [['reconciling',true],['succeeded',false],['reconciling',true],['cancelled',false],['reconciling',false]]){
   const result=await f.request('/api/ai/probe','POST',{aiTaskId:'probe'},headers);
   assert.deepEqual(result.data,{aiTaskId:'probe',status,...(pending?{pendingRecovery:true}:{})});
 }
});

test('wallpaper only permits confirmed image generation with default or edited instructions',async()=>{
 const {wallpaperSpec:instruction}=await import('../src/services/wallpaper-prompts.js');
 assert.doesNotMatch(instruction,/蓝|白瓷|瓷白|织物|针线|纤维|书布|纸张|40%/);
 assert.match(instruction,/16:9.*2560 × 1440/);
 assert.doesNotMatch(instruction,/书山初照|风起书页|一页行舟|釉白玉兰|游墨|织光|星仪|青瓷回响|绯色折光|月下星轨/);
 const calls=[],f=fixture(true,{submit:(caller,task)=>{calls.push({caller,task});return {status:'queued'};}});
 const path='/api/ai/wallpaper',session=await f.request('/api/workbench/session');
 const headers={origin:'http://127.0.0.1:9999','x-ksf-token':session.data.token};
 const arg={profileId:'test',idempotencyKey:crypto.randomUUID(),instruction:'custom',inputs:['private'],executionGrant:{}};
 const post=body=>f.request(path,'POST',body,headers);
 assert.equal((await f.request(path)).status,405);
 assert.equal((await f.request(path,'POST',{},{})).status,403);
 assert.equal((await post({method:'submit',params:[arg]})).status,400);
 for(const invalid of [undefined,123,'   ','x'.repeat(65537)]){
  assert.equal((await post({method:'submit',confirm:true,params:[{...arg,instruction:invalid}]})).status,400);
 }
 assert.equal((await post({method:'adminGet',params:[]})).status,400);
 assert.equal(calls.length,0);
 assert.equal((await post({method:'submit',confirm:true,params:[{...arg,instruction}]})).status,200);
 assert.equal(calls.at(-1).task.instruction,instruction);
 const edited='改为暖色调。\n保留上方的留白。';
 assert.equal((await post({method:'submit',confirm:true,params:[{...arg,instruction:edited}]})).status,200);
 const {caller,task}=calls.at(-1);
 assert.equal(caller.appId,'ksf.workbench.wallpaper');
 assert.deepEqual(task.inputs,[]);assert.equal(task.executionGrant,undefined);
 assert.equal(task.outputSpec.format,'image');assert.equal(task.instruction,edited);
 assert.equal(task.limits.maxAttempts,1);
});
