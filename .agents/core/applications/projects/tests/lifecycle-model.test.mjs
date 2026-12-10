import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectLifecycle} from '../lifecycle.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const memory=()=>{const map=new Map();return{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const preview={allowed:true,requestData:{format:'documents',ifMatch:'version'},project:{title:'测试项目'}};
function setup({call,hasDrafts,onChanged,storage=memory()}={}){const calls=[],sdk={appId:'test',instanceId:'instance',call:async(method,params)=>{calls.push({method,params});return call?call(method,params):preview;}};return{calls,storage,model:createProjectLifecycle({sdk,hasDrafts,onChanged,storage,delay:0})};}
test('打开自动检查，只以当前项目为目标；取消或改备注均不写业务数据',async()=>{
 const f=setup();f.model.open({name:'甲',scope:'current'});await tick();assert(f.model.getSnapshot().preview.allowed);assert.equal(f.calls[0].method,'lifecycle.preview');f.model.setReason('暂时搁置');await new Promise(r=>setTimeout(r,5));assert.equal(f.calls.at(-1).params.data.reason,'暂时搁置');assert(f.calls.every(c=>c.method==='lifecycle.preview'));assert(f.model.close());f.model.dispose();
});
test('草稿阻止预览及提交，处理后可重新检查',async()=>{
 let dirty=true;const f=setup({hasDrafts:()=>dirty});f.model.open({name:'甲',scope:'current'});await tick();assert.equal(f.calls.length,0);assert.match(f.model.getSnapshot().error,/未保存/);dirty=false;await f.model.inspect();assert(f.model.getSnapshot().preview);f.model.dispose();
});
test('未知回执保留同一请求并禁止关闭；重开恢复后只核对原请求',async()=>{
 let unknown=true,changed=0;const storage=memory();const call=async method=>{if(method==='lifecycle.preview')return preview;if(unknown){unknown=false;throw Error('回执未收到');}return {targets:[{name:'甲',scope:'archived'}]};};
 const f=setup({call,storage,onChanged:()=>changed++});f.model.open({name:'甲',scope:'current'});await tick();await f.model.commit();const pending=structuredClone(f.model.getSnapshot().pending);assert(pending);assert.equal(f.model.close(),false);f.model.dispose();
 const g=setup({call,storage,onChanged:()=>changed++});assert(g.model.getSnapshot().open);await g.model.commit();assert.deepEqual(g.calls[0].params,pending.params);assert.equal(g.model.getSnapshot().pending,null);assert.equal(g.model.getSnapshot().open,false);assert.equal(changed,1);g.model.dispose();
});
test('确定冲突清除待提交请求，必须重新检查；页面刷新失败不变为未知写入',async()=>{
 let conflict=true;const f=setup({call:async method=>{if(method==='lifecycle.preview')return preview;if(conflict){conflict=false;throw Object.assign(Error('已变化'),{code:'PROJECT_GOVERNANCE_CONFLICT'});}return{targets:[]};},onChanged:()=>{throw Error('刷新失败');}});f.model.open({name:'甲',scope:'current'});await tick();await f.model.commit();assert.equal(f.model.getSnapshot().pending,null);assert.equal(f.model.getSnapshot().preview,null);await f.model.inspect();await f.model.commit();assert.equal(f.model.getSnapshot().pending,null);assert.equal(f.model.getSnapshot().open,false);assert.match(f.model.getSnapshot().error,/操作已完成/);f.model.dispose();
});
test('明确暂停是独立步骤，暂停成功自动复查，不自动归档',async()=>{
 let paused=false;const f=setup({call:async method=>{if(method==='lifecycle.preview')return paused?preview:{allowed:false,needsPause:true,pauseRequest:{changes:[]}};if(method==='lifecycle.pause'){paused=true;return{};}throw Error('不应自动归档');}});f.model.open({name:'甲',scope:'current'});await tick();await f.model.pause();assert(f.model.getSnapshot().preview.allowed);assert.equal(f.model.getSnapshot().pending,null);assert(f.calls.every(c=>c.method!=='lifecycle.archive'));f.model.dispose();
});

test('回执无法持久保留时不发起写入；损坏旧记录不被覆盖或删除',async()=>{
 const f=setup({storage:{getItem:()=>null,setItem:()=>{throw Error('满了');},removeItem:()=>{}}});f.model.open({name:'甲',scope:'current'});await tick();await f.model.commit();assert(f.calls.every(c=>c.method==='lifecycle.preview'));assert.match(f.model.getSnapshot().error,/尚未发起/);assert.equal(f.model.getSnapshot().pending,null);f.model.dispose();
 let removed=false;const g=setup({storage:{getItem:()=>'{坏记录',setItem:()=>{throw Error('不应覆盖');},removeItem:()=>{removed=true;}}});assert(g.model.getSnapshot().receiptIssue);assert.equal(g.model.close(),false);g.model.dispose();assert.equal(removed,false);
});

test('移动中断的冲突含恢复编号时保留原请求，不当作提交前冲突清空',async()=>{
 const storage=memory(),f=setup({storage,call:async method=>{if(method==='lifecycle.preview')return preview;throw Object.assign(Error('移动中断'),{code:'PROJECT_GOVERNANCE_CONFLICT',recoveryId:'native-recovery-001'});}});f.model.open({name:'甲',scope:'current'});await tick();await f.model.commit();const saved=f.model.getSnapshot().pending;assert.equal(saved.recoveryId,'native-recovery-001');assert.equal(f.model.close(),false);const calls=f.calls.length;await f.model.commit();assert.equal(f.calls.length,calls);f.model.dispose();const g=setup({storage});assert.equal(g.model.getSnapshot().pending.recoveryId,'native-recovery-001');assert.match(g.model.getSnapshot().error,/待恢复/);g.model.dispose();
});

test('有效JSON但方法、对象或版本被破坏的回执不执行、不覆盖',async()=>{
 for(const saved of [{version:3,selected:{name:'甲',scope:'current'},pending:{}},{version:2,selected:{name:'甲',scope:'current'},pending:{kind:'archive',method:'file.write',params:{name:'甲',scope:'current',data:{operationId:'invalid-receipt-001'}}}}]){
  let changed=false;const f=setup({storage:{getItem:()=>JSON.stringify(saved),setItem:()=>{changed=true;},removeItem:()=>{changed=true;}}});assert(f.model.getSnapshot().receiptIssue);await f.model.commit();assert.equal(f.calls.length,0);f.model.dispose();assert.equal(changed,false);
 }
});
