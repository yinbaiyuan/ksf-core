import {need,validateDate,epoch,at,addDays,localDay,wallTime} from './dates.mjs';

/** Calendar appointments are intervals or civil all-day ranges; task plans are separate. */
export function appointmentRange(block,tz){
 need(block&&block.start&&block.end,'日程必须填写开始和结束，或设为全天');
 need(block.allDay==null||typeof block.allDay==='boolean','全天设置需要布尔值');
 validateDate(block.start);validateDate(block.end);
 if(block.allDay===true){
  need((block.start.kind==='date')===(block.end.kind==='date'),'全天日程的开始和结束须使用同一种日期类型');
  const start=epoch(block.start,tz),end=epoch(block.end,tz),startDate=localDay(start,tz);
  // Old editors stored clock values even when allDay was checked. Interpret their
  // civil coverage without writing or changing the original source values.
  const endDate=block.end.kind==='date'||wallTime(end,tz).slice(11)==='00:00:00'&&new Date(end).getUTCMilliseconds()===0?localDay(end,tz):addDays(localDay(end,tz),1);
  need(endDate>startDate,'全天日程结束日期须晚于开始日期（保存的结束日期不含当天）');
  return {allDay:true,start:epoch(at(startDate,'00:00',tz),tz),end:epoch(at(endDate,'00:00',tz),tz),startDate,endDate};
 }
 need(block.start.kind!=='date'&&block.end.kind!=='date','定时日程必须填写开始和结束时刻；仅有日期请设为全天');
 const start=epoch(block.start,tz),end=epoch(block.end,tz);need(end>start,'日程结束时间必须晚于开始时间');
 return {allDay:false,start,end};
}
