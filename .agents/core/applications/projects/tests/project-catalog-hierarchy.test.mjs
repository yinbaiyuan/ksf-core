import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogProjectHierarchy,flattenCatalogHierarchy,inheritedProjectPins} from '../project-catalog-hierarchy.js';
import {observeProjectDiscovery} from '../project-discovery.js';
import {projectFlagKey,isProjectFlagged} from '../project-flags.js';
import {workspaceContext} from '../workspace-model.js';

const p=(name,scope='current')=>({name,id:name,title:name,scope,path:(scope==='archived'?'档案/项目/':'项目/')+name+'/project.md'});
function connect(parent,child){child.parentProject={id:parent.id,path:parent.path};parent.childProjects=[...parent.childProjects??[],{id:child.id,path:child.path}];return child;}
const roots=view=>Object.values(view.groups).flat(),flat=nodes=>nodes.flatMap(n=>[n.project,...flat(n.children)]);

test('独立标旗不继承，重点筛选仅保留标旗项和必要祖先，固定与范围仍独立',()=>{
 const parent=p('总项目'),a=connect(parent,p('销售')),b=connect(parent,p('场景')),grand=connect(b,p('设备')),arch=p('旧项目','archived'),all=[parent,a,b,grand,arch];
 const flags=[projectFlagKey(grand),projectFlagKey(arch)];
 const view=catalogProjectHierarchy(all,{scope:'current',flagOnly:true,flags,pins:['current:总项目']});
 assert.equal(view.count,1);assert.equal(view.matchedCount,1);assert.deepEqual(flat(roots(view)).map(p=>p.name),['总项目','场景','设备']);
 assert.equal(isProjectFlagged(parent,flags),false);assert.equal(view.groups.pinned.length,1);
 assert.deepEqual(flat(roots(catalogProjectHierarchy(all,{scope:'archived',flagOnly:true,flags}))),[arch]);
 assert.deepEqual(flat(roots(catalogProjectHierarchy(all,{flagOnly:true,flags:[projectFlagKey(parent)]}))),[parent]);
 assert.equal(roots(catalogProjectHierarchy(all,{flagOnly:true,flags:[]})).length,0);
 assert.equal(workspaceContext({flagOnly:true}).flagOnly,true);assert.equal(workspaceContext({flagOnly:'true'}).flagOnly,undefined);
});

test('重点筛选与查询相交，搜索父项目仍能找到其重点后代，身份随新格式归档和改名保留',()=>{
 const parent=p('总项目'),child=connect(parent,p('销售')),all=[parent,child],flags=[projectFlagKey(child)];
 for(const query of ['总项目','销售'])assert.deepEqual(flat(roots(catalogProjectHierarchy(all,{flagOnly:true,flags,query}))),all);
 assert.equal(roots(catalogProjectHierarchy(all,{flagOnly:true,flags,query:'其他'})).length,0);
 assert.equal(isProjectFlagged({...child,name:'新名称',scope:'archived'},flags),true);
 assert.equal(isProjectFlagged({...child,id:'different'},flags),false);
});

test('正式双向引用按多层父子呈现；固定父项目带上整组，项目仅出现一次',()=>{
 const parent=p('总项目'),a=connect(parent,p('销售')),b=connect(parent,p('场景')),grand=connect(b,p('设备')),other=p('独立');
 const view=catalogProjectHierarchy([a,other,grand,parent,b],{pins:['current:总项目']});
 assert.equal(view.groups.pinned[0].project,parent);assert.equal(view.groups.pinned[0].count,4);assert.equal(view.count,5);
 assert.deepEqual(new Set(flat(roots(view)).map(p=>p.name)),new Set(['总项目','销售','场景','设备','独立']));assert.equal(flat(roots(view)).length,5);
 assert.equal(view.groups.pinned[0].children.find(n=>n.project===b).children[0].project,grand);
});

test('子项目与孙项目的历史固定记录不再生效，整组只跟随最上层父项目',()=>{
 const parent=p('总项目'),child=connect(parent,p('子项')),grand=connect(child,p('孙项')),other=p('独立'),all=[parent,child,grand,other];
 const stale=['current:子项','current:孙项'];
 assert.equal(catalogProjectHierarchy(all,{pins:stale}).groups.pinned.length,0);
 assert.deepEqual(inheritedProjectPins(all,stale),[]);
 const pins=[...stale,'current:总项目'];
 assert.deepEqual(new Set(inheritedProjectPins(all,pins)),new Set(['current:总项目','current:子项','current:孙项']));
 const filtered=catalogProjectHierarchy(all,{pins,query:'孙项'});
 assert.deepEqual(flat(filtered.groups.pinned).map(p=>p.name),['总项目','子项','孙项']);
 assert.equal(catalogProjectHierarchy(all,{pins:stale}).groups.others[0].pinned,false);
 assert.deepEqual(stale,['current:子项','current:孙项']);
});

test('父项目在筛选范围外时，子项目仍跟随父项目固定而非自身旧记录',()=>{
 const parent=p('总项目'),child=connect(parent,p('归档子项','archived')),all=[parent,child];
 assert.equal(catalogProjectHierarchy(all,{scope:'archived',pins:['current:总项目']}).groups.pinned[0].project,child);
 assert.equal(catalogProjectHierarchy(all,{scope:'archived',pins:['archived:归档子项']}).groups.pinned.length,0);
});

test('搜索子项目保留祖先上下文且排除无关兄弟，搜索总项目显示其子树',()=>{
 const parent=p('总项目'),a=connect(parent,p('销售')),b=connect(parent,p('场景')),grand=connect(b,p('设备'));
 const view=catalogProjectHierarchy([parent,a,b,grand],{query:'设备'});assert.equal(view.matchedCount,1);assert.equal(view.searching,true);
 assert.deepEqual(flat(roots(view)).map(p=>p.name),['总项目','场景','设备']);
 assert.equal(flat(roots(catalogProjectHierarchy([parent,a,b,grand],{query:'总项目'}))).length,4);
 assert.equal(roots(catalogProjectHierarchy([parent,a,b,grand],{query:'不存在'})).length,0);
});

test('范围筛选不隐藏父项目不在当前范围内的子项目',()=>{
 const parent=p('总项目'),a=connect(parent,p('归档子项','archived'));
 assert.deepEqual(flat(roots(catalogProjectHierarchy([parent,a],{scope:'archived'}))),[a]);
 assert.equal(roots(catalogProjectHierarchy([parent,a]))[0].children[0].project,a);
});

test('缺失、单向、ID错配、重复身份和循环关系保守平铺，不丢失项目',()=>{
 const a=p('A'),b=connect(a,p('B'));connect(b,a);
 const c=p('C'),d=p('D');d.parentProject={id:c.id,path:c.path};
 const e=p('E'),f=connect(e,p('F'));f.parentProject.id='错误ID';
 const dup=p('重复'),dup2={...p('重复2'),id:dup.id},g=connect(dup,p('G'));
 const missing=p('缺父项');missing.parentProject={id:'absent',path:'项目/absent/project.md'};
 const all=[a,b,c,d,e,f,dup,dup2,g,missing],view=catalogProjectHierarchy(all);
 assert.equal(roots(view).length,all.length);assert.equal(new Set(flat(roots(view)).map(p=>p.name)).size,all.length);
});

test('新子项目将整组置顶但不伪造总项目的新标识；打开后回原分组',()=>{
 const parent=p('总项目'),other=p('独立'),fresh=connect(parent,p('新增'));
 const baseline=observeProjectDiscovery({schemaVersion:1},[parent,other],'2026-12-09T10:00:00.000Z');
 const current=observeProjectDiscovery(baseline,[parent,other,fresh],'2026-12-09T10:01:00.000Z');
 const view=catalogProjectHierarchy([parent,other,fresh],{pins:['current:新增'],discovery:current.projectDiscovery});
 assert.equal(view.groups.fresh[0].project,parent);assert.equal(view.groups.fresh[0].freshCount,1);assert.equal(view.groups.pinned.length,0);assert.equal(flat(roots(view)).length,3);
});

test('访问子项目会影响所属整组的最近访问顺序',()=>{
 const parent=p('总项目'),child=connect(parent,p('子项')),other=p('独立');
 const view=catalogProjectHierarchy([other,parent,child],{recent:{'current:独立':'2026-12-09T10:00:00Z','current:子项':'2026-12-09T11:00:00Z'}});
 assert.equal(view.groups.others[0].project,parent);
});

test('平铺顺序为总项目紧接其全部子项目再到下一项目，保留直属父级和总项目标识',()=>{
 const parent=p('A总项目'),a=connect(parent,p('A子项')),b=connect(parent,p('B子项')),grand=connect(b,p('孙项目')),other=p('Z独立');
 const rows=flattenCatalogHierarchy(catalogProjectHierarchy([other,b,a,grand,parent]).groups.others);
 assert.deepEqual(rows.map(r=>r.project.name),['A总项目','A子项','B子项','孙项目','Z独立']);
 assert.equal(rows[0].family.parent,null);assert.equal(rows[0].family.childCount,2);assert.equal(rows[1].family.parent,parent);assert.equal(rows[3].family.parent,b);assert.equal(rows[3].family.root,parent);assert.equal(rows[4].family,undefined);
});

test('搜索命中子项目时保持连续祖先，直属子项目总数不因搜索过滤而改写',()=>{
 const parent=p('总项目'),a=connect(parent,p('销售')),b=connect(parent,p('场景'));
 const rows=flattenCatalogHierarchy(catalogProjectHierarchy([parent,a,b],{query:'销售'}).groups.others);
 assert.deepEqual(rows.map(r=>r.project.name),['总项目','销售']);assert.equal(rows[0].family.childCount,2);assert.equal(rows[1].family.parent,parent);
});
