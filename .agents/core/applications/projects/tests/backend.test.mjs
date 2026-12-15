import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,symlink,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createBackend,parseDocument,sections} from '../backend.mjs';

async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'ksf-projects-'));t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'项目/示例/任务'),{recursive:true});
  await mkdir(join(root,'项目/其他'),{recursive:true});
  const calls=[];const p={name:'示例',scope:'current',directory:'项目/示例',path:'项目/示例/project.md',metadata:{name:'示例项目',status:'active',updated:'2026-10-26',topics:['设计'],repositories:[]},body:'# 示例\n\n## 项目目标\n完成真实工作。\n\n[计划](任务/推进.md)\n[资料](资料/原件.md)\n[外部](https://example.com)'};
  const cli=async args=>{calls.push(args);if(args[0]==='project'&&args[1]==='read')return {data:{project:p},errors:[]};if(args[0]==='project')return {data:{projects:[{name:'示例',title:'示例项目',scope:'current'}]},errors:[]};return {data:{total:23,nextOffset:20,records:[{taskId:'a'.repeat(64),title:'已有聊天',updatedAt:'2026-10-26',targetContext:{turnCount:2,latestTurnId:'native-1',latestReported:{route:{summary:'明确记录的进展'},reportedAt:'2026-10-25'}}}]},errors:[]};};
  const app=createBackend({workspace:root,dataDirectory:join(root,'.app-data')},{cli});t.after(()=>app.dispose());
  return {root,app,calls,p,params:{name:'示例',scope:'current'}};
}

test('检查点按明示状态读取，普通任务文档和未来格式不猜测状态',async t=>{
  const {root,app,params}=await fixture(t);
  await writeFile(join(root,'项目/示例/任务/推进.md'),'---\ncheckpoint_schema: 1\ntask_id: a\nname: 推进\nstate: in_progress\nupdated: "2026-10-26"\n---\n# 推进\n## 待决项与下一步\n等待原件。');
  await writeFile(join(root,'项目/示例/任务/历史.md'),'---\ncheckpoint_schema: 1\nstate: completed\n---\n# 已完成');
  await writeFile(join(root,'项目/示例/任务/旧记录.md'),'# 旧记录\n已完成全部任务。');
  await writeFile(join(root,'项目/示例/任务/未来.md'),'---\ncheckpoint_schema: 2\nstate: completed\n---\n# 未来');
  const result=await app.call('detail',params);
  assert.equal(result.tasks.length,4);assert.equal(result.tasks[0].state,'in_progress');assert.equal(result.tasks[0].next[0].body,'等待原件。');
  assert.equal(result.tasks.find(x=>x.name==='旧记录').state,'unknown');assert.equal(result.tasks.find(x=>x.name==='未来').schema,'unsupported');
  assert.equal(result.resources.find(r=>r.title==='资料').path,'项目/示例/资料/原件.md');assert.equal(result.resources.find(r=>r.title==='外部').url,'https://example.com');
  assert.equal((await readFile(join(root,'项目/示例/任务/旧记录.md'),'utf8')),'# 旧记录\n已完成全部任务。');
});

test('部分损坏不使正常任务消失；缺少任务目录为正常空态',async t=>{
  const {root,app,params}=await fixture(t);await writeFile(join(root,'项目/示例/任务/损坏.md'),'---\nx: 1\nx: 2\n---\n正文');
  await writeFile(join(root,'项目/示例/任务/正常.md'),'# 正常');const result=await app.call('detail',params);assert.equal(result.tasks.length,1);assert.equal(result.warnings.length,1);
  await rm(join(root,'项目/示例/任务'),{recursive:true});const empty=await app.call('detail',params);assert.deepEqual(empty.tasks,[]);assert.deepEqual(empty.warnings,[]);
});

test('文件预览限制在所选项目且拒绝路径越界、符号链接和大文件',async t=>{
  const {root,app,params}=await fixture(t);await writeFile(join(root,'项目/示例/原文.md'),'# 原文');
  assert.equal((await app.call('file',{...params,path:'项目/示例/原文.md'})).body,'# 原文');
  await assert.rejects(app.call('file',{...params,path:'项目/其他/a.md'}));await assert.rejects(app.call('file',{...params,path:'../../secret'}));
  await symlink(join(root,'项目/示例/原文.md'),join(root,'项目/示例/链接.md'));await assert.rejects(app.call('file',{...params,path:'项目/示例/链接.md'}),/符号链接/);
  await writeFile(join(root,'项目/示例/大.md'),'x'.repeat(2*1024*1024+1));await assert.rejects(app.call('file',{...params,path:'项目/示例/大.md'}),/2 MB/);
});

test('项目上下文列出项目根目录的原件，排除里程碑分支并按需展开普通目录',async t=>{
  const {root,app,params,p}=await fixture(t);
  const base=p.directory;
  p.metadata.milestones=[{path:base+'/M1-已登记/milestone.md'}];
  for(const dir of ['M1-已登记/任务','M2-未登记','M3-普通资料','里程碑','资料/里程碑','node_modules']){
    await mkdir(join(root,base,dir),{recursive:true});
  }
  for(const file of ['project.md','灵感闪现.md','.DS_Store','.env','M2-未登记/milestone.md','资料/里程碑/记录.txt']){
    await writeFile(join(root,base,file),'原件');
  }
  await symlink(join(root,'项目/其他'),join(root,base,'链接'));
  const list=path=>app.call('project-context-list',{...params,path});
  const {entries}=await list();
  assert.deepEqual(new Set(entries.map(entry=>entry.name)),new Set(['M3-普通资料','资料','任务','project.md','灵感闪现.md']));
  assert.deepEqual((await list(base+'/资料')).entries,[{name:'里程碑',path:base+'/资料/里程碑',kind:'directory'}]);
  const [entry]=(await list(base+'/资料/里程碑')).entries;
  assert.deepEqual(entry,{name:'记录.txt',path:base+'/资料/里程碑/记录.txt',kind:'file'});
  assert.equal((await app.call('file',{...params,path:entry.path,raw:true})).body,'原件');
  await assert.rejects(list(base+'/M1-已登记/任务'),/从里程碑入口查看/);
  await assert.rejects(list(base+'/里程碑'),/从里程碑入口查看/);
  await assert.rejects(list(base+'/../其他'),/该项目/);
  await assert.rejects(list(base+'/链接'),/符号链接/);
});

test('聊天查询使用明确项目归属与分页参数，返回项目内的默认轮次',async t=>{
  const {app,calls,params}=await fixture(t);const result=await app.call('chats',{...params,offset:20});
  assert.deepEqual(calls.at(-1),['task','list','--target','current:示例','--limit','20','--offset','20']);assert.equal(result.records[0].turnId,'native-1');assert.equal(result.records[0].summary,'明确记录的进展');assert.equal(result.total,23);
  await assert.rejects(app.call('chats',{...params,offset:-1}));await assert.rejects(app.call('detail',{name:'../其他',scope:'current'}));
});

test('显示设置重开保留，串行保存不会留下半文件，关闭后拒绝调用',async t=>{
  const {app,root}=await fixture(t);assert.equal((await app.call('preferences.read')).schemaVersion,1);
  await Promise.all([app.call('preferences.save',{selected:'current:示例',tab:'overview'}),app.call('preferences.save',{selected:'current:示例',tab:'tasks'})]);
  const reopened=createBackend({workspace:root,dataDirectory:join(root,'.app-data')});assert.equal((await reopened.call('preferences.read')).tab,'tasks');await reopened.dispose();
  await app.dispose();await assert.rejects(app.call('list'),/已关闭/);
});

test('固定项目是按范围区分的持久设置，独立更新不会覆盖其他窗口的固定项',async t=>{
  const {app,root,params}=await fixture(t);
  await app.call('preferences.save',{selected:'current:示例',tab:'tasks'});
  await Promise.all([
    app.call('preferences.pin',{...params,pinned:true}),
    app.call('preferences.pin',{...params,scope:'archived',pinned:true})
  ]);
  await app.call('preferences.pin',{...params,pinned:true});
  await app.call('preferences.save',{selected:'current:示例',tab:'plan'});
  const reopened=createBackend({workspace:root,dataDirectory:join(root,'.app-data')});
  t.after(()=>reopened.dispose());
  assert.deepEqual(await reopened.call('preferences.read'),{
    schemaVersion:1,selected:'current:示例',tab:'plan',pinnedProjects:['current:示例','archived:示例']
  });
  await reopened.call('preferences.pin',{...params,pinned:false});
  assert.deepEqual((await reopened.call('preferences.read')).pinnedProjects,['archived:示例']);
});

test('子项目不能通过后端独立固定，拒绝时保留原有设置字节',async t=>{
 const {app,root,params,p}=await fixture(t);
 await app.call('preferences.save',{selected:'current:示例',tab:'plan'});
 const path=join(root,'.app-data/preferences.json'),before=await readFile(path,'utf8');
 p.metadata.governance_schema=2;p.metadata.parent_project={id:'parent',path:'项目/父项目/project.md'};
 await assert.rejects(app.call('preferences.pin',{...params,pinned:true}),/子项目不能独立固定/);
 assert.equal(await readFile(path,'utf8'),before);
});

test('标旗与固定独立，子项目可标旗，旧设置兼容且重开和稳定ID归档保留',async t=>{
 const {app,root,params,p}=await fixture(t);
 await app.call('preferences.pin',{...params,pinned:true});
 p.metadata.id='child';p.metadata.parent_project={id:'parent',path:'项目/父/project.md'};
 const flag={...params,expectedKey:'id:child',flagged:true};
 await app.call('preferences.flag',flag);await app.call('preferences.flag',flag);
 const reopened=createBackend({workspace:root,dataDirectory:join(root,'.app-data')});t.after(()=>reopened.dispose());
 assert.deepEqual((await reopened.call('preferences.read')).flaggedProjects,['id:child']);
 assert.deepEqual((await reopened.call('preferences.read')).pinnedProjects,['current:示例']);
 await app.call('preferences.flag',{...flag,scope:'archived',flagged:false});
 assert.deepEqual((await app.call('preferences.read')).flaggedProjects,[]);
 const before=await readFile(join(root,'.app-data/preferences.json'),'utf8');
 await assert.rejects(app.call('preferences.flag',{...flag,expectedKey:'id:stale'}),/身份已变化/);
 assert.equal(await readFile(join(root,'.app-data/preferences.json'),'utf8'),before);
 p.metadata.id=undefined;
 await app.call('preferences.flag',{...params,expectedKey:'current:示例',flagged:true});
 assert.deepEqual((await app.call('preferences.read')).flaggedProjects,['current:示例']);
});

test('标旗存储冲突重读合并其他窗口设置，失败及损坏不覆盖原记录',async t=>{
 const {root,p,params}=await fixture(t);p.metadata.id='one';let saved={schemaVersion:1,pinnedProjects:['current:常用']},revision=0,conflict=true,fail=false;
 const storage={read:async()=>({text:JSON.stringify(saved),etag:String(revision)}),write:async(_name,text,{ifMatch})=>{
  if(fail)throw Error('disk unavailable');
  if(conflict){conflict=false;saved={...saved,flaggedProjects:['id:other'],projectLayout:{filesWidth:350}};revision++;throw Object.assign(Error('changed'),{code:'APP_DATA_CONFLICT'});}
  assert.equal(ifMatch,String(revision));saved=JSON.parse(text);revision++;
 }};
 const app=createBackend({workspace:root,dataDirectory:join(root,'store'),storage},{cli:async()=>({data:{project:p}})});t.after(()=>app.dispose());
 await app.call('preferences.flag',{...params,expectedKey:'id:one',flagged:true});
 assert.deepEqual(saved.flaggedProjects,['id:other','id:one']);assert.deepEqual(saved.pinnedProjects,['current:常用']);assert.equal(saved.projectLayout.filesWidth,350);
 const before=JSON.stringify(saved);fail=true;await assert.rejects(app.call('preferences.flag',{...params,expectedKey:'id:one',flagged:false}),/disk unavailable/);assert.equal(JSON.stringify(saved),before);
 fail=false;saved.flaggedProjects={bad:true};const corrupt=JSON.stringify(saved);await assert.rejects(app.call('preferences.flag',{...params,expectedKey:'id:one',flagged:false}),/项目标旗设置格式无效/);assert.equal(JSON.stringify(saved),corrupt);
});

test('Markdown 元数据和章节解析不把代码块标题当作真实章节',()=>{
  assert.equal(parseDocument('\uFEFF---\r\nname: 示例\r\n---\r\n# 正文').body,'# 正文');
  assert.throws(()=>parseDocument('---\nx: &a [1]\ny: *a\n---\n正文'),/锚点/);
  assert.deepEqual(sections('# 项目\n```md\n## 假标题\n```\n## 下一步\n读取原文。').map(x=>x.title),['项目','下一步']);
});
test('SDK v1 对话代理保留原文和操作号，多窗口恢复各自的原生线程',async t=>{
  const root=await mkdtemp(join(tmpdir(),'ksf-project-conversation-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const calls=[],params={name:'虚构项目',scope:'current'};
  const context={workspace:root,dataDirectory:join(root,'data'),services:{async call(service,method,[input]){calls.push({service,method,input});if(method==='create')return{operationId:input.operationId,status:'queued',threadId:'thread-'+input.operationId};if(method==='attach')return{attached:false,reason:'无法核验'};return{available:true};}}};
  const app=createBackend(context,{cli:async()=>({data:{project:{name:params.name,scope:'current'}}})});t.after(()=>app.dispose());
  const one={surfaceId:'window-one'},two={surfaceId:'window-two'};
  await app.call('conversation.create',{...params,operationId:'operation-one',text:'原文\r\n  空格'},one);
  await app.call('conversation.create',{...params,operationId:'operation-two',text:'第二条'},two);
  assert.equal((await app.call('conversation.resume',params,one)).threadId,'thread-operation-one');
  assert.equal((await app.call('conversation.resume',params,two)).threadId,'thread-operation-two');
  assert.equal(calls[0].service,'codex-conversations');assert.equal(calls[0].input.text,'原文\r\n  空格');assert.deepEqual(calls[0].input.project,params);
  const rejected=await app.call('conversation.attach',{...params,taskId:'unmatched'},one);assert.equal(rejected.attached,false);assert.equal((await app.call('conversation.resume',params,one)).threadId,'thread-operation-one');
  const text=await readFile(join(root,'data/conversations.json'),'utf8');assert.ok(!text.includes('空格'));
});

test('最近访问串行合并到原显示设置，重复及迟到请求不倒退，不改业务原件',async t=>{
 const {app,root,params,p}=await fixture(t),now=Date.now(),first=new Date(now-2000).toISOString(),last=new Date(now-1000).toISOString();
 const path=join(root,'项目/示例/project.md');await writeFile(path,p.body);const original=await readFile(path,'utf8');
 await app.call('preferences.visit',{...params,visitedAt:first});
 await Promise.all([app.call('preferences.visit',{...params,visitedAt:last}),app.call('preferences.pin',{...params,pinned:true}),app.call('preferences.save',{selected:'current:示例',tab:'plan'})]);
 await app.call('preferences.visit',{...params,visitedAt:first});
 const reopened=createBackend({workspace:root,dataDirectory:join(root,'.app-data')});t.after(()=>reopened.dispose());const preferences=await reopened.call('preferences.read');
 assert.equal(preferences.recentProjects['current:示例'],last);assert.deepEqual(preferences.pinnedProjects,['current:示例']);assert.equal(preferences.tab,'plan');assert.equal(preferences.schemaVersion,1);assert.equal(await readFile(path,'utf8'),original);
 await assert.rejects(app.call('preferences.visit',{...params,visitedAt:'bad'}),/访问时间无效/);await assert.rejects(app.call('preferences.visit',{...params,visitedAt:new Date(now+3600000).toISOString()}),/访问时间无效/);
});

test('准备上班从最新原件定位项目、里程碑与任务，只准备提示而不创建会话或修改业务',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ksf-task-ready-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const pp='项目/示例/project.md',mp='项目/示例/M01-阶段/milestone.md',tp='项目/示例/M01-阶段/T00-工作/00task.md';
 const project={path:pp,metadata:{id:'p',kind:'project',name:'项目最新名称',milestones:[{id:'m',path:mp}]}},milestone={path:mp,metadata:{id:'m',kind:'milestone',name:'阶段最新名称',project:{id:'p',path:pp},tasks:[{id:'t',path:tp}]}},task={path:tp,metadata:{id:'t',kind:'task',task_code:'T00',name:'任务最新名称',project:{id:'p',path:pp},milestone:{id:'m',path:mp},status:'completed'}};
 const requests=[],calls=[],app=createBackend({workspace:root,dataDirectory:join(root,'data'),services:{call(...args){calls.push(args);throw Error('不得创建会话');}}},{cli:async()=>({data:{project:{name:'示例',scope:'current'}}}),governance:async(operation,params)=>{requests.push({operation,params});return{data:{valid:true,project,documents:[project,milestone,task]}};}});t.after(()=>app.dispose());
 const result=await app.call('conversation.prepareTask',{name:'示例',scope:'current',task:{id:'t',path:tp}});
 assert.equal(result.title,'项目最新名称·M01·T00 任务最新名称');for(const path of [pp,mp,tp])assert(result.text.includes(path));assert.equal(result.text,'我要继续推进「项目最新名称」中的「任务最新名称」。请按 KSF 规则关联当前项目和任务，先阅读以下核心文件，了解背景和当前进展：\n\n项目：'+pp+'\n里程碑：'+mp+'\n任务：'+tp+'\n\n本轮只读这三份业务主文，不扩展读取，暂不推进任务或修改业务文件。读完回复“已就绪”，等待我安排下一步。');assert.equal(task.metadata.status,'completed');assert.deepEqual(calls,[]);assert.deepEqual(requests.map(r=>r.operation),['read']);
 await assert.rejects(app.call('conversation.prepareTask',{name:'示例',scope:'current',task:{id:'wrong',path:tp}}),/任务身份/);
 const prepare=object=>app.call('conversation.prepareObject',{name:'示例',scope:'current',object});
 const projectReady=await prepare({id:'p',path:pp});
 assert.equal(projectReady.title,'项目最新名称');assert(projectReady.text.includes(pp));assert(!projectReady.text.includes(mp));assert(!projectReady.text.includes(tp));assert.match(projectReady.text,/只读这一份业务主文/);assert.match(projectReady.text,/暂不推进项目、里程碑或任务/);
 const milestoneReady=await prepare({id:'m',path:mp});
 assert.equal(milestoneReady.title,'项目最新名称·M01·阶段最新名称');assert(milestoneReady.text.includes(pp));assert(milestoneReady.text.includes(mp));assert(!milestoneReady.text.includes(tp));assert.match(milestoneReady.text,/只读这两份业务主文/);
 assert.deepEqual(await prepare({id:'t',path:tp}),result);
 project.metadata.short_name='  简称  ';
 assert.deepEqual(await prepare({id:'p',path:pp}),{...projectReady,title:'简称'});
 assert.deepEqual(await prepare({id:'m',path:mp}),{...milestoneReady,title:'简称·M01·阶段最新名称'});
 assert.deepEqual(await prepare({id:'t',path:tp}),{...result,title:'简称·M01·T00 任务最新名称'});
 project.metadata.short_name='   ';
 assert.deepEqual(await prepare({id:'p',path:pp}),projectReady);
 await assert.rejects(prepare({id:'p',path:mp}),/对象身份/);
 project.metadata.milestones=[];await assert.rejects(prepare({id:'m',path:mp}),/对象身份/);project.metadata.milestones=[{id:'m',path:mp}];
 assert.deepEqual(calls,[]);
 milestone.metadata.tasks=[];await assert.rejects(app.call('conversation.prepareTask',{name:'示例',scope:'current',task:{id:'t',path:tp}}),/任务身份/);
});
