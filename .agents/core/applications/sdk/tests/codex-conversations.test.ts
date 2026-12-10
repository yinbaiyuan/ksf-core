import test from 'node:test';
import assert from 'node:assert/strict';
import { createCodexConversationsClient } from '../src/codex-conversations.ts';
test('conversation client exposes only named service methods and preserves typed numeric request refs',async()=>{
  const calls:unknown[]=[];
  const client=createCodexConversationsClient({services:{async call<T>(service:string,method:string,params:unknown[]=[]):Promise<T>{calls.push([service,method,params]);return {} as T;}}});
  await client.check();await client.create({operationId:'operation-one',project:{name:'虚构项目',scope:'current'},text:'原文\r\n'});
  await client.answer({operationId:'operation-two',threadId:'thread-one',version:'version-one',request:{type:'number',value:'9007199254740993'},answers:{q:['选择']}});
  assert.deepEqual(calls[0],['codex-conversations','check',[{}]]);
  assert.equal((calls[1] as any)[2][0].text,'原文\r\n');assert.equal((calls[2] as any)[2][0].request.value,'9007199254740993');
  assert.throws(()=>createCodexConversationsClient({}).check(),/SDK v1/);
});

import {createCodexChatController} from '../src/controllers/codex-chat-controller.ts';
function chatFixture(){
 const records=new Map<string,any>(),operations=new Map<string,any>(),requests:any[]=[];let rev=0,next=0,lose=false,failSave=false,failResult=false;
 const storage={async read(key:string){return records.get(key)??{exists:false,etag:null,record:null};},async write(key:string,input:any){if(failSave)throw Error('disk unavailable');const row={exists:true,etag:String(++rev),record:{key,recordVersion:input.recordVersion,value:structuredClone(input.value)}};records.set(key,row);return row;}};
 const options={storage,storageKey:(key:string)=>'window:'+key,operationId:()=>`codex-create-${++next}`,wait:async()=>{},client:{async check(){return{available:true}},async create(input:any){assert([...records.values()].some(r=>r.record.value.pending?.operationId===input.operationId));requests.push(structuredClone(input));const op={operationId:input.operationId,status:failResult?'failed':'accepted',threadId:'thread-'+input.operationId,...(failResult?{error:{message:'rejected',outcomeUnknown:false}}:{})};operations.set(input.operationId,op);if(lose){lose=false;throw Error('lost acknowledgement')}return op as any;},async operation(id:string){if(!operations.has(id))throw Object.assign(Error('missing'),{code:'CODEX_OPERATION_MISSING'});return operations.get(id)},async openDesktop(id:string){requests.push({open:id})}}};
 return {options,records,operations,requests,set lose(value:boolean){lose=value},set failSave(value:boolean){failSave=value},set failResult(value:boolean){failResult=value}};
}
const contextRequest={project:{name:'fixture',scope:'current' as const},text:'保留原文\r\n  读完待命\n',title:'上下文聊天'};

test('public Codex controller restores exact original requests without rebuilding changed business context',async()=>{
 const f=chatFixture();f.lose=true;const first=createCodexChatController(f.options);await first.launch('task',()=>contextRequest);assert.equal(first.getSnapshot().entries.task.status,'unknown');first.dispose();
 const resumed=createCodexChatController(f.options);await resumed.restore('task');assert.equal(resumed.getSnapshot().entries.task.status,'unknown');assert.equal(f.requests.length,1);await resumed.launch('task',()=>{throw Error('must not rebuild original')});assert.equal(resumed.getSnapshot().entries.task.status,'opened');assert.equal(f.requests.length,1);assert.equal(f.requests[0].text,contextRequest.text);await resumed.openLast('task');assert.deepEqual(f.requests[1],{open:'thread-codex-create-1'});resumed.dispose();
});
test('public Codex controller preserves original identity when the backend has no receipt',async()=>{
 const f=chatFixture();f.lose=true;let c=createCodexChatController(f.options);await c.launch('task',()=>contextRequest);const original=f.requests[0];c.dispose();f.operations.clear();c=createCodexChatController(f.options);await c.launch('task',()=>({ ...contextRequest,text:'changed'}));assert.deepEqual(f.requests[1],original);c.dispose();
});
test('public Codex controller blocks dispatch on storage failure and preserves the same intent for retry',async()=>{
 const f=chatFixture(),c=createCodexChatController(f.options);f.failSave=true;await c.launch('task',()=>contextRequest);assert.equal(f.requests.length,0);assert.equal(c.getSnapshot().entries.task.status,'unknown');f.failSave=false;await c.launch('task',()=>{throw Error('lost saved intent')});assert.equal(f.requests.length,1);assert.equal(f.requests[0].operationId,'codex-create-1');c.dispose();
});
test('public Codex controller includes asynchronous draft guards in its rapid-click protection',async()=>{
 const f=chatFixture(),c=createCodexChatController(f.options);let release!:(value:boolean)=>void;const guard=new Promise<boolean>(resolve=>release=resolve);const first=c.launch('task',()=>contextRequest,()=>guard);await c.launch('task',()=>contextRequest);assert.equal(f.requests.length,0);release(true);await first;assert.equal(f.requests.length,1);await c.launch('task',()=>contextRequest,async()=>false);assert.equal(f.requests.length,1);c.dispose();
});
test('public Codex controller rejects foreign receipts and supports a new operation after known failure',async()=>{
 const f=chatFixture(),c=createCodexChatController({...f.options,client:{...f.options.client,async create(input:any){return {...await f.options.client.create(input),operationId:'other-operation'}}}});await c.launch('task',()=>contextRequest);assert.equal(c.getSnapshot().entries.task.status,'unknown');assert.equal([...f.records.values()][0].record.value.pending.operationId,'codex-create-1');c.dispose();
 const rejected=chatFixture();rejected.failResult=true;const r=createCodexChatController(rejected.options);await r.launch('task',()=>contextRequest);assert.equal(r.getSnapshot().entries.task.status,'failed');rejected.failResult=false;await r.launch('task',()=>contextRequest);assert.equal(rejected.requests.length,2);assert.notEqual(rejected.requests[0].operationId,rejected.requests[1].operationId);r.dispose();
});
