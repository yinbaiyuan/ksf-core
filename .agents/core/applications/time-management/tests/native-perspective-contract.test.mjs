import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function adapter(){
 const p={id:'inbox',name:'待分配',archivedTopLevelFilterAggregation:'any',archivedFilterRules:[{actionHasNoProject:true}]};
 const OF={id:x=>x.id,clone:structuredClone,has:(o,k)=>Object.hasOwn(o,k),error:(code,message)=>{throw Object.assign(Error(message),{code});}};
 vm.runInNewContext(fs.readFileSync(new URL('../native/perspectives.js',import.meta.url),'utf8'),{OF,Perspective:{Custom:{byIdentifier:()=>p,all:[p]},BuiltIn:{all:[]}}});return {OF,p};
}
test('native Inbox archive uses actionHasNoProject; the guessed task-property predicate is rejected before mutation',()=>{
 const {OF,p}=adapter();assert.equal(OF.rule({actionHasNoProject:true},{tags:[],containingProject:null}).result,true);assert.equal(OF.rule({actionHasNoProject:true},{tags:[],containingProject:{id:'project'}}).result,false);
 const original=JSON.stringify(p);assert.throws(()=>OF.perspectives('perspectives.update',{id:p.id,patch:{rules:[{actionIsInInbox:true}]}}),e=>e.code==='INVALID_INPUT');assert.equal(JSON.stringify(p),original);
});
test('native compare-and-set rejects changes made between application preview and the native setter',()=>{
 const {OF,p}=adapter(),snapshot=OF.perspectiveData(p);p.name='另外修改的名字';const original=JSON.stringify(p);assert.throws(()=>OF.perspectives('perspectives.update',{id:p.id,ifSnapshot:snapshot,patch:{rules:[{actionHasPlannedDate:true}]}}),e=>e.code==='CONFLICT');assert.equal(JSON.stringify(p),original);
});
test('duration diagnosis distinguishes an unset value from a saved number and does not coerce invalid values',()=>{
 const {OF}=adapter();for(const [value,present] of [[null,false],[undefined,false],[NaN,false],[5,true],[0,true]]){
  assert.equal(OF.rule({actionHasDuration:true},{tags:[],estimatedMinutes:value}).result,present);
 }
});
