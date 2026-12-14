import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Application} from '../domain/api.mjs';import {SyncService} from '../domain/sync.mjs';import {fakeNative} from './fake_native.mjs';
import {INBOX_CLEAR_HISTORY,inboxTaskCount} from '../domain/inbox-history.mjs';import {localDay,addDays,fail} from '../domain/dates.mjs';

async function fixture(t,engine='sqlite'){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'inbox-clear-'))),app=new Application(root,{platform:'darwin',storageEngine:engine});let n=0;
 const call=async(method,input={})=>{const out=await app.call(method,{operationId:'clear-test-'+(++n),...input});assert(out.ok,JSON.stringify(out.errors));return out;};
 await call('data.init');t.after(()=>{app.repo.store.close?.();fs.rmSync(root,{recursive:true,force:true});});
 return {app,call,root,today:()=>localDay(Date.now(),app.repo.get('timetable','personal').data.timezone),history:()=>app.repo.store.json(INBOX_CLEAR_HISTORY),version:(kind,id)=>app.repo.get(kind,id).version};
}
for(const engine of ['sqlite','markdown'])test(engine+': initial empty and zero-to-zero writes never count as clearing',async t=>{
 const {app,call,today,history,version}=await fixture(t,engine);assert.equal(history(),null);
 const p=(await call('projects.create',{name:'已归项目'})).data,task=(await call('tasks.create',{name:'不在收件箱',container:{kind:'project',id:p.id}})).data;
 await call('tasks.complete',{id:task.id,ifMatch:version('tasks',task.id)});assert.equal(history(),null);
 await call('dailyReview.complete',{date:today(),form:{remember:'',adjust:'',tomorrowTaskId:''},ifMatch:'missing',token:(await call('dailyReview.get',{date:today()})).data.token});
 assert.equal(history(),null);const live=(await call('dailyReview.get',{date:today()})).data;assert.equal(live.inboxClearing.cleared,false);assert.equal(live.inboxClearing.firstClearedAt,null);
 assert.equal((await call('dailyReview.get',{date:addDays(today(),-1)})).data.inboxClearing.cleared,false);
});
for(const action of ['organize','complete','drop'])test('actual '+action+' transition records once and stays positive after new arrivals and replay',async t=>{
 const {app,call,today,history,version}=await fixture(t),task=(await call('tasks.create',{name:'最后一项'})).data;
 const input={operationId:'last-'+action,id:task.id,ifMatch:version('tasks',task.id),...(action==='organize'?{destination:'action',container:{kind:'project',id:app.repo.all().settings.organization.roles.noProject}}:{})};
 const result=await call('tasks.'+action,input),event=history().days[today()];assert.equal(event.operationId,input.operationId);assert.equal(event.beforeCount,1);assert.equal(event.afterCount,0);
 const replay=await call('tasks.'+action,input);assert(replay.replayed);assert.deepEqual(history().days[today()],event);
 const next=(await call('tasks.create',{name:'清空后新收到'})).data;assert.equal((await call('dailyReview.get',{date:today()})).data.inboxClearing.cleared,true);assert.equal(app.repo.store.inboxCount(),1);
 await call('tasks.drop',{id:next.id,ifMatch:version('tasks',next.id)});assert.deepEqual(history().days[today()],event);assert.equal(Object.keys(history().days).length,1);const calendar=(await call('dailyReview.list')).data;assert.equal(calendar.items.length,0);assert.deepEqual(calendar.inboxClearedDates,[today()]);
});
test('children count with their inbox root; clearing an intermediate task cannot clear a nonempty inbox',async t=>{
 const {app,call,today,history,version}=await fixture(t),root=(await call('tasks.create',{name:'收件箱父任务'})).data,child=(await call('tasks.create',{name:'子任务',container:{kind:'task',id:root.id}})).data;
 assert.equal(inboxTaskCount(app.repo.all().tasks),2);assert.equal(app.repo.store.inboxCount(),2);
 await call('tasks.complete',{id:child.id,ifMatch:version('tasks',child.id)});assert.equal(history(),null);assert.equal(app.repo.store.inboxCount(),1);
 await call('tasks.complete',{id:root.id,ifMatch:version('tasks',root.id)});assert.equal(history().days[today()].beforeCount,1);
});
for(const failure of [1,2])test('SQLite rollback at mutation '+failure+' rolls back both task and clear fact',async t=>{
 const {app,call,history,version}=await fixture(t),task=(await call('tasks.create',{name:'中断时保留'})).data,before=app.repo.get('tasks',task.id),input={operationId:'interrupt-'+failure,id:task.id,ifMatch:version('tasks',task.id)};
 app.repo.store.failAfter=failure;const out=await app.call('tasks.complete',input);assert.equal(out.errors[0].code,'INTERRUPTED');assert.deepEqual(app.repo.get('tasks',task.id),before);assert.equal(history(),null);assert.equal(app.repo.store.receipt(input.operationId),null);
 app.repo.store.failAfter=null;await call('tasks.complete',input);assert(history());assert((await call('tasks.complete',input)).replayed);
});
test('a CAS failure cannot publish a clear; the true later clear remains independent from an already completed review',async t=>{
 const {app,call,today,history,version}=await fixture(t),task=(await call('tasks.create',{name:'先复盘再整理'})).data,view=(await call('dailyReview.get',{date:today()})).data;
 const completed=await call('dailyReview.complete',{date:today(),form:{remember:'旧报告保持',adjust:'',tomorrowTaskId:''},ifMatch:'missing',token:view.token}),report=structuredClone(completed.data),reportVersion=completed.versions[completed.data.id];
 const failed=await app.call('tasks.drop',{operationId:'stale-drop',id:task.id,ifMatch:'stale-version'});assert.equal(failed.errors[0].code,'CONFLICT');assert.equal(history(),null);
 await call('tasks.drop',{id:task.id,ifMatch:version('tasks',task.id)});const fresh=(await call('dailyReview.get',{date:today()})).data;assert(fresh.inboxClearing.cleared);assert.equal(fresh.record._version,reportVersion);assert.deepEqual(fresh.record.dailyReview,report.dailyReview);assert.deepEqual((await call('dailyReview.list')).data.inboxClearedDates,[today()]);
});
test('clear history is assigned to operation day in application timezone and starts fresh the next day',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-29T15:59:59.999Z')});const {app,call,today,history,version}=await fixture(t);let task=(await call('tasks.create',{name:'午夜前'})).data;await call('tasks.drop',{id:task.id,ifMatch:version('tasks',task.id)});assert.equal(today(),'2026-11-29');
 t.mock.timers.setTime(Date.parse('2026-11-29T16:00:00.000Z'));assert.equal(today(),'2026-11-30');assert.equal((await call('dailyReview.get',{date:today()})).data.inboxClearing.cleared,false);assert.equal((await call('dailyReview.get',{date:'2026-11-29'})).data.inboxClearing.cleared,true);
 task=(await call('tasks.create',{name:'午夜后'})).data;await call('tasks.complete',{id:task.id,ifMatch:version('tasks',task.id)});assert.deepEqual(Object.keys(history().days),['2026-11-29','2026-11-30']);
});
test('Markdown interruption remains guarded until recovery commits the task and clear fact together',async t=>{
 const {app,call,history,version}=await fixture(t,'markdown'),task=(await call('tasks.create',{name:'恢复清空'})).data,input={operationId:'markdown-clear',id:task.id,ifMatch:version('tasks',task.id)};
 app.repo.store.failAfter=1;assert.equal((await app.call('tasks.drop',input)).errors[0].code,'INTERRUPTED');assert.equal((await app.call('dailyReview.get',{date:localDay(Date.now(),'Asia/Shanghai')})).errors[0].code,'RECOVERY_REQUIRED');
 app.repo.store.failAfter=null;app.repo.store.recover();assert(history());assert((await call('tasks.drop',input)).replayed);
});
test('a remote completion merged by sync records the same real Inbox transition',async t=>{
 const {app,call,today,history,version}=await fixture(t),native=fakeNative(),raw=native.rows.tasks.get('remote-task');Object.assign(raw,{projectId:null,parentId:null,inInbox:true});
 app.sync=new SyncService(app,{bridge:async(op,args)=>{const out=await native.bridge({op,args});if(!out.ok)throw fail(out.errors[0].code,out.errors[0].message);return out.data;}});
 await call('sync.configure',{patch:{enabled:true,includeInbox:true,includeCompleted:true,remoteProjectIds:[]},ifMatch:version('settings','connection')});
 const sync=async()=>{const out=await call('sync.run');await app.sync.promise;assert.equal(app.sync.job(out.data.id).state,'completed');};
 await sync();assert.equal(app.repo.store.inboxCount(),1);assert.equal(history(),null);
 Object.assign(raw,{completed:true,completionDate:new Date().toISOString(),modified:'2030-01-04T00:00:00Z'});await sync();assert.equal(app.repo.store.inboxCount(),0);assert(history().days[today()]);const first=structuredClone(history());await sync();assert.deepEqual(history(),first);
});
