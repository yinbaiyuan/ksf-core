import {parseRepetition} from './repetition-rule.mjs';
import {need,date,addDays,epoch,instant,wallTime,localDay} from './dates.mjs';
const DAY=86400000,fields=['deferDate','plannedDate','dueDate'];
const dayNumber=s=>Date.parse(s+'T12:00:00Z')/DAY;
const difference=(a,b)=>Math.round(dayNumber(a)-dayNumber(b));
const weekday=s=>new Date(s+'T12:00:00Z').getUTCDay();
const civil=(y,m,d)=>`${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
function monthLength(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate();}
function wallEpoch(wall,tz){try{return instant(wall,tz);}catch(error){
 // An ambiguous fall-back clock uses its first occurrence; a spring gap is skipped.
 const guessed=Date.parse(wall+'Z'),candidates=[];for(let hours=-15;hours<=15;hours+=.5){const n=guessed+hours*3600000;if(wallTime(n,tz)===wall.slice(0,19))candidates.push(n);}if(candidates.length)return Math.min(...candidates);throw error;
}}
function dayOf(value,tz){return value.kind==='datetime'?localDay(epoch(value,tz),value.timeZone):value.value.slice(0,10);}
function onDay(value,day,tz){if(value.kind==='date')return {...value,value:day};if(value.kind==='floating')return {...value,value:day+value.value.slice(10)};const clock=wallTime(epoch(value,tz),value.timeZone).slice(10),ms=new Date(epoch(value,tz)).getUTCMilliseconds(),wall=day+clock+(ms?'.'+String(ms).padStart(3,'0'):'');return {...value,value:new Date(wallEpoch(wall,value.timeZone)).toISOString()};}
export function shiftRepeatDate(value,delta,tz){return value==null?value:onDay(value,addDays(dayOf(value,tz),delta),tz);}
function period(rule,seed,index){const [y,m,d]=seed.split('-').map(Number),n=index*rule.interval;let start,end;
 if(rule.frequency==='DAILY'){start=addDays(seed,n);end=addDays(start,1);}
 else if(rule.frequency==='WEEKLY'){start=addDays(seed,-(weekday(seed)-rule.weekStart+7)%7+n*7);end=addDays(start,7);}
 else if(rule.frequency==='MONTHLY'){const total=y*12+m-1+n,year=Math.floor(total/12),month=total%12+1;if(year>9999)return null;start=civil(year,month,1);end=month===12?civil(year+1,1,1):civil(year,month+1,1);}
 else{if(y+n>9999)return null;start=civil(y+n,1,1);end=civil(y+n+1,1,1);}
 const out=[];for(let day=start;day<end;day=addDays(day,1)){
  const [year,month,num]=day.split('-').map(Number),length=monthLength(year,month);
  if(rule.byMonth&&!rule.byMonth.includes(month))continue;
  if(rule.byMonthDay&&!rule.byMonthDay.some(x=>(x>0?x:length+x+1)===num))continue;
  if(rule.byDay&&!rule.byDay.some(x=>{if(weekday(day)!==x.day)return false;if(!x.ordinal)return true;const yearly=rule.frequency==='YEARLY'&&!rule.byMonth,from=yearly?civil(year,1,1):civil(year,month,1),to=yearly?civil(year,12,31):civil(year,month,length);return x.ordinal>0?Math.floor(difference(day,from)/7)+1===x.ordinal:-(Math.floor(difference(to,day)/7)+1)===x.ordinal;}))continue;
  if(!rule.byDay&&!rule.byMonthDay){if(rule.frequency==='WEEKLY'&&weekday(day)!==weekday(seed))continue;if(['MONTHLY','YEARLY'].includes(rule.frequency)&&num!==d)continue;if(rule.frequency==='YEARLY'&&!rule.byMonth&&month!==m)continue;}
  out.push(day);
 }
 return rule.bySetPos?[...new Set(rule.bySetPos.map(n=>out[n>0?n-1:out.length+n]).filter(Boolean))].sort():out;
}
/** Returns the next assigned anchor; no timers or task writes happen here. */
export function nextRepetition(task,tz,resolvedAt=task.completionDate){
 const rule=parseRepetition(task.repetitionRule);if(!rule||rule.schedule==='None')return null;
 need(resolvedAt,'重复任务需要完成日期','INVALID_REPETITION');
 const prior=task.recurrence?.ruleKey===rule.key?task.recurrence:null,ordinal=prior?.ordinal||1;
 if(rule.count&&ordinal>=rule.count)return null;
 const anchorField=task[rule.anchor]?rule.anchor:fields.find(f=>task[f])||'deferDate',anchor=task[anchorField]||{kind:'date',value:localDay(epoch(resolvedAt,tz),tz)},zone=anchor.kind==='datetime'?anchor.timeZone:tz,originalDay=dayOf(anchor,tz),completion=epoch(resolvedAt,tz);
 const baseDay=rule.schedule==='FromCompletion'?localDay(completion,zone):prior?.seedDay||originalDay,seed=onDay(anchor,baseDay,tz),afterDay=rule.schedule==='FromCompletion'?baseDay:originalDay;
 let seen=1;for(let i=0;i<150000;i++){
  const candidates=period(rule,baseDay,i);if(candidates==null)return null;
  for(const day of candidates){if(day<=baseDay)continue;let value,at;try{value=onDay(seed,day,tz);at=value.kind==='floating'?wallEpoch(value.value,tz):epoch(value,tz,anchorField==='dueDate');}catch{continue;}
   seen++;if(rule.count&&rule.schedule==='Regularly'&&seen>rule.count)return null;
   if(rule.until){const until=rule.until;if(until.wall){const limit=until.utc?Date.parse(until.wall+'Z'):wallEpoch(until.wall,zone);if(at>limit)return null;}else if(day>until.day)return null;}
   if(day<=afterDay)continue;if(rule.schedule==='Regularly'&&rule.catchUp&&at<=completion)continue;
   return {value,delta:difference(day,originalDay),ruleKey:rule.key,seedDay:rule.schedule==='FromCompletion'?day:baseDay,ordinal:rule.schedule==='Regularly'?seen:ordinal+1,anchorField};
  }
  // A valid rule with impossible calendar constraints must terminate without an endless scan.
  if(i>=4800&&rule.frequency!=='DAILY'&&rule.frequency!=='WEEKLY')return null;
 }
 need(false,'重复规则在支持的日期范围内没有下一次，请调整规则','INVALID_REPETITION');
}
