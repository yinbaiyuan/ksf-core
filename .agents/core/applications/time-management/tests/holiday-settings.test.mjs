import test from 'node:test';import assert from 'node:assert/strict';
import {holidayProfileSummary,holidayMappingError,standardScheduleDraftChanged,holidayActivationState,holidayRefreshMessage,holidayDateGroups} from '../ui/holiday-settings-model.mjs';
const tt={base:{profiles:[],weekly:{}},periods:[{id:'w',scope:{kind:'weekly',days:[1,2,3,4,5]},start:'09:30',end:'12:00',purpose:'工作',state:'active'}],overrides:[]};
test('subscription activation comes from saved status, never a checked draft',()=>{
 assert.equal(holidayActivationState({configuration:{enabled:false},years:[]},2026).label,'未启用');
 assert.equal(holidayActivationState({configuration:{enabled:true},years:[]},2026).label,'已启用 · 尚未更新');
 assert.equal(holidayActivationState({configuration:{enabled:true},years:[{year:2026,state:'ready'}]},2026).label,'已生效');
 assert.match(holidayActivationState({configuration:{enabled:true},years:[{year:2026,state:'error'}]},2026).label,/失败/);
});
test('both mappings are explicit and their previews use saved standard hours or unknown',()=>{
 assert.match(holidayMappingError(tt,{}),/放假日和补班日/);
 assert.equal(holidayMappingError(tt,{offProfileId:'weekday:6',workProfileId:'weekday:1'}),'');
 assert.match(holidayMappingError(tt,{offProfileId:'deleted',workProfileId:'weekday:1'}),/放假日/);
 assert.equal(holidayProfileSummary(tt,'weekday:1'),'09:30–12:00 工作');
 assert.match(holidayProfileSummary(tt,'weekday:6'),/未知/);
});
test('standard draft warning distinguishes weekly changes from date exceptions',()=>{
 const value=structuredClone(tt);value.overrides.push({date:'2026-11-29',slots:[]});assert.equal(standardScheduleDraftChanged({base:tt,value}),false);
 value.periods[0].start='08:00';assert.equal(standardScheduleDraftChanged({base:tt,value}),true);
});
test('download feedback distinguishes failure, retained cache, unpublished and success',()=>{
 for(const state of ['error','cached','unpublished'])assert.doesNotMatch(holidayRefreshMessage({years:[{year:2026,state}],failures:[{year:2026}]},2026),/已更新/);
 assert.match(holidayRefreshMessage({years:[{year:2026,state:'ready'}],failures:[{year:2027}]},2026),/2027年暂未更新/);
 assert.match(holidayRefreshMessage({years:[{year:2026,state:'ready'}]},2026),/已有任务和日程保持不变/);
});
test('visible downloaded dates coalesce contiguous days and respect adjacent publication precedence',()=>{
 const cache={years:{2026:{year:2026,published:true,days:[{date:'2026-12-30',name:'元旦',isOffDay:true},{date:'2026-12-31',name:'元旦',isOffDay:false}]},2027:{year:2027,published:true,days:[{date:'2026-12-31',name:'元旦',isOffDay:true},{date:'2027-01-01',name:'元旦',isOffDay:true},{date:'2027-01-03',name:'元旦',isOffDay:false}]}}};
 const before=JSON.stringify(cache),groups=holidayDateGroups(cache,2026);assert.equal(groups.length,1);assert.deepEqual(groups[0].days,['2026-12-30','2026-12-31']);assert.equal(groups[0].isOffDay,true);assert.equal(holidayDateGroups(cache,2027).length,2);assert.equal(JSON.stringify(cache),before);
});
