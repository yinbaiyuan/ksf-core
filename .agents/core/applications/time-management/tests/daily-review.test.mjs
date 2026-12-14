import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Application} from '../domain/api.mjs';
import {dailyFacts,emptyReview,dailyReviewId} from '../domain/daily-review.mjs';
import {dailyReviewAccess,boundedReviewDate} from '../domain/daily-review-fields.mjs';
import {task,initial} from '../domain/model.mjs';
import {at,localDay,addDays} from '../domain/dates.mjs';
const civil=value=>({kind:'date',value});
function factFixture(){const init=initial();return {tasks:[],projects:init.projects,tags:[],timetable:init.timetable,settings:Object.fromEntries(init.settings.map(x=>[x.id,x]))};}
const day='2026-11-29',time=Date.parse('2026-11-29T13:00:00Z');
function fact(all,name,patch={}){const t={...task(name),added:'2026-11-01T00:00:00Z',...patch};all.tasks.push(t);return t;}
test('deadline groups cover overdue, same-day late, early, missing time, no deadline and all flagged tasks',()=>{
 const all=factFixture();
 fact(all,'到期未完',{dueDate:civil(day),flagged:true});
 fact(all,'往期未完',{dueDate:civil(addDays(day,-2))});
 fact(all,'按时',{dueDate:at(day,'18:00','Asia/Shanghai'),status:'completed',completionDate:at(day,'17:00','Asia/Shanghai'),flagged:true});
 fact(all,'往期完成',{dueDate:civil(addDays(day,-1)),status:'completed',completionDate:at(day,'10:00','Asia/Shanghai'),flagged:true});
 fact(all,'当日迟完',{dueDate:at(day,'09:00','Asia/Shanghai'),status:'completed',completionDate:at(day,'10:00','Asia/Shanghai')});
 fact(all,'提前完成',{dueDate:civil(addDays(day,1)),status:'completed',completionDate:at(day,'10:00','Asia/Shanghai')});
 fact(all,'无截止重点',{flagged:true});
 fact(all,'明天截止重点',{flagged:true,dueDate:civil(addDays(day,1))});
 fact(all,'无完成时刻',{dueDate:at(day,'12:00','Asia/Shanghai'),status:'completed',completionDate:civil(day)});
 fact(all,'往天已完成',{flagged:true,status:'completed',completionDate:civil(addDays(day,-1))});
 fact(all,'无日期普通待办');
 fact(all,'后来才添加',{flagged:true,added:'2026-11-30T00:00:00Z'});
 const result=dailyFacts(all,day,time),group=name=>result.rows.find(t=>t.name===name)?.group;
 assert.equal(group('到期未完'),'unfinished');assert.equal(group('往期未完'),'unfinished');assert.equal(group('按时'),'onTime');assert.equal(group('往期完成'),'previous');assert.equal(group('当日迟完'),'other');assert.equal(group('提前完成'),'other');assert.equal(group('无截止重点'),'noDue');assert.equal(group('明天截止重点'),'upcoming');assert.equal(group('无完成时刻'),'unknown');
 assert.equal(group('往天已完成'),undefined);assert.equal(group('无日期普通待办'),undefined);assert.equal(group('后来才添加'),undefined);
 assert.deepEqual(result.priority,{total:5,completed:2,unfinished:3,unknown:0});
 assert(!JSON.stringify(result).includes('actualMinutes'));
});
test('historical inbox stays unknown, while later completion is unfinished on the selected day',()=>{
 const all=factFixture();fact(all,'后一天完成',{dueDate:civil(day),status:'completed',completionDate:civil(addDays(day,1))});
 const result=dailyFacts(all,day,time+86400000);assert.equal(result.inbox,null);assert.equal(result.rows[0].group,'unfinished');assert.equal(result.rows[0].completionDate,null);
});
test('civil deadlines include the whole day, inherited flags and deadlines retain their meaning',()=>{
 for(const timezone of ['America/New_York','Pacific/Kiritimati','Asia/Shanghai']){
  const all=factFixture();all.timetable.timezone=timezone;const p=all.projects[0];p.flagged=true;p.dueDate=civil(day);
  fact(all,'继承',{container:{kind:'project',id:p.id},status:'completed',completionDate:at(day,'23:59',timezone)});
  const result=dailyFacts(all,day,Date.parse(at(day,'23:59',timezone).value));assert.equal(result.rows[0].group,'onTime');assert.equal(result.rows[0].flagged,true);
 }
});
async function fixture(t){const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'time-daily-review-'))),app=new Application(root);let n=0;const call=async(method,input={})=>{const out=await app.call(method,{operationId:'dr-test-'+(++n),...input});assert(out.ok,JSON.stringify(out.errors));return out;};await call('data.init');const date=localDay(Date.now(),'Asia/Shanghai');t.after(()=>{app.repo.store.close?.();fs.rmSync(root,{recursive:true,force:true});});const get=async()=> (await call('dailyReview.get',{date})).data;return {app,call,date,get,root};}
test('save draft changes no task, completion atomically captures facts and moves only the chosen plan',async t=>{
 const {app,call,date,get}=await fixture(t),task=(await call('tasks.create',{name:'首项',flagged:true})).data;
 const fields={remember:'保留原始材料',adjust:'开工先关消息',tomorrowTaskId:task.id},before=app.repo.get('tasks',task.id);
 let view=await get();const saved=await call('dailyReview.save',{date,form:fields,ifMatch:'missing'});assert.deepEqual(app.repo.get('tasks',task.id),before);assert.deepEqual(saved.data.dailyReview.draft,fields);
 view=await get();const input={operationId:'complete-once',date,form:fields,ifMatch:view.record._version,token:view.token};const out=await call('dailyReview.complete',input);assert.equal(out.data.dailyReview.versions.length,1);assert.equal(out.data.dailyReview.draft,null);assert.equal(app.repo.get('tasks',task.id).data.plannedDate.value,addDays(date,1));
 const snapshot=structuredClone(out.data.dailyReview.versions[0]);
 const replay=await call('dailyReview.complete',input);assert(replay.replayed);assert.equal(replay.data.dailyReview.versions.length,1);
 await call('tasks.update',{id:task.id,patch:{name:'后来改名',flagged:false},ifMatch:app.repo.get('tasks',task.id).version});
 assert.deepEqual((await get()).latest,snapshot);
 view=await get();const corrected=await call('dailyReview.complete',{date,form:{...fields,adjust:'新的调整'},ifMatch:view.record._version,token:view.token});assert.equal(corrected.data.dailyReview.versions.length,2);assert.deepEqual(corrected.data.dailyReview.versions[0],snapshot);
});
test('concurrent tasks, report edits and unknown operations cannot partially apply or duplicate a completion',async t=>{
 const {app,call,date,get}=await fixture(t),task=(await call('tasks.create',{name:'待选任务'})).data,view=await get();
 await call('tasks.update',{id:task.id,patch:{name:'另一窗口修改'},ifMatch:app.repo.get('tasks',task.id).version});
 const before=app.repo.get('tasks',task.id),bad=await app.call('dailyReview.complete',{operationId:'stale-tasks',date,form:{...emptyReview(),tomorrowTaskId:task.id},ifMatch:'missing',token:view.token});assert.equal(bad.errors[0].code,'REVIEW_CHANGED');assert.deepEqual(app.repo.get('tasks',task.id),before);assert.equal(app.repo.store.get('records',dailyReviewId(date)),null);
 const fresh=await get();await call('dailyReview.save',{date,form:emptyReview(),ifMatch:'missing'});
 const conflict=await app.call('dailyReview.complete',{operationId:'stale-review',date,form:emptyReview(),ifMatch:'missing',token:fresh.token});assert.equal(conflict.errors[0].code,'CONFLICT');
});
test('SQLite interruption rolls back both report and task arrangement; same operation can be reconciled safely',async t=>{
 const {app,call,date,get}=await fixture(t),task=(await call('tasks.create',{name:'原子安排'})).data,view=await get(),before=app.repo.get('tasks',task.id);
 const input={operationId:'atomic-completion',date,form:{...emptyReview(),tomorrowTaskId:task.id},ifMatch:'missing',token:view.token};app.repo.store.failAfter=1;
 const failed=await app.call('dailyReview.complete',input);assert.equal(failed.errors[0].code,'INTERRUPTED');assert.deepEqual(app.repo.get('tasks',task.id),before);assert.equal(app.repo.store.get('records',dailyReviewId(date)),null);app.repo.store.failAfter=null;
 const done=await call('dailyReview.complete',input),receipt=await call('operations.get',{id:input.operationId});assert.deepEqual(receipt.data.result.data,done.data);
});
test('daily content is protected from generic editing and old review notes remain readable',async t=>{
 const {app,call,date,get}=await fixture(t);await call('records.create',{name:'旧笔记',note:'原文保留',category:'review',date});await call('dailyReview.save',{date,form:emptyReview(),ifMatch:'missing'});
 const view=await get();assert.equal(view.legacy[0].note,'原文保留');assert.equal((await call('dailyReview.list')).data.items[0].status,'draft');
 const bad=await app.call('records.update',{id:view.record.id,ifMatch:view.record._version,patch:{note:'覆盖'}});assert(!bad.ok);assert.equal((await get()).record.note,'');
});
test('tomorrow selection preserves an existing timed appointment and changes it in the report transaction',async t=>{
 const {app,call,date,get}=await fixture(t),task=(await call('tasks.create',{name:'已有日程'})).data;
 await call('tasks.setAppointment',{id:task.id,data:{start:at(date,'14:00','Asia/Shanghai'),end:at(date,'15:30','Asia/Shanghai'),allDay:false},ifMatch:app.repo.get('timetable','personal').version,taskIfMatch:app.repo.get('tasks',task.id).version});
 const view=await get();await call('dailyReview.complete',{date,form:{...emptyReview(),tomorrowTaskId:task.id},ifMatch:'missing',token:view.token});
 const next=app.repo.get('tasks',task.id).data,block=app.repo.get('timetable','personal').data.busyBlocks.find(b=>b.source?.taskId===task.id&&b.state==='active');
 assert.equal(localDay(Date.parse(block.start.value),'Asia/Shanghai'),addDays(date,1));assert.equal(Date.parse(block.end.value)-Date.parse(block.start.value),90*60000);assert.equal(new Date(next.plannedDate.value).getUTCHours(),6);assert.equal(block.allDay,false);
});
test('closed tomorrow task rejects the entire completion, optional empty forms still complete',async t=>{
 const {app,call,date,get}=await fixture(t),task=(await call('tasks.create',{name:'已结束'})).data;await call('tasks.complete',{id:task.id,ifMatch:task._version||app.repo.get('tasks',task.id).version});let view=await get();
 const bad=await app.call('dailyReview.complete',{operationId:'closed-next',date,form:{...emptyReview(),tomorrowTaskId:task.id},ifMatch:'missing',token:view.token});assert.equal(bad.errors[0].code,'INVALID_TOMORROW_TASK');assert.equal(app.repo.store.get('records',dailyReviewId(date)),null);
 const good=await call('dailyReview.complete',{date,form:emptyReview(),ifMatch:'missing',token:view.token});assert.equal(good.data.dailyReview.versions.length,1);
});
test('only today starts a review; past missing reports and future dates cannot write',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-29T04:00:00Z')});
 const {app,call,date}=await fixture(t),previous=addDays(date,-1),next=addDays(date,1),old=(await call('dailyReview.get',{date:previous})).data;
 assert.deepEqual(old.access,{canView:true,canCreate:false,canWrite:false,canSchedule:false});
 const revision=app.repo.store.revision();
 for(const method of ['dailyReview.save','dailyReview.complete']){
  const past=await app.call(method,{operationId:'missed-'+method,date:previous,form:emptyReview(),ifMatch:'missing',...(method==='dailyReview.complete'?{token:old.token}:{})});assert.equal(past.errors[0].code,'REVIEW_DATE_CLOSED');
  const future=await app.call(method,{operationId:'future-'+method,date:next,form:emptyReview(),ifMatch:'missing',...(method==='dailyReview.complete'?{token:old.token}:{})});assert.equal(future.errors[0].code,'REVIEW_DATE_FUTURE');
 }
 assert.equal((await app.call('dailyReview.get',{date:next})).errors[0].code,'REVIEW_DATE_FUTURE');assert.equal(app.repo.store.revision(),revision);assert.equal(app.repo.store.list('records').length,0);
 const current=(await call('dailyReview.get',{date})).data;assert(current.access.canCreate);await call('dailyReview.complete',{date,form:emptyReview(),ifMatch:'missing',token:current.token});
 assert.equal((await call('dailyReview.list')).data.items[0].date,date);
});
test('a draft crossing midnight stays readable but cannot become a first completed review',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-29T15:59:59.999Z')});
 const {app,call,date,get}=await fixture(t),input={operationId:'last-minute-draft',date,form:{...emptyReview(),remember:'跨日也保留输入'},ifMatch:'missing'};
 const saved=await call('dailyReview.save',input);t.mock.timers.setTime(Date.parse('2026-11-29T16:00:00.000Z'));
 const past=await get();assert.equal(past.today,'2026-11-30');assert.equal(past.form.remember,'跨日也保留输入');assert.equal(past.access.canWrite,false);
 for(const method of ['dailyReview.save','dailyReview.complete']){const out=await app.call(method,{operationId:'after-midnight-'+method,date,form:input.form,ifMatch:saved.versions[saved.data.id],...(method==='dailyReview.complete'?{token:past.token}:{})});assert.equal(out.errors[0].code,'REVIEW_DATE_CLOSED');}
 const replay=await call('dailyReview.save',input);assert(replay.replayed);assert.equal(replay.data.dailyReview.versions.length,0);
 const current=(await call('dailyReview.get',{date:'2026-11-30'})).data;await call('dailyReview.complete',{date:'2026-11-30',form:emptyReview(),ifMatch:'missing',token:current.token});
 assert.equal((await get()).latest,null);
});
test('past completed reviews can be corrected without changing their facts or reapplying task arrangements',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-29T04:00:00Z')});
 const {app,call,date,get}=await fixture(t),task=(await call('tasks.create',{name:'原重点',flagged:true})).data,fields={...emptyReview(),remember:'当天原文',tomorrowTaskId:task.id};
 let view=await get();const first=await call('dailyReview.complete',{date,form:fields,ifMatch:'missing',token:view.token}),version=structuredClone(first.data.dailyReview.versions[0]);
 t.mock.timers.setTime(Date.parse('2026-11-30T04:00:00Z'));
 await call('tasks.update',{id:task.id,patch:{name:'后来改名',flagged:false,plannedDate:civil('2026-12-03')},ifMatch:app.repo.get('tasks',task.id).version});const laterTask=app.repo.get('tasks',task.id);
 view=await get();assert.equal(view.access.canWrite,true);assert.equal(view.access.canSchedule,false);assert.deepEqual(view.facts,version.facts);
 const correctedFields={...fields,adjust:'补充一天后的认识'};await call('dailyReview.save',{date,form:correctedFields,ifMatch:view.record._version});view=await get();
 const corrected=await call('dailyReview.complete',{date,form:correctedFields,ifMatch:view.record._version,token:'current-task-changes-do-not-rewrite-history'});
 assert.equal(corrected.data.dailyReview.versions.length,2);assert.deepEqual(corrected.data.dailyReview.versions[0],version);assert.deepEqual(corrected.data.dailyReview.versions[1].facts,version.facts);assert.deepEqual(corrected.data.dailyReview.versions[1].arrangement,version.arrangement);assert.deepEqual(app.repo.get('tasks',task.id),laterTask);
 view=await get();const rejected=await app.call('dailyReview.complete',{operationId:'change-old-arrangement',date,form:{...correctedFields,tomorrowTaskId:''},ifMatch:view.record._version,token:view.token});assert.equal(rejected.errors[0].code,'REVIEW_ARRANGEMENT_READ_ONLY');assert.deepEqual(app.repo.get('tasks',task.id),laterTask);
});
test('date boundaries follow the application timezone, including a DST-shortened day',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-03-08T04:59:59.999Z')});
 const {app,call}=await fixture(t),tt=app.repo.get('timetable','personal');await call('timetable.update',{data:{...tt.data,timezone:'America/New_York'},ifMatch:tt.version});
 let view=(await call('dailyReview.get',{date:'2026-03-07'})).data;assert.equal(view.today,'2026-03-07');assert(view.access.canCreate);assert.equal((await app.call('dailyReview.get',{date:'2026-03-08'})).errors[0].code,'REVIEW_DATE_FUTURE');
 t.mock.timers.setTime(Date.parse('2026-03-08T05:00:00.000Z'));view=(await call('dailyReview.get',{date:'2026-03-08'})).data;assert.equal(view.today,'2026-03-08');
 t.mock.timers.setTime(Date.parse('2026-03-09T03:59:59.999Z'));assert.equal((await call('dailyReview.get',{date:'2026-03-08'})).data.access.canCreate,true);
 t.mock.timers.setTime(Date.parse('2026-03-09T04:00:00.000Z'));assert.equal((await call('dailyReview.get',{date:'2026-03-08'})).data.access.canWrite,false);
});
test('restored future dates clamp to today, while past completed dates remain correctable',()=>{
 assert.equal(boundedReviewDate('2026-11-30',day),day);assert.equal(boundedReviewDate('bad-date',day),day);assert.equal(boundedReviewDate('2026-11-28',day),'2026-11-28');
 assert.equal(dailyReviewAccess('2026-11-30',day,true).canWrite,false);assert.equal(dailyReviewAccess('2026-11-28',day,true).canWrite,true);assert.equal(dailyReviewAccess('2026-11-28',day,false).canWrite,false);
});
