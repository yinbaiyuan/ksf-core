import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectSummaryLoader} from '../project-summary-loader.js';
const project=(name='a',id=name)=>({name,scope:'current',...(id?{id}:{})});
const value=(id='a',total=3)=>({projectId:id,milestones:1,total,completed:1,inProgress:1,blocked:0,other:total-2});
const settle=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));};
function harness(){const scheduled=[],calls=[];let clock=0;const loader=createProjectSummaryLoader({now:()=>clock,schedule:fn=>scheduled.push(fn),load:params=>new Promise((resolve,reject)=>calls.push({params,resolve,reject}))});return{loader,calls,flush(){while(scheduled.length)scheduled.shift()();},advance(){clock+=31000;}};}

test('只为订阅的可见项目排队，空闲后最多3路，离屏未开始的工作不会请求',async()=>{
 const h=harness(),p=Array.from({length:8},(_,i)=>project('p'+i));
 for(const row of p)h.loader.peek(row);assert.equal(h.calls.length,0);
 const off=p.map(row=>h.loader.watch(row,0,()=>{}));for(let i=4;i<8;i++)off[i]();
 assert.equal(h.calls.length,0);h.flush();await settle();assert.equal(h.calls.length,3);off[3]();
 for(let i=0;i<3;i++)h.calls[i].resolve(value('p'+i));await settle();h.flush();await settle();assert.equal(h.calls.length,3);
 h.loader.watch(p[7],0,()=>{});h.flush();await settle();assert.equal(h.calls.length,4);assert.equal(h.calls[3].params.name,'p7');h.loader.dispose();
});

test('身份补齐、固定分组重挂载和列表对象重建复用结果；过期时保留数字后台更新',async()=>{
 const h=harness();const off=h.loader.watch(project('a',null),0,()=>{});h.flush();await settle();
 const off2=h.loader.watch(project('a','a'),0,()=>{});h.calls[0].resolve(value());await settle();off();off2();
 assert.equal(h.loader.peek(project()).value.total,3);h.loader.watch({...project()},0,()=>{});h.flush();await settle();assert.equal(h.calls.length,1);
 h.advance();let seen;h.loader.watch(project(),0,state=>seen=state);assert.equal(seen.value.total,3);assert.equal(seen.loading,true);
 h.flush();await settle();assert.equal(h.calls.length,2);h.calls[1].resolve(value('a',4));await settle();assert.equal(seen.value.total,4);assert.equal(seen.loading,false);h.loader.dispose();
});

test('显式刷新与读取重叠时，迟到旧结果不能覆盖新一轮；不清空已有数字',async()=>{
 const h=harness();let seen;h.loader.watch(project(),0,state=>seen=state);h.flush();await settle();h.calls[0].resolve(value());await settle();
 h.loader.watch(project(),1,state=>seen=state);assert.equal(seen.value.total,3);h.flush();await settle();
 h.loader.watch(project(),2,state=>seen=state);h.calls[1].resolve(value('a',99));await settle();assert.equal(seen.value.total,3);
 h.flush();await settle();assert.equal(h.calls.length,3);h.calls[2].resolve(value('a',5));await settle();assert.equal(seen.value.total,5);h.loader.dispose();
});

test('同名位置A换成B时丢弃旧身份缓存和旧回执，不把A的任务数显示给B',async()=>{
 const h=harness();h.loader.watch(project('same','A'),0,()=>{});h.flush();await settle();h.calls[0].resolve(value('A'));await settle();
 h.loader.watch(project('same','A'),1,()=>{});h.flush();await settle();let seen;h.loader.watch(project('same','B'),1,state=>seen=state);assert.equal(seen.value,null);
 h.calls[1].resolve(value('A',100));await settle();h.flush();await settle();assert.equal(seen.value,null);assert.equal(h.calls[2].params.expectedId,'B');
 h.calls[2].resolve(value('B',8));await settle();assert.equal(seen.value.total,8);h.loader.dispose();
});

test('后台失败保留旧数据并允许重试；未加载失败不会伪造零或自动循环',async()=>{
 const h=harness();let seen;h.loader.watch(project(),0,state=>seen=state);h.flush();await settle();h.calls[0].resolve(value());await settle();
 h.loader.retry(project());h.flush();await settle();h.calls[1].reject(Error('暂不可读'));await settle();h.flush();assert.equal(seen.value.total,3);assert.equal(seen.issue,'暂不可读');assert.equal(h.calls.length,2);
 h.loader.retry(project());assert.equal(seen.value.total,3);assert.equal(seen.issue,'');h.flush();await settle();h.calls[2].resolve(value('a',6));await settle();assert.equal(seen.value.total,6);
 h.loader.watch(project('bad'),0,()=>{});h.flush();await settle();h.calls[3].reject(Error('无结果'));await settle();h.flush();assert.equal(h.loader.peek(project('bad')).value,null);assert.equal(h.calls.length,4);h.loader.dispose();
});
