import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './core.test.mjs';
import {Application} from '../domain/api.mjs';
import {creationContext,creationPayload,creationInsertIndex,canCreateInList} from '../ui/task-creation-model.mjs';
import {requestDraftSnapshots} from '../ui/edit-queue.mjs';

test('create commits title, note, parent, tags, plan and sibling position in one receipt',async t=>{
 const {r,root,write}=fixture(t),app=new Application(root);
 const p=write('projects.create',{name:'项目'}).data,tag=write('tags.create',{name:'标签'}).data;
 const container={kind:'project',id:p.id},a=write('tasks.create',{name:'前',container}).data,b=write('tasks.create',{name:'后',container}).data;
 const input={operationId:'atomic-create',ifMatch:'missing',name:'中',note:'备注',container,tagIds:[tag.id],plannedDate:{kind:'date',value:'2030-01-02'},afterTaskId:a.id};
 const out=await app.call('tasks.create',input);assert(out.ok,JSON.stringify(out.errors));
 assert.deepEqual(out.data.plannedDate,input.plannedDate);assert.equal(out.data.note,'备注');assert.deepEqual(out.data.tagIds,[tag.id]);
 assert.deepEqual(r.all().tasks.filter(t=>t.container.id===p.id).sort((a,b)=>a.order-b.order).map(t=>t.name),['前','中','后']);
 assert(!Object.hasOwn(out.data,'afterTaskId'));const again=await app.call('tasks.create',input);assert(again.ok);assert.equal(again.data.id,out.data.id);assert.equal(r.all().tasks.length,3);
 assert.equal(r.get('tasks',b.id).data.name,'后');
});
test('stale parent and invalid date leave no task or partial ordering',async t=>{
 const {r,root,write}=fixture(t),app=new Application(root),p=write('projects.create',{name:'项目'}).data,a=write('tasks.create',{name:'锚点'}).data;
 const before=JSON.stringify(r.all().tasks);
 for(const input of [{afterTaskId:'missing'},{afterTaskId:a.id,container:{kind:'project',id:p.id}},{plannedDate:{kind:'date',value:'2030-99-99'}}]){
  const out=await app.call('tasks.create',{name:'不应残留',operationId:'failure-'+Math.random(),ifMatch:'missing',...input});assert(!out.ok);assert.equal(JSON.stringify(r.all().tasks),before);
 }
});
test('sibling insertion preserves parent and children, including precision exhaustion',t=>{
 const {r,write}=fixture(t),parent=write('tasks.create',{name:'父'}).data,container={kind:'task',id:parent.id},a=write('tasks.create',{name:'甲',container}).data,b=write('tasks.create',{name:'乙',container}).data;
 write('tasks.update',{id:a.id,patch:{order:1e16}});write('tasks.update',{id:b.id,patch:{order:1e16+2}});
 const c=write('tasks.create',{name:'中间',container,afterTaskId:a.id}).data;
 assert.deepEqual(c.container,container);assert.deepEqual(r.all().tasks.filter(t=>t.container.id===parent.id).sort((a,b)=>a.order-b.order).map(t=>t.name),['甲','中间','乙']);
});
test('explicit page context seeds only the chosen project, tag or concrete plan date',()=>{
 const parent={kind:'task',id:'parent'},task={id:'selected',container:parent,effective:{projectId:'p'}};
 const make=(page,ui={})=>creationContext({page,ui:{selectedTask:'selected',...ui},tasks:[task],visibleIds:['selected'],roles:{week:'week'}}).seed;
 assert.deepEqual(make('projects',{projectsId:'p'}).container,parent);assert.equal(make('projects',{projectsId:'p'}).afterTaskId,'selected');
 assert.deepEqual(make('tags',{tagsId:'tag'}).tagIds,['tag']);
 assert.deepEqual(make('forecast',{forecastBucket:'2030-01-02'}).plannedDate,{kind:'date',value:'2030-01-02'});
 for(const forecastBucket of ['past','future'])assert.equal(make('forecast',{forecastBucket}).plannedDate,null);
 const blank=creationContext({page:'future',ui:{futureScope:'week'},roles:{week:'week'}}).seed;assert.deepEqual(blank.container,{kind:'project',id:'week'});
 const hidden=creationContext({page:'tasks',ui:{selectedTask:'selected'},tasks:[task],visibleIds:[]}).seed;assert.deepEqual(hidden.container,{kind:'inbox'});assert(!hidden.afterTaskId);
 assert(!canCreateInList('settings'));assert(!canCreateInList('references'));assert(!canCreateInList('review'));
});
test('quick capture strips context and old drafts remain valid',()=>{
 assert.deepEqual(creationPayload({name:'  灵感  ',note:'说明',container:{kind:'project',id:'x'},tagIds:['a'],plannedDate:{kind:'date',value:'2030-01-02'}},true),{name:'灵感',note:'说明'});
 assert.deepEqual(creationPayload({name:'旧草稿'},true),{name:'旧草稿',note:''});
});
test('unknown create snapshots include full submitted input and never clear another entry draft',()=>{
 const value={name:'任务',note:'备注',noteOpen:true,container:{kind:'project',id:'p'},tagIds:['tag'],plannedDate:{kind:'date',value:'2030-01-02'}};
 const drafts={inline:{value},'capture:inbox':{value:{name:'另一件事'}}};
 assert.deepEqual(Object.keys(requestDraftSnapshots('tasks.create',{name:'任务'},{draftKey:'inline',draftValue:value},drafts)),['inline']);
 assert.deepEqual(requestDraftSnapshots('tasks.create',{name:'任务'},{draftKey:'inline',draftValue:value},drafts).inline.value,value);
});
test('inline insertion follows the selected subtree rather than becoming a child',()=>{
 const rows=[{task:{id:'a'},depth:0},{task:{id:'child'},depth:1},{task:{id:'b'},depth:0}];
 assert.equal(creationInsertIndex([{id:'g:p'},...rows],undefined),4);assert.equal(creationInsertIndex(rows,'a'),2);assert.equal(creationInsertIndex(rows,'missing'),3);
});
