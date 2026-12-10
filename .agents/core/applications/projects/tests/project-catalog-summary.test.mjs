import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCatalogSummary,projectCoverTone} from '../project-catalog-summary.js';
import {createBackend} from '../backend.mjs';
const doc=(id,kind,status,project='p')=>({metadata:{id,kind,status,project:{id:project}}});
const record=()=>({format:'documents',valid:true,project:{metadata:{id:'p'}},documents:[doc('m1','milestone','active'),doc('m2','milestone','completed'),doc('t1','task','completed'),doc('t2','task','in_progress'),doc('t3','task','blocked'),doc('t4','task','review'),doc('t5','task','cancelled'),doc('foreign','task','completed','other'),doc('t1','task','completed')]});
test('统计全部本项目里程碑与任务，去除重复和关联项目，其他状态不混入进行中',()=>{
 assert.deepEqual(projectCatalogSummary(record(),'p'),{milestones:2,total:5,completed:1,inProgress:1,blocked:1,other:2});
 const empty=record();empty.documents=[];assert.equal(projectCatalogSummary(empty).total,0);
 assert.throws(()=>projectCatalogSummary({...record(),valid:false}),/需要核对/);
 assert.throws(()=>projectCatalogSummary(record(),'replaced'),/身份已变化/);
 assert.throws(()=>projectCatalogSummary({format:'legacy'}),/旧格式/);
});
test('封面按项目状态配色；兼容旧进行中值，归档覆盖业务状态而不更改原状态',()=>{
 assert.equal(projectCoverTone({name:'A',status:'active'}),'active');
 assert.equal(projectCoverTone({name:'B',status:'in_progress'}),'active');
 assert.equal(projectCoverTone({status:'blocked'}),'blocked');
 assert.equal(projectCoverTone({status:'completed',scope:'archived'}),'neutral');
 assert.equal(projectCoverTone({status:'planned'}),'neutral');
 assert.equal(projectCoverTone({status:'unrecognized'}),'neutral');
});
test('统计服务限制同时读取数量、合并同项目请求，异常后可重试',async()=>{
 let active=0,max=0,calls=0,fail=false;
 const app=createBackend({workspace:'/tmp',dataDirectory:'/tmp'},{cli:async args=>({data:{project:{name:args[2],scope:args[4],metadata:{},directory:'项目/summary-absent-'+args[2]}}}),management:async()=>{
  calls++;active++;max=Math.max(active,max);await new Promise(r=>setTimeout(r,4));active--;if(fail)throw Error('读取失败');return {data:{state:'present',plan:{stages:[],items:[{id:'t',state:'blocked'}]}}};
 }});
 try{
  const inputs=Array.from({length:8},(_,i)=>({name:'p'+i,scope:'current'}));
  const jobs=inputs.map(p=>app.call('catalog.summary',p));jobs.push(app.call('catalog.summary',inputs[0]));
  const all=await Promise.all(jobs);assert.equal(calls,8);assert.equal(max,3);assert.equal(all[0].total,1);
  fail=true;await assert.rejects(app.call('catalog.summary',inputs[0]),/读取失败/);
  fail=false;assert.equal((await app.call('catalog.summary',inputs[0])).blocked,1);
 }finally{app.dispose();}
});

test('旧清单的阶段、工作事项与检查点合并统计，导入检查点不重复，普通文件不计入',async()=>{
 const {legacyCatalogSummary}=await import('../project-catalog-summary.js');
 const old={state:'present',plan:{stages:[{id:'m'}],items:[{id:'imported',state:'completed',source:{path:'任务/a.md',taskId:'checkpoint-a'}},{id:'new',state:'blocked'}]}};
 const scan={warnings:[],tasks:[{schema:'checkpoint',path:'任务/a.md',taskId:'checkpoint-a',state:'completed'},{schema:'checkpoint',path:'任务/b.md',taskId:'checkpoint-b',state:'in_progress'},{schema:'document',path:'任务/说明.md',state:'unknown'}]};
 assert.deepEqual(legacyCatalogSummary(old,scan),{milestones:1,total:3,completed:1,inProgress:1,blocked:1,other:0,basis:'legacy'});
 assert.throws(()=>legacyCatalogSummary(old,{...scan,warnings:['读取失败']}),/未完整读取/);
});
