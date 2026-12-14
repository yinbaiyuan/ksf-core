import {projectId,ancestorTags,effective} from './model.mjs';
/** Counts follow the same scope as project/tag browsing, without a partial UI task cache. */
export function directoryCounts(all){
 const projects={},tags={};
 for(const p of all.projects)projects[p.id]={active:0,all:0};
 for(const t of all.tags)tags[t.id]={active:0,all:0};
 for(const task of all.tasks){
  const project=projects[projectId(task,all._maps.tasks)];
  if(project){project.all++;if(task.status==='active')project.active++;}
  const scope=new Set(task.tagIds.flatMap(id=>ancestorTags(id,all._maps.tags)));
  const active=scope.size>0&&task.status==='active'&&!effective(task,all,all.timetable.timezone).inheritedClosed;
  for(const id of scope)if(tags[id]){tags[id].all++;if(active)tags[id].active++;}
 }
 return {projects,tags};
}
