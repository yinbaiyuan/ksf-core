/** Positive app-owned facts only: absence never reconstructs a historical clear. */
import {localDay,need} from './dates.mjs';
export const INBOX_CLEAR_HISTORY='机器/收件箱清空.json';
export function inboxHistory(value){
 if(value==null)return {schemaVersion:1,days:{}};
 need(value.schemaVersion===1&&value.days&&typeof value.days==='object'&&!Array.isArray(value.days),'收件箱清空记录格式不兼容','CORRUPT_RECORD');
 for(const [day,event]of Object.entries(value.days))need(/^\d{4}-\d{2}-\d{2}$/.test(day)&&event&&typeof event.at==='string'&&Number.isFinite(Date.parse(event.at))&&typeof event.timezone==='string'&&typeof event.operationId==='string'&&event.beforeCount>0&&event.afterCount===0,'收件箱清空记录损坏','CORRUPT_RECORD');
 return value;
}
export function clearedInboxHistory(previous,beforeCount,afterCount,timezone,operationId,time=Date.now()){
 if(!(beforeCount>0&&afterCount===0)||!timezone)return null;
 const history=inboxHistory(previous),day=localDay(time,timezone);
 if(history.days[day])return null;
 return {schemaVersion:1,days:{...history.days,[day]:{at:new Date(time).toISOString(),timezone,operationId,beforeCount,afterCount:0}}};
}
export function inboxClearing(store,day){
 const event=inboxHistory(store.json(INBOX_CLEAR_HISTORY)).days[day];
 return {date:day,cleared:!!event,firstClearedAt:event?.at||null,timezone:event?.timezone||null,operationId:event?.operationId||null};
}
export const inboxClearedDates=store=>Object.keys(inboxHistory(store.json(INBOX_CLEAR_HISTORY)).days).sort();
/** Matches active collected tasks, including children whose active root is in Inbox. */
export function inboxTaskCount(tasks){
 const map=new Map(tasks.map(task=>[task.id,task]));let count=0;
 for(const task of tasks){if(task.status!=='active')continue;let current=task;const seen=new Set();while(current?.container?.kind==='task'&&current.status==='active'&&!seen.has(current.id)){seen.add(current.id);current=map.get(current.container.id);}if(current?.status==='active'&&current.container?.kind==='inbox')count++;}
 return count;
}
