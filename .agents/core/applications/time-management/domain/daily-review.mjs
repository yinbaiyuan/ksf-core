/** Daily review is ordinary content. Task facts and explicit arrangements share one transaction. */
import {date,epoch,localDay,at,addDays,need,shift} from './dates.mjs';
import {effective,validateAll,now} from './model.mjs';
import {clone,hash} from './storage.mjs';
import {alignTaskArrangement} from './arrangements.mjs';
import {inboxClearing,inboxClearedDates,inboxTaskCount} from './inbox-history.mjs';
import {emptyReview,REVIEW_GROUPS,dailyReviewAccess} from './daily-review-fields.mjs';
export {emptyReview,REVIEW_GROUPS} from './daily-review-fields.mjs';

export const dailyReviewId=day=>'daily-review-'+date(day);
const dayOf=(value,tz)=>value?localDay(epoch(value,tz),tz):null;

export function dailyFacts(all,day,time=Date.now(),retained=[]){
 date(day);const timezone=all.timetable.timezone,today=localDay(time,timezone),end=epoch(at(addDays(day,1),'00:00',timezone),timezone),rows=[];
 const retainedIds=new Set(retained.map(row=>row.id));
 for(const task of all.tasks){
  if(task.added&&Date.parse(task.added)>=end)continue;
  const e=effective(task,all,timezone,time),due=e.dueDate,planned=e.plannedDate,completion=task.completionDate;
  const dueDay=dayOf(due,timezone),completedDay=dayOf(completion,timezone),plannedDay=dayOf(planned,timezone);
  // A later completion still belongs in that earlier day's unfinished list.
  const done=task.status==='completed'&&completedDay===day;
  const open=task.status==='active'||task.status==='completed'&&completedDay>day;
  if(!done&&!open&&!(task.status==='completed'&&!completion))continue;
  if(!done&&task.status==='completed'&&completedDay&&completedDay<day)continue;
  if(!done&&e.inheritedClosed)continue;
  const relevant=done||dueDay&&dueDay<=day||open&&(e.flagged||plannedDay===day||retainedIds.has(task.id));
  if(!relevant)continue;
  let group,status;
  if(task.status==='completed'&&!completion){group='unknown';status='完成日期缺失';}
  else if(done){
   if(!due){group='noDue';status='已完成';}
   else if(dueDay<day){group='previous';status='逾期完成';}
   else if(dueDay>day){group='other';status='提前完成';}
   else if(completion.kind==='date'&&due.kind!=='date'){group='unknown';status='完成时刻待核对';}
   else if(epoch(completion,timezone)<=epoch(due,timezone,true)){group='onTime';status='按时完成';}
   else {group='other';status='当日逾期完成';}
  }else if(!due){group='noDue';status='未完成';}
  else if(dueDay>day){group='upcoming';status='未完成';}
  else {group='unfinished';status=dueDay<day?'往期未完成':day<today||epoch(due,timezone,true)<time?'已到期未完成':'待完成';}
  rows.push({id:task.id,name:task.name,flagged:!!e.flagged,dueDate:clone(due),completionDate:done?clone(completion):null,group,status,completed:done,order:task.order});
 }
 rows.sort((a,b)=>Number(b.flagged)-Number(a.flagged)||(epoch(a.dueDate,timezone,true)??Infinity)-(epoch(b.dueDate,timezone,true)??Infinity)||a.order-b.order||a.id.localeCompare(b.id));
 const flagged=rows.filter(row=>row.flagged),completed=flagged.filter(row=>row.completed).length,unknown=flagged.filter(row=>row.group==='unknown'&&!row.completed).length;
 return {date:day,timezone,capturedAt:new Date(time).toISOString(),basis:'current',rows,priority:{total:flagged.length,completed,unfinished:flagged.length-completed-unknown,unknown},inbox:day===today?{count:inboxTaskCount(all.tasks),capturedAt:new Date(time).toISOString()}:null};
}

function form(value){
 need(value&&typeof value==='object'&&!Array.isArray(value),'需要复盘内容');
 for(const key of Object.keys(value))need(Object.hasOwn(emptyReview(),key),'复盘字段不支持：'+key);
 const result={...emptyReview(),...value};
 for(const key of Object.keys(result))need(typeof result[key]==='string'&&result[key].length<=100000,'复盘内容需要文字');
 return result;
}
const content=fields=>[fields.remember&&'今天最值得记住什么\n'+fields.remember,fields.adjust&&'下一次准备怎么调整\n'+fields.adjust].filter(Boolean).join('\n\n');
export const isDailyReview=record=>record?.category==='daily-review';
function record(store,day){const row=store.get('records',dailyReviewId(day));if(row)need(isDailyReview(row.data)&&row.data.dailyReview?.schema===1,'复盘记录格式不兼容','CORRUPT_RECORD');return row;}
function readDaily(repo,day){
 const all=repo.all(),old=record(repo.store,day),review=old?.data.dailyReview,latest=review?.versions.at(-1)||null;
 const today=localDay(Date.now(),all.timetable.timezone),access=dailyReviewAccess(day,today,!!latest);
 need(access.canView,'只能查看今天及以前的日期','REVIEW_DATE_FUTURE');
 const facts=day<today&&(latest?.facts||review?.draftFacts)||dailyFacts(all,day,Date.now(),review?.draftFacts?.rows||[]);
 // Token binds facts to what was displayed; task edits require an explicit refresh.
 const token=hash({date:day,timezone:all.timetable.timezone,tasks:all.tasks.map(t=>[t.id,t._version]),projects:all.projects.map(p=>[p.id,p._version])});
 return {date:day,today,access,inboxClearing:inboxClearing(repo.store,day),record:old?{...old.data,_version:old.version}:null,latest,form:review?.draft||latest?.form||emptyReview(),facts,token,tomorrowTasks:all.tasks.filter(t=>t.status==='active'&&!effective(t,all,all.timetable.timezone).inheritedClosed).sort((a,b)=>Number(b.flagged)-Number(a.flagged)||a.order-b.order).map(t=>({id:t.id,name:t.name,flagged:effective(t,all,all.timetable.timezone).flagged,version:t._version})),legacy:repo.store.list('records').filter(row=>row.data.category==='review'&&row.data.date===day).map(row=>({...row.data,_version:row.version}))};
}
export function dailyReviewCall(app,method,input){
 const repo=app.repo,store=repo.store,day=input.date;if(method!=='dailyReview.list')date(day);
 if(method==='dailyReview.get')return store.snapshot?store.snapshot(()=>({data:readDaily(repo,day)})):{data:readDaily(repo,day)};
 if(method==='dailyReview.list'){const today=localDay(Date.now(),repo.get('timetable','personal').data.timezone);return {data:{today,inboxClearedDates:inboxClearedDates(store).filter(day=>day<=today),items:store.list('records').filter(row=>isDailyReview(row.data)&&row.data.date<=today).map(row=>({date:row.data.date,status:row.data.dailyReview.draft?'draft':row.data.dailyReview.versions.length?'completed':'draft',versionCount:row.data.dailyReview.versions.length})).sort((a,b)=>b.date.localeCompare(a.date))}};}
 need(['dailyReview.save','dailyReview.complete'].includes(method),'未知日复盘操作');
 need(typeof input.operationId==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(input.operationId),'保存需要稳定操作编号');
 const fields=form(input.form),complete=method==='dailyReview.complete';
 return store.transaction({...input,op:method},tx=>{
  const all=repo.all(),old=record(store,day),stamp=now();
  need((old?.version||'missing')===input.ifMatch,'这一天的复盘已在别处修改，请重新读取并合并','CONFLICT');
  const today=localDay(Date.now(),all.timetable.timezone),latest=old?.data.dailyReview.versions.at(-1),access=dailyReviewAccess(day,today,!!latest),historical=day<today;
  need(access.canView,'只能查看今天及以前的日期','REVIEW_DATE_FUTURE');
  need(access.canWrite,'仅限当天新建复盘；过去未完成的复盘或草稿只能查看，不能补做','REVIEW_DATE_CLOSED');
  if(historical)need(fields.tomorrowTaskId===(latest.form.tomorrowTaskId||''),'历史复盘只更正内容，原任务安排保留','REVIEW_ARRANGEMENT_READ_ONLY');
  const review=clone(old?.data.dailyReview||{schema:1,draft:null,draftFacts:null,versions:[]});
  const live=readDaily(repo,day);
  if(complete&&!historical)need(input.token===live.token,'任务已变化，输入已保留，请更新任务清单后再次完成','REVIEW_CHANGED');
  const snapshot=historical?clone(latest.facts):complete?{...live.facts,basis:'snapshot'}:live.facts;
  let arrangement=historical?clone(latest.arrangement):null;const events=[];
  if(complete&&access.canSchedule&&fields.tomorrowTaskId){
   const previous=review.versions.at(-1)?.arrangement;
   // Corrections of prose never re-apply an already confirmed arrangement.
   if(previous?.taskId===fields.tomorrowTaskId)arrangement=previous;
   else {
    const task=all.tasks.find(t=>t.id===fields.tomorrowTaskId);need(task&&task.status==='active','明日任务已完成或移除，请重新选择','INVALID_TOMORROW_TASK');
    need(!effective(task,all,all.timetable.timezone).inheritedClosed,'明日任务所属项目已关闭，请重新选择','INVALID_TOMORROW_TASK');
    const before=clone(task),target=addDays(day,1),plan=effective(task,all,all.timetable.timezone).plannedDate;
    task.plannedDate=plan?shift(plan,Math.round((Date.parse(target+'T12:00Z')-Date.parse(dayOf(plan,all.timetable.timezone)+'T12:00Z'))/86400000),all.timetable.timezone):{kind:'date',value:target};task.modified=stamp;
    const timetableBefore=hash(all.timetable);alignTaskArrangement(all,task,before);
    validateAll(all);const saved=clone(task);delete saved._version;tx.put('tasks',saved,task._version);
    if(timetableBefore!==hash(all.timetable))tx.put('timetable',all.timetable,repo.get('timetable','personal').version);
    arrangement={taskId:task.id,name:task.name,date:addDays(day,1)};
    events.push({taskId:task.id,before:{plannedDate:before.plannedDate},after:{plannedDate:task.plannedDate}});
   }
  }
  if(complete){review.versions.push({number:review.versions.length+1,completedAt:stamp,form:fields,facts:snapshot,arrangement});review.draft=null;review.draftFacts=null;}
  else {review.draft=fields;review.draftFacts=snapshot;}
  const value={...(old?.data||{id:dailyReviewId(day),name:day+' 日复盘',added:stamp,order:0}),category:'daily-review',date:day,note:content(fields),modified:stamp,refs:snapshot.rows.map(row=>({type:'task',id:row.id})),dailyReview:review};
  tx.put('records',value,old?.version||'missing');
  return {data:value,events,at:stamp,source:input.source};
 });
}
