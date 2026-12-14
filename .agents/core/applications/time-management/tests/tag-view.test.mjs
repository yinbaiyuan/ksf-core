import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Application} from '../domain/api.mjs';import {objectTaskFilter,objectSelection} from '../ui/object-view-model.mjs';import {restoreNavigation} from '../ui/navigation-restore.mjs';

test('legacy all-status tag sessions reopen as remaining without changing drafts, selection, other pages or unknown receipts',()=>{
 const value={drafts:{note:{value:'保留草稿'}},unknown:{input:{operationId:'keep'}},date:'2030-01-02',ui:{page:'tags',tagsId:'tag-a',tagsStatus:'all',projectsStatus:'all',selectedTask:'task-a',tagExpanded:['tag-a']}},restored=restoreNavigation(value);
 assert.equal(restored.ui.tagsStatus,'active');assert.equal(value.ui.tagsStatus,'all');assert.equal(restored.ui.projectsStatus,'all');assert.equal(restored.ui.tagsId,'tag-a');assert.deepEqual(restored.drafts,value.drafts);assert.deepEqual(restored.unknown,value.unknown);assert.deepEqual(restored.ui.tagExpanded,value.ui.tagExpanded);
});
test('changing tags resets the history choice, menu focus on the same tag does not; filters keep parent and search scope',()=>{
 assert.equal(objectSelection('tags','b','a').tagsStatus,'active');assert(!Object.hasOwn(objectSelection('tags','a','a'),'tagsStatus'));assert(!Object.hasOwn(objectSelection('projects','b','a'),'tagsStatus'));
 assert.deepEqual(objectTaskFilter('tags','parent','active','标题'),{tagId:'parent',includeChildren:true,text:'标题',status:'active',inheritedClosed:false});assert.deepEqual(objectTaskFilter('tags','parent','all'),{tagId:'parent',includeChildren:true});assert.deepEqual(objectTaskFilter('projects','p','active'),{projectId:'p',status:'active'});
});
test('tag remaining query excludes completed, dropped and closed ancestors before pagination; parent tags include unfinished descendants',async t=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'tag-view-'))),app=new Application(root);t.after(()=>{app.repo.store.close();fs.rmSync(root,{recursive:true,force:true});});app.repo.initialize({operationId:'init'});let n=0;const call=async(method,args={})=>{if(args.id&&!method.endsWith('.get'))args={ifMatch:app.repo.get(method.split('.')[0],args.id).version,...args};const r=await app.call(method,{...args,operationId:'tag-view-'+(++n)});assert(r.ok,JSON.stringify(r));return r;};
 const tag=(await call('tags.create',{name:'父标签'})).data,child=(await call('tags.create',{name:'子标签',parentId:tag.id})).data,p=(await call('projects.create',{name:'结束的项目'})).data;
 const make=async(name,extra={})=>(await call('tasks.create',{name,tagIds:[child.id],...extra})).data;
 const todo=await make('仍要做'),done=await make('已经做完'),dropped=await make('已经放弃'),closed=await make('项目已结束',{container:{kind:'project',id:p.id}}),parent=await make('已完成的父任务'),descendant=await make('不应再出现的子任务',{container:{kind:'task',id:parent.id}});
 await call('tasks.complete',{id:done.id});await call('tasks.drop',{id:dropped.id});await call('tasks.complete',{id:parent.id});await call('projects.update',{id:p.id,patch:{status:'completed'}});
 const out=await call('tasks.list',{filter:objectTaskFilter('tags',tag.id,'active'),limit:1});assert.equal(out.data.total,1);assert.equal(out.data.nextOffset,null);assert.deepEqual(out.data.items.map(t=>t.id),[todo.id]);
 const all=await call('tasks.list',{filter:objectTaskFilter('tags',tag.id,'all')});assert.equal(all.data.total,6);assert(all.data.items.some(t=>t.id===closed.id));assert(all.data.items.some(t=>t.id===descendant.id));
 const doneOnly=await call('tasks.list',{filter:{tagId:child.id,status:'completed'}});assert.equal(doneOnly.data.total,2);assert.equal(app.repo.all().tasks.length,6);
});
