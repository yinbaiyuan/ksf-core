import {date,need,clockMinutes,addDays} from './dates.mjs';
export const PERIOD_CATEGORIES=Object.freeze(['work','study','life']);
export const validatePeriodCategory=value=>need(value==null||PERIOD_CATEGORIES.includes(value),'时段参考分类无效');
const dayNumber=d=>(new Date(d+'T12:00Z').getUTCDay()+6)%7+1;
export const weekdayKey=day=>'weekday:'+day;
export const weekdayFromKey=key=>/^weekday:[1-7]$/.test(key||'')?Number(key.slice(8)):null;
const canonical=value=>JSON.stringify(value,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const sourceKey=(...parts)=>JSON.stringify(parts);
const payload=slot=>{const {id,_period,...rest}=slot;return {...rest,endDayOffset:slot.endDayOffset||0};};
const stored=tt=>tt.periods||[];
/** Old day records are read-only compatibility sources. Equal occurrences across days share one virtual identity. */
function legacyPeriods(tt,kind){
 const superseded=new Set(stored(tt).filter(p=>p.scope.kind===kind).flatMap(p=>p.replaces||[])),groups=new Map();
 const rows=kind==='weekly'?Array.from({length:7},(_,i)=>{const day=i+1,profile=tt.base.profiles.find(p=>p.id===tt.base.weekly[day]);return {day,slots:profile?.slots||[],owner:profile?.id};}):tt.overrides.filter(o=>o.slots||o.profileId).map(o=>({day:o.date,owner:o.id,slots:o.slots||tt.base.profiles.find(p=>p.id===o.profileId)?.slots||[]}));
 for(const row of rows){const occurrences=new Map();for(const slot of row.slots){const ref=sourceKey(kind,row.day,row.owner,slot.id);if(superseded.has(ref))continue;const value=payload(slot),signature=canonical(value),ordinal=occurrences.get(signature)||0;occurrences.set(signature,ordinal+1);const key=signature+'#'+ordinal;if(!groups.has(key))groups.set(key,{...value,id:'legacy:'+sourceKey(kind,row.owner,slot.id),scope:{kind,days:[]},state:'active',replaces:[],legacy:true});const group=groups.get(key);group.scope.days.push(row.day);group.replaces.push(ref);}}
 return [...groups.values()];
}
export function calendarPeriods(tt){return [...legacyPeriods(tt,'weekly'),...legacyPeriods(tt,'dates'),...stored(tt).filter(p=>p.state!=='cancelled')];}
export const periodMatches=(p,day)=>p.scope.days.includes(p.scope.kind==='weekly'?dayNumber(day):day);
export const periodSlot=p=>{const {legacy,state,replaces,scope,...slot}=p;return {...slot,_period:p};};
export function standardDay(tt,day){const periods=calendarPeriods(tt).filter(p=>p.scope.kind==='weekly'&&p.scope.days.includes(day));return {known:periods.length>0,slots:periods.map(periodSlot),periods};}
export function inheritedProfileSlots(tt,key,day){if(weekdayFromKey(key))return standardSlots(tt,key);return (tt.base.profiles.find(p=>p.id===key)?.slots||[]).map(s=>{const ref=sourceKey('inherited',day,key,s.id);return periodSlot({...payload(s),id:'legacy:'+ref,scope:{kind:'dates',days:[day]},state:'active',replaces:[ref],legacy:true});});}
export function standardSlots(tt,key){const day=weekdayFromKey(key);return day?standardDay(tt,day).slots:tt.base.profiles.find(p=>p.id===key)?.slots||[];}
/** Date-scoped objects replace their own source only on the dates they cover. */
export function datePeriodSlots(tt,day,baseSlots){const relevant=stored(tt).filter(p=>p.scope.kind==='dates'&&p.scope.days.includes(day)),suppressed=new Set(relevant.flatMap(p=>p.replaces||[]));const remaining=baseSlots.filter(s=>!suppressed.has('id:'+s.id)&&!(s._period?.replaces||[]).some(ref=>suppressed.has(ref)));const extra=calendarPeriods(tt).filter(p=>!p.legacy&&p.scope.kind==='dates'&&p.scope.days.includes(day));return [...remaining,...extra.map(periodSlot)];}
export function overridePeriodSlots(tt,day){return calendarPeriods(tt).filter(p=>p.scope.kind==='dates'&&p.legacy&&p.scope.days.includes(day)).map(periodSlot);}
export function putCalendarPeriod(tt,period,patch={},scope=period.scope,id=period.id){const {legacy,_period,...value}=period;const next={...value,...patch,id,scope,state:'active'};return {...tt,periods:[...stored(tt).filter(p=>p.id!==id),next]};}
export function removeCalendarPeriod(tt,period){const next=putCalendarPeriod(tt,period);return {...next,periods:next.periods.map(p=>p.id===period.id?{...p,state:'cancelled'}:p)};}
export function dateScope(from,to){date(from);date(to);need(from<=to,'结束日期不能早于开始日期');const days=[];for(let d=from;d<=to;d=addDays(d,1)){need(days.length<366,'一次最多设置366天');days.push(d);}return {kind:'dates',days};}
export function validateCalendarPeriods(tt){if(tt.periods==null)return;need(Array.isArray(tt.periods),'跨日期时段需要列表');const ids=new Set();for(const p of tt.periods){need(p&&typeof p.id==='string'&&p.id&&!ids.has(p.id),'跨日期时段ID重复或缺失');ids.add(p.id);need(['active','cancelled'].includes(p.state),'跨日期时段状态无效');need(p.scope&&['weekly','dates'].includes(p.scope.kind)&&Array.isArray(p.scope.days)&&p.scope.days.length>0&&p.scope.days.length<=(p.scope.kind==='weekly'?7:366)&&new Set(p.scope.days).size===p.scope.days.length,'跨日期范围无效');for(const d of p.scope.days)if(p.scope.kind==='weekly')need(Number.isInteger(d)&&d>=1&&d<=7,'星期无效');else date(d);const start=clockMinutes(p.start),end=clockMinutes(p.end)+(p.endDayOffset||0)*1440;need(start<1440&&end>start&&end-start<=1440&&[0,1].includes(p.endDayOffset||0),'跨日期时段的起止时间无效');need(typeof p.purpose==='string','推荐活动需要文字');validatePeriodCategory(p.category);need(p.availability===undefined||[null,'available','reserved','unavailable'].includes(p.availability),'历史时段性质无效');need(p.replaces==null||Array.isArray(p.replaces)&&p.replaces.every(x=>typeof x==='string'),'旧时段来源无效');}}
