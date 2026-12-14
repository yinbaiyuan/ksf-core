import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Application} from '../domain/api.mjs';import {attention} from '../domain/attention.mjs';import {desktopOverview} from '../domain/desktop-card.mjs';import {at} from '../domain/dates.mjs';
import {cardCompletion,cardRead,announceCardChange,cardNavigation,cardNavigationPatch,restoreCardNavigation,shouldApplyCardNavigation,cardRoute,serialCardRefresh} from '../ui/desktop-card-model.mjs';
import {forecastDayModel} from '../ui/forecast-day-model.mjs';
import {cardForecastScope,forecastEvents} from '../ui/attention-model.mjs';
import {inboxSnapshot} from '../domain/inbox.mjs';
const DAY='2030-01-02',TZ='Asia/Shanghai',NOW=Date.parse('2030-01-02T02:00:00Z');
async function fixture(t){const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'time-card-'))),app=new Application(root);t.after(()=>{app.automatic.stop();app.repo.store.close();fs.rmSync(root,{recursive:true,force:true});});let n=0;const call=async(m,p={})=>{const r=await app.call(m,{operationId:'desktop-test-'+(++n),...p});assert(r.ok,JSON.stringify(r));return r;};await call('data.init');return {app,call};}
test('desktop is the same ordered current attention snapshot with a small payload and versions',async t=>{
 const {app,call}=await fixture(t),roles=app.repo.all().settings.organization.roles;
 await call('tasks.create',{name:'到点',plannedDate:at(DAY,'09:00',TZ),container:{kind:'project',id:roles.noProject}});
 const future=await call('tasks.create',{name:'未来计划',plannedDate:at(DAY,'15:00',TZ)});
 const due=await call('tasks.create',{name:'截止',plannedDate:{kind:'date',value:'2030-01-03'}});await call('tasks.update',{id:due.data.id,patch:{dueDate:{kind:'date',value:DAY}},ifMatch:due.versions[due.data.id]});
 await call('tasks.create',{name:'随手收集'});await call('tasks.create',{name:'未来池',container:{kind:'project',id:roles.week}});
 const all=app.repo.all(),card=desktopOverview(app.repo,NOW);assert.deepEqual(card.tasks.map(t=>t.id),attention(all,NOW).currentIds);assert.equal(card.tasks[0].id,due.data.id);assert(!card.tasks.some(t=>t.id===future.data.id));assert(card.tasks.every(t=>typeof t.version==='string'));assert(!('sync' in card));assert(!('timetable' in card));assert(!('settings' in card));
 const query=await call('desktop.overview');assert.equal(query.data.timezone,TZ);assert(query.data.taskCount>=0);
});
test('nearest appointments include ongoing and all-day, exclude ended and cancelled, preserve independent titles',async t=>{
 const {app,call}=await fixture(t);
 for(const [id,start,end,state='active',allDay=false]of [['ended','08:00','09:00'],['now','09:30','10:30'],['next','11:00','12:00'],['later','13:00','14:00'],['cancelled','10:00','11:00','cancelled']]){
  if(state==='cancelled')continue;
  await call('appointments.save',{id,data:{id,title:id,state,allDay,start:at(DAY,start,TZ),end:at(DAY,end,TZ)},ifMatch:app.repo.get('timetable','personal').version});
 }
 let v=desktopOverview(app.repo,NOW);assert.deepEqual(v.appointments.map(x=>x.id),['now','next']);assert.equal(v.appointments[0].ongoing,true);assert.equal(v.appointmentCount,3);
 await call('appointments.save',{id:'all',data:{id:'all',title:'全天',state:'active',allDay:true,start:{kind:'date',value:DAY},end:{kind:'date',value:'2030-01-03'}},ifMatch:app.repo.get('timetable','personal').version});v=desktopOverview(app.repo,NOW);assert.equal(v.appointments[0].id,'all');
 assert.equal(desktopOverview(app.repo,Date.parse('2030-01-03T02:00Z')).appointments.length,0);
});
function fakeSDK(app,options={}){const values=new Map(),calls=[];let fail=false;const sdk={appId:'test-'+crypto.randomUUID(),surfaceId:'a',session:{get:k=>values.get(k),set:(k,v)=>values.set(k,v)},call:async(m,p)=>{calls.push([m,p]);if(m==='tasks.complete'&&options.reject)return {ok:false,errors:[{code:'CONFLICT',message:'已变化'}]};const r=await app.call(m,p);if(m==='tasks.complete'&&options.unknown&&!fail){fail=true;throw new Error('响应中断');}return r;}};return {sdk,calls,values};}
test('completion persists exact operation before send; duplicate clicks and unknown reload do not repeat writes',async t=>{
 const {app,call}=await fixture(t),task=(await call('tasks.create',{name:'卡片完成'})).data,{sdk,calls,values}=fakeSDK(app,{unknown:true}),row={id:task.id,name:task.name,version:app.repo.get('tasks',task.id).version};
 const c=cardCompletion(sdk);await c.init();const first=c.complete(row);await assert.rejects(c.complete(row));await assert.rejects(first,/响应中断/);assert(c.pending);const op=c.pending.input.operationId;assert.equal([...values.values()][0].pending.input.operationId,op);assert.equal(app.repo.get('tasks',task.id).data.status,'completed');
 const restored=cardCompletion(sdk);await restored.init();assert.equal(restored.pending.input.operationId,op);await restored.recover();assert.equal(restored.pending,null);assert.equal(calls.filter(x=>x[0]==='tasks.complete').length,1);
});
test('a known conflict clears only the pending request, preserving the task and allowing a deliberate retry',async t=>{
 const {app,call}=await fixture(t),task=(await call('tasks.create',{name:'并发'})).data,{sdk}=fakeSDK(app,{reject:true}),c=cardCompletion(sdk);await c.init();await assert.rejects(c.complete({id:task.id,name:task.name,version:app.repo.get('tasks',task.id).version}),/已变化/);assert.equal(c.pending,null);assert.equal(app.repo.get('tasks',task.id).data.status,'active');
});
test('durable save failure never sends a task mutation',async t=>{
 const {app}=await fixture(t),{sdk,calls}=fakeSDK(app);sdk.durableSession={read:async()=>({record:null,etag:null}),write:async()=>{throw Error('磁盘错误');}};const c=cardCompletion(sdk);await c.init();await assert.rejects(c.complete({id:'test',name:'保留'}),/磁盘错误/);assert.equal(calls.length,0);
});
test('two cards coalesce reads but have independent pending identities; invalidation reads fresh data',async t=>{
 const {app}=await fixture(t),{sdk,calls}=fakeSDK(app);await Promise.all([cardRead(sdk),cardRead(sdk)]);assert.equal(calls.length,1);announceCardChange();await cardRead(sdk);assert.equal(calls.length,2);
});
test('desktop deep links preserve stable targets and reject invalid dates',()=>{
 const r=cardNavigation(cardRoute({taskId:'任务ID',date:DAY}));assert.equal(r.taskId,'任务ID');assert.equal(r.date,DAY);assert.equal(r.page,'forecast');assert(cardNavigation(cardRoute({capture:true})).capture);assert.equal(cardNavigation('?page=today'),null);assert.equal(cardNavigation('?tmIntent=abc&tmDate=oops').date,null);
});
test('operation-record initialization can retry without losing a saved pending operation',async()=>{
 let attempts=0;const saved={method:'tasks.complete',input:{operationId:'original'},name:'原任务'},sdk={surfaceId:'retry',durableSession:{read:async()=>{if(++attempts===1)throw Error('暂时不可读');return {record:{value:{pending:saved}},etag:'v1'};}}},c=cardCompletion(sdk);
 await assert.rejects(c.init(),/暂时不可读/);assert.equal(c.ready,false);await c.init();assert.equal(c.ready,true);assert.equal(c.pending.input.operationId,'original');
});
test('malformed, missing and internal-error responses preserve the original pending operation',async()=>{
 for(const out of [undefined,{}, {ok:false,errors:[]}, {ok:false,errors:[{code:'INVALID_RESPONSE'}]},{ok:false,errors:[{code:'INTERNAL_ERROR'}]}]){
  const values=new Map(),sdk={surfaceId:'unknown',session:{get:k=>values.get(k),set:(k,v)=>values.set(k,v)},call:async()=>out},c=cardCompletion(sdk);await c.init();await assert.rejects(c.complete({id:'t',name:'任务',version:'v'}));assert(c.pending,'unknown response must not clear operation');
 }
});
test('an invalidated in-flight overview is discarded and exactly one fresh read is queued',async()=>{
 const gates=[],seen=[];let calls=0;const reader=serialCardRefresh(()=>{calls++;return new Promise(resolve=>gates.push(resolve));},out=>seen.push(out),e=>{throw e;});
 const first=reader.refresh();reader.refresh(true);reader.refresh(true);assert.equal(calls,1);gates[0]('stale task');await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,2);assert.deepEqual(seen,[]);gates[1]('after completion');await first;assert.deepEqual(seen,['after completion']);reader.dispose();
});
test('receipt lookup failure keeps the original pending operation available for another check',async()=>{
 const values=new Map(),sdk={surfaceId:'recover',session:{get:k=>values.get(k),set:(k,v)=>values.set(k,v)},call:async m=>m==='operations.get'?{ok:false,errors:[{code:'NOT_FOUND',message:'暂未查到，请保留原操作'}]}:{ok:false,errors:[{code:'OUTCOME_UNKNOWN',message:'响应中断'}]}},c=cardCompletion(sdk);await c.init();await assert.rejects(c.complete({id:'t',name:'任务',version:'v'}));const id=c.pending.input.operationId;await assert.rejects(c.recover(),/暂未查到/);assert.equal(c.pending.input.operationId,id);assert.equal(c.busy,false);
});
test('an ok flag without a complete matching task receipt is still unknown',async()=>{
 for(const out of [{ok:true},{ok:true,data:{id:'another',status:'completed'},versions:{another:'v'}},{ok:true,data:{id:'t',status:'completed'},versions:{}}]){
  const state=new Map(),sdk={surfaceId:'partial',session:{get:k=>state.get(k),set:(k,v)=>state.set(k,v)},call:async()=>out},c=cardCompletion(sdk);await c.init();await assert.rejects(c.complete({id:'t',name:'任务',version:'v'}),/完成回执不完整/);assert(c.pending);
 }
});
test('desktop counts match inbox and today; project-inherited flags do not inflate direct-flag count',async t=>{
 const {app,call}=await fixture(t),p=(await call('projects.create',{name:'继承旗标'})).data;
 await call('projects.update',{id:p.id,patch:{flagged:true},ifMatch:app.repo.get('projects',p.id).version});
 const a=(await call('tasks.create',{name:'今天稍后开始',plannedDate:at(DAY,'22:00',TZ),container:{kind:'project',id:p.id}})).data;
 await call('tasks.update',{id:a.id,patch:{dueDate:at(DAY,'23:00',TZ)},ifMatch:app.repo.get('tasks',a.id).version});
 await call('tasks.create',{name:'明天标旗',plannedDate:{kind:'date',value:'2030-01-03'},flagged:true});
 const done=(await call('tasks.create',{name:'已完成标旗',plannedDate:{kind:'date',value:DAY},flagged:true})).data;
 await call('tasks.complete',{id:done.id,ifMatch:app.repo.get('tasks',done.id).version});
 await call('appointments.save',{id:'independent',data:{id:'independent',title:'独立日程不充任务数',state:'active',allDay:false,start:at(DAY,'11:00',TZ),end:at(DAY,'12:00',TZ)},ifMatch:app.repo.get('timetable','personal').version});
 const all=app.repo.all(),view=attention(all,NOW),card=desktopOverview(app.repo,NOW),forecast=forecastDayModel(view,view.events.filter(e=>e.date===DAY),all.timetable.busyBlocks,DAY);
 assert.equal(card.counts.inbox,inboxSnapshot(all).count);assert.equal(card.counts.todayTodo,forecast.taskCount);assert.equal(card.counts.todayTodo,1);assert.equal(card.counts.todayFlagged,0);assert.equal(card.taskCount,1,'today deadline remains visible even with later plan');
});

test('counter links select exact scopes, reset stale navigation only, and preserve ordinary links',()=>{
 const before={drafts:{note:'未保存'},unknown:{operationId:'pending'},forecastOptions:{plan:false,busy:false},taskTag:'old',taskProject:'old',inboxView:'incomplete',selectedTask:'old',forecastCardScope:'todayFlagged'};
 for(const scope of ['inbox','todayFlagged','todayTodo','todayDue']){
  const link=cardNavigation(cardRoute({scope,date:scope==='inbox'?undefined:DAY})),patch=cardNavigationPatch(link),ui={...before,...patch};
  assert.equal(link.page,scope==='inbox'?'tasks':'forecast');assert.equal(ui.selectedTask,null);assert.equal(ui.inspectorOpen,false);assert.equal(ui.cardNavigationIntent,link.intent);assert.equal(ui.drafts,before.drafts);assert.equal(ui.unknown,before.unknown);assert.equal(ui.forecastOptions,before.forecastOptions);
  if(scope==='inbox'){assert.equal(ui.inboxView,'all');assert.equal(ui.taskProject,'');assert.equal(ui.taskTag,'');}else{assert.equal(ui.forecastBucket,DAY);assert.equal(ui.forecastCardScope,'todayTodo');}
 }
 const old=cardNavigationPatch(cardNavigation(cardRoute({date:DAY,taskId:'t'})));assert.equal(old.selectedTask,'t');assert.equal(old.inspectorOpen,true);assert.equal(old.forecastCardScope,null);assert(!old.cardNavigationIntent);
 assert.deepEqual(cardNavigationPatch(cardNavigation(cardRoute({capture:true}))),{});assert.equal(cardNavigation('?tmIntent=x&tmScope=untrusted').scope,null);
});
test('both today counter links open complete forecast without a flag filter',async t=>{
 const {app,call}=await fixture(t),p=(await call('projects.create',{name:'旗标项目'})).data;
 await call('projects.update',{id:p.id,patch:{flagged:true},ifMatch:app.repo.get('projects',p.id).version});
 await call('tasks.create',{name:'继承旗标稍后计划',plannedDate:at(DAY,'23:00',TZ),container:{kind:'project',id:p.id}});
 await call('tasks.create',{name:'无旗标当天任务',plannedDate:{kind:'date',value:DAY}});
 const direct=(await call('tasks.create',{name:'直接标旗当天任务',flagged:true,plannedDate:{kind:'date',value:DAY}})).data;
 await call('tasks.create',{name:'仅从父任务继承旗标',container:{kind:'task',id:direct.id}});
 const linked=(await call('tasks.create',{name:'有旗标日程',flagged:true})).data;
 await call('tasks.setAppointment',{id:linked.id,data:{allDay:false,start:at(DAY,'11:00',TZ),end:at(DAY,'12:00',TZ)},taskIfMatch:app.repo.get('tasks',linked.id).version,ifMatch:app.repo.get('timetable','personal').version});
 await call('appointments.save',{id:'independent',data:{id:'independent',title:'独立日程',state:'active',allDay:false,start:at(DAY,'13:00',TZ),end:at(DAY,'14:00',TZ)},ifMatch:app.repo.get('timetable','personal').version});
 const all=app.repo.all(),view=attention(all,NOW),card=desktopOverview(app.repo,NOW);
 for(const scope of ['todayFlagged','todayTodo']){
  const f=cardForecastScope(view,all.timetable.busyBlocks,scope),events=forecastEvents(f.view,f.options).filter(e=>e.date===DAY),model=forecastDayModel(f.view,events,f.blocks,DAY,f.options);
  assert.equal(model.taskCount,card.counts.todayTodo);assert.equal(f.view,view);assert.equal(f.blocks,all.timetable.busyBlocks);assert(f.view.tasks.some(t=>!t.flagged));assert(f.blocks.some(b=>b.id==='independent'));assert.equal(card.counts.todayFlagged,2);
 }
 const unfiltered=cardForecastScope(view,all.timetable.busyBlocks,null);assert.equal(unfiltered.view,view);assert.equal(unfiltered.options,null);
});

test('reopening forecast drops the temporary card filter and consumes its old launch intent without losing saved work',()=>{
 const old=cardNavigation(cardRoute({date:DAY,scope:'todayFlagged'})),value={date:DAY,drafts:{note:{value:'保留输入'}},unknown:{input:{operationId:'pending'}},ui:{page:'forecast',forecastBucket:DAY,forecastMonth:DAY.slice(0,7)+'-01',forecastCardScope:'todayFlagged',cardNavigationIntent:old.intent,selectedTask:'selected',forecastOptions:{plan:false}}},restored=restoreCardNavigation(value);
 assert.equal(restored.ui.forecastCardScope,null);assert.equal(restored.ui.handledCardIntent,old.intent);assert.equal(shouldApplyCardNavigation(old,restored.ui.handledCardIntent),false);assert.equal(restored.drafts,value.drafts);assert.equal(restored.unknown,value.unknown);assert.equal(restored.ui.selectedTask,'selected');assert.equal(restored.ui.forecastOptions,value.ui.forecastOptions);assert.equal(value.ui.forecastCardScope,'todayFlagged');
 const fresh=cardNavigation(cardRoute({date:DAY,scope:'todayFlagged'}));assert(shouldApplyCardNavigation(fresh,restored.ui.handledCardIntent));assert.equal(cardNavigationPatch(fresh).forecastCardScope,'todayTodo');assert.equal(cardNavigationPatch(fresh).handledCardIntent,fresh.intent);assert.equal(shouldApplyCardNavigation(null,old.intent),false);
});

test('new and historical flagged links resolve to ordinary today forecast, including direct patch callers',()=>{
 const next=cardNavigation(cardRoute({date:DAY,scope:'todayFlagged'}));assert.equal(next.page,'forecast');assert.equal(next.scope,'todayTodo');assert.equal(next.date,DAY);assert.equal(cardNavigationPatch(next).forecastCardScope,'todayTodo');
 const old=cardNavigation('?tmIntent=old&tmView=forecast&tmScope=todayFlagged&tmDate='+DAY);assert.equal(old.scope,'todayTodo');assert.equal(cardNavigationPatch({intent:'old',scope:'todayFlagged',date:DAY}).forecastCardScope,'todayTodo');
});

test('today deadline count follows local forecast dates, deduplicates signals, and excludes closed or other-day tasks',async t=>{
 const {app,call}=await fixture(t),civil=value=>({kind:'date',value});
 const add=async(name,dueDate,patch={})=>{const r=await call('tasks.create',{name,plannedDate:civil(DAY)});await call('tasks.update',{id:r.data.id,patch:{dueDate,...patch},ifMatch:app.repo.get('tasks',r.data.id).version});return r.data.id;};
 await add('日期截止',civil(DAY));await add('当地零点截止',{kind:'datetime',value:'2030-01-01T16:00:00Z',timeZone:'UTC'});await add('浮动截止',{kind:'floating',value:DAY+'T23:59:00'}, {deferDate:civil('2030-01-03')});
 await add('昨天逾期',civil('2030-01-01'));await add('当地明天截止',{kind:'datetime',value:'2030-01-02T16:00:00Z',timeZone:'UTC'});
 const done=await add('已完成截止',civil(DAY));await call('tasks.complete',{id:done,ifMatch:app.repo.get('tasks',done).version});
 const dropped=await add('已放弃截止',civil(DAY));await call('tasks.drop',{id:dropped,ifMatch:app.repo.get('tasks',dropped).version});
 const p=(await call('projects.create',{name:'继承截止项目'})).data;await call('projects.update',{id:p.id,patch:{dueDate:civil(DAY)},ifMatch:app.repo.get('projects',p.id).version});await call('tasks.create',{name:'继承今天截止',container:{kind:'project',id:p.id}});
 const all=app.repo.all(),view=attention(all,NOW),card=desktopOverview(app.repo,NOW),forecast=forecastDayModel(view,view.events.filter(e=>e.date===DAY),all.timetable.busyBlocks,DAY);assert.equal(card.counts.todayDue,4);assert.equal(card.counts.todayDue,forecast.dueCount);
 const tomorrow=desktopOverview(app.repo,Date.parse('2030-01-03T02:00:00Z'));assert.equal(tomorrow.counts.todayDue,1);
});
test('today deadline counter opens complete today forecast without a deadline filter',()=>{
 const next=cardNavigation(cardRoute({date:DAY,scope:'todayDue'}));assert.equal(next.page,'forecast');assert.equal(next.scope,'todayTodo');assert.equal(next.date,DAY);assert.equal(cardNavigationPatch(next).forecastCardScope,'todayTodo');
});

test('current task rows expose the actual task flag independently from their due date', async t => {
 const {app, call}=await fixture(t), roles=app.repo.all().settings.organization.roles;
 for(const flagged of [false,true]) {
  await call('tasks.create',{name:flagged?'已标旗的任务':'普通任务',plannedDate:at(DAY,'09:00',TZ),flagged,container:{kind:'project',id:roles.noProject}});
 }
 const rows=desktopOverview(app.repo,NOW).tasks;
 assert.equal(rows.find(task=>task.name==='普通任务')?.flagged,false);
 assert.equal(rows.find(task=>task.name==='已标旗的任务')?.flagged,true);
});

test('card shows the system no-project role and only past deadlines as overdue',async t=>{
 const {app,call}=await fixture(t),roles=app.repo.all().settings.organization.roles;
 for(const [name,dueDate] of [['已过时',at(DAY,'09:59',TZ)],['未到时',at(DAY,'10:01',TZ)],['全天',{kind:'date',value:DAY}]]){
  const task=await call('tasks.create',{name,container:{kind:'project',id:roles.noProject}});
  await call('tasks.update',{id:task.data.id,patch:{dueDate},ifMatch:task.versions[task.data.id]});
 }
 const tasks=desktopOverview(app.repo,NOW).tasks;
 assert.equal(tasks.length,3);
 assert(tasks.every(task=>task.noProject));
 assert.deepEqual(tasks.filter(task=>task.overdue).map(t=>t.name),['已过时']);
 assert.equal(desktopOverview(app.repo,NOW+120000).tasks.filter(task=>task.overdue).length,2);
});

import {timeRoam} from '../domain/time-roam.mjs';
test('time navigation separates unknown availability, date-only plans and fixed deadlines',async t=>{
 const {app,call}=await fixture(t);
 const a=await call('tasks.create',{name:'待办',plannedDate:{kind:'date',value:'2030-01-03'},note:'不应发送'});
 await call('tasks.update',{id:a.data.id,patch:{dueDate:at(DAY,'10:45',TZ),estimatedMinutes:25},ifMatch:a.versions['tasks:'+a.data.id]??a.versions[a.data.id]});
 const v=timeRoam(app.repo,{},NOW);
 assert.equal(v.days[0].known,false);
 assert.deepEqual(v.events.map(x=>[x.kind,x.time]),[['due','10:45'],['plan',null]]);
 assert.equal(v.events[1].at,null);assert.equal(v.events[0].estimated,25);
 assert(!JSON.stringify(v).includes('不应发送'));
 assert.deepEqual(timeRoam(app.repo,{span:'hour'},NOW).events.map(x=>x.kind),['due']);
 const read=await call('desktop.timeline',{span:'week'});assert.equal(read.data.days.length,8);
});
test('time navigation subtracts occupied spans, clips to now and distinguishes all day',async t=>{
 const {app,call}=await fixture(t);
 const row=app.repo.get('timetable','personal');
 row.data.base={profiles:[{id:'work',name:'工作',slots:[{id:'am',start:'09:00',end:'12:00',availability:'available'}]}],weekly:Object.fromEntries([1,2,3,4,5,6,7].map(d=>[d,'work']))};
 await call('timetable.update',{data:row.data,ifMatch:row.version});
 const reserve=(id,start,end,allDay=false)=>call('appointments.save',{id,data:{id,title:id,state:'active',allDay,start,end},ifMatch:app.repo.get('timetable','personal').version});
 await reserve('meeting',at(DAY,'10:15',TZ),at(DAY,'11:30',TZ));
 await reserve('off',{kind:'date',value:'2030-01-03'},{kind:'date',value:'2030-01-04'},true);
 const v=timeRoam(app.repo,{},NOW);
 assert.deepEqual(v.events.filter(x=>x.kind==='free').map(x=>x.minutes),[15,30]);
 assert.deepEqual(v.events.filter(x=>x.kind==='busy').map(x=>x.allDay),[false,true]);
 assert.throws(()=>timeRoam(app.repo,{span:'unbounded'},NOW));
});
