import test from 'node:test';import assert from 'node:assert/strict';import {preferenceSummary,patchPreference,profileTarget,referenceOptions} from '../ui/matching-preferences-model.mjs';
const w={projects:[{id:'p',name:'项目'}],tags:[{id:'t',name:'标签'}],timetable:{base:{profiles:[],week:{}} ,periods:[]}};
test('preference lists summarize scope and missing legacy references without changing data',()=>{
 const item={id:'a',conditions:{projectId:'p',tagId:'t'},target:{}};assert.deepEqual(preferenceSummary(item,w),{scope:'项目 · 标签',time:'文字偏好'});
 assert.deepEqual(preferenceSummary({conditions:{projectId:'missing'},target:{profileId:'missing',slotId:'old'}},w),{scope:'原项目已不存在',time:'原作息已不存在 · 原时段已不存在'});
 assert.deepEqual(referenceOptions(w.projects,'old','原项目已不存在'),[{value:'p',label:'项目'},{value:'old',label:'原项目已不存在'}]);
});
test('editing a preference preserves identities, order, unrelated fields and legacy references',()=>{
 const v={unknown:'keep',items:[{id:'a',name:'A',conditions:{projectId:'old'},target:{profileId:'legacy',slotId:'old',custom:true}},{id:'b',name:'B'}]},updated=patchPreference(v,'a',{name:'改名'});
 assert.equal(updated.items[1],v.items[1]);assert.deepEqual(updated.items.map(x=>x.id),['a','b']);assert.equal(updated.unknown,'keep');assert.equal(updated.items[0].target,v.items[0].target);assert.equal(v.items[0].name,'A');
 assert.deepEqual(profileTarget(v.items[0].target,'weekday:1'),{profileId:'weekday:1',slotId:null,custom:true});
});
