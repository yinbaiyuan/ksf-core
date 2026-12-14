import {weekdayFromKey} from './calendar-periods.mjs';
import {need,date} from './dates.mjs';

export const HOLIDAY_CACHE='机器/中国节假日.json';
export const holidayConfiguration=tt=>({enabled:false,source:'holiday-cn',offProfileId:null,workProfileId:null,...tt.holidaySubscription});

export function validateHolidayConfiguration(tt){
 if(!tt.holidaySubscription)return;
 const c=holidayConfiguration(tt),ids=new Set(tt.base.profiles.map(p=>p.id));
 need(typeof c.enabled==='boolean'&&c.source==='holiday-cn','节假日订阅设置无效');
 for(const key of ['offProfileId','workProfileId'])need(c[key]==null||ids.has(c[key])||weekdayFromKey(c[key]),'节假日引用的作息模板不存在');
 need(!c.enabled||c.offProfileId&&c.workProfileId,'请先选择放假和补班采用的作息模板');
}

export function normalizeHolidayYear(value,year){
 need(value&&value.year===year&&Array.isArray(value.papers)&&Array.isArray(value.days),'节假日数据格式无效','INVALID_HOLIDAY_DATA');
 need(value.days.length<=400&&value.papers.length<=30,'节假日数据超出合理范围','INVALID_HOLIDAY_DATA');
 const papers=value.papers.map(url=>{let u;try{u=new URL(url);}catch{}need(u&&['https:','http:'].includes(u.protocol)&&(u.hostname==='gov.cn'||u.hostname.endsWith('.gov.cn')),'节假日缺少政府公告来源','INVALID_HOLIDAY_DATA');return u.href;});
 const seen=new Set(),days=value.days.map(d=>{date(d.date);need(Math.abs(Number(d.date.slice(0,4))-year)<=1&&typeof d.isOffDay==='boolean'&&typeof d.name==='string'&&d.name.length<=100&&!seen.has(d.date),'节假日日期或性质无效','INVALID_HOLIDAY_DATA');seen.add(d.date);return {date:d.date,name:d.name,isOffDay:d.isOffDay};}).sort((a,b)=>a.date.localeCompare(b.date));
 return {year,papers,days,published:papers.length>0};
}

/** A later year's announcement may amend December in the previous calendar year. */
export function holidayForDate(tt,cache,day){
 const config=holidayConfiguration(tt);if(!config.enabled)return null;
 for(const record of Object.values(cache?.years||{}).sort((a,b)=>b.year-a.year)){
  if(!record.published)continue;const item=record.days.find(x=>x.date===day);if(item)return {...item,profileId:item.isOffDay?config.offProfileId:config.workProfileId,dayType:item.isOffDay?'holiday':'makeup',papers:record.papers,publicationYear:record.year};
 }
 return null;
}
