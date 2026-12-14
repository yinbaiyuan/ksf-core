import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Application} from '../domain/api.mjs';import {at} from '../domain/dates.mjs';
import {appointmentSeed,appointmentEditorState,appointmentInput,switchTaskAppointmentMode,appointmentChanged,cancelTaskAppointment} from '../ui/task-appointment-model.mjs';
import {forecastBusy} from '../ui/attention-model.mjs';
const TZ='Asia/Shanghai',D='2030-01-02',timed=(from='09:00',to='10:00')=>({start:at(D,from,TZ),end:at(D,to,TZ),allDay:false});
async function fixture(t){const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ksf-task-appointments-')));t.after(()=>{a.automatic.stop();a.repo.store.close?.();fs.rmSync(root,{recursive:true,force:true});});const a=new Application(root);assert((await a.call('data.init',{operationId:'init'})).ok);const task=(await a.call('tasks.create',{operationId:'task',name:'待安排的任务',estimatedMinutes:180})).data;return {a,task};}
const save=(a,id,data,operationId='appointment',extra={})=>a.call('tasks.setAppointment',{id,data,ifMatch:a.repo.get('timetable','personal').version,operationId,...extra});

test('linked appointment is stored in timetable, with a single mirrored plan, preserving estimate and lifecycle',async t=>{
 const {a,task}=await fixture(t),before=a.repo.get('tasks',task.id),empty=await a.call('tasks.appointments',{id:task.id});assert(empty.ok);assert.deepEqual(empty.data.items,[]);
 const r=await save(a,task.id,timed());assert(r.ok,JSON.stringify(r.errors));assert.equal(r.data.appointment.source.taskId,task.id);assert(r.versions.personal);assert.deepEqual(a.repo.get('tasks',task.id).data,{...before.data,plannedDate:timed().start,modified:r.data.task.modified});
 const read=await a.call('tasks.appointments',{id:task.id});assert.equal(read.data.items.length,1);assert.deepEqual(read.data.items[0],r.data.appointment);assert.equal(read.data.timezone,TZ);
});
test('legacy fixed task appointment edits retain stable identity, provenance and notes',async t=>{
 const {a,task}=await fixture(t),tt=a.repo.get('timetable','personal'),source={type:'legacy-task-schedule',taskId:task.id,archiveOperationId:'old'};
 const old={id:'legacy-task:'+task.id,title:'旧标题',state:'active',note:'保留原备注',source,...timed()};tt.data.busyBlocks=[old];assert((await a.call('timetable.update',{data:tt.data,ifMatch:tt.version,operationId:'legacy'})).ok);
 const r=await save(a,task.id,{start:{kind:'date',value:D},end:{kind:'date',value:'2030-01-04'},allDay:true},'edit');assert(r.ok,JSON.stringify(r.errors));assert.equal(r.data.appointment.id,old.id);assert.deepEqual(r.data.appointment.source,source);assert.equal(r.data.appointment.note,old.note);assert.equal(r.data.appointment.title,task.name);assert.equal(a.repo.get('timetable','personal').data.busyBlocks.length,1);
});
test('incomplete, backwards and date-only timed appointments reject atomically',async t=>{
 const {a,task}=await fixture(t),tt=a.repo.get('timetable','personal');
 for(const [i,data]of [{...timed(),end:null},{...timed(),allDay:undefined},{...timed(),end:at(D,'08:00',TZ)},{...timed(),start:{kind:'date',value:D}}, {...timed(),source:{taskId:'other'}}].entries()){
  const r=await save(a,task.id,data,'invalid'+i);assert(!r.ok);assert.equal(a.repo.get('timetable','personal').version,tt.version);
 }
});
test('cancel removes occupancy from forecast and capacity; cancel clears the unified arrangement and retains task deadline',async t=>{
 const {a,task}=await fixture(t);assert((await a.call('tasks.update',{id:task.id,patch:{plannedDate:at(D,'09:30',TZ),dueDate:{kind:'date',value:D}},ifMatch:a.repo.get('tasks',task.id).version,operationId:'plan'})).ok);
 const r=await save(a,task.id,timed()),before=a.repo.get('tasks',task.id),cancel=await a.call('tasks.cancelAppointment',{id:task.id,appointmentId:r.data.appointment.id,ifMatch:r.versions.personal,operationId:'cancel'});assert(cancel.ok);assert.equal(cancel.data.appointment.state,'cancelled');assert.deepEqual(a.repo.get('tasks',task.id).data,{...before.data,plannedDate:null,modified:cancel.data.task.modified});assert.equal(forecastBusy(a.repo.get('timetable','personal').data.busyBlocks,D,TZ,D).length,0);assert.equal((await a.call('workspace.overview',{date:D})).data.time.busy.length,0);
});
test('same operation replays one appointment; cancelled canonical appointment is reused',async t=>{
 const {a,task}=await fixture(t),version=a.repo.get('timetable','personal').version,input={id:task.id,data:timed(),ifMatch:version,operationId:'one'};
 const r=await a.call('tasks.setAppointment',input),replay=await a.call('tasks.setAppointment',input);assert(r.ok&&replay.ok);assert.equal(replay.data.appointment.id,r.data.appointment.id);assert.equal(a.repo.get('timetable','personal').data.busyBlocks.length,1);assert(!(await a.call('tasks.setAppointment',{...input,data:timed('10:00','11:00')})).ok);
 assert((await a.call('tasks.cancelAppointment',{id:task.id,appointmentId:r.data.appointment.id,ifMatch:r.versions.personal,operationId:'cancel'})).ok);
 const restored=await save(a,task.id,timed('11:00','12:00'),'restore');assert(restored.ok);assert.equal(restored.data.appointment.id,r.data.appointment.id);assert.equal(a.repo.get('timetable','personal').data.busyBlocks.length,1);
 assert((await a.call('operations.get',{id:'one'})).data.result.data.appointment);
});
test('stale timetable writes conflict; saving on fresh version preserves unrelated slots and appointments',async t=>{
 const {a,task}=await fixture(t),stale=a.repo.get('timetable','personal'),other=(await a.call('tasks.create',{name:'其他任务',operationId:'other'})).data;
 const first=await save(a,other.id,timed('13:00','14:00'),'other-time');assert(first.ok);
 const rejected=await a.call('tasks.setAppointment',{id:task.id,data:timed(),ifMatch:stale.version,operationId:'stale'});assert(!rejected.ok);assert.equal(rejected.errors[0].code,'CONFLICT');
 const r=await save(a,task.id,timed(),'fresh');assert(r.ok);assert.deepEqual(a.repo.get('timetable','personal').data.busyBlocks.find(b=>b.id===first.data.appointment.id),first.data.appointment);
});
test('an appointment belonging to another task cannot be edited or cancelled',async t=>{
 const {a,task}=await fixture(t),other=(await a.call('tasks.create',{name:'别的任务',operationId:'other'})).data,r=await save(a,task.id,timed()),version=r.versions.personal;
 const edit=await save(a,other.id,timed(),'wrong-edit',{appointmentId:r.data.appointment.id});assert(!edit.ok);
 const cancel=await a.call('tasks.cancelAppointment',{id:other.id,appointmentId:r.data.appointment.id,ifMatch:version,operationId:'wrong-cancel'});assert(!cancel.ok);assert.equal(a.repo.get('timetable','personal').version,version);
});
test('multiple existing appointments require explicit selection and replace competing arrangements while retaining history',async t=>{
 const {a,task}=await fixture(t),tt=a.repo.get('timetable','personal');tt.data.busyBlocks=['one','two'].map((id,i)=>({id,title:id,source:{taskId:task.id},state:'active',...timed(i?'13:00':'09:00',i?'14:00':'10:00')}));assert((await a.call('timetable.update',{data:tt.data,ifMatch:tt.version,operationId:'multiple'})).ok);
 assert(!(await save(a,task.id,timed(),'ambiguous')).ok);const r=await save(a,task.id,timed('15:00','16:00'),'specific',{appointmentId:'two'});assert(r.ok);assert.deepEqual(a.repo.get('timetable','personal').data.busyBlocks[0],{...tt.data.busyBlocks[0],state:'cancelled'});assert.equal(a.repo.get('timetable','personal').data.busyBlocks.length,2);
});
test('new task editor uses plan as suggestion only, never estimates an end; all-day round trip stays valid',()=>{
 const seed=appointmentSeed({plannedDate:at(D,'09:00',TZ),estimatedMinutes:180},D,TZ);assert.equal(seed.startTime,'09:00');assert.equal(seed.endTime,'');assert.throws(()=>appointmentInput(seed,TZ));const all=switchTaskAppointmentMode(seed,true,TZ);assert.equal(all.endDate,D);const saved=appointmentInput(all,TZ);assert.equal(saved.end.value,'2030-01-03');const timedAgain=switchTaskAppointmentMode(all,false,TZ);assert.equal(timedAgain.endDate,'2030-01-03');assert.equal(timedAgain.endTime,'00:00');assert(appointmentInput(timedAgain,TZ));
});
test('entire timing and association are conflict units; menu cancel checks latest linked appointment',async()=>{
 const block={id:'one',state:'active',source:{taskId:'t'},...timed()},base=appointmentEditorState(block,TZ,{});assert(!appointmentChanged(base,appointmentEditorState({...block,note:'unrelated'},TZ,{})));assert(appointmentChanged(base,appointmentEditorState({...block,...timed('10:00','11:00')},TZ,{})));assert(appointmentChanged(base,appointmentEditorState({...block,state:'cancelled'},TZ,{})));assert(appointmentChanged(base,appointmentEditorState(null,TZ,{})));
 let invoked=0;const a={w:{timezone:TZ},appointmentWrite:async(_method,_args,opts)=>{opts.checkFresh({data:{timezone:TZ,busyBlocks:[{...block,...timed('10:00','11:00')}]}});invoked++;}};await assert.rejects(()=>cancelTaskAppointment(a,'t',block));assert.equal(invoked,0);
});
