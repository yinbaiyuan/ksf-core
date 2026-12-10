import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBackend} from '../backend.mjs';
import {createProjectLayout} from '../project-layout.js';

test('新窗口与新后台恢复两栏独立像素宽度和收起状态，不覆盖其他显示设置',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ksf-layout-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const options={workspace:root,dataDirectory:join(root,'.app-data')};
 const backend=createBackend(options),first=createProjectLayout(backend);t.after(()=>backend.dispose());t.after(()=>first.dispose());
 await backend.call('preferences.save',{selected:'current:示例',tab:'tasks'});
 await first.load();first.update({objectsWidth:286,filesWidth:352});first.update({objectsCollapsed:true});
 await Promise.all([first.flush(),backend.call('preferences.save',{selected:'current:其他',tab:'plan'})]);
 const reopened=createBackend(options),second=createProjectLayout(reopened);t.after(()=>reopened.dispose());t.after(()=>second.dispose());await second.load();
 assert.deepEqual(second.getSnapshot().value,{objectsWidth:286,filesWidth:352,objectsCollapsed:true});
 second.update({objectsCollapsed:false});await second.flush();
 assert.deepEqual((await reopened.call('preferences.read')).projectLayout,{objectsWidth:286,filesWidth:352,objectsCollapsed:false});
 assert.equal((await reopened.call('preferences.read')).selected,'current:其他');
 const before=await readFile(join(root,'.app-data/preferences.json'),'utf8');
 for(const patch of [{filesWidth:-1},{objectsWidth:Infinity},{objectsCollapsed:'false'},{selected:'override'}])await assert.rejects(reopened.call('preferences.layout',patch),/布局显示设置无效/);
 assert.equal(await readFile(join(root,'.app-data/preferences.json'),'utf8'),before);
});

test('拖动期间和保存未完成时的新值不丢失；保存失败可重试，关闭前flush等到最终值',async()=>{
 let release,fail=false,saved={},calls=0;
 const model=createProjectLayout({call:async(method,patch)=>{
  if(method==='preferences.read')return {schemaVersion:1};
  calls++;if(calls===1)await new Promise(resolve=>{release=resolve;});
  if(fail)throw Error('offline');saved={...saved,...patch};
 }});
 try{
  await model.load();model.update({filesWidth:300});const writing=model.flush();model.update({filesWidth:360,objectsWidth:250});release();assert.equal(await writing,true);assert.deepEqual(saved,{filesWidth:360,objectsWidth:250});
  fail=true;model.update({objectsCollapsed:true});assert.equal(await model.flush(),false);assert.match(model.getSnapshot().issue,/offline/);
  fail=false;assert.equal(await model.flush(),true);assert.equal(saved.objectsCollapsed,true);
 }finally{model.dispose();}
});

test('旧偏好缺少布局时兼容默认值，不在加载时回写；不可读设置不被默认值覆盖',async()=>{
 let writes=0;const good=createProjectLayout({call:async(method)=>{if(method==='preferences.read')return {schemaVersion:1};writes++;}});
 await good.load();assert.deepEqual(good.getSnapshot().value,{});assert.equal(await good.flush(),true);assert.equal(writes,0);good.dispose();
 const bad=createProjectLayout({call:async(method)=>{if(method==='preferences.read')throw Error('invalid record');writes++;}});
 await bad.load();bad.update({filesWidth:300});assert.equal(bad.getSnapshot().ready,false);assert.match(bad.getSnapshot().issue,/invalid record/);assert.equal(writes,0);bad.dispose();
});

test('文档视图跨后台和窗口恢复四种主动选择，与并行宽度设置独立合并且拒绝非法模式',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ksf-document-mode-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const options={workspace:root,dataDirectory:join(root,'data')};
 const backend=createBackend(options),layout=createProjectLayout(backend);t.after(()=>backend.dispose());t.after(()=>layout.dispose());
 await layout.load();assert.equal(layout.getSnapshot().value.documentMode,undefined);
 await backend.call('preferences.save',{selected:'current:示例',tab:'tasks'});
 for(const documentMode of ['live','source','split','preview']){
  layout.update({documentMode});
  await Promise.all([layout.flush(),backend.call('preferences.layout',{filesWidth:360})]);
  const reopened=createBackend(options),next=createProjectLayout(reopened);
  try{await next.load();assert.equal(next.getSnapshot().value.documentMode,documentMode);assert.equal(next.getSnapshot().value.filesWidth,360);assert.equal((await reopened.call('preferences.read')).selected,'current:示例');}
  finally{next.dispose();await reopened.dispose();}
 }
 const path=join(root,'data/preferences.json'),before=await readFile(path,'utf8');
 for(const documentMode of ['',null,'read',true])await assert.rejects(backend.call('preferences.layout',{documentMode}),/布局显示设置无效/);
 assert.equal(await readFile(path,'utf8'),before);
});

test('项目折叠偏好按稳定ID跨窗口恢复，批量和并行更新按项目合并，不改变旧布局结构',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ksf-catalog-layout-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const backend=createBackend({workspace:root,dataDirectory:join(root,'data')}),first=createProjectLayout(backend),second=createProjectLayout(backend);
 t.after(()=>backend.dispose());t.after(()=>first.dispose());t.after(()=>second.dispose());
 await first.load();await second.load();
 first.update({catalogCollapsed:{parent:true}});first.update({catalogCollapsed:{other:true},filesWidth:300});second.update({catalogCollapsed:{third:false}});
 await Promise.all([first.flush(),second.flush()]);const saved=await backend.call('preferences.read');
 assert.deepEqual(saved.projectCatalogCollapsed,{parent:true,other:true,third:false});assert.deepEqual(saved.projectLayout,{filesWidth:300});
 await second.load();assert.equal(second.getSnapshot().value.catalogCollapsed.parent,true);
 second.update({catalogCollapsed:{parent:false}});await second.flush();assert.equal((await backend.call('preferences.read')).projectCatalogCollapsed.other,true);
 for(const catalogCollapsed of [null,[],{bad:'false'},JSON.parse('{"__proto__":true}')])await assert.rejects(backend.call('preferences.layout',{catalogCollapsed}),/布局显示设置无效/);
});

test('偏好重读保留正在保存和随后修改的展开状态，失败后重试也不丢项目补丁',async()=>{
 let release,fail=false,saved={};const model=createProjectLayout({call:async(method,patch)=>{
  if(method==='preferences.read')return {projectCatalogCollapsed:{server:true}};
  if(!release)await new Promise(resolve=>{release=resolve;});if(fail)throw Error('offline');saved={...saved,...patch.catalogCollapsed};
 }});
 try{
  await model.load();model.update({catalogCollapsed:{a:true}});const saving=model.flush();model.update({catalogCollapsed:{b:true}});await model.load();
  assert.deepEqual(model.getSnapshot().value.catalogCollapsed,{server:true,a:true,b:true});release();assert.equal(await saving,true);
  fail=true;model.update({catalogCollapsed:{a:false}});assert.equal(await model.flush(),false);model.update({catalogCollapsed:{c:true}});fail=false;assert.equal(await model.flush(),true);
  assert.deepEqual(saved,{a:false,b:true,c:true});
 }finally{model.dispose();}
});

test('损坏的项目展开记录不会被默认值或新的偏好写入覆盖',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ksf-catalog-corrupt-'));t.after(()=>rm(root,{recursive:true,force:true}));let writes=0;
 const text='{"schemaVersion":1,"projectCatalogCollapsed":{"parent":"bad"}}',storage={read:async()=>({text,etag:'v1'}),write:async()=>{writes++;}};
 const backend=createBackend({workspace:root,dataDirectory:join(root,'data'),storage}),layout=createProjectLayout(backend);t.after(()=>backend.dispose());t.after(()=>layout.dispose());
 await layout.load();assert.equal(layout.getSnapshot().ready,false);assert.match(layout.getSnapshot().issue,/项目展开设置格式无效/);
 layout.update({catalogCollapsed:{parent:true}});await assert.rejects(backend.call('preferences.layout',{catalogCollapsed:{parent:true}}),/项目展开设置格式无效/);assert.equal(writes,0);
});
