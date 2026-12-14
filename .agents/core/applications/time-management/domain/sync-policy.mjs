import {effective,projectId,ancestorTags} from './model.mjs';
import {processingGroups} from './task-processing-model.mjs';
/** First publication of local-only work. Future items without a link stay local. */
export function automaticTaskPolicy(all){
 const groups=processingGroups(all.tags,all.settings.organization.classificationTags),roles=all.settings.organization.roles,pools=new Set(['week','month','quarter','year','waiting'].map(k=>roles[k]).filter(Boolean)),tagMap=new Map(all.tags.map(t=>[t.id,t])),tasks=all._maps?.tasks||new Map(all.tasks.map(t=>[t.id,t]));
 const has=(task,key,names)=>task.tagIds.some(id=>{const tag=tagMap.get(id);return tag&&groups[key]?.root&&ancestorTags(id,tagMap).includes(groups[key].root.id)&&(!names||names.includes(tag.name.replace(/\s/g,'')));});
 return task=>{const e=effective(task,all,all.timetable.timezone),pid=projectId(task,tasks);if(task.status!=='active'||e.inheritedClosed||!pid||pools.has(pid)||!(e.deferDate||e.plannedDate))return false;
  if(groups.actionable?.root&&!has(task,'actionable',['需要行动']))return false;
  if(groups.actionType?.root){if(!has(task,'actionType',['下一步行动','安排为项目','日程表任务']))return false;const calendar=has(task,'actionType',['日程表任务']);if(!calendar)for(const key of ['withWhom','energyDepth'])if(groups[key]?.root&&!has(task,key))return false;}
  else if(!task.tagIds.length)return false;
  return true;
 };
}
