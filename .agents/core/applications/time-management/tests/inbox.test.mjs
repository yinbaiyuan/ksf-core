import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Application} from '../domain/api.mjs';
import {inboxAssessment} from '../domain/inbox.mjs';
import * as m from '../domain/model.mjs';

const civil=value=>({kind:'date',value});
async function fixture(t){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'time-inbox-perspective-'))),app=new Application(root);let n=0;
 const call=async(method,args={})=>{const r=await app.call(method,{operationId:'inbox-'+(++n),...args});assert(r.ok,JSON.stringify(r.errors));return r;};
 await call('data.init');t.after(()=>{app.repo.store.close();fs.rmSync(root,{recursive:true,force:true});});
 const update=(kind,id,patch)=>call(kind+'.update',{id,patch,ifMatch:app.repo.get(kind,id).version});
 const pending=async()=> (await call('tasks.list',{filter:{needsOrganization:true},limit:500})).data.items;
 const detail=async id=>(await call('tasks.get',{id})).data;
 return {app,call,update,pending,detail,roles:app.repo.all().settings.organization.roles};
}

test('inbox perspective retains partially organized tasks and removes only the last missing requirement',async t=>{
 const f=await fixture(t),task=(await f.call('tasks.create',{name:'新想到的事项'})).data;
 assert.deepEqual((await f.detail(task.id)).organization.reasons.map(r=>r.code),['project','tags','plan']);
 await f.call('tasks.move',{id:task.id,container:{kind:'project',id:f.roles.noProject},ifMatch:f.app.repo.get('tasks',task.id).version});
 assert.deepEqual((await f.pending()).map(t=>t.id),[task.id]);
 const tag=(await f.call('tags.create',{name:'个人'})).data;await f.update('tasks',task.id,{tagIds:[tag.id]});
 assert.deepEqual((await f.detail(task.id)).organization.reasons.map(r=>r.code),['plan']);
 await f.update('tasks',task.id,{plannedDate:civil('2030-03-01')});
 assert.equal((await f.pending()).length,0);const got=await f.detail(task.id);assert.equal(got.estimatedMinutes,null);assert.equal(got.repetitionRule,null);assert.equal(got.organization.pending,false);
});

test('existing category roots require their descendants, with precise actionable reasons',async t=>{
 const f=await fixture(t),roots=[],leaves=[];for(const name of ['可行动吗','如何行动','和谁做','精力深度']){const root=(await f.call('tags.create',{name})).data,leaf=(await f.call('tags.create',{name:({'可行动吗':'需要行动','如何行动':'下一步行动','和谁做':'自己','精力深度':'专注'})[name],parentId:root.id})).data;roots.push(root);leaves.push(leaf);}
 const unrelated=(await f.call('tags.create',{name:'别的分类'})).data,task=(await f.call('tasks.create',{name:'和家人吃饭，但不按标题猜标签',container:{kind:'project',id:f.roles.noProject},tagIds:[unrelated.id,roots[2].id]})).data;
 let got=await f.detail(task.id);assert.deepEqual(got.organization.reasons.map(r=>r.code),['tag:actionable']);
 assert.equal(got.organization.reasons[0].label,'缺「可行动吗」标签');assert.equal(got.organization.reasons[0].groupId,roots[0].id);
 await f.update('tasks',task.id,{tagIds:leaves.map(t=>t.id),plannedDate:civil('2030-03-01'),estimatedMinutes:30});assert.equal((await f.pending()).length,0);
});

test('configured categories keep their stable identity after renaming and support deeper nesting',async t=>{
 const f=await fixture(t),root=(await f.call('tags.create',{name:'自定义协作分类'})).data,group=(await f.call('tags.create',{name:'分组',parentId:root.id})).data,leaf=(await f.call('tags.create',{name:'成员',parentId:group.id})).data;
 await f.update('tags',root.id,{name:'协作对象'}); // Historical renamed category, before it became a protected workflow definition.
 await f.update('settings','organization',{classificationTags:{withWhom:root.id}});
 const task=(await f.call('tasks.create',{name:'工作',container:{kind:'project',id:f.roles.noProject}})).data;
 await f.update('tasks',task.id,{plannedDate:civil('2030-03-01')});assert.equal((await f.detail(task.id)).organization.reasons[0].groupId,root.id);
 assert.equal((await f.detail(task.id)).organization.reasons[0].label,'缺「协作对象」标签');
 await f.update('tasks',task.id,{tagIds:[leaf.id]});assert.equal((await f.pending()).length,0);
});

test('delegation asks for an assignee only when that category exists and the task is delegated',async t=>{
 const f=await fixture(t),root=(await f.call('tags.create',{name:'指派给'})).data,person=(await f.call('tags.create',{name:'同事',parentId:root.id})).data,work=(await f.call('tags.create',{name:'工作'})).data;
 const task=(await f.call('tasks.create',{name:'等回复',container:{kind:'project',id:f.roles.waiting},tagIds:[work.id]})).data;
 await f.update('tasks',task.id,{plannedDate:civil('2030-03-01')});assert.deepEqual((await f.detail(task.id)).organization.reasons.map(r=>r.code),['tag:assignee']);
 await f.update('tasks',task.id,{tagIds:[work.id,person.id]});assert.equal((await f.pending()).length,0);
});

test('future pools and their descendants are already routed; closed tasks and closed ancestors are excluded',async t=>{
 const f=await fixture(t);for(const key of ['week','month','quarter','year']){const parent=(await f.call('tasks.create',{name:key,container:{kind:'project',id:f.roles[key]}})).data;await f.call('tasks.create',{name:'子项',container:{kind:'task',id:parent.id}});}
 const p=(await f.call('projects.create',{name:'已结束项目'})).data,parent=(await f.call('tasks.create',{name:'已结束父项',container:{kind:'project',id:p.id}})).data;await f.call('tasks.create',{name:'没有整理的子项',container:{kind:'task',id:parent.id}});await f.call('tasks.complete',{id:parent.id,ifMatch:f.app.repo.get('tasks',parent.id).version});
 const closed=(await f.call('tasks.create',{name:'直接完成'})).data;await f.call('tasks.complete',{id:closed.id,ifMatch:f.app.repo.get('tasks',closed.id).version});
 const dropped=(await f.call('tasks.create',{name:'放弃'})).data;await f.call('tasks.drop',{id:dropped.id,ifMatch:f.app.repo.get('tasks',dropped.id).version});
 assert.equal((await f.pending()).length,0);const bare=(await f.call('tasks.create',{name:'项目内',container:{kind:'project',id:p.id}})).data;assert((await f.pending()).some(t=>t.id===bare.id));await f.update('projects',p.id,{status:'dropped'});assert.equal((await f.pending()).length,0);
});

test('a defer or deadline is not a plan, while a genuine inherited date or appointment is a plan',async t=>{
 const f=await fixture(t),tag=(await f.call('tags.create',{name:'分类'})).data,p=(await f.call('projects.create',{name:'项目'})).data,task=(await f.call('tasks.create',{name:'任务',container:{kind:'project',id:p.id},tagIds:[tag.id]})).data;
 await f.update('tasks',task.id,{deferDate:civil('2030-01-01'),dueDate:civil('2030-01-05')});assert.deepEqual((await f.detail(task.id)).organization.reasons.map(r=>r.code),['plan']);
 await f.update('projects',p.id,{plannedDate:civil('2030-01-02')});assert.equal((await f.detail(task.id)).organization.pending,false);
 await f.update('projects',p.id,{plannedDate:null});await f.call('tasks.setAppointment',{id:task.id,ifMatch:f.app.repo.get('timetable','personal').version,taskIfMatch:f.app.repo.get('tasks',task.id).version,data:{allDay:true,start:civil('2030-01-03'),end:civil('2030-01-04')}});assert.equal((await f.detail(task.id)).organization.pending,false);
});

test('project membership is inherited but category tags are not silently invented for a child',async t=>{
 const f=await fixture(t),root=(await f.call('tags.create',{name:'和谁做'})).data,leaf=(await f.call('tags.create',{name:'自己',parentId:root.id})).data,p=(await f.call('projects.create',{name:'项目'})).data,parent=(await f.call('tasks.create',{name:'父任务',container:{kind:'project',id:p.id},tagIds:[leaf.id]})).data;
 await f.update('tasks',parent.id,{plannedDate:civil('2030-01-02')});const child=(await f.call('tasks.create',{name:'子任务',container:{kind:'task',id:parent.id}})).data;const got=await f.detail(child.id);assert.equal(got.organization.collected,false);assert.deepEqual(got.organization.reasons.map(r=>r.code),['tag:withWhom']);
});

test('the physical inbox filter remains unchanged for sync and generic move operations',async t=>{
 const f=await fixture(t),captured=(await f.call('tasks.create',{name:'真实收集'})).data,assigned=(await f.call('tasks.create',{name:'已归类但未整理',container:{kind:'project',id:f.roles.noProject}})).data;
 const raw=(await f.call('tasks.list',{filter:{container:'inbox'}})).data;assert.deepEqual(raw.items.map(t=>t.id),[captured.id]);assert.deepEqual(new Set((await f.pending()).map(t=>t.id)),new Set([captured.id,assigned.id]));
 const w=(await f.call('workspace.overview',{date:'2030-01-01',mode:'compact'})).data;assert.equal(w.counts.inbox,2);assert.equal(w.counts.captured,1);assert.equal(w.inbox.incompleteCount,1);assert.equal(w.inbox.collectedCount,1);
});

test('classification is read-only and paginated counts agree with workspace even for large outlines',async t=>{
 const f=await fixture(t);f.app.repo.store.transaction({operationId:'bulk-fixture',op:'test'},tx=>{for(let n=0;n<521;n++){const task=m.task('事项'+n);task.order=n;tx.put('tasks',task,'missing');}return {data:{}};});
 const revision=f.app.repo.store.revision(),ids=[];let offset=0;do{const out=(await f.call('tasks.list',{filter:{needsOrganization:true},offset,limit:100})).data;assert.equal(out.total,521);ids.push(...out.items.map(t=>t.id));offset=out.nextOffset;}while(offset!==null);
 const w=(await f.call('workspace.overview',{date:'2030-01-01',mode:'compact'})).data;assert.equal(w.counts.inbox,521);assert.deepEqual(new Set(w.inbox.ids),new Set(ids));assert.equal(f.app.repo.store.revision(),revision);assert(!Object.hasOwn(f.app.repo.store.list('tasks')[0].data,'organization'));
});

test('no category-name guessing when roots are ambiguous and completeness never blocks writes',()=>{
 const first=m.tag('和谁做'),second=m.tag('和谁做'),initial=m.initial(),task=m.task('自己，专注，今天');const all=m.attachMaps({...initial,settings:Object.fromEntries(initial.settings.map(x=>[x.id,x])),tasks:[task],tags:[first,second]});
 const result=inboxAssessment(all)(task);assert.deepEqual(result.reasons.map(r=>r.code),['project','tags','plan']);assert.equal(task.tagIds.length,0);
});
