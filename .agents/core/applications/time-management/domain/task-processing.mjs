import {repeatCompletedTask} from './local-repetition.mjs';
import {resetForSomeday} from './someday.mjs';
/** One item, one transaction: no task is changed while the guide is being filled. */
import * as m from './model.mjs';
import {need,normalizeOwnDateMode,validateDate} from './dates.mjs';
import {clone} from './storage.mjs';
import {alignTaskArrangement,alignCalendar} from './arrangements.mjs';
import {appointmentRange} from './appointments.mjs';
import {validateList} from './reference-lists.mjs';
import {retireSchedule} from './task-time.mjs';
import {processingGroups,processingTag,PROCESS_BRANCHES,processingRequirements} from './task-processing-model.mjs';
const clean=value=>{const out=clone(value);delete out._version;return out;};
const eventState=x=>({status:x.status,completionDate:x.completionDate,dropDate:x.dropDate,plannedDate:x.plannedDate,actualWorkDate:x.actualWorkDate});
export function processTask(app,input){
 const {id,branch,form={},expectedVersions={},inboxOnly=false}=input,repo=app.repo;
 need(Object.hasOwn(PROCESS_BRANCHES,branch),'请选择处理方式');need(form&&typeof form==='object'&&!Array.isArray(form),'处理表单无效');
 const common=['withWhomId','energyDepthId','assigneeId','assigneeName','container','deferDate','plannedDate','estimatedMinutes','dueDate','projectName','referenceListId','newListName','referenceName','referenceNote','appointment','appointmentId','confirmedComplete'];
 for(const key of Object.keys(form))need(common.includes(key),'处理字段不支持：'+key);
 return repo.store.transaction({...input,op:'tasks.process'},tx=>{
  const all=repo.all(),task=all.tasks.find(t=>t.id===id);need(task,'任务不存在','NOT_FOUND');need(task._version===input.ifMatch,'任务在别处已有修改，草稿已保留，请核对后再处理','CONFLICT');const original=clean(task),effect=m.effective(task,all,all.timetable.timezone);need(task.status==='active'&&!effect.inheritedClosed,'任务已关闭，请查看当前状态','INVALID_STATE');
  if(inboxOnly)need(!effect.projectId,'任务已在别处移出收件箱','NOT_IN_INBOX');
  const expect=(kind,id)=>{const row=tx.get(kind,id);need(row,'关联对象不存在','NOT_FOUND');need(expectedVersions[kind+':'+id]===row.version,'关联内容已有变化，请核对后重试','CONFLICT');return row;};
  expect('settings','organization');const groups=processingGroups(all.tags,all.settings.organization.classificationTags),controlled=new Map();
  const select=(key,tag)=>{need(tag,'整理分类缺少有效选项，请先在应用内补齐','PROCESSING_CONFIGURATION');expect('tags',groups[key].root.id);expect('tags',tag.id);controlled.set(key,tag.id);};
  const actionable=['trash','future','reference'].includes(branch)?PROCESS_BRANCHES[branch]:'需要行动';select('actionable',processingTag(groups,'actionable',actionable));
  const types={twoMinute:'2分钟做完',next:'下一步行动',project:'下一步行动',delegated:'指派给他人',calendar:'日程表任务'};
  if(types[branch])select('actionType',processingTag(groups,'actionType',types[branch]));
  for(const key of processingRequirements(branch)){const tag=groups[key]?.children.find(t=>t.id===form[key+'Id']);select(key,tag);}
  for(const [key,value]of controlled){const groupIds=new Set([groups[key].root.id,...groups[key].children.map(t=>t.id)]);task.tagIds=task.tagIds.filter(id=>!groupIds.has(id));task.tagIds.push(value);}
  const ttBefore=clone(all.timetable),roles=all.settings.organization.roles,refs={};
  const destination=container=>{need(container&&['project','task'].includes(container.kind),'请选择归属项目');const owner=expect(container.kind==='project'?'projects':'tasks',container.id);const project=container.kind==='project'?owner.data:all.projects.find(p=>p.id===m.projectId(owner.data,all.tasks));need(project?.status==='active'&&!['week','month','quarter','year'].some(k=>roles[k]===project.id),'请选择有效的执行项目','INVALID_DESTINATION');if(container.kind==='task'){let ancestor=owner.data;while(ancestor.container.kind==='task')ancestor=expect('tasks',ancestor.container.id).data;expect('projects',project.id);}if(container.kind==='task')need(owner.data.status==='active'&&!m.effective(owner.data,all,all.timetable.timezone).inheritedClosed,'父任务已关闭','INVALID_DESTINATION');task.container=clone(container);task.returnTo=null;};
  if(branch==='trash'){task.status='dropped';task.dropDate={kind:'datetime',value:m.now(),timeZone:all.timetable.timezone};}
  if(branch==='twoMinute'){need(form.confirmedComplete===true,'请明确确认已经做完');task.status='completed';task.completionDate={kind:'datetime',value:m.now(),timeZone:all.timetable.timezone};}
  if(branch==='future'){
   const pool=form.container?.id||roles.week;need(['week','month','quarter','year'].some(k=>roles[k]===pool),'未来池无效');expect('projects',pool);
   if(effect.projectId&&!['week','month','quarter','year'].some(k=>roles[k]===effect.projectId))task.returnTo=clone(task.container);
   task.container={kind:'project',id:pool};
  }
  if(branch==='reference'){
   let list,version;if(form.referenceListId){const row=expect('records',form.referenceListId);list=clean(row.data);version=row.version;need(list.category==='reference-list'&&!list.archived,'请选择有效参考清单');}else{need(typeof form.newListName==='string'&&form.newListName.trim(),'请选择或新建参考清单');list={...m.base('record',form.newListName.trim()),category:'reference-list',items:[],review:null,archived:false};version='missing';}
   const item={id:m.id('reference'),parentId:null,name:form.referenceName?.trim()||task.name,note:form.referenceNote??task.note,archived:false,order:Math.max(-1,...list.items.map(i=>i.order))+1};list.items.push(item);list.modified=m.now();validateList(list);tx.put('records',list,version);task.status='completed';task.completionDate={kind:'datetime',value:m.now(),timeZone:all.timetable.timezone};refs.referenceTarget={listId:list.id,itemId:item.id};
   tx.machine('机器/任务资料来源/'+task.id+'.json',{taskId:task.id,...refs.referenceTarget,operationId:input.operationId,at:m.now()});
  }
  if(branch==='project'){
   const name=form.projectName?.trim();need(name,'请输入项目名称');const project=m.project(name);project.order=Math.max(-1,...all.projects.map(p=>p.order))+1;all.projects.push(project);tx.put('projects',project,'missing');task.container={kind:'project',id:project.id};task.name='【计划】'+task.name.replace(/^【计划】\s*/,'');task.returnTo=null;refs.projectId=project.id;
  }
  if(branch==='next'||branch==='calendar')destination(form.container);
  if(branch==='delegated'){
   destination({kind:'project',id:roles.waiting});const assignee=groups.assignee.children.find(t=>t.id===form.assigneeId);const name=assignee.name.replace(/\s/g,'')==='其他人'?form.assigneeName?.trim():assignee.name;need(name,'请输入指派对象姓名');task.name='【'+name+'】'+task.name.replace(/^【[^】]+】\s*/,'');
  }
  if(['next','project','delegated'].includes(branch)){
   if(branch==='delegated')need(form.deferDate,'请选择检查日期');
   if(Object.hasOwn(form,'deferDate')){validateDate(form.deferDate);task.deferDate=clone(form.deferDate);}
   if(Object.hasOwn(form,'plannedDate')){validateDate(form.plannedDate);task.plannedDate=clone(form.plannedDate);}
   if(Object.hasOwn(form,'estimatedMinutes'))task.estimatedMinutes=form.estimatedMinutes;
  }
  if(branch!=='future'){if(Object.hasOwn(form,'dueDate')){validateDate(form.dueDate);task.dueDate=clone(form.dueDate);}else if(JSON.stringify(original.container)!==JSON.stringify(task.container)&&!task.dueDate&&effect.dueDate)task.dueDate=clone(effect.dueDate);}
  if(task.schedule)retireSchedule(tx,task,all.timetable,input.operationId);
  if(branch==='future')resetForSomeday(task,all.timetable,[controlled.get('actionable')]);
  if(branch==='calendar'){
   expect('timetable','personal');const data=form.appointment;need(data&&Object.keys(data).every(k=>['start','end','allDay'].includes(k)),'请填写日程起止信息');need(typeof data.allDay==='boolean','请选择定时或全天');const linked=all.timetable.busyBlocks.filter(b=>b.source?.taskId===id),active=linked.filter(b=>b.state==='active'),previous=form.appointmentId?linked.find(b=>b.id===form.appointmentId):active.length===1?active[0]:null;need(!form.appointmentId||previous,'关联日程不存在','NOT_FOUND');need(previous||active.length<2,'请选择本次修改的日程','AMBIGUOUS_APPOINTMENT');const block={...previous,id:previous?.id||'task:'+id,title:task.name,source:{type:'task',taskId:id},state:'active',...clone(data)};appointmentRange(block,all.timetable.timezone);for(const b of active)if(b.id!==block.id)b.state='cancelled';const at=all.timetable.busyBlocks.findIndex(b=>b.id===block.id);if(at<0)all.timetable.busyBlocks.push(block);else all.timetable.busyBlocks[at]=block;alignCalendar(task,block,all.timetable.timezone);refs.appointmentId=block.id;
  }else alignTaskArrangement(all,task,original,{plannedChanged:branch==='future'||Object.hasOwn(form,'plannedDate')&&JSON.stringify(form.plannedDate)!==JSON.stringify(original.plannedDate)});
  normalizeOwnDateMode(task,all.timetable.timezone);task.modified=m.now();
  const repeated=[];const repeatPut=(kind,data,expected)=>{if(expected==='missing')repeated.push({kind,data:clean(data)});};if(branch==='twoMinute')repeatCompletedTask(all,task,repeatPut);
  const changedParents=[];if(['completed','dropped'].includes(task.status)){
   const candidates=[...all.tasks.filter(t=>t.completedByChildren),...all.projects.filter(p=>p.completedByChildren&&p.type!=='singleActions')];let again=true;while(again){again=false;for(const parent of candidates){const kind=all.tasks.includes(parent)?'tasks':'projects',children=all.tasks.filter(t=>t.container.kind===(kind==='tasks'?'task':'project')&&t.container.id===parent.id);if(parent.status==='active'&&children.length&&children.every(t=>['completed','dropped'].includes(t.status))){const before=clean(parent);parent.status='completed';parent.completionDate={kind:'datetime',value:m.now(),timeZone:all.timetable.timezone};parent.modified=m.now();changedParents.push({kind,parent,before});if(kind==='tasks')repeatCompletedTask(all,parent,repeatPut);again=true;}}}
  }
  m.validateAll(all);if(JSON.stringify(all.timetable)!==JSON.stringify(ttBefore)){const row=expect('timetable','personal');all.timetable.modified=m.now();tx.put('timetable',clean(all.timetable),row.version);}
  tx.put('tasks',clean(task),input.ifMatch);const events=[{taskId:id,before:eventState(original),after:eventState(task),processing:{branch,...refs}}];
  for(const {kind,parent,before}of changedParents){if(parent.id===id)continue;tx.put(kind,clean(parent),parent._version);if(kind==='tasks')events.push({taskId:parent.id,before:eventState(before),after:eventState(parent),automatic:true});}
  for(const row of repeated){tx.put(row.kind,row.data,'missing');events.push({taskId:row.data.id,before:null,after:eventState(row.data),automatic:true});}
  return {data:{taskId:id,task:clean(task),branch,outcome:task.status==='active'?'organized':task.status,...refs},events,source:input.source||{type:'ui',statement:'本人确认任务处理'},at:m.now()};
 });
}
