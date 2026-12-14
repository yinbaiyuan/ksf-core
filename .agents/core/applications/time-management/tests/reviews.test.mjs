import {restoreNavigation} from '../ui/navigation-restore.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Application} from '../domain/api.mjs';import {reviewDue,reviewQueue,reviewSnapshot,futureWorkspace} from '../domain/reviews.mjs';import {at,localDay,addDays} from '../domain/dates.mjs';
import {futureScope,reviewTarget,restoreFutureNavigation,reviewRows} from '../ui/future-model.mjs';
async function fixture(t){const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'time-review-')));const app=new Application(root);let seq=0;const call=async(method,args={})=>{const out=await app.call(method,{operationId:'review-test-'+(++seq),...args});assert(out.ok,JSON.stringify(out.errors));return out;};await call('data.init');t.after(()=>{app.repo.store.close?.();fs.rmSync(root,{recursive:true,force:true});});const update=(kind,id,patch)=>call(kind+'.update',{id,patch,ifMatch:app.repo.get(kind,id).version});const mark=async(snapshot,extra={})=>app.call('reviews.mark',{operationId:'mark-'+(++seq),id:snapshot.project.id,ifMatch:snapshot.project._version,snapshotToken:snapshot.snapshotToken,reviewedTaskIds:snapshot.reviewedTaskIds,confirmed:true,...extra});return {app,call,update,mark,root};}
const day='2026-11-29',now=Date.parse(day+'T04:00:00Z'),civil=d=>({kind:'date',value:d});
test('review dates include all of local today, exclude next midnight, and ignore ended projects',()=>{
 const p={status:'active',nextReviewDate:civil(day)};for(const tz of ['Asia/Shanghai','America/New_York','Pacific/Kiritimati','Pacific/Honolulu']){const date=localDay(now,tz);assert(reviewDue({...p,nextReviewDate:civil(date)},tz,now));assert(!reviewDue({...p,nextReviewDate:at(date,'24:00',tz)},tz,now));assert(reviewDue({...p,nextReviewDate:at(date,'23:59',tz)},tz,now));}
 assert(reviewDue({...p,status:'onHold'},'Asia/Shanghai',now));for(const status of ['completed','dropped'])assert(!reviewDue({...p,status},'Asia/Shanghai',now));assert(!reviewDue({...p,nextReviewDate:null},'Asia/Shanghai',now));
});
test('DST and cross-midnight queue boundaries use civil dates rather than elapsed 24 hours',()=>{
 for(const [instant,tz,date]of [['2026-03-08T06:59Z','America/New_York','2026-03-08'],['2026-11-01T06:30Z','America/New_York','2026-11-01'],['2026-11-28T16:00Z','Asia/Shanghai',day]]){assert(reviewDue({status:'active',nextReviewDate:at(date,'23:59',tz)},tz,Date.parse(instant)));assert(!reviewDue({status:'active',nextReviewDate:at(date,'24:00',tz)},tz,Date.parse(instant)));}
});
test('workspace and reviews.list share all-project queue, independent of selected forecast date',async t=>{
 const {app,call,update}=await fixture(t),p=(await call('projects.create',{name:'普通项目'})).data,q=(await call('projects.create',{name:'搁置项目'})).data;
 const today=localDay(Date.now(),'Asia/Shanghai');await update('projects',p.id,{nextReviewDate:civil(today)});await update('projects',q.id,{status:'onHold',nextReviewDate:civil('2000-01-01')});
 const pool=app.repo.all().settings.organization.roles.week;app.repo.store.transaction({operationId:'due-pool'},tx=>{const r=app.repo.get('projects',pool);tx.put('projects',{...r.data,nextReviewDate:civil(today)},r.version);return {data:{}};});
 const list=(await call('reviews.list',{date:'2099-01-01'})).data.items,ws=(await call('workspace.overview',{date:'2000-01-01',mode:'compact'})).data;
 assert.deepEqual(ws.dueProjects.map(x=>x.id),list.map(x=>x.id));assert.deepEqual(ws.future.dueProjects,list);assert.equal(list[0].id,q.id);assert.equal(list.length,3);assert(list.some(x=>x.id===pool));
});
test('snapshot returns every active descendant including children of closed ancestors',async t=>{
 const {app,call}=await fixture(t),p=(await call('projects.create',{name:'完整范围'})).data,parent=(await call('tasks.create',{name:'已关闭父任务',container:{kind:'project',id:p.id}})).data,child=(await call('tasks.create',{name:'未完成子任务',container:{kind:'task',id:parent.id}})).data;
 await call('tasks.complete',{id:parent.id,ifMatch:app.repo.get('tasks',parent.id).version});const s=(await call('reviews.get',{id:p.id})).data;
 assert.deepEqual(s.reviewedTaskIds,[child.id]);assert.equal(s.items[0].effective.inheritedClosed,true);assert.equal(s.ancestors[0].id,parent.id);assert.equal(s.ancestors[0].status,'completed');assert.deepEqual(reviewRows(s,'子任务').map(t=>t.id),[parent.id,child.id]);
});
test('snapshot is not paged at 500 and search does not shrink confirmation scope',async t=>{
 const {app,call,mark}=await fixture(t),p=(await call('projects.create',{name:'大清单'})).data;
 const {task}=await import('../domain/model.mjs');app.repo.store.transaction({operationId:'large-review'},tx=>{for(let i=0;i<620;i++)tx.put('tasks',{...task('事项 '+i),container:{kind:'project',id:p.id},order:i},'missing');return {data:{}};});
 const s=(await call('reviews.get',{id:p.id})).data;assert.equal(s.items.length,620);assert.equal(reviewRows(s,'事项 619').length,1);const out=await mark(s,{reviewedTaskIds:[s.items[619].id]});assert(!out.ok);assert.equal(out.errors[0].code,'INCOMPLETE_REVIEW');assert((await mark(s)).ok);
});
test('one explicit whole-project confirmation only updates review dates and replays the same receipt',async t=>{
 const {app,call,mark}=await fixture(t),p=(await call('projects.create',{name:'提前回顾',reviewInterval:{steps:1,unit:'weeks'}})).data,task=(await call('tasks.create',{name:'未安排事项',container:{kind:'project',id:p.id}})).data;
 const before=app.repo.get('tasks',task.id),s=(await call('reviews.get',{id:p.id})).data;assert(!s.reviewDue);assert(!(await mark(s,{confirmed:false})).ok);
 const op='stable-whole-review',out=await mark(s,{operationId:op});assert(out.ok);assert.deepEqual(app.repo.get('tasks',task.id),before);const repeat=await mark(s,{operationId:op});assert(repeat.ok&&repeat.replayed);assert.deepEqual(repeat.data,out.data);assert((await call('operations.get',{id:op})).data.result.data.lastReviewDate);
});
for(const change of ['edit','new','moveOut','moveIn','complete','ancestor'])test('concurrent '+change+' invalidates full review token atomically',async t=>{
 const {app,call,update,mark}=await fixture(t),p=(await call('projects.create',{name:'并发检查'})).data,parent=(await call('tasks.create',{name:'父',container:{kind:'project',id:p.id}})).data,task=(await call('tasks.create',{name:'子',container:{kind:'task',id:parent.id}})).data;
 const s=(await call('reviews.get',{id:p.id})).data,oldProject=app.repo.get('projects',p.id);
 if(change==='edit')await update('tasks',task.id,{note:'其他窗口修改'});if(change==='new')await call('tasks.create',{name:'新增',container:{kind:'project',id:p.id}});if(change==='moveOut')await call('tasks.move',{id:task.id,container:{kind:'inbox'},ifMatch:app.repo.get('tasks',task.id).version});if(change==='moveIn'){const x=(await call('tasks.create',{name:'移入'})).data;await call('tasks.move',{id:x.id,container:{kind:'project',id:p.id},ifMatch:app.repo.get('tasks',x.id).version});}if(change==='complete')await call('tasks.complete',{id:task.id,ifMatch:app.repo.get('tasks',task.id).version});if(change==='ancestor')await update('tasks',parent.id,{name:'父任务改变'});
 const out=await mark(s);assert(!out.ok);assert.equal(out.errors[0].code,'REVIEW_CHANGED');assert.deepEqual(app.repo.get('projects',p.id),oldProject);const fresh=(await call('reviews.get',{id:p.id})).data;assert((await mark(fresh)).ok);
});
test('project changes and ended state cannot be silently marked',async t=>{
 const {app,call,update,mark}=await fixture(t),p=(await call('projects.create',{name:'项目状态'})).data,s=(await call('reviews.get',{id:p.id})).data;await update('projects',p.id,{status:'completed'});assert.equal((await mark(s)).errors[0].code,'CONFLICT');const fresh=(await call('reviews.get',{id:p.id})).data;assert(!fresh.reviewable);assert.equal((await mark(fresh)).errors[0].code,'INVALID_STATE');
});
test('snapshot source failure is read-only and marking without a token stays backward compatible',async t=>{
 const {app,call}=await fixture(t);assert.equal((await app.call('reviews.get',{id:'missing'})).errors[0].code,'NOT_FOUND');const p=(await call('projects.create',{name:'兼容空项目'})).data;const out=await call('reviews.mark',{id:p.id,confirmed:true,reviewedTaskIds:[],ifMatch:app.repo.get('projects',p.id).version});assert(out.data.lastReviewDate);
});
test('future counts and browsing include active descendants even when their parent is closed',async t=>{
 const {app,call}=await fixture(t),id=app.repo.all().settings.organization.roles.week,p=(await call('tasks.create',{name:'父',container:{kind:'project',id}})).data;await call('tasks.create',{name:'子',container:{kind:'task',id:p.id}});await call('tasks.complete',{id:p.id,ifMatch:app.repo.get('tasks',p.id).version});const v=futureWorkspace(app.repo.all());assert.equal(v.total,1);assert.equal(v.pools.find(x=>x.id===id).ids.length,1);assert.equal(v.tasks.length,1);
});
test('entry defaults, explicit targets, early review and legacy navigation preserve intent and drafts',()=>{
 const v={dueProjects:[{id:'ordinary'}]},empty={dueProjects:[]};assert.equal(futureScope({},v),'review');assert.equal(futureScope({},empty),'all');assert.equal(futureScope({futureScope:'month'},v),'month');assert.equal(futureScope({reviewProjectId:'early'},empty),'review');assert.equal(reviewTarget({reviewProjectId:'early'},v),'early');
 const value={drafts:{note:{value:'保留输入'}},ui:{page:'checks',reviewProjectId:'p',selectedTask:'t',perspectiveLocations:{checks:{page:'checks',reviewProjectId:'q'}}}};const out=restoreFutureNavigation(value);assert.equal(out.ui.page,'future');assert.equal(out.ui.futureScope,'review');assert.equal(out.ui.reviewProjectId,'p');assert.equal(out.ui.selectedTask,'t');assert.equal(out.ui.perspectiveLocations.future.reviewProjectId,'q');assert.strictEqual(out.drafts,value.drafts);assert.deepEqual(restoreFutureNavigation(out),out);
});

test('durable loader composes former checks and week navigation without touching drafts',()=>{const draft={capture:{value:{name:'原草稿'}}};const checks=restoreNavigation({drafts:draft,ui:{page:'checks',reviewProjectId:'p',selectedTask:'t'}});assert.equal(checks.ui.page,'future');assert.equal(checks.ui.reviewProjectId,'p');assert.equal(checks.ui.futureScope,'review');assert.strictEqual(checks.drafts,draft);const week=restoreNavigation({date:'2026-11-29',drafts:draft,ui:{page:'week'}});assert.equal(week.ui.page,'forecast');assert.equal(week.ui.forecastBucket,'2026-11-29');});

test('unified project directory pins four pools, adds only due ordinary projects, and counts the same scope',async t=>{
 const {app,call,update}=await fixture(t),today=localDay(Date.now(),'Asia/Shanghai'),roles=app.repo.all().settings.organization.roles;
 const poolTask=(await call('tasks.create',{name:'保留事项',container:{kind:'project',id:roles.week}})).data;
 const due=(await call('projects.create',{name:'普通到期项目'})).data,empty=(await call('projects.create',{name:'到期空项目'})).data,later=(await call('projects.create',{name:'明天检查'})).data,ended=(await call('projects.create',{name:'已完成项目'})).data;
 for(const p of [due,empty,ended])await update('projects',p.id,{nextReviewDate:civil(today)});
 await update('projects',empty.id,{status:'onHold'});await update('projects',later.id,{nextReviewDate:civil(addDays(today,1))});await update('projects',ended.id,{status:'completed'});
 const dueTask=(await call('tasks.create',{name:'待回顾行动',container:{kind:'project',id:due.id}})).data;await call('tasks.create',{name:'不该显示',container:{kind:'project',id:later.id}});
 const v=futureWorkspace(app.repo.all());assert.equal(v.projects.length,6);assert.deepEqual(v.projects.slice(0,4).map(p=>p.role),['week','month','quarter','year']);assert(v.projects.slice(0,4).every(p=>p.pinned));assert.equal(v.projects.find(p=>p.id===roles.quarter).ids.length,0);assert(v.projects.some(p=>p.id===empty.id));assert(!v.projects.some(p=>[later.id,ended.id].includes(p.id)));assert.equal(v.itemCount,2);assert.equal(v.total,1);assert.equal(v.projects.reduce((n,p)=>n+p.ids.length,0),v.itemCount);assert.deepEqual(new Set(v.tasks.map(t=>t.id)),new Set([poolTask.id,dueTask.id]));
});
test('ordinary project leaves directory after review without completing or moving its tasks',async t=>{
 const {app,call,update,mark}=await fixture(t),p=(await call('projects.create',{name:'回顾后退出',reviewInterval:{steps:1,unit:'weeks'}})).data;
 await update('projects',p.id,{nextReviewDate:civil(localDay(Date.now(),'Asia/Shanghai'))});const task=(await call('tasks.create',{name:'仍需做的事情',container:{kind:'project',id:p.id}})).data,before=app.repo.get('tasks',task.id);assert(futureWorkspace(app.repo.all()).projects.some(x=>x.id===p.id));const s=(await call('reviews.get',{id:p.id})).data;assert((await mark(s)).ok);const v=futureWorkspace(app.repo.all());assert(!v.projects.some(x=>x.id===p.id));assert.equal(v.projects.length,4);assert.equal(v.itemCount,0);assert.deepEqual(app.repo.get('tasks',task.id),before);
});
test('a due pool is listed once and remains pinned after its review',async t=>{
 const {app,call,mark}=await fixture(t),id=app.repo.all().settings.organization.roles.week;
 app.repo.store.transaction({operationId:'pin-due-date'},tx=>{const p=app.repo.get('projects',id);tx.put('projects',{...p.data,nextReviewDate:civil(localDay(Date.now(),'Asia/Shanghai'))},p.version);return {data:{}};});
 let v=futureWorkspace(app.repo.all());assert.equal(v.projects.filter(p=>p.id===id).length,1);assert(v.projects.find(p=>p.id===id).reviewDue);assert((await mark((await call('reviews.get',{id})).data)).ok);v=futureWorkspace(app.repo.all());assert.equal(v.projects.length,4);assert(v.projects.find(p=>p.id===id).pinned);assert(!v.projects.find(p=>p.id===id).reviewDue);
});
test('all view preserves closed ancestors for due ordinary projects without counting them as actions',async t=>{
 const {app,call,update}=await fixture(t),p=(await call('projects.create',{name:'完整项目汇总'})).data;await update('projects',p.id,{nextReviewDate:civil(localDay(Date.now(),'Asia/Shanghai'))});const parent=(await call('tasks.create',{name:'已关闭父项',container:{kind:'project',id:p.id}})).data,child=(await call('tasks.create',{name:'未完成子项',container:{kind:'task',id:parent.id}})).data;await call('tasks.complete',{id:parent.id,ifMatch:app.repo.get('tasks',parent.id).version});const v=futureWorkspace(app.repo.all());assert.equal(v.itemCount,1);assert.deepEqual(v.projects.find(x=>x.id===p.id).ids,[child.id]);assert.equal(v.ancestors[0].id,parent.id);assert.deepEqual(reviewRows({items:v.tasks,ancestors:v.ancestors},'子项').map(t=>t.id),[parent.id,child.id]);
});
test('legacy pool selection resolves to that same project while obsolete empty review scope becomes all',()=>{
 const v={pools:[{role:'week',id:'pinned-week'}],dueProjects:[{id:'due-business'}]};assert.equal(reviewTarget({futureScope:'week',reviewProjectId:'old-project'},v),'pinned-week');assert.equal(futureScope({futureScope:'review'},{dueProjects:[]}),'all');assert.equal(futureScope({futureScope:'review',futureReviewFinished:true},{dueProjects:[]}),'review');assert.equal(futureScope({futureScope:'review',reviewProjectId:'explicit-early-project'},{dueProjects:[]}),'review');
});
