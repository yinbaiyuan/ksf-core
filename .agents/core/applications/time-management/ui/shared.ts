export type Data=Record<string,any>;
export const operationId=()=> 'ui-'+crypto.randomUUID();
export const source={type:'user',statement:'本人通过时间管理应用操作'};
export class AppError extends Error{constructor(public code:string,message:string,public details?:any){super(message);}}
export async function invoke(sdk:any,method:string,input:Data={}){const out=await sdk.call(method,input);if(out?.ok!==true)throw new AppError(out?.errors?.[0]?.code||'INVALID_RESPONSE',out?.errors?.[0]?.message||'没有收到可核对的回执',out?.errors?.[0]?.details);return out;}
export const today=(tz='Asia/Shanghai')=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const shiftDay=(s:string,n:number)=>new Date(Date.parse(s+'T12:00Z')+n*86400000).toISOString().slice(0,10);
export const monday=(s:string)=>shiftDay(s,-((new Date(s+'T12:00Z').getUTCDay()+6)%7));
export const duration=(n:any)=>n==null?'未知':`${n<0?'−':''}${Math.floor(Math.abs(n)/60)?Math.floor(Math.abs(n)/60)+'小时':''}${Math.abs(n)%60||!n?Math.round(Math.abs(n)%60)+'分':''}`;
export const dayLabel=(s:string)=>new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long',timeZone:'UTC'}).format(new Date(s+'T12:00Z'));
export function localText(v:any,tz='Asia/Shanghai'){if(!v)return '';if(v.kind!=='datetime')return v.value;const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(v.value)).map(x=>[x.type,x.value]));return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;}
export function absolute(value:string,tz:string){let guess=Date.parse(value+'Z');for(let i=0;i<6;i++){const actual=Date.parse(localText({kind:'datetime',value:new Date(guess).toISOString()},tz)+'Z'),target=Date.parse(value+'Z');if(actual===target)return {kind:'datetime',value:new Date(guess).toISOString(),timeZone:tz};guess+=target-actual;}throw new AppError('INVALID_INPUT','该时区不存在这个时刻，请调整输入');}
export const datesEqual=(a:any,b:any)=>JSON.stringify(a??null)===JSON.stringify(b??null);
export function tagPath(id:string,tags:Data[]){const chain=[],seen=new Set();let t=tags.find(t=>t.id===id);while(t&&!seen.has(t.id)){seen.add(t.id);chain.unshift(t.name);const parentId=t.parentId;t=tags.find(x=>x.id===parentId);}return chain.join(' / ');}
export const dateSummary=(v:any,tz:string)=>localText(v,tz).replace('T',' ').slice(0,v?.kind==='date'?10:16);
export const statusLabel:Data={active:'进行中',onHold:'搁置',completed:'已完成',dropped:'已放弃'};
export function containerName(task:Data,w:Data){const c=task.container;if(c.kind==='inbox')return '待分配';return (c.kind==='project'?w.projects:w.tasks)?.find((x:Data)=>x.id===c.id)?.name||'归属任务';}
