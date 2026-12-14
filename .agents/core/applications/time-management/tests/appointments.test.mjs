import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Application} from '../domain/api.mjs';import {appointmentRange} from '../domain/appointments.mjs';import {appointmentForm,applyAppointmentForm,switchAppointmentMode,appointmentSummary} from '../ui/appointment-form.mjs';import {at,epoch} from '../domain/dates.mjs';import {forecastDayModel,forecastDayAxis} from '../ui/forecast-day-model.mjs';import {forecastBusy} from '../ui/attention-model.mjs';
const D='2030-01-02',TZ='Asia/Shanghai',civil=value=>({kind:'date',value}),block=(patch={})=>({id:'event',title:'日程',state:'active',start:at(D,'09:00',TZ),end:at(D,'10:00',TZ),allDay:false,...patch});
async function fixture(t){const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ksf-appointments-')));t.after(()=>{a.automatic.stop();a.repo.store.close?.();fs.rmSync(root,{recursive:true,force:true});});const a=new Application(root);assert((await a.call('data.init',{operationId:'init'})).ok);return a;}

test('timed appointments require both clock values and a positive interval',()=>{
 const b=block();assert.equal((appointmentRange(b,TZ).end-appointmentRange(b,TZ).start)/60000,60);
 for(const invalid of [block({start:null}),block({end:null}),block({start:civil(D)}),block({end:civil(D)}),block({end:b.start}),block({end:at(D,'08:00',TZ)}),block({allDay:'true'})])assert.throws(()=>appointmentRange(invalid,TZ));
 const overnight=appointmentRange(block({start:at(D,'23:30',TZ),end:at('2030-01-03','00:30',TZ)}),TZ);assert.equal((overnight.end-overnight.start)/60000,60);
});
test('all-day uses civil dates with exclusive storage end and inclusive form labels',()=>{
 const b=block({allDay:true,start:civil(D),end:civil('2030-01-04')}),r=appointmentRange(b,TZ),form=appointmentForm(b,TZ);assert.equal((r.end-r.start)/3600000,48);assert.equal(form.endDate,'2030-01-03');assert.equal(appointmentSummary(b,TZ),'2030-01-02 — 2030-01-03 · 全天');
 assert.equal(forecastBusy([b],'2030-01-03',TZ,'2030-01-03').length,1);assert.equal(forecastBusy([b],'2030-01-04',TZ,'2030-01-04').length,0);
 const model=forecastDayModel({timezone:TZ,tasks:[]},[],[b],'2030-01-03'),axis=forecastDayAxis(model,TZ);assert.equal(axis.intervals[0].left,0);assert.equal(axis.intervals[0].width,100);assert(model.entries[0].allDay);
 assert.throws(()=>appointmentRange(block({allDay:true,start:civil(D),end:civil(D)}),TZ));assert.throws(()=>appointmentRange(block({allDay:true,start:civil(D)}),TZ));
});
test('legacy allDay clock flags render full civil days without rewriting the original',()=>{
 const b=block({allDay:true}),before=JSON.stringify(b),r=appointmentRange(b,TZ);assert.equal(r.start,epoch(at(D,'00:00',TZ),TZ));assert.equal(r.end,epoch(at('2030-01-03','00:00',TZ),TZ));assert.equal(JSON.stringify(b),before);assert.equal(appointmentForm(b,TZ).endDate,D);
 const midnight=appointmentRange(block({allDay:true,end:at('2030-01-03','00:00',TZ)}),TZ);assert.equal(midnight.end,r.end);
});
test('all-day local boundaries use the selected zone and handle 23-hour days',()=>{
 const tz='America/New_York',b=block({allDay:true,start:civil('2024-03-10'),end:civil('2024-03-11')}),r=appointmentRange(b,tz);assert.equal((r.end-r.start)/3600000,23);const m=forecastDayModel({timezone:tz,tasks:[]},[],[b],'2024-03-10');assert.equal(forecastDayAxis(m,tz).intervals[0].width,100);
});
test('mode switches preserve identity and exact coverage, without estimating a duration',()=>{
 const b=block({source:{taskId:'source'},note:'保留'}),all=switchAppointmentMode(b,true,TZ);assert.equal(all.start.kind,'date');assert.equal(all.end.value,'2030-01-03');assert.equal(all.id,b.id);assert.deepEqual(all.source,b.source);const timed=switchAppointmentMode(all,false,TZ);assert.equal((appointmentRange(timed,TZ).end-appointmentRange(timed,TZ).start)/3600000,24);assert.equal(timed.note,'保留');
 const untilMidnight=switchAppointmentMode(block({end:at('2030-01-03','00:00',TZ)}),true,TZ);assert.equal(untilMidnight.end.value,'2030-01-03');
});
test('incomplete time inputs survive in drafts and cannot be saved as appointments',async t=>{
 const a=await fixture(t),tt=a.repo.get('timetable','personal'),b=block(),f=appointmentForm(b,TZ),draft=applyAppointmentForm(b,{...f,endTime:''},TZ);assert.equal(appointmentForm(draft,TZ).endTime,'');assert.equal(appointmentForm(draft,TZ).startTime,'09:00');assert.equal(appointmentForm(draft,TZ).endDate,D);assert(draft._timeInput.error);
 const r=await a.call('timetable.update',{operationId:'invalid',data:{...tt.data,busyBlocks:[draft]},ifMatch:tt.version});assert(!r.ok);assert.equal(a.repo.get('timetable','personal').version,tt.version);assert.deepEqual(a.repo.get('timetable','personal').data.busyBlocks,[]);
 const fixed=applyAppointmentForm(draft,{...appointmentForm(draft,TZ),endTime:'10:30'},TZ);assert(!('_timeInput' in fixed));const saved=await a.call('timetable.update',{operationId:'fixed',data:{...tt.data,busyBlocks:[fixed]},ifMatch:tt.version});assert(saved.ok,JSON.stringify(saved.errors));assert.equal(appointmentForm(a.repo.get('timetable','personal').data.busyBlocks[0],TZ).endTime,'10:30');
});
test('all-day save/read and capacity agree; ordinary task plans remain points',async t=>{
 const a=await fixture(t),tt=a.repo.get('timetable','personal'),data=tt.data;data.base={profiles:[{id:'work',name:'工作日',slots:[{id:'am',start:'09:00',end:'12:00',availability:'available'}]}],weekly:Object.fromEntries([1,2,3,4,5,6,7].map(d=>[d,'work']))};data.busyBlocks=[block({allDay:true,start:civil(D),end:civil('2030-01-03')})];assert((await a.call('timetable.update',{operationId:'all-day',data,ifMatch:tt.version})).ok);
 const created=await a.call('tasks.create',{name:'普通计划',operationId:'task'});assert(created.ok);const id=created.data.id;assert((await a.call('tasks.update',{id,patch:{plannedDate:at(D,'14:30',TZ),estimatedMinutes:25},ifMatch:a.repo.get('tasks',id).version,operationId:'plan'})).ok);const w=await a.call('workspace.overview',{date:D});assert(w.ok);assert.equal(w.data.time.capacity.availableMinutes,0);assert.equal(w.data.time.busy.length,1);assert.equal((w.data.time.busy[0].end-w.data.time.busy[0].start)/3600000,24);
 const task=a.repo.get('tasks',id).data;assert.equal(task.plannedDate.kind,'datetime');assert(!('end' in task));assert.equal(a.repo.get('timetable','personal').data.busyBlocks.length,1);
 const event={taskId:id,type:'plan',date:D,value:task.plannedDate},m=forecastDayModel({timezone:TZ,tasks:[task]},[event],data.busyBlocks,D);assert.equal(m.entries.find(e=>e.kind==='plan').end,null);assert.equal(forecastDayAxis(m,TZ).pointGroups.length,1);
});
