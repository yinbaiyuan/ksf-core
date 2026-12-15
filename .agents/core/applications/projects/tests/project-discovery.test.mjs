import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createBackend} from '../backend.mjs';
import {observeProjectDiscovery,recordProjectOpened,mergeProjectDiscovery,isNewProject,validProjectDiscovery} from '../project-discovery.js';
import {catalogProjectGroups} from '../project-catalog-model.js';
import {catalogProjectHierarchy} from '../project-catalog-hierarchy.js';
const at=n=>new Date(1700000000000+n).toISOString();
const item=(name,id=name,scope='current')=>({name,id,title:name,scope});

test('首次全量基线不补标，新增置顶去重，打开确认可抵抗迟到快照并保留其他设置',()=>{
 const old=item('旧'),fresh=item('新'),archived=item('归档','归档','archived');
 const initial={schemaVersion:1,pinnedProjects:['current:新'],projectLayout:{filesWidth:380}},baseline=observeProjectDiscovery(initial,[old,archived],at(0));
 assert.equal(isNewProject(old,baseline.projectDiscovery),false);assert.equal(initial.projectDiscovery,undefined);
 const discovered=observeProjectDiscovery(baseline,[old,fresh,archived],at(1));assert.equal(isNewProject(fresh,discovered.projectDiscovery),true);
 const groups=catalogProjectGroups([old,fresh],['current:新'],{},discovered.projectDiscovery);assert.deepEqual(groups.fresh,[fresh]);assert.equal(groups.pinned.length,0);assert.deepEqual(groups.others,[old]);
 const opened=recordProjectOpened(discovered,'新',at(2));assert.equal(isNewProject(fresh,opened.projectDiscovery),false);
 assert.equal(isNewProject(fresh,mergeProjectDiscovery(opened.projectDiscovery,discovered.projectDiscovery)),false);
 assert.deepEqual(opened.projectLayout,initial.projectLayout);assert.deepEqual(opened.pinnedProjects,initial.pinnedProjects);
 assert.equal(catalogProjectGroups([fresh],['current:新'],{},opened.projectDiscovery).pinned.length,1);
});

test('稳定ID避免改名或归档恢复重置，初见即归档及无ID旧格式不标新',()=>{
 const baseline=observeProjectDiscovery({schemaVersion:1},[item('旧名','same')],at(0));
 let next=observeProjectDiscovery(baseline,[item('新名','same'),item('未见归档','z','archived'),{name:'旧格式',scope:'current'}],at(1));
 assert.equal(isNewProject(item('新名','same'),next.projectDiscovery),false);
 next=observeProjectDiscovery(next,[item('恢复','z'),item('新建','n')],at(2));assert.equal(isNewProject(item('恢复','z'),next.projectDiscovery),false);assert.equal(isNewProject(item('新建','n'),next.projectDiscovery),true);
 next=observeProjectDiscovery(next,[{...item('新建','n'),wasArchived:true}],at(3));assert.equal(isNewProject(item('新建','n'),next.projectDiscovery),false);
 assert.equal(isNewProject({name:'旧格式',scope:'current'},next.projectDiscovery),false);
});

test('基线之前打开只记录访问事实，不建立空基线；损坏记录不可当成首次启动',()=>{
 const opened=recordProjectOpened({schemaVersion:1},'new',at(0));assert.equal(opened.projectDiscovery.baselineAt,null);
 const baseline=observeProjectDiscovery(opened,[item('new')],at(1));assert.equal(baseline.projectDiscovery.projects.new.openedAt,at(0));assert.equal(isNewProject(item('new'),baseline.projectDiscovery),false);
 assert.equal(validProjectDiscovery(undefined),true);
 for(const value of [null,[],{schemaVersion:1,baselineAt:'bad',projects:{}},{schemaVersion:1,baselineAt:null,projects:{x:{firstSeenAt:at(0),openedAt:null}}},JSON.parse('{"schemaVersion":1,"baselineAt":null,"projects":{"__proto__":{"firstSeenAt":"2026-01-01T00:00:00.000Z","openedAt":null,"afterBaseline":true}}}')])assert.equal(validProjectDiscovery(value),false);
});

async function fixture(t,{storage,catalogTimeoutMs}={}){
 const root=await mkdtemp(join(tmpdir(),'ksf-catalog-discovery-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const records=[item('旧项目','old'),item('归档项目','archived','archived'),{name:'旧格式',scope:'current'}];
 const state={records,fail:null,hold:null,listError:false};
 const cli=async args=>{
  if(args[1]==='list')return {data:{projects:state.records.map(p=>({...p}))},errors:state.listError?[{message:'目录读取不完整'}]:[]};
  const p=state.records.find(p=>p.name===args[2]&&p.scope===args[4]);
  if(state.fail===args[2])throw Error('原件暂不可读');
  if(state.hold&&args[2]===state.hold.name)await state.hold.promise;
  if(!p)return {data:{project:null},errors:[{code:'PROJECT_NOT_FOUND',message:'项目不存在'}]};
  return {data:{project:{...p,metadata:{id:p.id,status:'active',archive_history:p.wasArchived?[{}]:[],...p.metadata},directory:'项目/'+p.name,path:'项目/'+p.name+'/project.md',body:'# 原件'}}};
 };
 const context={workspace:root,dataDirectory:join(root,'data'),...(storage?{storage}:{})};
 const app=createBackend(context,{cli,catalogTimeoutMs});t.after(()=>app.dispose());
 return {app,state,root,context,cli};
}

test('目录或任一根卡失败均不提交部分基线，重试与重开保持新项目提示',async t=>{
 const {app,state,root,context,cli}=await fixture(t);
 state.listError=true;await assert.rejects(app.call('catalog.discovery'),/完整读取/);assert.equal((await app.call('preferences.read')).projectDiscovery,undefined);
 state.listError=false;state.fail='旧项目';await assert.rejects(app.call('catalog.discovery'),/暂不可读/);assert.equal((await app.call('preferences.read')).projectDiscovery,undefined);
 state.fail=null;const baseline=await app.call('catalog.discovery');assert.equal(Object.keys(baseline.discovery.projects).length,2);
 state.records.push(item('新增','new'));const next=await app.call('catalog.discovery');assert.equal(isNewProject(item('新增','new'),next.discovery),true);
 const reopened=createBackend(context,{cli});t.after(()=>reopened.dispose());assert.equal(isNewProject(item('新增','new'),(await reopened.call('catalog.discovery')).discovery),true);
 state.fail='新增';await assert.rejects(reopened.call('preferences.visit',{name:'新增',scope:'current',visitedAt:new Date().toISOString()}),/暂不可读/);assert.equal(isNewProject(item('新增','new'),(await reopened.call('preferences.read')).projectDiscovery),true);
 state.fail=null;const opened=await reopened.call('preferences.visit',{name:'新增',scope:'current',expectedId:'new',recordRecent:false,visitedAt:new Date().toISOString()});assert.equal(isNewProject(item('新增','new'),opened.projectDiscovery),false);assert.equal(opened.recentProjects,undefined);
 await mkdir(join(root,'项目/原件'),{recursive:true});const file=join(root,'项目/原件/project.md');await writeFile(file,'# 业务原件');await reopened.call('catalog.discovery');assert.equal(await readFile(file,'utf8'),'# 业务原件');
});

test('复用身份扫描的根卡元数据提供正式父子关系，不把旧格式关系猜成正式层级',async t=>{
 const {app,state}=await fixture(t),parent={...item('总项目','parent'),path:'项目/总项目/project.md'},child={...item('子项目','child'),path:'项目/子项目/project.md'};
 parent.metadata={governance_schema:2,kind:'project',parent_project:null,child_projects:[{id:'child',path:child.path}]};
 child.metadata={governance_schema:2,kind:'project',parent_project:{id:'parent',path:parent.path},child_projects:[]};
 state.records=[parent,child,{...item('旧格式'),metadata:{parent_project:{id:'parent',path:parent.path}}}];
 const out=await app.call('catalog.discovery'),p=out.projects.find(p=>p.id==='parent'),c=out.projects.find(p=>p.id==='child');
 assert.deepEqual(p.childProjects,[{id:'child',path:child.path}]);assert.deepEqual(c.parentProject,{id:'parent',path:parent.path});assert.equal(out.projects.find(p=>p.name==='旧格式').parentProject,undefined);
 const view=catalogProjectHierarchy(out.projects);assert.equal(view.groups.others.find(n=>n.project.id==='parent').children.length,1);
});

test('迟到扫描与打开串行合并；超时后的下一次扫描可继续，不接受迟到结果',async t=>{
 const {app,state}=await fixture(t,{catalogTimeoutMs:15});await app.call('catalog.discovery');state.records.push(item('新增','new'));
 let release;state.hold={name:'新增',promise:new Promise(resolve=>release=resolve)};
 const timed=app.call('catalog.discovery');await assert.rejects(timed,/超时/);state.hold=null;const value=await app.call('catalog.discovery');assert.equal(isNewProject(item('新增','new'),value.discovery),true);release();
 const at=new Date().toISOString();await Promise.all([app.call('catalog.discovery'),app.call('preferences.visit',{name:'新增',scope:'current',expectedId:'new',visitedAt:at})]);
 assert.equal(isNewProject(item('新增','new'),(await app.call('preferences.read')).projectDiscovery),false);
});

test('存储冲突重读合并外部字段，未知回执先保留事实，重试不重复写入',async t=>{
 let text=JSON.stringify({schemaVersion:1}),revision=0,conflict=true,lost=false,writes=0;
 const storage={async read(){return {text,etag:String(revision)};},async write(_name,next,options){
  assert.ok(Object.hasOwn(options,'ifMatch'));writes++;
  if(conflict){conflict=false;text=JSON.stringify({...JSON.parse(text),external:'另一窗口'});revision++;throw Object.assign(Error('冲突'),{code:'APP_DATA_CONFLICT'});}
  if(options.ifMatch!==String(revision))throw Object.assign(Error('冲突'),{code:'APP_DATA_CONFLICT'});
  text=next;revision++;if(lost){lost=false;throw Object.assign(Error('回执未知'),{code:'APP_RECEIPT_UNKNOWN'});}return {etag:String(revision)};
 }};
 const {app,state}=await fixture(t,{storage});await app.call('catalog.discovery');assert.equal(JSON.parse(text).external,'另一窗口');state.records.push(item('新增','new'));await app.call('catalog.discovery');
 const input={name:'新增',scope:'current',expectedId:'new',visitedAt:new Date().toISOString()};lost=true;await assert.rejects(app.call('preferences.visit',input),/回执未知/);const before=writes;const reconciled=await app.call('preferences.visit',input);assert.equal(writes,before);assert.equal(isNewProject(item('新增','new'),reconciled.projectDiscovery),false);
});

test('同名位置被新ID替换后，旧详情的访问及重试不能消除未展示项目的标识',async t=>{
 const {app,state}=await fixture(t);await app.call('catalog.discovery');
 state.records.push(item('位置','A'));await app.call('catalog.discovery');
 const oldRequest={name:'位置',scope:'current',expectedId:'A',visitedAt:new Date().toISOString()};
 state.records[state.records.length-1]=item('位置','B');await app.call('catalog.discovery');
 await assert.rejects(app.call('preferences.visit',oldRequest),/身份已变化/);
 await assert.rejects(app.call('preferences.visit',oldRequest),/身份已变化/);
 assert.equal(isNewProject(item('位置','B'),(await app.call('preferences.read')).projectDiscovery),true);
 // Older callers without the displayed ID may record recency, but cannot acknowledge unread state.
 await app.call('preferences.visit',{name:'位置',scope:'current',visitedAt:oldRequest.visitedAt});
 assert.equal(isNewProject(item('位置','B'),(await app.call('preferences.read')).projectDiscovery),true);
 const opened=await app.call('preferences.visit',{...oldRequest,expectedId:'B',recordRecent:false});
 assert.equal(isNewProject(item('位置','B'),opened.projectDiscovery),false);
});

test('损坏的提示状态不覆盖；重复稳定ID不发布新的身份快照',async t=>{
 const {app,state,root}=await fixture(t);await mkdir(join(root,'data'));const file=join(root,'data/preferences.json'),original='{"schemaVersion":1,"projectDiscovery":null}';await writeFile(file,original);
 await assert.rejects(app.call('catalog.discovery'),/记录格式无效/);assert.equal(await readFile(file,'utf8'),original);
 await writeFile(file,'{"schemaVersion":1}');state.records.push(item('重复','old'));await assert.rejects(app.call('catalog.discovery'),/身份重复/);assert.equal((await app.call('preferences.read')).projectDiscovery,undefined);
});

test('项目卡片与切换器取根卡简称，变更和清空后搜索同步更新',async t=>{
 const {app,state}=await fixture(t);
 const {workspaceProjects}=await import('../workspace-model.js');
 const {projectSwitchGroups}=await import('../project-switcher-model.js');
 const root=state.records[0],legacy=state.records[2];
 root.metadata={short_name:'  KSF开发  '};legacy.metadata={short_name:'大航海'};
 const scan=async()=> (await app.call('catalog.discovery')).projects;
 const projects=await scan();
 assert.equal(projects[0].shortName,'KSF开发');
 assert.equal(workspaceProjects(projects,{query:'ksf开'}).entries[0].name,root.name);
 assert.equal(projectSwitchGroups(projects,{query:'大航海'})[0].items[0].name,legacy.name);
 root.metadata.short_name='系统开发';
 assert.equal((await scan())[0].shortName,'系统开发');
 root.metadata.short_name=null;
 assert.equal((await scan())[0].shortName,undefined);
});
