/** Business history is committed by the same store transaction as its object changes. */
import {canonical,clone,hash} from './storage.mjs';
import {need,fail} from './dates.mjs';
export const HISTORY='机器/操作历史.json',HISTORY_FACTS='机器/撤销投影.json',RETRACTIONS='机器/撤回同步.json',SYNC='机器/同步状态.json';
export const entryKey=id=>'机器/操作历史/'+encodeURIComponent(id)+'.json';
export const historyIndex=store=>store.json(HISTORY)||{schemaVersion:1,revision:0,ids:[],cursor:0};
const names={tasks:'任务',projects:'项目',tags:'标签',records:'记录',referenceLists:'参考清单',timetable:'作息',settings:'设置',appointments:'日程',dailyReview:'日复盘',holidays:'节假日订阅',reviews:'项目回顾'};
const actions={create:'新建',update:'修改',complete:'完成',reopen:'恢复',drop:'放弃',move:'移动',organize:'整理',arrange:'安排',schedule:'安排',reschedule:'改期',unschedule:'取消安排',progress:'记录推进',process:'整理',delete:'删除',restore:'恢复删除的',capture:'从清单生成任务',convertProject:'项目转参考清单',save:'保存',cancel:'取消',setAppointment:'设置任务日程',cancelAppointment:'取消任务日程',convertToPlan:'日程转普通计划',mark:'完成',configure:'设置'};
export function historyLabel(op,request){const [kind,action]=op.split('.');if(op==='settings.update')return '修改'+({matching:'匹配偏好',views:'个人视图与重点',connection:'连接设置',organization:'整理设置'}[request.args?.id]||'设置');return (actions[action]||'修改')+(names[kind]||'')}
const business=op=>/^(tasks\.(create|update|complete|reopen|drop|delete|restore|move|organize|arrange|schedule|reschedule|unschedule|progress|process|setAppointment|cancelAppointment|convertToPlan)|projects\.(create|update|delete|restore)|tags\.(create|update|delete|restore)|records\.(create|update)|referenceLists\.(create|update|capture|convertProject)|timetable\.update|settings\.update|appointments\.(save|cancel)|dailyReview\.(save|complete)|reviews\.mark|holidays\.configure)$/.test(op||'');
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const keyed=v=>Array.isArray(v)&&v.every(x=>plain(x)&&typeof x.id==='string')&&new Set(v.map(x=>x.id)).size===v.length;
export const same=(a,b)=>canonical(a)===canonical(b);
const own=(v,k)=>v!=null&&Object.hasOwn(v,k);
const copy=v=>v===undefined?undefined:clone(v);
const state=v=>v===undefined?{exists:false}:{exists:true,value:copy(v)};
const unstate=v=>v.exists?copy(v.value):undefined;
const ignored=k=>k==='modified'||k==='_version';
/** ID-bearing arrays are patched by identity, so unrelated appointments/periods survive. */
export function differences(before,after,path=[]){
 if(same(before,after))return [];
 if(before===undefined&&keyed(after)||after===undefined&&keyed(before))return [{path,before:state(before),after:state(after),keyed:true}];
 if(plain(before)&&plain(after))return [...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>!(path.length===0&&ignored(k))).flatMap(k=>differences(before[k],after[k],[...path,k]));
 if(keyed(before)&&keyed(after)){
  const out=[];for(const id of new Set([...before.map(x=>x.id),...after.map(x=>x.id)])){const a=before.find(x=>x.id===id),b=after.find(x=>x.id===id);out.push(...differences(a,b,[...path,{id,index:(b?after:before).findIndex(x=>x.id===id)}]));}
  const common=before.filter(x=>after.some(y=>y.id===x.id)).map(x=>x.id),next=after.filter(x=>before.some(y=>y.id===x.id)).map(x=>x.id);
  if(!same(common,next))out.push({path:[...path,{order:true}],before:state(before.map(x=>x.id)),after:state(after.map(x=>x.id))});
  return out;
 }
 return [{path,before:state(before),after:state(after)}];
}
function at(value,path){let cur=value;for(const p of path){if(p?.order)return Array.isArray(cur)?cur.map(x=>x.id):undefined;cur=typeof p==='object'?(Array.isArray(cur)?cur.find(x=>x.id===p.id):undefined):cur?.[p];}return cur;}
function setAt(value,path,next){if(!path.length)return copy(next);const [p,...rest]=path;
 if(p?.order){const ids=next||[],items=value||[];return [...ids.map(id=>items.find(x=>x.id===id)).filter(Boolean),...items.filter(x=>!ids.includes(x.id))];}
 if(typeof p==='object'){const items=[...(value||[])],index=items.findIndex(x=>x.id===p.id),v=setAt(index<0?undefined:items[index],rest,next);if(v===undefined){if(index>=0)items.splice(index,1);}else if(index<0)items.splice(Math.min(p.index??items.length,items.length),0,v);else items[index]=v;return items;}
 const result={...(value||{})},v=setAt(result[p],rest,next);if(v===undefined)delete result[p];else result[p]=v;return result;
}
function equivalent(a,b){if(same(a,b))return true;if(plain(a)&&plain(b)&&a.kind==='datetime'&&b.kind==='datetime')return Date.parse(a.value)===Date.parse(b.value);return false;}
function withoutMetadata(v){if(!plain(v))return v;return Object.fromEntries(Object.entries(v).filter(([k])=>!ignored(k)));}
export function applyDifferences(current,changes,direction,details={}){
 let result=copy(current);const from=direction==='undo'?'after':'before',to=direction==='undo'?'before':'after';
 for(const c of changes){const actual=at(result,c.path),expected=unstate(c[from]),next=unstate(c[to]);
  if(c.keyed){need(actual===undefined||keyed(actual),'列表形状已改变，未覆盖','HISTORY_CONFLICT');const merged=applyDifferences(actual||[],differences(unstate(c.before)||[],unstate(c.after)||[]),direction,details);result=setAt(result,c.path,next===undefined&&!merged.length?undefined:merged);continue;}
  // Changes to the same field, including a new dependency on a removed object, never overwrite silently.
  const matches=!c.path.length?equivalent(withoutMetadata(actual),withoutMetadata(expected)):equivalent(actual,expected);
  if(!matches)throw fail('HISTORY_CONFLICT','此步涉及的内容已有新修改，未覆盖。可保留新修改并跳过此步。',{...details,path:c.path,expected:c[from],actual:state(actual)});
  result=setAt(result,c.path,next);
 }
 return result;
}
const machineBusiness=key=>/^机器\/(任务资料来源\/|参考清单来源\.json|参考清单归档\/|对象删除\/|旧执行安排\/)/.test(key);
const syncParts=value=>value?Object.fromEntries(['links','omitted','conflicts'].filter(k=>own(value,k)).map(k=>[k,value[k]])):{};
export function withHistory(store,request,tx,prepare){
 if(!business(request.op)&&!/^sync-(default|drop-date):/.test(request.operationId||''))return prepare(tx)||{};
 const objects=new Map(),machines=new Map(),wrapped={...tx,put:(kind,data,expected)=>{const key=kind+':'+data.id;objects.set(key,{kind,id:data.id,before:objects.has(key)?objects.get(key).before:tx.get(kind,data.id)?.data,after:copy(data)});return tx.put(kind,data,expected);},remove:(kind,id,expected)=>{const key=kind+':'+id;objects.set(key,{kind,id,before:objects.has(key)?objects.get(key).before:tx.get(kind,id)?.data,after:undefined});return tx.remove(kind,id,expected);},machine:(key,value)=>{if(machineBusiness(key)||key===SYNC)machines.set(key,{key,before:machines.has(key)?machines.get(key).before:store.json(key),after:copy(value)});return tx.machine(key,value);}};
 const result=prepare(wrapped)||{};
 if(business(request.op)){
  const rows=[...objects.values()].map(x=>({kind:x.kind,id:x.id,changes:differences(x.before,x.after)})).filter(x=>x.changes.length),machine=[...machines.values()].map(x=>({key:x.key,changes:differences(x.key===SYNC?syncParts(x.before):x.before,x.key===SYNC?syncParts(x.after):x.after)})).filter(x=>x.changes.length);
  if(rows.length||machine.length){const index=historyIndex(store),ids=index.ids.slice(0,index.cursor),id=request.operationId;ids.push(id);const removed=ids.splice(0,Math.max(0,ids.length-100));for(const old of [...removed,...index.ids.slice(index.cursor)])tx.machine(entryKey(old),null);const label=historyLabel(request.op,request);tx.machine(entryKey(id),{id,operationId:id,op:request.op,label,at:new Date().toISOString(),objects:rows,machine});tx.machine(HISTORY,{schemaVersion:1,revision:index.revision+1,ids,cursor:ids.length});result.history={recorded:true,id,label};}
 }else if(/^sync-(default|drop-date):/.test(request.operationId||'')){
  // Adopt only the acknowledged defaults written by our own outbound operation.
  const index=historyIndex(store);for(const id of index.ids){const entry=store.json(entryKey(id));let changed=false;for(const row of entry?.objects||[]){const update=objects.get(row.kind+':'+row.id);if(!update)continue;const creation=row.changes.find(c=>!c.path.length&&!c.before.exists&&c.after.exists);if(creation){creation.after=state(update.after);changed=true;}else for(const c of row.changes){const key=c.path[0];if(key==='dropDate'&&same(at(update.before,c.path),unstate(c.after))){c.after=state(at(update.after,c.path));changed=true;}}}if(changed)tx.machine(entryKey(id),entry);}
 }
 return result;
}
export function historyStatus(store){const index=historyIndex(store),brief=id=>{const e=id&&store.json(entryKey(id));return e?{id:e.id,label:e.label,at:e.at}:null;},undo=brief(index.ids[index.cursor-1]),redo=brief(index.ids[index.cursor]),lease=store.json('机器/活动同步.json'),retired=Object.values(store.json(RETRACTIONS)||{});return {version:hash(index),limit:100,count:index.ids.length,position:index.cursor,canUndo:!!undo,canRedo:!!redo,undo,redo,busy:!!lease,pendingNative:retired.filter(x=>x.phase!=='done').map(x=>({kind:x.kind,id:x.id,state:x.phase,desired:x.desired})),startedWithThisVersion:true};}
