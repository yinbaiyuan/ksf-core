import test from 'node:test';import assert from 'node:assert/strict';
import {resolveDay} from '../domain/projections.mjs';
import {dateCalendarColumn,isCalendarReference,isCalendarReadOnly,calendarGridObjects} from '../ui/time-calendar-layout.mjs';
const dates=['2030-01-07','2030-01-08','2030-01-09','2030-01-10','2030-01-11','2030-01-12','2030-01-13'],day=dates[0];
const work={id:'standard',scope:{kind:'weekly',days:[1,2,3,4,5]},start:'09:00',end:'17:00',purpose:'专注推进',category:'work',availability:'available',state:'active'};
const columns=(tt,cache)=>dates.map(id=>({...dateCalendarColumn(tt,id,resolveDay(tt,id,cache)),id}));
const subscribed=items=>({years:{2030:{year:2030,published:true,papers:['https://www.gov.cn/2030'],days:items}}});
function timetable(){return {id:'personal',timezone:'Asia/Shanghai',base:{profiles:[],weekly:{}},overrides:[],busyBlocks:[],periods:[structuredClone(work),{...work,id:'life',scope:{kind:'weekly',days:[7]},start:'10:00',end:'16:00',category:'life',purpose:'生活'}],holidaySubscription:{enabled:true,source:'holiday-cn',offProfileId:'weekday:7',workProfileId:'weekday:1'}};}
test('a weekday holiday uses its mapped hours and removes all underlying standard references',()=>{
 const tt=timetable(),before=JSON.stringify(tt),cols=columns(tt,subscribed([{date:day,name:'放假',isOffDay:true}])),slot=cols[0].slots[0];assert.equal(slot.start,'10:00');assert.equal(slot._calendarLayer,'holiday');assert.equal(cols[0].references.length,0);assert.equal(isCalendarReference(slot,cols),false);assert.equal(isCalendarReadOnly(slot,cols),true);assert.equal(cols[1].slots[0].id,'standard');const objects=calendarGridObjects(cols),holiday=objects.find(o=>o.slot._calendarLayer==='holiday');assert.deepEqual(holiday.scope.days,[day]);assert.deepEqual(holiday.runs,[{from:0,to:0}]);assert.equal(JSON.stringify(tt),before);
});
test('weekend make-up work stays separate when it borrows the same source as ordinary weekdays',()=>{
 const tt=timetable(),cols=columns(tt,subscribed([{date:dates[5],name:'补班',isOffDay:false}])),objects=calendarGridObjects(cols),ordinary=objects.find(o=>o.id==='standard'),makeup=objects.find(o=>o.slot._calendarLayer==='holiday');assert.deepEqual(ordinary.runs,[{from:0,to:4}]);assert.deepEqual(makeup.runs,[{from:5,to:5}]);assert.notEqual(makeup.id,ordinary.id);assert.equal(makeup.slot.start,'09:00');assert.equal(isCalendarReference(makeup.slot,cols),false);assert.deepEqual(makeup.scope.days,[dates[5]]);assert.equal(cols[5].references.length,0);
});
test('consecutive subscribed dates form one connected projection without merging into ordinary reference days',()=>{
 const tt=timetable(),cols=columns(tt,subscribed(dates.slice(0,2).map(date=>({date,name:'同一假期',isOffDay:true})))),objects=calendarGridObjects(cols),holiday=objects.find(o=>o.slot._calendarLayer==='holiday'),ordinary=objects.find(o=>o.id==='life');assert.deepEqual(holiday.runs,[{from:0,to:1}]);assert.deepEqual(holiday.scope.days,dates.slice(0,2));assert.deepEqual(ordinary.runs,[{from:6,to:6}]);assert.equal(objects.filter(o=>o.slot._calendarLayer==='holiday').length,1);
});
test('personal overrides win without restoring the covered standard frame',()=>{
 const tt=timetable(),cache=subscribed(dates.slice(0,2).map(date=>({date,name:'假期',isOffDay:true})));tt.overrides=[{id:'manual-empty',date:day,slots:[],note:'本人留空'}];tt.periods.push({...work,id:'personal-date',scope:{kind:'dates',days:[dates[1]]},start:'11:00',end:'12:00',purpose:'本人安排',replaces:['id:life']});const before=JSON.stringify(tt),cols=columns(tt,cache);assert.equal(cols[0].slots.length,0);assert.equal(cols[0].references.length,0);assert.equal(cols[1].references.length,0);assert.deepEqual(cols[1].slots.map(s=>s.id),['personal-date']);assert.equal(isCalendarReadOnly(cols[1].slots[0],cols),false);assert.equal(JSON.stringify(tt),before);
});
test('cached subscriptions stay effective, and disabling restores ordinary readonly standard references',()=>{
 const tt=timetable(),cache=subscribed([{date:day,name:'假期',isOffDay:true}]);cache.years[2030].error={code:'offline'};assert.equal(columns(tt,cache)[0].slots[0]._calendarLayer,'holiday');tt.holidaySubscription.enabled=false;const cols=columns(tt,cache);assert.equal(cols[0].slots[0].id,'standard');assert.equal(isCalendarReference(cols[0].slots[0],cols),true);tt.overrides=[{id:'manual',date:day,slots:[]}];assert.equal(columns(tt,cache)[0].references.length,1);
});
