import {need,date} from './dates.mjs';
const frequencies=['DAILY','WEEKLY','MONTHLY','YEARLY'],days=['SU','MO','TU','WE','TH','FR','SA'];
const fields=new Set(['FREQ','INTERVAL','BYDAY','BYMONTHDAY','BYMONTH','BYSETPOS','WKST','COUNT','UNTIL']);
const invalid=message=>need(false,message,'INVALID_REPETITION');
function ints(value,min,max,nonzero=false){const rows=value.split(',');if(rows.some(x=>!/^[-+]?\d+$/.test(x)||!Number.isSafeInteger(Number(x))||Number(x)<min||Number(x)>max||nonzero&&Number(x)===0))invalid('重复规则的数字范围无效');return [...new Set(rows.map(Number))];}
/** Deliberately bounded calendar RRULE subset; unknown parts are never silently discarded. */
export function parseRepetition(rule){
 if(rule==null)return null;
 need(rule&&typeof rule==='object'&&!Array.isArray(rule)&&typeof rule.ruleString==='string','重复规则需要有效对象','INVALID_REPETITION');
 need(Object.keys(rule).every(k=>['ruleString','method','scheduleType','anchorDateKey','catchUpAutomatically'].includes(k)),'重复规则包含未知属性','INVALID_REPETITION');
 const text=rule.ruleString.trim().replace(/^RRULE:/i,'').toUpperCase();need(text.length>0&&text.length<=2048,'重复规则为空或过长','INVALID_REPETITION');
 const values={};for(const part of text.split(';')){const pair=part.split('=');need(pair.length===2&&pair[0]&&pair[1]&&!Object.hasOwn(values,pair[0]),'重复规则存在空字段或重复字段','INVALID_REPETITION');need(fields.has(pair[0]),'本地暂不支持重复条件：'+pair[0],'UNSUPPORTED_REPETITION');values[pair[0]]=pair[1];}
 need(frequencies.includes(values.FREQ),'本地重复支持日、周、月、年周期','INVALID_REPETITION');
 const interval=values.INTERVAL?ints(values.INTERVAL,1,10000)[0]:1;need(!values.INTERVAL||!values.INTERVAL.includes(','),'重复间隔只能有一个值','INVALID_REPETITION');
 const byDay=values.BYDAY?.split(',').map(value=>{const m=/^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(value);need(m,'重复星期无效','INVALID_REPETITION');const ordinal=m[1]?Number(m[1]):null;need(ordinal==null||ordinal!==0&&Math.abs(ordinal)<=53&&['MONTHLY','YEARLY'].includes(values.FREQ),'此周期不能使用第几个星期','INVALID_REPETITION');if(ordinal&&values.FREQ==='MONTHLY')need(Math.abs(ordinal)<=5,'月内星期序号无效','INVALID_REPETITION');return {day:days.indexOf(m[2]),ordinal};});
 if(values.FREQ==='YEARLY'&&values.BYMONTH&&byDay?.some(d=>d.ordinal&&Math.abs(d.ordinal)>5))invalid('月内星期序号无效');
 const byMonthDay=values.BYMONTHDAY?ints(values.BYMONTHDAY,-31,31,true):null,byMonth=values.BYMONTH?ints(values.BYMONTH,1,12):null,bySetPos=values.BYSETPOS?ints(values.BYSETPOS,-366,366,true):null;
 need(!(byMonthDay&&values.FREQ==='WEEKLY'),'周周期不能使用月份日期条件','INVALID_REPETITION');need(!bySetPos||byDay||byMonthDay||byMonth,'位置条件需要其他日期条件','INVALID_REPETITION');
 const count=values.COUNT?ints(values.COUNT,1,1000000)[0]:null;need(!values.COUNT||!values.COUNT.includes(','),'重复次数只能有一个值','INVALID_REPETITION');need(!(count&&values.UNTIL),'重复次数与结束日期不能同时设置','INVALID_REPETITION');
 let until=null;if(values.UNTIL){const m=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(values.UNTIL);need(m,'重复结束日期格式无效','INVALID_REPETITION');const day=date(m[1]+'-'+m[2]+'-'+m[3]);need(!m[4]||Number(m[4])<24&&Number(m[5])<60&&Number(m[6])<60,'重复结束时刻无效','INVALID_REPETITION');until={day,wall:m[4]?day+'T'+m[4]+':'+m[5]+':'+m[6]:null,utc:!!m[7]};}
 if(values.WKST)need(days.includes(values.WKST),'每周起点无效','INVALID_REPETITION');
 if(rule.method!=null)need(['Fixed','DueDate','DeferUntilDate','None'].includes(rule.method),'重复计算方式无效','INVALID_REPETITION');
 if(rule.scheduleType!=null)need(['Regularly','FromCompletion','None'].includes(rule.scheduleType),'重复计算方式无效','INVALID_REPETITION');
 if(rule.anchorDateKey!=null)need(['DeferDate','PlannedDate','DueDate'].includes(rule.anchorDateKey),'重复依据日期无效','INVALID_REPETITION');
 if(rule.catchUpAutomatically!=null)need(typeof rule.catchUpAutomatically==='boolean','跳过过期重复需要布尔值','INVALID_REPETITION');
 const schedule=rule.scheduleType||(rule.method==='DueDate'||rule.method==='DeferUntilDate'?'FromCompletion':rule.method==='None'?'None':'Regularly'),anchor=({DeferDate:'deferDate',PlannedDate:'plannedDate',DueDate:'dueDate'})[rule.anchorDateKey]||(rule.method==='DeferUntilDate'?'deferDate':'dueDate');
 return {frequency:values.FREQ,interval,byDay,byMonthDay,byMonth,bySetPos,count,until,weekStart:days.indexOf(values.WKST||'MO'),schedule,anchor,catchUp:!!rule.catchUpAutomatically,key:JSON.stringify([Object.entries(values).sort(),schedule,anchor,!!rule.catchUpAutomatically])};
}
