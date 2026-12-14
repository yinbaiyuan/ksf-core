import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initial,task,project,tag,validateAll,effective} from '../domain/model.mjs';
import {at,epoch} from '../domain/dates.mjs';
import {attention} from '../domain/attention.mjs';
import {forecastEvents,forecastTasks,eventsOnDate,pastForecastEvents} from '../ui/attention-model.mjs';
const TZ='Asia/Shanghai',DAY='2030-01-02',NOW=Date.parse(DAY+'T15:00:00+08:00'),civil=value=>({kind:'date',value});
function fixture(){const v=initial(),p={...project('工作'),id:'work'},all={...v,projects:[...v.projects,p],tags:[],tasks:[],settings:Object.fromEntries(v.settings.map(s=>[s.id,s]))};const add=(name,patch={})=>{const t={...task(name),id:name,order:all.tasks.length,container:{kind:'project',id:p.id},...patch};all.tasks.push(t);return t;};return {all,p,add,run:(now=NOW)=>{validateAll(all);return attention(all,now);}};}
const dates=[null,civil('2030-01-01'),civil(DAY),at(DAY,'14:59',TZ),at(DAY,'15:00',TZ),at(DAY,'15:01',TZ),civil('2030-01-03')];
test('flagged tasks due tonight wait until 13:30, while forecast retains their dates without changing data',()=>{
 const f=fixture();f.p.flagged=true;
 for(const id of ['video','article'])f.add(id,{deferDate:at(DAY,'13:30',TZ),dueDate:at(DAY,'19:00',TZ)});
 const before=JSON.stringify(f.all),start=epoch(at(DAY,'13:30',TZ),TZ);
 for(const now of [epoch(at(DAY,'09:14',TZ),TZ),start-1]){
  const v=f.run(now);assert.deepEqual(v.currentIds,[]);assert.equal(v.primaryCount,0);
  const events=forecastEvents(v,{plan:true,defer:true});
  for(const id of ['video','article'])assert.deepEqual(events.filter(e=>e.taskId===id).map(e=>e.type),['due','defer']);
 }
 assert.deepEqual(f.run(start).currentIds,['video','article']);assert.deepEqual(f.run(start+1).currentIds,['video','article']);
 assert.equal(JSON.stringify(f.all),before);
});
test('future start gate uses fixed instants, local floating times and date-only midnight even for overdue tasks',()=>{
 const f=fixture();
 f.add('fixed',{deferDate:{kind:'datetime',value:DAY+'T05:30:00Z',timeZone:'UTC'},dueDate:civil('2030-01-01')});
 f.add('floating',{deferDate:{kind:'floating',value:DAY+'T13:30:00'},dueDate:civil(DAY)});
 f.add('date-only',{deferDate:civil(DAY),dueDate:civil('2030-01-01')});
 const midnight=epoch(at(DAY,'00:00',TZ),TZ),start=epoch(at(DAY,'13:30',TZ),TZ);
 assert.deepEqual(f.run(midnight-1).currentIds,[]);assert.deepEqual(f.run(midnight).currentIds,['date-only']);
 assert.deepEqual(f.run(start-1).currentIds,['date-only']);assert.deepEqual(new Set(f.run(start).currentIds),new Set(['fixed','floating','date-only']));
 f.all.timetable.timezone='America/Los_Angeles';
 const localStart=Date.parse(DAY+'T13:30:00-08:00');assert(!f.run(localStart-1).currentIds.includes('floating'));assert(f.run(localStart).currentIds.includes('floating'));
});
test('343 defer/plan/due combinations: start gate precedes deadline, future plan suppresses old defer, arrivals are inclusive',()=>{
 const f=fixture(),expected=[];let n=0;
 for(const deferDate of dates)for(const plannedDate of dates)for(const dueDate of dates){const id='combination-'+n++;f.add(id,{deferDate,plannedDate,dueDate});const dueToday=dueDate!=null&&dueDate.value.slice(0,10)<=DAY,available=deferDate==null||epoch(deferDate,TZ)<=NOW,arrived=plannedDate!=null?epoch(plannedDate,TZ)<=NOW:deferDate!=null&&epoch(deferDate,TZ)<=NOW;if(available&&(dueToday||arrived))expected.push(id);}
 const v=f.run();assert.equal(n,343);assert.deepEqual([...v.currentIds].sort(),expected.sort());assert.equal(v.primaryCount,v.currentIds.length);assert.equal(new Set(v.currentIds).size,v.currentIds.length);
 for(const t of v.tasks)if(v.currentIds.includes(t.id)&&t.attention.currentReason!=='due')assert(t.effective.available);
});
test('343 forecast combinations retain independent dates, hide only old defer and deduplicate same-day rows',()=>{
 let n=0;for(const deferDate of dates)for(const plannedDate of dates)for(const dueDate of dates){const f=fixture(),t=f.add('combination',{deferDate,plannedDate,dueDate}),v=f.run(),events=forecastEvents(v,{plan:true,defer:true}),expected=[['due',dueDate],['plan',plannedDate],['defer',deferDate]].filter(([type,value])=>value&&(type!=='defer'||value.value.slice(0,10)>=DAY)).map(([type,value])=>type+':'+value.value.slice(0,10)).sort();assert.deepEqual(events.map(e=>e.type+':'+e.date).sort(),expected,'combination '+n++);const today=eventsOnDate(v,events,DAY),rows=forecastTasks(v,today);assert.equal(rows.size,today.length?1:0);if(today.length)assert.equal(rows.get(t.id).attention.visibleSignals.length,today.length);assert(forecastEvents(v,{plan:false,defer:false}).every(e=>e.type==='due'));assert(pastForecastEvents(v,events).every(e=>e.type==='due'||e.type==='plan'));}
});
test('minute and midnight boundaries: date-only starts at midnight, date-only deadline expires after day end',()=>{
 const f=fixture();f.add('plan',{plannedDate:civil(DAY)});f.add('defer',{deferDate:civil(DAY)});f.add('due',{dueDate:civil(DAY)});f.add('timed',{plannedDate:at(DAY,'15:00',TZ)});const midnight=Date.parse(DAY+'T00:00:00+08:00');assert(!f.run(midnight-1).currentIds.includes('plan'));assert(f.run(midnight).currentIds.includes('plan'));assert(f.run(midnight).currentIds.includes('defer'));assert(!f.run(NOW-1).currentIds.includes('timed'));assert(f.run(NOW).currentIds.includes('timed'));assert(!f.run(Date.parse(DAY+'T23:59:59.999+08:00')).tasks.find(t=>t.id==='due').effective.overdue);assert(f.run(Date.parse('2030-01-03T00:00:00+08:00')).tasks.find(t=>t.id==='due').effective.overdue);
});
test('closed tasks and closed ancestors never appear; held/tag/sequence blockers suppress actions but never deadline risks',()=>{
 const f=fixture(),held={...project('搁置'),id:'held',status:'onHold'},label={...tag('搁置标签'),id:'held-tag',status:'onHold'};f.all.projects.push(held);f.all.tags.push(label);f.add('completed',{status:'completed',dueDate:civil(DAY)});f.add('dropped',{status:'dropped',plannedDate:civil(DAY)});f.add('closed-parent',{status:'completed'});f.add('closed-child',{container:{kind:'task',id:'closed-parent'},dueDate:civil(DAY)});f.add('held-action',{container:{kind:'project',id:'held'},plannedDate:civil(DAY)});f.add('held-risk',{container:{kind:'project',id:'held'},dueDate:civil(DAY)});f.add('tag-action',{tagIds:[label.id],plannedDate:civil(DAY)});f.add('tag-risk',{tagIds:[label.id],dueDate:civil(DAY)});f.all.projects.push({...project('顺序'),id:'sequence',type:'sequential'});f.add('sequence-first',{container:{kind:'project',id:'sequence'},plannedDate:civil(DAY)});f.add('sequence-action',{container:{kind:'project',id:'sequence'},plannedDate:civil(DAY)});f.add('sequence-risk',{container:{kind:'project',id:'sequence'},dueDate:civil(DAY)});const v=f.run();assert.deepEqual(new Set(v.currentIds),new Set(['held-risk','tag-risk','sequence-first','sequence-risk']));for(const id of ['held-risk','tag-risk','sequence-risk'])assert(v.tasks.find(t=>t.id===id).attention.blocked.length);const ev=forecastEvents(v,{plan:true,defer:true});assert(!ev.some(e=>['completed','dropped','closed-child'].includes(e.taskId)));assert(ev.some(e=>e.taskId==='held-action'));
});
test('parent/project dates preserve latest defer, earliest deadline, nearest plan and inherited source',()=>{
 const f=fixture();f.p.deferDate=at(DAY,'16:00',TZ);f.p.dueDate=civil('2030-01-03');f.p.plannedDate=civil('2030-01-04');f.add('parent',{plannedDate:civil(DAY),deferDate:at(DAY,'14:00',TZ)});f.add('child',{container:{kind:'task',id:'parent'},deferDate:at(DAY,'13:00',TZ),dueDate:civil('2030-01-05')});let v=f.run();assert(!v.currentIds.includes('child'));const child=v.tasks.find(t=>t.id==='child');assert.equal(child.effective.deferDate.value,at(DAY,'16:00',TZ).value);assert.equal(child.effective.plannedDate.value,DAY);assert.equal(child.effective.dueDate.value,'2030-01-03');assert.equal(child.attention.signals.find(e=>e.type==='plan').sourceId,'parent');assert.equal(child.attention.signals.find(e=>e.type==='defer').sourceId,'work');assert.equal(child.attention.signals.find(e=>e.type==='due').sourceId,'work');assert(f.run(Date.parse(DAY+'T16:00:00+08:00')).currentIds.includes('child'));f.p.dueDate=civil(DAY);assert(!f.run().currentIds.includes('child'));assert(f.run(Date.parse(DAY+'T16:00:00+08:00')).currentIds.includes('child'));
});
test('sequential ancestors block nested children; completion releases them and reopen blocks again',()=>{
 const f=fixture();f.p.type='sequential';const first=f.add('first'),parent=f.add('later-group');f.add('nested',{container:{kind:'task',id:parent.id},plannedDate:civil(DAY)});assert(!f.run().currentIds.includes('nested'));first.status='completed';assert(f.run().currentIds.includes('nested'));first.status='active';assert(!f.run().currentIds.includes('nested'));f.all.tasks.find(t=>t.id==='nested').dueDate=civil(DAY);assert(f.run().currentIds.includes('nested'));
});
test('future pools stay in review even if accidentally active; only real deadlines surface in both views',()=>{
 const f=fixture(),id=f.all.settings.organization.roles.week;f.all.projects.find(p=>p.id===id).status='active';f.add('pool-start',{container:{kind:'project',id},deferDate:civil(DAY)});f.add('pool-plan',{container:{kind:'project',id},plannedDate:civil(DAY)});f.add('pool-risk',{container:{kind:'project',id},dueDate:civil(DAY)});assert.deepEqual(f.run().currentIds,['pool-risk']);assert.deepEqual(forecastEvents(f.run(),{plan:true,defer:true}).map(e=>e.taskId),['pool-risk']);
});
test('inbox dates cannot hide deadline or plan commitments; undated inbox/backlog/flags do not qualify',()=>{
 const f=fixture();for(const name of ['inbox','flag','backlog','focus'])f.add(name,{...(name==='inbox'?{container:{kind:'inbox'}}:{}),flagged:name==='flag'});f.all.settings.views.focusByDate[DAY]=['focus'];f.add('inbox-plan',{container:{kind:'inbox'},plannedDate:civil(DAY)});f.add('inbox-due',{container:{kind:'inbox'},dueDate:civil(DAY)});assert.deepEqual(new Set(f.run().currentIds),new Set(['inbox-plan','inbox-due']));assert(!forecastEvents(f.run(),{plan:true,defer:true}).some(e=>['inbox','flag','backlog','focus'].includes(e.taskId)));
});
test('unfinished plans remain until explicitly rescheduled or completed; clearing plan re-enables defer fallback without mutation',()=>{
 const f=fixture(),x=f.add('x',{plannedDate:civil('2030-01-01'),deferDate:civil('2030-01-01'),estimatedMinutes:90}),snapshot=JSON.stringify(f.all);f.run();assert.equal(JSON.stringify(f.all),snapshot);assert(f.run().currentIds.includes('x'));x.plannedDate=civil('2030-01-03');assert(!f.run().currentIds.includes('x'));x.plannedDate=null;assert(f.run().currentIds.includes('x'));x.status='completed';assert(!f.run().currentIds.includes('x'));x.status='active';assert(f.run().currentIds.includes('x'));assert.equal(x.estimatedMinutes,90);
});
test('absolute and floating clocks follow configured local day without premature appearance',()=>{
 const f=fixture();f.add('fixed',{plannedDate:{kind:'datetime',value:'2030-01-02T08:00:00Z',timeZone:'UTC'}});f.add('floating',{plannedDate:{kind:'floating',value:'2030-01-02T16:00:00'}});assert.deepEqual(f.run().currentIds,[]);assert.deepEqual(new Set(f.run(NOW+3600000).currentIds),new Set(['fixed','floating']));f.all.timetable.timezone='America/Los_Angeles';const atLocal=Date.parse('2030-01-02T15:00:00-08:00'),v=f.run(atLocal);assert.deepEqual(v.currentIds,['fixed']);assert.equal(forecastEvents(v,{plan:true,defer:true}).find(e=>e.taskId==='fixed').date,DAY);assert(!effective(f.all.tasks[1],f.all,'America/Los_Angeles',atLocal).overdue);
});
