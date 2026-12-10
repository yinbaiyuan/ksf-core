import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,symlink,rm,rename} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import YAML from 'yaml';
import {createBackend,parseDocument} from '../backend.mjs';
import {readIndexedProjectSummary} from '../project-summary-reader.mjs';

async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'ksf-summary-heads-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const pp='项目/示例/project.md',mp='项目/示例/M01/milestone.md',tp=i=>'项目/示例/M01/T0'+i+'/00task.md',ref=(id,path)=>({id,path});
 const project={governance_schema:1,kind:'project',id:'p',status:'active',milestones:[ref('m',mp)]};
 const milestone={governance_schema:1,kind:'milestone',id:'m',status:'active',project:ref('p',pp),tasks:[ref('t0',tp(0)),ref('t1',tp(1)),ref('t2',tp(2))]};
 const task=(i,status)=>({governance_schema:1,kind:'task',id:'t'+i,status,project:ref('p',pp),milestone:ref('m',mp)});
 async function save(path,metadata,{body='# 正文',crlf=false,bom=false}={}){await mkdir(dirname(join(root,path)),{recursive:true});let text='---\n'+YAML.stringify(metadata)+'---\n'+body;if(crlf)text=text.replaceAll('\n','\r\n');await writeFile(join(root,path),(bom?'\ufeff':'')+text);}
 await save(pp,project);await save(mp,milestone);
 for(const [i,status]of ['completed','in_progress','blocked'].entries())await save(tp(i),task(i,status));
 const calls=[];let governanceCalls=0;
 const app=createBackend({workspace:root,dataDirectory:join(root,'data')},{cli:async args=>{calls.push(args);const metadata=parseDocument(await readFile(join(root,pp),'utf8')).metadata;return {data:{project:{name:'示例',scope:'current',directory:'项目/示例',path:pp,metadata}}};},governance:async()=>{governanceCalls++;throw Error('统计不应执行全工作区治理');}});
 t.after(()=>app.dispose());
 return{root,app,pp,mp,tp,project,milestone,task,save,calls,get governanceCalls(){return governanceCalls;},params:{name:'示例',scope:'current',expectedId:'p'}};
}

test('只跟随本项目索引读取；BOM/CRLF与跨块头部可读，正文/附件和其他项目不参与统计',async t=>{
 const f=await fixture(t);
 await f.save(f.tp(0),{...f.task(0,'completed'),description:'中文'.repeat(3000)},{body:'# 大正文\n'+'内容'.repeat(150000),crlf:true,bom:true});
 await f.save('项目/其他/project.md',{governance_schema:99});await f.save('项目/示例/assets/坏文件.md',{x:'unrelated'});
 const result=await f.app.call('catalog.summary',f.params);
 assert.deepEqual(result,{milestones:1,total:3,completed:1,inProgress:1,blocked:1,other:0,projectId:'p'});
 assert.equal(f.governanceCalls,0);assert.ok(f.calls.every(args=>args.includes('--part')&&args.at(-1)==='metadata'));
});

test('每次按文件版本复核元数据缓存，多窗口修改和原子替换不会沿用旧任务数',async t=>{
 const f=await fixture(t);assert.equal((await f.app.call('catalog.summary',f.params)).completed,1);
 await f.save(f.tp(1),f.task(1,'completed'));
 const changed=await f.app.call('catalog.summary',f.params);assert.equal(changed.completed,2);assert.equal(changed.inProgress,0);
 await f.save(f.tp(1)+'.next',f.task(1,'in_progress'));await rename(join(f.root,f.tp(1)+'.next'),join(f.root,f.tp(1)));assert.equal((await f.app.call('catalog.summary',f.params)).completed,1);
 await f.save(f.pp,{...f.project,id:'replacement'});
 await assert.rejects(f.app.call('catalog.summary',f.params),/身份已变化/);
});

test('重复/缺失/跨项目索引、错误归属及无效状态都拒绝统计，不发布部分零值',async t=>{
 const f=await fixture(t);
 await f.save(f.mp,{...f.milestone,tasks:[{...f.milestone.tasks[0]},{...f.milestone.tasks[0]}]});await assert.rejects(f.app.call('catalog.summary',f.params),/索引重复/);
 await f.save(f.mp,{...f.milestone,tasks:[{id:'foreign',path:'项目/其他/任务.md'}]});await assert.rejects(f.app.call('catalog.summary',f.params),/超出当前项目/);
 await f.save(f.mp,f.milestone);await f.save(f.tp(1),{...f.task(1,'in_progress'),project:{id:'other',path:'项目/其他/project.md'}});await assert.rejects(f.app.call('catalog.summary',f.params),/归属不一致/);
 await f.save(f.tp(1),f.task(1,'unknown-state'));await assert.rejects(f.app.call('catalog.summary',f.params),/状态无效/);
 await f.save(f.tp(1),f.task(1,'in_progress'));await rm(join(f.root,f.tp(2)));await assert.rejects(f.app.call('catalog.summary',f.params),/ENOENT/);
});

test('统计读取保留符号链接、超大文档及损坏元数据保护',async t=>{
 const f=await fixture(t);await rm(join(f.root,f.tp(0)));await symlink(join(f.root,f.tp(1)),join(f.root,f.tp(0)));await assert.rejects(f.app.call('catalog.summary',f.params),/符号链接/);
 await rm(join(f.root,f.tp(0)));await writeFile(join(f.root,f.tp(0)),'---\nx: 1\nx: 2\n---\n正文');await assert.rejects(f.app.call('catalog.summary',f.params),/YAML/);
 await f.save(f.tp(0),f.task(0,'completed'),{body:'x'.repeat(2*1024*1024)});await assert.rejects(f.app.call('catalog.summary',f.params),/2 MB/);
});

test('读完后发现文件变更会重取一次；持续变化明确失败，不混合不同版本',async()=>{
 const project={path:'项目/P/project.md',directory:'项目/P',metadata:{id:'p'}},pp=project.path,mp='项目/P/M/milestone.md',tp='项目/P/M/T/task.md';
 let changed=false,checks=0;
 const records={
 [pp]:{governance_schema:2,kind:'project',id:'p',status:'active',milestones:[{id:'m',path:mp}]},
 [mp]:{governance_schema:2,kind:'milestone',id:'m',status:'active',project:{id:'p',path:pp},tasks:[{id:'t',path:tp}]},
 [tp]:{governance_schema:2,kind:'task',id:'t',status:'active',project:{id:'p',path:pp},milestone:{id:'m',path:mp}}
 };
 const readMetadata=async path=>({path,metadata:{...records[path],...(path===tp&&changed?{status:'completed'}:{})}});
 const summary=await readIndexedProjectSummary(project,{readMetadata,verify:async()=>{if(checks++===0){changed=true;return false;}return true;}});assert.equal(summary.completed,1);assert.equal(summary.inProgress,0);
 await assert.rejects(readIndexedProjectSummary(project,{readMetadata,verify:async()=>false}),/正在变化/);
});
