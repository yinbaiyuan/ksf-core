import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Application} from '../domain/api.mjs';
import {SyncService} from '../domain/sync.mjs';

async function fixture(t,platform){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ksf-platform-')));let timers=0,calls=0;
 const app=new Application(root,{platform,automatic:{setTimer(){timers++;return {unref(){}};},clearTimer(){}}});
 app.sync=new SyncService(app,{bridge:async()=>{calls++;return {items:[],total:0};}});
 t.after(()=>{app.automatic.stop();app.repo.store.close();fs.rmSync(root,{recursive:true,force:true});});
 const call=(method,args={})=>app.call(method,args);
 const initialized=await call('data.init',{operationId:'platform-init'});assert(initialized.ok,JSON.stringify(initialized));
 return {app,call,timers:()=>timers,calls:()=>calls};
}

for(const platform of ['win32','linux']){
 test(`${platform}: OmniFocus operations stop before writes or native access, while local work remains usable`,async t=>{
  const f=await fixture(t,platform),config=await f.call('settings.get',{id:'connection'}),before=f.app.repo.store.revision();
  const blocked=[['sync.configure',{patch:{enabled:true,automatic:true},ifMatch:config.versions.connection}],['settings.update',{id:'connection',patch:{enabled:true},ifMatch:config.versions.connection}],['sync.preview',{}],['sync.run',{}],['sync.import',{}],['sync.resolve',{conflictId:'unknown',choice:'local'}],['sync.reconcile',{pendingId:'unknown'}],['sync.request',{reason:'retry'}]];
  for(const [method,args]of blocked){const out=await f.call(method,{...args,operationId:'blocked-'+method});assert.equal(out.ok,false,method);assert.equal(out.errors[0].code,'UNSUPPORTED_PLATFORM',method);}
  assert.equal(f.app.repo.store.revision(),before);assert.equal(f.calls(),0);
  const status=await f.call('sync.status',{compact:true});assert.equal(status.data.availability.available,false);assert.equal(status.data.availability.platform,platform);assert.match(status.data.availability.reason,/macOS/);assert.equal(status.data.enabled,false);
  const task=await f.call('tasks.create',{name:'跨平台演示任务',operationId:'local-create'});assert(task.ok);
  const history=(await f.call('history.get')).data;assert((await f.call('history.undo',{ifMatch:history.version,targetId:history.undo.id,operationId:'local-undo'})).ok);
  const redo=(await f.call('history.get')).data;assert((await f.call('history.redo',{ifMatch:redo.version,targetId:redo.redo.id,operationId:'local-redo'})).ok);assert.equal((await f.call('tasks.get',{id:task.data.id})).data.name,'跨平台演示任务');
  assert.equal(f.calls(),0);
 });
 test(`${platform}: a retained enabled configuration never arms timers, queues changes, or retries`,async t=>{
  const f=await fixture(t,platform),saved=f.app.repo.get('settings','connection');
  // A configuration moved from a Mac must remain intact, without becoming an active connection.
  f.app.repo.mutate('settings.update',{id:'connection',patch:{enabled:true,automatic:true}},{operationId:'prior-mac-config',ifMatch:saved.version});
  const config=f.app.repo.get('settings','connection').data,before=f.app.repo.store.json('机器/自动同步.json');
  f.app.automatic.start();await f.app.automatic.check();
  assert.equal(f.app.automatic.enqueue('saved').queued,false);
  assert.equal((await f.call('tasks.create',{name:'本地保存',operationId:'save-with-mac-config'})).ok,true);
  assert.equal(f.app.automatic.status().enabled,false);assert.equal(f.timers(),0);assert.equal(f.calls(),0);
  assert.deepEqual(f.app.repo.store.json('机器/自动同步.json'),before);assert.deepEqual(f.app.repo.get('settings','connection').data,config);
  const disabled=await f.call('sync.configure',{patch:{enabled:false,automatic:false},ifMatch:f.app.repo.get('settings','connection').version,operationId:'disable-retained'});assert(disabled.ok);
 });
}

test('macOS keeps the OmniFocus connection and automatic startup available',async t=>{
 const f=await fixture(t,'darwin'),config=await f.call('settings.get',{id:'connection'});
 assert((await f.call('sync.configure',{patch:{enabled:true,automatic:true},ifMatch:config.versions.connection,operationId:'enable-mac'})).ok);
 f.app.automatic.start();assert.equal(f.app.automatic.status().enabled,true);assert(f.timers()>0);
 const preview=await f.call('sync.preview');assert(preview.ok);assert(f.calls()>0);
 assert.equal((await f.call('sync.status')).data.availability.available,true);
});
