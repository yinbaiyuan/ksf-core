import {addDays,epoch,localDay,need,wallTime} from './dates.mjs';
import {effective} from './model.mjs';
import {dayConditions} from './projections.mjs';
import {estimatedMinutes} from './task-time.mjs';
import {appointmentRange} from './appointments.mjs';

// The clock only gets display fields. Never initialize a new library, sync, or
// assign times to date-only plans. Work periods are not a promise of availability.
export function timeRoam(repo,{span='day'}={},now=Date.now()){
  const length={hour:0,day:1,week:7,month:30};
  need(Object.hasOwn(length,span),'请选择时间范围');
  if(!repo.store.get('timetable','personal'))return {initialized:false};
  const all=repo.all(),tz=all.timetable.timezone,day=localDay(now,tz);
  const end=span==='hour'?now+90*60000:epoch({kind:'date',value:addDays(day,length[span]+1)},tz);
  const last=localDay(end-1,tz),events=[],days=[];
  const time=ms=>wallTime(ms,tz).slice(11,16);
  const add=(kind,id,name,ms,details={})=>{
    const date=localDay(ms,tz);
    events.push({kind,id,name,date,at:ms,time:time(ms),...details});
  };
  for(const task of all.tasks){
    if(task.status!=='active'||effective(task,all,tz,now).inheritedClosed)continue;
    // Own dates only. Don't multiply a project's deadline by its children.
    for(const [kind,value] of [['plan',task.plannedDate],['due',task.dueDate]]){
      if(!value)continue;
      const dateOnly=value.kind==='date';
      const ms=epoch(value,tz);
      if(dateOnly?(span==='hour'||value.value<day||value.value>last):(ms<now||ms>=end))continue;
      add(kind,task.id,task.name,ms,{estimated:estimatedMinutes(task),taskId:task.id,
        ...(dateOnly?{date:value.value,time:null,at:null}:{})});
    }
  }
  for(const block of all.timetable.busyBlocks){
    if(block.state!=='active')continue;
    const range=appointmentRange(block,tz);
    if(range.end<=now||range.start>=end)continue;
    const task=all._maps.tasks.get(block.source?.taskId);
    add('busy',block.id,task?.name||block.title||block.name||'日程',range.start,{
      taskId:task?.id,end:range.end,endTime:time(range.end),endDate:localDay(range.end,tz),allDay:!!block.allDay
    });
  }
  for(let d=day;d<=last;d=addDays(d,1)){
    const {capacity,free}=dayConditions(all,d);
    days.push({date:d,known:capacity.known});
    if(!capacity.known)continue;
    for(const [start,stop] of free){
      const from=Math.ceil(Math.max(start,now)/60000)*60000,to=Math.min(stop,end);
      const minutes=Math.floor((to-from)/60000);
      if(minutes<=0)continue;
      add('free',d+'-'+start,'作息内未排日程',from,{minutes,end:to,endTime:time(to),endDate:localDay(to,tz)});
    }
  }
  events.sort((a,b)=>a.date.localeCompare(b.date)||(a.at??0)-(b.at??0)||a.id.localeCompare(b.id));
  return {initialized:true,asOf:now,timezone:tz,day,days,events:events.slice(0,500),partial:events.length>500};
}
