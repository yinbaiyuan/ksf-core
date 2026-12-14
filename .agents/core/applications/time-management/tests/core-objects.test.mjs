import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {protectedTagIds} from '../domain/core-objects.mjs';import {Application} from '../domain/api.mjs';
test('workflow vocabulary and its ancestors are protected while people and custom options remain editable',()=>{
 const tags=[{id:'a',name:'指派给'},{id:'fallback',name:'其他人',parentId:'a'},{id:'person',name:'李明',parentId:'a'},{id:'energy',name:'精力深度'},{id:'middle',name:'深度',parentId:'energy'},{id:'focus',name:'专注',parentId:'middle'},{id:'custom',name:'自定义',parentId:'energy'},{id:'other',name:'专注'}];
 assert.deepEqual([...protectedTagIds(tags)].sort(),['a','fallback','energy','middle','focus'].sort());
 assert(protectedTagIds(tags,{protectedTagIds:['custom']}).has('custom'));
});
test('explicit classification references take priority and duplicate root names are not guessed',()=>{
 const tags=[{id:'a',name:'可行动吗'},{id:'b',name:'可行动吗'},{id:'c',name:'需要行动',parentId:'a'},{id:'x',name:'改名后的分类'},{id:'y',name:'需要行动',parentId:'x'}];
 assert.equal(protectedTagIds(tags).size,0);assert.deepEqual([...protectedTagIds(tags,{classificationTags:{actionable:'x'}})],['x','y']);assert.equal(protectedTagIds(tags,{classificationTags:{actionable:'missing'}}).size,0);
 assert.doesNotThrow(()=>protectedTagIds([{id:'x',name:'自己',parentId:'y'},{id:'y',name:'循环',parentId:'x'}],{protectedTagIds:['x']}));
});
test('public writes protect default projects and core tags with no manual settings; tasks can use core tags',async t=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ksf-core-protection-'))),app=new Application(root);let n=0;
 t.after(()=>{app.repo.store.close();fs.rmSync(root,{recursive:true,force:true});});
 const call=(method,params={})=>app.call(method,{operationId:'core-'+(++n),...params});
 assert((await call('data.init')).ok);const roles=app.repo.all().settings.organization.roles;
 assert.equal((await call('projects.update',{id:roles.noProject,patch:{name:'changed'},ifMatch:app.repo.get('projects',roles.noProject).version})).errors[0].code,'CORE_OBJECT_READ_ONLY');
 const a=(await call('tags.create',{name:'指派给'})).data,f=(await call('tags.create',{name:'其他人',parentId:a.id})).data,p=(await call('tags.create',{name:'李明',parentId:a.id})).data;
 assert.equal((await call('tags.update',{id:f.id,patch:{name:'changed'},ifMatch:app.repo.get('tags',f.id).version})).errors[0].code,'CORE_OBJECT_READ_ONLY');
 const preview=await call('tags.deletePreview',{id:a.id});assert.equal(preview.errors[0].code,'PROTECTED_OBJECT');assert.equal((await call('projects.deletePreview',{id:roles.noProject})).errors[0].code,'PROTECTED_OBJECT');
 assert((await call('tags.update',{id:p.id,patch:{name:'李明同事'},ifMatch:app.repo.get('tags',p.id).version})).ok);
 assert((await call('tasks.create',{name:'仍可选择核心标签',tagIds:[f.id]})).ok);
 const tags=(await call('workspace.overview',{date:'2026-11-29'})).data.tags;assert(tags.find(x=>x.id===f.id).protected);assert(!tags.find(x=>x.id===p.id).protected);
});
