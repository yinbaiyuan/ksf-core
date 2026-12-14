import {HOLIDAY_CACHE,holidayConfiguration,normalizeHolidayYear} from './holiday-model.mjs';
import {calendarConflicts} from './projections.mjs';
import {validateAll} from './model.mjs';
import {need,fail,localDay} from './dates.mjs';
import {clone,hash} from './storage.mjs';

export class HolidayService {
 constructor(app,options={}){this.app=app;this.fetch=options.fetch||globalThis.fetch;this.now=options.now||(()=>Date.now());this.running=new Map();this.checks=new Map();}
 status(cacheOverride){const tt=this.app.repo.get('timetable','personal'),cache=cacheOverride||this.app.repo.store.json(HOLIDAY_CACHE)||{years:{}},all=this.app.repo.all();if(cacheOverride)all.holidayCalendar=cacheOverride;return {conflicts:calendarConflicts(all,localDay(this.now(),tt.data.timezone)),configuration:holidayConfiguration(tt.data),timezone:tt.data.timezone,lastCheckedAt:cache.lastCheckedAt||null,lastUpdatedAt:cache.lastUpdatedAt||null,years:Object.values(cache.years).sort((a,b)=>a.year-b.year).map(r=>({year:r.year,state:r.published?(r.error?'cached':'ready'):(r.error?'error':'unpublished'),dayCount:r.days?.length||0,papers:r.papers||[],lastSuccessAt:r.lastSuccessAt||null,error:r.error||null})),cache};}
 async call(method,input){
  if(method==='holidays.status')return {data:this.status(),versions:{personal:this.app.repo.get('timetable','personal').version}};
  const {operationId,ifMatch,source,...args}=input,request={operationId,op:method,args,...(ifMatch?{ifMatch}:{}),...(source?{source}:{})};
  need(typeof operationId==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(operationId),'订阅更新需要稳定操作编号');
  const previous=this.app.repo.store.receipt(operationId);if(previous){need(previous.payload===hash(request),'同一操作编号对应不同内容','OPERATION_CONFLICT');return {...previous.result,replayed:true};}
  if(method==='holidays.configure')return this.app.repo.store.transaction(request,tx=>{
   const row=tx.get('timetable','personal');need(row.version===ifMatch,'时间表已改变，请重新读取并核对','CONFLICT');need(args.patch&&typeof args.patch==='object','需要订阅设置');
   for(const key of Object.keys(args.patch))need(['enabled','source','offProfileId','workProfileId'].includes(key),'订阅字段不支持：'+key);
   const tt={...row.data,holidaySubscription:{...holidayConfiguration(row.data),...args.patch},modified:new Date(this.now()).toISOString()},all=this.app.repo.all();all.timetable=tt;validateAll(all);tx.put('timetable',tt,row.version);return {data:tt};
  });
  need(method==='holidays.refresh','不支持的订阅操作');
  if(this.running.has(operationId)){const prior=this.running.get(operationId);need(prior.payload===hash(request),'同一操作编号对应不同内容','OPERATION_CONFLICT');return prior.promise;}
  const year=args.year??Number(localDay(this.now(),this.app.repo.get('timetable','personal').data.timezone).slice(0,4)),ongoing=this.checks.get(year);
  const promise=(async()=>{if(ongoing&&!args.force)await ongoing.catch(()=>{});return this.refresh(request,args);})().finally(()=>{this.running.delete(operationId);if(this.checks.get(year)===promise)this.checks.delete(year);});this.checks.set(year,promise);this.running.set(operationId,{payload:hash(request),promise});return promise;
 }
 async readYear(year){
  let error;for(const url of [`https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/${year}.json`,`https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${year}.json`]){
   try{const response=await this.fetch(url,{signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}});if(response.status===404)return {year,published:false,days:[],papers:[]};need(response.ok,'节假日来源暂不可用','SOURCE_UNAVAILABLE');const text=await response.text();need(text.length<=250000,'节假日数据过大','INVALID_HOLIDAY_DATA');return {...normalizeHolidayYear(JSON.parse(text),year),url};}catch(e){error=e;}
  }
  throw fail(error?.code||'SOURCE_UNAVAILABLE',error?.code==='INVALID_HOLIDAY_DATA'?error.message:'网络暂不可用，保留上次成功的节假日数据');
 }
 async refresh(request,args){
  const tt=this.app.repo.get('timetable','personal').data,config=holidayConfiguration(tt),year=args.year??Number(localDay(this.now(),tt.timezone).slice(0,4));need(Number.isSafeInteger(year)&&year>=1901&&year<=2199,'订阅年份无效');need(args.force==null||typeof args.force==='boolean','更新方式无效');
  const cache=this.app.repo.store.json(HOLIDAY_CACHE)||{years:{}},years=[year-1,year,year+1],today=localDay(this.now(),tt.timezone);
  if(!config.enabled||!args.force&&cache.lastCheckedAt&&localDay(Date.parse(cache.lastCheckedAt),tt.timezone)===today&&years.every(y=>cache.years[y]))return this.app.repo.store.transaction(request,()=>({data:{...this.status(),skipped:true}}));
  const records=await Promise.all(years.map(async y=>{try{return {year:y,value:await this.readYear(y)};}catch(e){return {year:y,error:{code:e.code||'SOURCE_UNAVAILABLE',message:e.message}};}}));
  return this.app.repo.store.transaction(request,tx=>{
   const at=new Date(this.now()).toISOString(),next=clone(this.app.repo.store.json(HOLIDAY_CACHE)||{years:{}});next.lastCheckedAt=at;
   for(const r of records){const old=next.years[r.year];if(r.error)next.years[r.year]={year:r.year,published:false,days:[],papers:[],...old,error:r.error};else if(!r.value.published&&old?.published)next.years[r.year]={...old,error:{code:'SOURCE_UNAVAILABLE',message:'暂未读到已发布数据，继续采用上次成功版本'}};else {next.years[r.year]={...r.value,lastSuccessAt:at,error:null};if(r.value.published)next.lastUpdatedAt=at;}}
   tx.machine(HOLIDAY_CACHE,next);return {data:{...this.status(next),updatedYears:records.filter(x=>x.value?.published).map(x=>x.year),failures:records.filter(x=>x.error).map(x=>({year:x.year,...x.error}))}};
  });
 }
}
