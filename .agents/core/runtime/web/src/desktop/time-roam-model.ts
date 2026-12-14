export const spans=[['hour','90 分钟'],['day','一天'],['week','一周'],['month','30 天']] as const;
export type Span=typeof spans[number][0];
export interface RecordPoint {
  kind:'busy'|'plan'|'due'|'free';id:string;name:string;at:number|null;
  taskId?:string;date?:string;time?:string|null;allDay?:boolean;
  end?:number;endDate?:string;endTime?:string;minutes?:number;estimated?:number|null;
}
export interface Snapshot {
  events:RecordPoint[];asOf:number;partial:boolean;
  initialized?:boolean;timezone?:string;days?:{date:string;known:boolean}[];
}
export const titles={busy:'预见 · 日程',plan:'预见 · 计划',due:'预见 · 截止',free:'预见 · 作息参考'};
export function destination(row:RecordPoint){
  const q=new URLSearchParams({tmIntent:crypto.randomUUID(),tmView:'forecast',tmDate:row.date!});
  if(row.taskId)q.set('tmTask',row.taskId);
  if(row.kind==='busy')q.set('tmAppointment',row.id);
  return {app:'com.yinbaiyuan.time-management',search:q.toString()};
}
export function clockText(at:number,seconds=false){
  const d=new Date(at),pad=(n:number)=>String(n).padStart(2,'0');
  return [d.getHours(),d.getMinutes(),...(seconds?[d.getSeconds()]:[])].map(pad).join(':');
}
export function dateLabel(row:RecordPoint|undefined,now:number){
  if(row?.date)return Number(row.date.slice(5,7))+'月'+Number(row.date.slice(8))+'日';
  const d=new Date(row?.at??now);return (d.getMonth()+1)+'月'+d.getDate()+'日';
}
export function detail(row:RecordPoint){
  if(row.kind==='free')return row.time+' – '+row.endTime+' · '+row.minutes+' 分钟，未扣除未排时段的任务';
  if(row.kind==='busy')return row.allDay?'全天日程':row.time+' – '+(row.date===row.endDate?'':row.endDate+' ')+row.endTime;
  return (row.time?'已指定时刻':'仅指定日期')+(row.estimated?'　·　预计 '+row.estimated+' 分钟':'　·　未估时');
}
// Snap to distinct records, including ties. The center is always now.
// Keep space around the orange pin even with hundreds of records.
const gap=0.085;
export function position(index:number,total:number){
  if(!index||!total)return 0;
  return Math.sign(index)*(total===1?0.5:gap+(1-gap)*(Math.abs(index)-1)/(total-1));
}
export function nearest(fraction:number,total:number){
  const offset=Math.min(1,fraction*2-1);
  if(!total||offset<position(1,total)/2)return 0;
  return 1+Math.round(Math.max(0,offset-gap)/(1-gap)*(total-1));
}

// Compare durations only. This does not test all task dependencies or reserve a slot.
export function fittingPlans(slot:RecordPoint|undefined,events:RecordPoint[],now:number){
  if(slot?.kind!=='free'||!slot.end||slot.at==null)return [];
  const start=Math.max(slot.at,Math.ceil(now/60000)*60000);
  return events.filter(plan=>{
    if(plan.kind!=='plan'||plan.at!==null||plan.date!==slot.date||!plan.taskId||!plan.estimated||plan.estimated<=0)return false;
    const finish=start+plan.estimated*60000;
    return finish<=slot.end!&&!events.some(other=>other.taskId===plan.taskId&&(
      other.kind==='busy'||(other.kind==='due'&&(other.at!=null?other.at<finish:other.date!<slot.date!))
    ));
  });
}
