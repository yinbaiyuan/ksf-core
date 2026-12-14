import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Application} from '../domain/api.mjs';
import {revisedInboxPerspective} from '../domain/inbox-perspective.mjs';

const a=(aggregateType,...aggregateRules)=>({aggregateType,aggregateRules});
function nativeFixture(){
 const tags=[{id:'decision',name:'可行动吗',parentId:null},{id:'type',name:'如何行动',parentId:null},...['需要行动','将来也许','参考资料','无用垃圾'].map(name=>({id:name,name,parentId:'decision'})),{id:'日程表任务',name:'日程表任务',parentId:'type'}];
 const calendar={actionHasAllOfTags:['需要行动','日程表任务']},twoMinute={actionHasAllOfTags:['需要行动','two-minute']},unknown={disabledRule:{customPredicate:'preserve'}};
 const before={id:'inbox',name:'待分配',aggregation:'any',rules:[a('all',{actionIsLeaf:true},{actionAvailability:'remaining'},a('none',{actionWithinFocus:['gtd']}),a('any',{actionIsUntagged:true},a('all',a('any',twoMinute,calendar)),a('all',{actionHasAllOfTags:['delegated']},a('none',{actionHasDeferDate:true})),a('all',{actionHasAllOfTags:['next']},a('any',a('none',{actionHasDeferDate:true}),a('none',{actionHasDuration:true}))),unknown))]};
 return {tags,before,calendar,twoMinute,unknown};
}
const nodes=rules=>rules.flatMap(r=>[r,...nodes(r.aggregateRules||[])]);
test('native patch changes the ordinary date, keeps delegation, two-minute and unknown exclusions, and is idempotent',()=>{
 const f=nativeFixture(),original=structuredClone(f.before),patch=revisedInboxPerspective(f.before,f.tags),all=nodes(patch.rules);
 assert.deepEqual(f.before,original);assert(all.some(x=>x.actionHasPlannedDate===true));assert.equal(all.filter(x=>x.actionHasDeferDate===true).length,1);
 assert(all.some(x=>JSON.stringify(x)===JSON.stringify(f.twoMinute)));assert(all.some(x=>JSON.stringify(x)===JSON.stringify(f.unknown)));assert(all.some(x=>x.actionWithinFocus?.includes('gtd')));
 assert(all.some(x=>x.actionHasNoProject===true));assert(!all.some(x=>Object.hasOwn(x,'actionIsInInbox')));assert(all.some(x=>x.actionHasAnyOfTags?.length===4));
 const scheduled=all.find(x=>x.aggregateType==='all'&&x.aggregateRules?.some(y=>JSON.stringify(y)===JSON.stringify(f.calendar)));assert(scheduled.aggregateRules.some(y=>y.aggregateType==='none'&&y.aggregateRules.some(z=>z.actionHasPlannedDate)));
 assert.deepEqual(revisedInboxPerspective({...f.before,...patch},f.tags),patch);
});
test('unrecognized perspective structures or ambiguous native taxonomies fail closed without rewriting',()=>{
 const f=nativeFixture();assert.throws(()=>revisedInboxPerspective({...f.before,rules:[]},f.tags),e=>e.code==='PERSPECTIVE_CHANGED');assert.throws(()=>revisedInboxPerspective(f.before,[...f.tags,{id:'duplicate',name:'可行动吗',parentId:null}]),e=>e.code==='AMBIGUOUS_MATCH');
});
async function fixture(t){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'time-inbox-rule-operation-'))),app=new Application(root,{platform:'darwin'}),f=nativeFixture();assert((await app.call('data.init',{operationId:'init'})).ok);let current=structuredClone(f.before),writes=0,unknown=false;
 app.sync={current:null,all:async()=>f.tags,bridge:async(op,args)=>{if(op==='perspectives.get')return structuredClone(current);assert.equal(op,'perspectives.update');writes++;current={...current,...args.patch};if(unknown){unknown=false;throw Object.assign(Error('timeout'),{code:'OUTCOME_UNKNOWN'});}return {perspective:structuredClone(current)};}};
 t.after(()=>{app.repo.store.close();fs.rmSync(root,{recursive:true,force:true});});
 return {app,get:()=>current,writes:()=>writes,unknown:()=>unknown=true,change:()=>current.name='changed'};
}
test('explicit native alignment previews, checks versions, preserves object data, and replays once',async t=>{
 const f=await fixture(t),before=f.app.repo.all(),preview=await f.app.call('sync.inboxPerspective',{id:'inbox'});assert(preview.ok);assert.equal(f.writes(),0);
 const input={id:'inbox',preview:false,confirmed:true,previewToken:preview.data.previewToken,operationId:'align'};
 const out=await f.app.call('sync.inboxPerspective',input);assert(out.ok,JSON.stringify(out.errors));assert(out.data.verified);assert.equal(f.writes(),1);assert.deepEqual(f.app.repo.all(),before);
 assert((await f.app.call('sync.inboxPerspective',input)).replayed);assert.equal(f.writes(),1);assert.equal((await f.app.call('sync.inboxPerspective',{...input,source:{type:'different'}})).errors[0].code,'OPERATION_CONFLICT');
});
test('a concurrent edit rejects an old preview; unknown native result is read back on the original operation',async t=>{
 const f=await fixture(t),p=await f.app.call('sync.inboxPerspective',{id:'inbox'});f.change();assert.equal((await f.app.call('sync.inboxPerspective',{id:'inbox',preview:false,confirmed:true,previewToken:p.data.previewToken,operationId:'stale'})).errors[0].code,'CONFLICT');assert.equal(f.writes(),0);
 const fresh=await f.app.call('sync.inboxPerspective',{id:'inbox'}),input={id:'inbox',preview:false,confirmed:true,previewToken:fresh.data.previewToken,operationId:'unknown'};f.unknown();assert.equal((await f.app.call('sync.inboxPerspective',input)).errors[0].code,'OUTCOME_UNKNOWN');assert.equal(f.writes(),1);
 assert.equal((await f.app.call('operations.get',{id:'unknown'})).data.state,'pending-verification');
 const recovered=await f.app.call('sync.inboxPerspective',input);assert(recovered.ok,JSON.stringify(recovered.errors));assert(recovered.data.verified);assert.equal(f.writes(),1);
});
test('inspection is read-only and an explicit restoration uses the backed-up original rules',async t=>{
 const f=await fixture(t),original=structuredClone(f.get()),revision=f.app.repo.store.revision();const inspected=await f.app.call('sync.inboxPerspective',{id:'inbox',inspect:true});assert.deepEqual(inspected.data.before,original);assert.equal(f.app.repo.store.revision(),revision);
 const p=await f.app.call('sync.inboxPerspective',{id:'inbox'});assert((await f.app.call('sync.inboxPerspective',{id:'inbox',preview:false,confirmed:true,previewToken:p.data.previewToken,operationId:'change'})).ok);
 const restore=await f.app.call('sync.inboxPerspective',{id:'inbox',restoreOperationId:'change'});const out=await f.app.call('sync.inboxPerspective',{id:'inbox',preview:false,restoreOperationId:'change',confirmed:true,previewToken:restore.data.previewToken,operationId:'restore'});assert(out.ok,JSON.stringify(out.errors));assert.deepEqual(f.get(),original);assert.equal(f.writes(),2);
});
test('task inspection reads the mapped native task freshly and cannot write or operate on an unlinked task',async t=>{
 const f=await fixture(t),created=await f.app.call('tasks.create',{name:'duration comparison',operationId:'capture'});assert(created.ok,JSON.stringify(created.errors));
 const taskId=created.data.id,read=[];f.app.sync.state=()=>({links:{tasks:{[taskId]:{remoteId:'native-task'}}}});
 const bridge=f.app.sync.bridge;f.app.sync.bridge=async(op,args)=>{if(op==='perspectives.diagnose'){read.push(args);return {task:{id:args.taskId,estimatedMinutes:5},duration:{value:'5',valueType:'number',finite:true}};}return bridge(op,args);};
 const rev=f.app.repo.store.revision(),out=await f.app.call('sync.inboxPerspective',{id:'inbox',inspect:true,taskId});assert(out.ok,JSON.stringify(out.errors));assert.equal(out.data.local.estimatedMinutes,null);assert.equal(out.data.native.task.estimatedMinutes,5);assert.deepEqual(read,[{id:'inbox',taskId:'native-task'}]);assert.equal(f.app.repo.store.revision(),rev);assert.equal(f.writes(),0);
 const invalid=await f.app.call('sync.inboxPerspective',{id:'inbox',taskId});assert.equal(invalid.ok,false);assert.equal(f.writes(),0);
 f.app.sync.state=()=>({links:{tasks:{}}});const unlinked=await f.app.call('sync.inboxPerspective',{id:'inbox',inspect:true,taskId});assert.equal(unlinked.errors[0].code,'NOT_LINKED');assert.equal(f.app.repo.store.revision(),rev);assert.equal(f.writes(),0);
});
