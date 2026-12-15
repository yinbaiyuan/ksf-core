import {catalogProjects} from './project-catalog-model.js';
import {workspaceProjects,workspaceProjectKey} from './workspace-model.js';
import {inheritedProjectPins} from './project-catalog-hierarchy.js';

/**
 * @typedef {{name:string,scope:string,title?:string,shortName?:string,description?:string}} SwitchProject
 * @param {SwitchProject[]} projects
 * @param {{pins?:string[],visits?:Record<string,string>,selected?:string,query?:string,combineCurrent?:boolean}} [options]
 * @returns {{id:string,label:string,items:SwitchProject[]}[]}
 */
export function projectSwitchGroups(projects,{pins=[],visits={},selected='',query='',combineCurrent=false}={}){
 const visible=workspaceProjects(projects,{query,scope:'current'}).entries;
 const groups=catalogProjects(visible,inheritedProjectPins(projects,pins),visits),ordered=[...groups.pinned,...groups.others];
 if(query.trim())return ordered.length?[{id:'results',label:'搜索结果',items:ordered}]:[];
 const current=ordered.filter(project=>workspaceProjectKey(project)===selected);
 const other=project=>workspaceProjectKey(project)!==selected;
 if(combineCurrent)return [{id:'pinned',label:current.length?'当前与固定项目':'固定项目',items:[...current,...groups.pinned.filter(other)]},{id:'others',label:'其他项目',items:groups.others.filter(other)}].filter(group=>group.items.length);
 return [
  {id:'current',label:'当前项目',items:current},
  {id:'pinned',label:'固定项目',items:groups.pinned.filter(other)},
  {id:'others',label:'其他项目',items:groups.others.filter(other)},
 ].filter(group=>group.items.length);
}
