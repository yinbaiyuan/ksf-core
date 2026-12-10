import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSwitchGroups} from '../project-switcher-model.js';

test('卡片网格将当前与固定项目合并排布，不留独立半行且不重复或纳入归档',()=>{
 const projects=[{name:'a',scope:'current'},{name:'b',scope:'current'},{name:'c',scope:'current'},{name:'a',scope:'archived'}];
 const groups=projectSwitchGroups(projects,{selected:'current:a',pins:['current:a','current:b','archived:a'],combineCurrent:true});
 assert.deepEqual(groups.map(g=>[g.label,g.items.map(p=>p.name)]),[['当前与固定项目',['a','b']],['其他项目',['c']]]);
 assert.deepEqual(projectSwitchGroups(projects,{selected:'archived:a',combineCurrent:true}).map(g=>g.items.map(p=>p.name)),[['a','b','c']]);
 assert.equal(projectSwitchGroups(projects,{query:'a',combineCurrent:true})[0].id,'results');
});

test('当前项目仅出现一次，归档项目即使固定或同名也不进入切换列表',()=>{
 const projects=[{name:'alpha',title:'甲项目',scope:'current'},{name:'beta',title:'乙项目',scope:'current'},{name:'gamma',title:'丙项目',scope:'current'},{name:'alpha',title:'甲项目',scope:'archived'}];
 const before=structuredClone(projects),groups=projectSwitchGroups(projects,{selected:'current:alpha',pins:['current:alpha','current:beta','archived:alpha'],visits:{'current:gamma':'2026-12-09T00:00:00.000Z'}});
 assert.deepEqual(groups.map(g=>[g.id,g.items.map(p=>p.scope+':'+p.name)]),[['current',['current:alpha']],['pinned',['current:beta']],['others',['current:gamma']]]);
 assert.deepEqual(projects,before);
});

test('搜索收敛为单个结果列表，不保留无匹配当前项或空分组',()=>{
 const projects=[{name:'a',title:'销售产品',scope:'current'},{name:'b',title:'销售研究',scope:'archived'}];
 const groups=projectSwitchGroups(projects,{selected:'current:a',query:'  销售  '});assert.deepEqual(groups.map(g=>[g.id,g.items.map(p=>p.name)]),[['results',['a']]]);
 assert.deepEqual(projectSwitchGroups(projects,{query:'研究',pins:['archived:b']}),[]);
 assert.deepEqual(projectSwitchGroups(projects,{query:'不存在'}),[]);
 assert.deepEqual(projectSwitchGroups([]),[]);
});

test('已归档的当前项被排除，仍在项目目录的已完成项目保留',()=>{
 const projects=[{name:'a',scope:'archived'},{name:'b',scope:'current',status:'completed'}];
 const groups=projectSwitchGroups(projects,{selected:'archived:a'});
 assert.deepEqual(groups.map(g=>[g.id,g.items.map(p=>p.name)]),[['others',['b']]]);
});

test('快捷切换的子项目固定状态也跟随父项目，忽略旧子项目固定记录',()=>{
 const parent={id:'p',name:'父项',scope:'current',path:'项目/父项/project.md',childProjects:[{id:'c',path:'项目/子项/project.md'}]},child={id:'c',name:'子项',scope:'current',path:'项目/子项/project.md',parentProject:{id:'p',path:parent.path}};
 const all=[parent,child];
 assert.deepEqual(projectSwitchGroups(all,{pins:['current:子项']}).map(g=>g.id),['others']);
 assert.deepEqual(new Set(projectSwitchGroups(all,{pins:['current:父项']})[0].items.map(p=>p.name)),new Set(['父项','子项']));
 assert.equal(projectSwitchGroups(all,{pins:['current:父项'],query:'子项'})[0].items[0],child);
});
