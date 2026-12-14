import {ancestorTags,effective,projectId} from './model.mjs';
import {appointmentRange} from './appointments.mjs';

const GROUPS=[['actionable','可行动吗'],['actionType','如何行动'],['withWhom','和谁做'],['energyDepth','精力深度'],['assignee','指派给']];
const POOLS=['week','month','quarter','year'];

/** A read-only perspective, not a new container or a write validation rule. */
export function inboxAssessment(all){
 const organization=all.settings.organization||{},tasks=all._maps?.tasks||new Map(all.tasks.map(t=>[t.id,t])),tags=all._maps?.tags||new Map(all.tags.map(t=>[t.id,t])),roles=organization.roles||{},pools=new Set(POOLS.map(k=>roles[k]).filter(Boolean)),configured=organization.classificationTags||{};
 // Prefer explicit stable references. Existing script categories are recognized only
 // by a unique, exact root name; task titles are never used for classification.
 const groups=new Map(GROUPS.flatMap(([key,name])=>{const id=configured[key],matches=all.tags.filter(t=>!t.parentId&&t.name===name),tag=id?tags.get(id):matches.length===1?matches[0]:null;return tag?[[key,tag]]:[];}));
 const ancestry=new Map(all.tags.map(t=>[t.id,new Set(ancestorTags(t.id,tags))]));
 return (task,e=effective(task,all,all.timetable.timezone))=>{
  const pid=e.projectId??projectId(task,tasks),collected=!pid;
  if(task.status!=='active'||e.inheritedClosed||pools.has(pid))return {pending:false,collected:false,reasons:[]};
  const reasons=[],add=(code,label,field,extra={})=>reasons.push({code,label,field,...extra});
  if(collected)add('project','缺项目','container');
  const tagged=group=>task.tagIds.some(id=>id!==group.id&&ancestry.get(id)?.has(group.id));
  const requireGroup=key=>{const group=groups.get(key);if(!group||!tagged(group))add('tag:'+key,'缺「'+(group?.name||Object.fromEntries(GROUPS)[key])+'」标签','tagIds',group?{groupId:group.id}:{});};
  const values=key=>task.tagIds.filter(id=>groups.has(key)&&id!==groups.get(key).id&&ancestry.get(id)?.has(groups.get(key).id)).map(id=>tags.get(id)?.name);
  const actionable=values('actionable'),types=values('actionType'),hasActionable=groups.has('actionable');
  const plan=()=>{if(!e.plannedDate)add('plan','未定计划','plannedDate');};
  if(hasActionable){
   requireGroup('actionable');
   const decisions=actionable.filter(t=>['需要行动','将来也许','参考资料','无用垃圾'].includes(t));
   if(decisions.length!==1){if(actionable.length)add('classification','请明确一个可行动分类','tagIds',{groupId:groups.get('actionable').id});return {pending:reasons.length>0,collected,reasons};}
   if(actionable.includes('无用垃圾'))add('disposition:trash','待放弃处理','processing');
   else if(actionable.includes('参考资料'))add('disposition:reference','待存入参考清单','processing');
   else if(actionable.includes('将来也许'))add('future','未归入将来也许','container');
   else if(actionable.includes('需要行动')){
    requireGroup('actionType');
    const actions=types.filter(t=>['2分钟做完','日程表任务','指派给他人','下一步行动','安排为项目'].includes(t));
    if(actions.length!==1){if(types.length)add('actionType','请明确一种行动方式','tagIds',{groupId:groups.get('actionType')?.id});return {pending:reasons.length>0,collected,reasons};}
    if(types.includes('2分钟做完'))add('disposition:twoMinute','待当场处理','processing');
    else if(types.includes('日程表任务')){
     const blocks=all.timetable.busyBlocks.filter(b=>b.state==='active'&&b.source?.taskId===task.id);
     let complete=blocks.length>0;for(const block of blocks)try{appointmentRange(block,all.timetable.timezone);}catch{complete=false;}
     if(!complete)add('appointment','未设完整日程','appointment');
    }else if(types.includes('指派给他人')){
     requireGroup('assignee');if(!e.deferDate)add('followUp','未定检查日期','deferDate');
    }else if(types.some(t=>['下一步行动','安排为项目'].includes(t))){
     requireGroup('withWhom');requireGroup('energyDepth');plan();
     if(!(task.estimatedMinutes>0))add('estimate','缺预计时长','estimatedMinutes');
    }
   }
  }else{
   // Instances without the GTD taxonomy remain usable. Never invent categories.
   const required=['actionType','withWhom','energyDepth'].filter(k=>groups.has(k));
   if(!required.length&&!task.tagIds.length)add('tags','缺标签','tagIds');
   for(const key of required)requireGroup(key);
   if(pid===roles.waiting)requireGroup('assignee');plan();
  }
  return {pending:reasons.length>0,collected,reasons};
 };
}

export function inboxSnapshot(all){
 const assess=inboxAssessment(all),items=[];
 for(const task of all.tasks){const organization=assess(task);if(organization.pending)items.push({id:task.id,organization});}
 return {ids:items.map(t=>t.id),count:items.length,collectedCount:items.filter(t=>t.organization.collected).length,incompleteCount:items.filter(t=>!t.organization.collected).length};
}
