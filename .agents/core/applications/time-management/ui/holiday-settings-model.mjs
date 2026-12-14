import {standardSlots} from '../domain/calendar-periods.mjs';
import {standardProfileOptions} from './time-calendar-model.mjs';
import {addDays} from '../domain/dates.mjs';

export function holidayProfileSummary(tt,key){
 if(!key)return '尚未选择';
 const slots=standardSlots(tt,key);
 if(!slots.length)return '未设置推荐时段，按未知处理';
 return slots.map(s=>s.start+'–'+(s.endDayOffset?'次日 ':'')+s.end+(s.purpose?' '+s.purpose:'')).join('；');
}
export function holidayProfileOptions(tt,config){
 return standardProfileOptions(tt,[config.offProfileId,config.workProfileId]);
}
export function holidayMappingError(tt,config){
 const valid=new Set(holidayProfileOptions(tt,config).map(x=>x.value));
 const missing=[['offProfileId','放假日'],['workProfileId','补班日']].filter(([key])=>!valid.has(config[key])).map(([,label])=>label);
 return missing.length?'请先选择'+missing.join('和')+'采用的标准作息。':'';
}
export function standardScheduleDraftChanged(draft){
 if(!draft)return false;
 const weekly=v=>({base:v.base,periods:(v.periods||[]).filter(p=>p.scope.kind==='weekly')});
 return JSON.stringify(weekly(draft.base))!==JSON.stringify(weekly(draft.value));
}
export function holidayActivationState(status,year){
 if(!status)return {label:'正在读取订阅状态',tone:'pending'};
 if(!status.configuration.enabled)return {label:'未启用',tone:'pending'};
 const record=status.years.find(r=>r.year===Number(year));
 if(!record)return {label:'已启用 · 尚未更新',tone:'pending'};
 return {label:({ready:'已生效',cached:'已生效 · 使用缓存',unpublished:'已启用 · 该年待公布',error:'已启用 · 更新失败'})[record.state],tone:record.state==='ready'?'ready':'pending'};
}
export function holidayRefreshMessage(data,year){
 const current=data.years?.find(r=>r.year===Number(year)),failed=data.failures||[];
 if(current?.state==='error')return '更新失败，尚未取得'+year+'年安排。请重试。';
 if(current?.state==='cached')return '更新未完成，继续使用'+year+'年最近成功的缓存。';
 if(current?.state==='unpublished')return year+'年安排待公布，公布后会自动检查。';
 if(failed.length)return '已更新可获取的安排；'+failed.map(x=>x.year+'年').join('、')+'暂未更新。';
 return data.skipped?'今天已检查，继续使用已获取的安排。':'节假日安排已更新，已有任务和日程保持不变。';
}
/** Announcements can include adjacent-year dates; later publications win. */
export function holidayDateGroups(cache,year){
 const days=new Map();
 for(const record of Object.values(cache?.years||{}).sort((a,b)=>a.year-b.year))if(record.published)for(const day of record.days)if(day.date.startsWith(String(year)+'-'))days.set(day.date,day);
 const groups=[];
 for(const day of [...days.values()].sort((a,b)=>a.date.localeCompare(b.date))){
  const last=groups.at(-1);
  if(last&&last.name===day.name&&last.isOffDay===day.isOffDay&&addDays(last.end,1)===day.date){last.end=day.date;last.days.push(day.date);}
  else groups.push({...day,start:day.date,end:day.date,days:[day.date]});
 }
 return groups;
}
