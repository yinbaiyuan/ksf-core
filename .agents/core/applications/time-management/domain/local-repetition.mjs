import {id,now} from './model.mjs';
import {localDay,epoch} from './dates.mjs';
import {parseRepetition} from './repetition-rule.mjs';
import {nextRepetition,shiftRepeatDate} from './repetition.mjs';
const copy=x=>structuredClone(x),clean=x=>{const v=copy(x);delete v._version;return v;};
/** Called inside the completion transaction, before closing any non-repeating ancestors. */
export function repeatCompletedTask(all,task,put){
 if(task.status!=='completed'||!task.repetitionRule||task.recurrence?.resolved)return null;
 let parent=task;while(parent.container.kind==='task'){parent=all.tasks.find(t=>t.id===parent.container.id);if(parent?.repetitionRule){task.recurrence={...(task.recurrence||{}),local:true,resolved:true,groupTaskId:parent.id};put('tasks',task,task._version);return null;}}
 const rule=parseRepetition(task.repetitionRule);if(rule.schedule==='None')return null;
 const next=nextRepetition(task,all.timetable.timezone),prior=task.recurrence?.ruleKey===rule.key?task.recurrence:null,seriesId=prior?.seriesId||task.id;
 task.recurrence={...(prior||{}),seriesId,ruleKey:rule.key,ordinal:prior?.ordinal||1,resolved:true,local:true,...(!next?{exhausted:true}:{})};
 if(!next){put('tasks',task,task._version);return null;}
 const originals=[task];for(let i=0;i<originals.length;i++)for(const child of all.tasks)if(child.container.kind==='task'&&child.container.id===originals[i].id)originals.push(child);
 const ids=new Map(originals.map(t=>[t.id,id('task')])),created=[];
 for(const original of originals){const value=clean(original);value.id=ids.get(original.id);value.added=value.modified=now();value.status='active';value.completionDate=value.dropDate=value.actualWorkDate=null;value.progress=[];delete value.recurrence;delete value.schedule;
  for(const key of ['deferDate','plannedDate','dueDate'])value[key]=shiftRepeatDate(value[key],next.delta,all.timetable.timezone);
  if(original===task){value[next.anchorField]=copy(next.value);value.order=Math.max(-1,...all.tasks.map(t=>t.order))+1;value.recurrence={seriesId,ruleKey:next.ruleKey,seedDay:next.seedDay,ordinal:next.ordinal,previousTaskId:task.id};}
  else{value.container={kind:'task',id:ids.get(original.container.id)};value.recurrence={previousTaskId:original.id,groupTaskId:ids.get(task.id)};}
  if(original===task&&rule.count){const remaining=rule.count-next.ordinal+1;value.repetitionRule={...value.repetitionRule,ruleString:value.repetitionRule.ruleString.replace(/COUNT=\d+/i,'COUNT='+remaining)};const parsed=parseRepetition(value.repetitionRule);value.recurrence.ruleKey=parsed.key;value.recurrence.ordinal=1;value.recurrence.seedDay=next.value.kind==='datetime'?localDay(epoch(next.value,all.timetable.timezone),next.value.timeZone):next.value.value.slice(0,10);}

  created.push(value);
 }
 for(const block of [...all.timetable.busyBlocks])if(block.state==='active'&&ids.has(block.source?.taskId)){const value=copy(block);value.id=id('busy');value.source={...value.source,taskId:ids.get(block.source.taskId)};value.start=shiftRepeatDate(value.start,next.delta,all.timetable.timezone);value.end=shiftRepeatDate(value.end,next.delta,all.timetable.timezone);all.timetable.busyBlocks.push(value);}
 task.recurrence.nextTaskId=ids.get(task.id);put('tasks',task,task._version);
 for(const value of created){all.tasks.push(value);put('tasks',value,'missing');}
 return task.recurrence.nextTaskId;
}
