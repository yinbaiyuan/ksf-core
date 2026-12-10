import {workspaceProjectKey,workspaceProjects} from './workspace-model.js';
import {isNewProject} from './project-discovery.js';
import {isProjectFlagged} from './project-flags.js';

/** Display projection of reciprocal references. Broken references never hide a project. */
/** @param {any[]} entries */
function hierarchyNodes(entries){
 const nodes=new Map(entries.map(project=>[workspaceProjectKey(project),{project,children:[],parent:null}]));
 const paths=new Map(),ids=new Map();
 for(const node of nodes.values()){
  const p=node.project;
  if(p.path)paths.set(p.path,paths.has(p.path)?null:node);
  if(p.id)ids.set(p.id,ids.has(p.id)?null:node);
 }
 for(const node of nodes.values()){
  const p=node.project,r=p.parentProject,parent=r&&paths.get(r.path);
  if(parent&&parent!==node&&ids.get(p.id)===node&&ids.get(r.id)===parent&&parent.project.id===r.id&&Array.isArray(parent.project.childProjects)&&parent.project.childProjects.some(c=>c?.id===p.id&&c.path===p.path))node.parent=parent;
 }
 // Break every cycle edge, preserving its projects as visible roots.
 const done=new Set();
 for(const start of nodes.values()){
  const chain=[],positions=new Map();let node=start;
  while(node&&!done.has(node)&&!positions.has(node)){positions.set(node,chain.length);chain.push(node);node=node.parent;}
  if(node&&positions.has(node))for(const member of chain.slice(positions.get(node)))member.parent=null;
  for(const member of chain)done.add(member);
 }
 return nodes;
}

/** Only the highest parent owns pinning. Old child pin records stay inert. */
export function inheritedProjectPins(projects,pins=[]){
 const nodes=hierarchyNodes(workspaceProjects(projects,{scope:'all'}).entries),selected=new Set(pins),inherited=[];
 for(const node of nodes.values()){
  let root=node;while(root.parent)root=root.parent;
  if(!root.project.parentProject&&selected.has(workspaceProjectKey(root.project)))inherited.push(workspaceProjectKey(node.project));
 }
 return inherited;
}

/** @param {any[]} projects @param {{scope?:string,query?:string,pins?:string[],flags?:string[],flagOnly?:boolean,recent?:Record<string,string>,discovery?:any}} options */
export function catalogProjectHierarchy(projects,{scope='all',query='',pins=[],flags=[],flagOnly=false,recent={},discovery}={}){
 const entries=workspaceProjects(projects,{scope}).entries,matched=new Set(workspaceProjects(entries,{query}).entries.map(workspaceProjectKey)),nodes=hierarchyNodes(entries);
 const pinned=new Set(inheritedProjectPins(projects,pins)),name=(a,b)=>(a.project.title||a.project.name).localeCompare(b.project.title||b.project.name,'zh-CN')||workspaceProjectKey(a.project).localeCompare(workspaceProjectKey(b.project));
 const fresh=p=>isNewProject(p,discovery),seen=p=>fresh(p)?Date.parse(discovery.projects[p.id].firstSeenAt)||0:0,visited=p=>Date.parse(recent[workspaceProjectKey(p)])||0;
 const order=(a,b)=>Number(fresh(b.project))-Number(fresh(a.project))||seen(b.project)-seen(a.project)||Number(pinned.has(workspaceProjectKey(b.project)))-Number(pinned.has(workspaceProjectKey(a.project)))||visited(b.project)-visited(a.project)||name(a,b);
 for(const node of nodes.values())if(node.parent)node.parent.children.push(node);
 function project(node,ancestorMatched=false){
  const own=matched.has(workspaceProjectKey(node.project)),includeAll=ancestorMatched||own;
  const children=node.children.sort(order).map(child=>project(child,includeAll)).filter(Boolean);
  const visible=includeAll&&(!flagOnly||isProjectFlagged(node.project,flags));
  if(!visible&&!children.length)return null;
  return {project:node.project,children,childCount:node.children.length,matched:own,count:1+children.reduce((n,c)=>n+c.count,0),freshCount:Number(fresh(node.project))+children.reduce((n,c)=>n+c.freshCount,0),pinned:pinned.has(workspaceProjectKey(node.project))||children.some(c=>c.pinned),newest:Math.max(seen(node.project),...children.map(c=>c.newest)),visited:Math.max(visited(node.project),...children.map(c=>c.visited))};
 }
 const roots=[...nodes.values()].filter(n=>!n.parent).map(n=>project(n)).filter(Boolean);
 const focused=nodes=>nodes.reduce((n,node)=>n+Number(isProjectFlagged(node.project,flags))+focused(node.children),0);
 return {count:flagOnly?entries.filter(p=>isProjectFlagged(p,flags)).length:entries.length,matchedCount:flagOnly?focused(roots):matched.size,searching:!!query.trim(),groups:{fresh:roots.filter(n=>n.freshCount).sort((a,b)=>b.newest-a.newest||name(a,b)),pinned:roots.filter(n=>!n.freshCount&&n.pinned).sort(name),others:roots.filter(n=>!n.freshCount&&!n.pinned).sort((a,b)=>b.visited-a.visited||name(a,b))}};
}

/** Reading order is parent, its descendants, then the next project in the same grid. */
/** @param {any[]} nodes @param {any} [parent] @param {any} [root] */
export function flattenCatalogHierarchy(nodes,parent=null,root=null){
 return nodes.flatMap(node=>[{project:node.project,family:parent||node.childCount?{parent,root:root??node.project,childCount:node.childCount}:undefined},...flattenCatalogHierarchy(node.children,node.project,root??node.project)]);
}
