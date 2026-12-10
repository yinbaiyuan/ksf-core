import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {join} from 'node:path';
import {createBackend,parseDocument} from '../backend.mjs';
import {fixture} from '../../../runtime/tests/helpers/governance-fixture.js';
import {project} from '../../../runtime/src/services/projects.js';
import {projectGovernance} from '../../../runtime/src/services/project-governance.js';
const exists=async p=>access(p).then(()=>true,()=>false);
function setup(t,{modern=false}={}){
 const f=fixture(t);if(modern)assert.deepEqual(f.initialize().errors,[]);
 const app=createBackend({workspace:f.root,dataDirectory:join(f.root,'app-data')},{cli:async args=>project({root:f.root,operation:args[1],name:args[2],scope:args[4],part:args.includes('--part')?args.at(-1):'all'}),governance:async(operation,input)=>projectGovernance({root:f.root,operation,...input}),lifecycle:async(operation,input)=>project({root:f.root,operation,...input})});t.after(()=>app.dispose());return{...f,app,params:{name:f.name,scope:'current'}};
}
const request=(p,id)=>({...p.requestData,operationId:id,requestedAt:new Date().toISOString()});
test('旧JSON及普通Markdown无需迁移可往返归档；文件不丢失，恢复原完成状态',async t=>{
 const f=setup(t);await writeFile(join(f.root,f.pp),'---\nname: 老项目\nstatus: completed\ncustom: 原字段\n---\n# 原正文\n');
 const json='{"schemaVersion":1,"revision":7,"plan":{"legacy":"原内容"}}',bytes=Buffer.from([0,255,28,199]);await writeFile(join(f.root,'项目/示例/项目管理.json'),json);await writeFile(join(f.root,'项目/示例/附件.bin'),bytes);
 const p=await f.app.call('lifecycle.preview',f.params);assert(p.allowed);assert.equal(p.format,'legacy');assert.equal(p.needsPause,false);assert(!(await exists(join(f.root,'档案/项目/示例'))));
 const data=request(p,'legacy-roundtrip-001');const moved=await f.app.call('lifecycle.archive',{...f.params,data});assert.equal(moved.targets[0].scope,'archived');assert(!(await exists(join(f.root,f.pp))));
 const archived=join(f.root,'档案/项目/示例');assert.equal(await readFile(join(archived,'项目管理.json'),'utf8'),json);assert.deepEqual(await readFile(join(archived,'附件.bin')),bytes);
 assert.equal((await f.app.call('lifecycle.archive',{...f.params,data})).replayed,true);
 const r=await f.app.call('lifecycle.preview',{...f.params,scope:'archived'});assert.equal(r.requestData.status,'completed');await f.app.call('lifecycle.restore',{...f.params,scope:'archived',data:request(r,'legacy-roundtrip-002')});
 const root=parseDocument(await readFile(join(f.root,f.pp),'utf8'));assert.equal(root.metadata.status,'completed');assert.equal(root.body,'# 原正文\n');assert.equal(root.metadata.custom,'原字段');assert.equal(root.metadata.governance_schema,undefined);assert.equal(root.metadata.archive_history.length,2);assert.deepEqual(await readFile(join(f.root,'项目/示例/附件.bin')),bytes);
});

test('旧格式预览后新增或修改文件会要求重查，不归档变化后的项目',async t=>{
 const f=setup(t),p=await f.app.call('lifecycle.preview',f.params);await writeFile(join(f.root,'项目/示例/新增.txt'),'并发修改');
 await assert.rejects(f.app.call('lifecycle.archive',{...f.params,data:request(p,'legacy-conflict-001')}),{code:'PROJECT_CONFLICT'});assert(await exists(join(f.root,f.pp)));assert(!(await exists(join(f.root,'档案/项目/示例'))));
});

test('旧格式未知回执按内容及历史核对；目标后续改动不当作原操作成功',async t=>{
 const f=setup(t),p=await f.app.call('lifecycle.preview',f.params),data=request(p,'legacy-reconcile-001');await f.app.call('lifecycle.archive',{...f.params,data});
 assert.equal((await f.app.call('lifecycle.archive',{...f.params,data})).replayed,true);await writeFile(join(f.root,'档案/项目/示例/后续.txt'),'后续编辑');await assert.rejects(f.app.call('lifecycle.archive',{...f.params,data}),{code:'PROJECT_CONFLICT'});
});

test('新格式进行中先显式暂停，再归档及恢复；任务不自动完成或重开',async t=>{
 const f=setup(t,{modern:true}),body=parseDocument(await readFile(join(f.root,f.tp),'utf8')).body;
 const p=await f.app.call('lifecycle.preview',f.params);assert.equal(p.format,'documents');assert(p.needsPause);assert(p.pauseRequest);assert(!p.allowed);assert.equal(f.read().project.metadata.status,'active');
 await f.app.call('lifecycle.pause',{...f.params,data:{...p.pauseRequest,operationId:'modern-pause-001'}});assert.equal(f.read().project.metadata.status,'paused');assert.equal(f.read().project.metadata.resume_status,'active');assert(await exists(join(f.root,f.pp)));
 const ready=await f.app.call('lifecycle.preview',f.params);assert(ready.allowed);assert(!ready.needsPause);const data=request(ready,'modern-archive-001');await f.app.call('lifecycle.archive',{...f.params,data});assert.equal((await f.app.call('lifecycle.archive',{...f.params,data})).replayed,true);
 const restore=await f.app.call('lifecycle.preview',{...f.params,scope:'archived'});assert(restore.allowed);await f.app.call('lifecycle.restore',{...f.params,scope:'archived',data:request(restore,'modern-restore-001')});assert.equal(f.read().project.metadata.status,'paused');assert.equal(f.read().documents.find(d=>d.path===f.tp).metadata.status,'planned');assert.equal(parseDocument(await readFile(join(f.root,f.tp),'utf8')).body,body);
});

test('目标同名目录拒绝覆盖，错误说明可操作',async t=>{
 const f=setup(t);await mkdir(join(f.root,'档案/项目/示例'),{recursive:true});await writeFile(join(f.root,'档案/项目/示例/保留.txt'),'已有档案');await assert.rejects(f.app.call('lifecycle.preview',f.params),/同名项目/);assert.equal(await readFile(join(f.root,'档案/项目/示例/保留.txt'),'utf8'),'已有档案');assert(await exists(join(f.root,f.pp)));
});

test('新格式预览后变化沿Core条件提交拒绝，不绕过版本检查',async t=>{
 const f=setup(t,{modern:true});assert.deepEqual(f.apply([f.change(f.pp,{status:'paused',status_reason:'暂存',resume_condition:'重新核对目标'})]).errors,[]);
 const p=await f.app.call('lifecycle.preview',f.params);await writeFile(join(f.root,'项目/示例/后续.txt'),'变化');await assert.rejects(f.app.call('lifecycle.archive',{...f.params,data:request(p,'modern-conflict-001')}),{code:'PROJECT_GOVERNANCE_CONFLICT'});assert(await exists(join(f.root,f.pp)));
});
