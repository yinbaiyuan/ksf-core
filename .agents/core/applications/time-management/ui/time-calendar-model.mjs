import {weekdayKey} from '../domain/calendar-periods.mjs';
import {addDays,date} from '../domain/dates.mjs';
export const RULE_FIELDS=['name','timezone','effectiveFrom','base','overrides','periods'];
/** SQLite receipts sort object keys; calendar drafts must use the same representation. */
export const calendarValue=value=>JSON.parse(JSON.stringify(value,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item));
export const minuteOf=value=>Number(value.slice(0,2))*60+Number(value.slice(3,5));
export function standardProfileOptions(tt,legacyIds=[]){const names=['周一','周二','周三','周四','周五','周六','周日'],rows=names.map((name,i)=>({value:weekdayKey(i+1),label:name+'的作息'}));for(const value of new Set(legacyIds.filter(Boolean)))if(!rows.some(r=>r.value===value)){const p=tt.base.profiles.find(p=>p.id===value);if(p)rows.push({value,label:p.name+'（原设置）'});}return rows;}
export const slotBounds=s=>[minuteOf(s.start),minuteOf(s.end)+(s.endDayOffset||0)*1440];
export const clockOf=n=>String(Math.floor((n%1440)/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
export function calendarDragRange(columns,anchorColumn,currentColumn,anchor,current){const a=columns.indexOf(anchorColumn),b=columns.indexOf(currentColumn);if(a<0||b<0)return null;const start=Math.max(0,Math.min(1425,anchor,current)),end=Math.min(1440,Math.max(start+15,anchor,current));return {columns:columns.slice(Math.min(a,b),Math.max(a,b)+1),start,end};}
export function moveSlot(slot,start,end){start=Math.max(0,Math.min(1425,Math.round(start/15)*15));end=Math.max(start+15,Math.min(start+1440,Math.round(end/15)*15));return {...slot,start:clockOf(start),end:clockOf(end),endDayOffset:end>=1440?1:0};}
export const weekStart=day=>addDays(day,-((new Date(day+'T12:00Z').getUTCDay()+6)%7));
export const weekdayOf=day=>(new Date(day+'T12:00Z').getUTCDay()+6)%7+1;
export const datePeriodForEdit=(period,scope,id)=>({...period,id,scope,replaces:[...new Set([...(period.replaces||[]),'id:'+period.id])]});
export function dateRange(start,end){date(start);date(end);if(end<start)throw Error('结束日期不能早于开始日期');const count=Math.round((Date.parse(end+'T12:00Z')-Date.parse(start+'T12:00Z'))/86400000)+1;if(count>366)throw Error('一次最多调整366天');return Array.from({length:count},(_,i)=>addDays(start,i));}
export function applyDateTemplate(tt,start,end,profileId,id){const days=dateRange(start,end),set=new Set(days),overrides=tt.overrides.filter(x=>!set.has(x.date));if(profileId)for(const day of days){const old=tt.overrides.find(x=>x.date===day);overrides.push({id:old?.id||id(),date:day,profileId,...(old?.dayType?{dayType:old.dayType}:{}),note:old?.note||''});}return {...tt,overrides:overrides.sort((a,b)=>a.date.localeCompare(b.date))};}
export function resolveSettingsRoute(section,request={}){if(section==='organization')return {page:'projects'};if(section==='projects'||section==='tags')return {page:section};if(section==='views')return {page:null,viewManager:true};if(section==='reviews')return {page:'future',review:true};if(section==='exceptions')return request.busyId?{page:'forecast',busyId:request.busyId}:{page:null,section:'calendar',mode:'exceptions'};return {page:null,section:section==='timetable'?'calendar':['calendar','matching','sync','data'].includes(section)?section:'calendar',...(section==='timetable'?{mode:'weekly'}:{})};}

/** A partial save acknowledges only its fields; legacy appointment drafts remain recoverable. */
export function timetableSubmission(draft,fields){const submitted={...draft.base};for(const field of fields)submitted[field]=draft.value[field];return submitted;}
export const legacyBusyChanges=draft=>draft&&JSON.stringify(draft.value?.busyBlocks)!==JSON.stringify(draft.base?.busyBlocks);
export const periodCategories=[{value:'work',label:'工作'},{value:'study',label:'学习'},{value:'life',label:'生活'}];
export const periodCategoryLabel=value=>periodCategories.find(x=>x.value===value)?.label||'未分类';
