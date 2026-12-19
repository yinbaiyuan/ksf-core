import {snapGap} from './snap-layout.ts';
import {gridDividers} from './snap-dividers.ts';
import type {Bounds,DesktopPreferences,DesktopSlot,WindowTemplate} from '../desktop-model.ts';

export type Size=Pick<Bounds,'width'|'height'>;
export type Frame={id:string;groupId:string;appId:string;normal:Bounds;mode:DesktopSlot['mode'];minimized:boolean;z:number;recordId?:string;installation?:string};
export type Saved=Omit<DesktopSlot,'slotId'> & {recordId:string;minimized:boolean;installation?:string;slotId?:string};
export type Desk={revision:number;layoutAt?:number;ratioAt?:number;ratio:number;items:Saved[];templateId?:string};
export type Work={
 schema:1;revision:number;open:string[];selected:string;size:number;auto?:boolean;
 desks:Map<string,Desk>;removed:Set<string>;transferred?:Map<string,Set<string>>;
 pending:Map<string,{templateId:string;items:Saved[];auto:boolean}>;
};
export const keyOf=(w:Frame)=>w.recordId??w.id;
export const homeOf=(p:DesktopPreferences)=>p.groups.find(g=>g.id===p.defaultDesktopId)?.id??p.groups[0].id;
export function shared(p:DesktopPreferences):DesktopPreferences{
 const home=homeOf(p);
 // Compatibility fields are constant on the wire. Page selection and size stay local.
 return {...p,version:4,activeGroupId:home,defaultDesktopId:home,
   ...(p.dock?{dock:{...p.dock,iconSize:44}}:{}),
   ...(p.shortcuts&&!p.groups.some(g=>g.id===p.shortcuts?.homeGroupId)?{shortcuts:{...p.shortcuts,homeGroupId:home}}:{})};
}
export function initial(p:DesktopPreferences,legacy=false):Work{
 const selected=legacy?p.activeGroupId:homeOf(p);
 return {schema:1,revision:0,open:legacy?p.groups.map(g=>g.id):[selected],selected,
  size:legacy?p.dock?.iconSize??44:44,desks:new Map(),pending:new Map(),removed:new Set()};
}
// Capture only the old browser's selection, known IDs and icon size before
// configuration refresh replaces its cache with the server's v4 projection.
export type BrowserSeed={ids:string[];selected:string;size?:number};
export function browserSeed(storage:Pick<Storage,'getItem'>):BrowserSeed|undefined{
 for(const key of ['ksf.config.cache.desktop.v1','ksf.workbench.desktop.v3','ksf.workbench.desktop.v2','ksf.workbench.desktop.v1']){
  try{
   const raw=JSON.parse(storage.getItem(key)??'null');
   const v=key.startsWith('ksf.config.')?raw?.domain==='desktop'?raw.value:null:raw;
   if(!v)continue;
   if(v.version===4)return;
   if(v.version===1&&Array.isArray(v.layout))return {ids:['home'],selected:'home'};
   if(![2,3].includes(v.version)||!Array.isArray(v.groups))continue;
   const ids:string[]=v.groups.map((g:{id:string})=>g.id);
   if(!ids.length||!ids.every(id=>typeof id==='string'&&id.length>0)||!ids.includes(v.activeGroupId))continue;
   const n=v.dock?.iconSize;
   return {ids,selected:v.activeGroupId,size:Number.isInteger(n)&&n>=28&&n<=72?n:undefined};
  }catch{/* Ignore malformed legacy data. Never import its application payload. */}
 }
}
export function seedWork(p:DesktopPreferences,seed?:BrowserSeed,handoff=false){
 const s=initial(p,handoff);
 if(!seed)return s;
 const ids=p.groups.map(g=>g.id).filter(id=>seed.ids.includes(id));
 if(!ids.length)return s;
 s.selected=ids.includes(seed.selected)?seed.selected:homeOf(p);
 s.open=Array.from(new Set([...(handoff?s.open:ids),s.selected]));
 s.size=seed.size??(p.version===3?p.dock?.iconSize:undefined)??44;
 return s;
}
export function rect(b:Bounds,area:Size):Bounds{
 const width=Math.min(1,b.width/area.width),height=Math.min(1,b.height/area.height);
 return {x:Math.max(0,Math.min(1-width,b.x/area.width)),y:Math.max(0,Math.min(1-height,b.y/area.height)),width,height};
}
export function inflate(b:Bounds,a:Size){
 return {x:Math.round(b.x*a.width),y:Math.round(b.y*a.height),width:Math.max(1,Math.round(b.width*a.width)),height:Math.max(1,Math.round(b.height*a.height))};
}
// Saved rectangles are proportional. Recenter both sides of a shared edge
// on restore, including wider gutters from earlier releases. Keep the source
// records untouched until the user edits the layout.
export function fitSavedGaps(items:Saved[],area:Size):Saved[]{
 if(items.length<2||!area.width||!area.height)return items;
 const gap=snapGap(area);
 const stack=items.map(w=>({id:w.recordId,mode:'normal',bounds:inflate(w.normalRect,area),z:w.rank})).sort((a,b)=>b.z-a.z);
 const adjusted=new Map<string,Bounds>();
 for(const line of gridDividers(stack,area)){
  if(line.gap===gap)continue;
  const axis=line.axis, length=axis==='x'?'width':'height';
  const edge=Math.round(line.edge+(line.gap-gap)/2);
  for(const w of line.before){
   const b=adjusted.get(w.id)??w.bounds;
   adjusted.set(w.id,{...b,[length]:edge-b[axis]});
  }
  for(const w of line.after){
   const b=adjusted.get(w.id)??w.bounds;
   adjusted.set(w.id,{...b,[axis]:edge+gap,[length]:b[axis]+b[length]-edge-gap});
  }
 }
 if(!adjusted.size)return items;
 return items.map(w=>{
  const b=adjusted.get(w.recordId);
  return b&&b.width>0&&b.height>0?{...w,normalRect:rect(b,area)}:w;
 });
}
export function project(frames:Frame[],area:Size):Saved[]{
 return frames.slice().sort((a,b)=>a.z-b.z).map((w,rank)=>({
  recordId:keyOf(w),appId:w.appId,normalRect:rect(w.normal,area),mode:w.mode,minimized:w.minimized,rank,
  ...(w.installation?{installation:w.installation}:{})
 }));
}
export function template(items:Saved[],splitRatio:number,uid:()=>string):WindowTemplate{
 const slots=items.filter(w=>!w.minimized).map(({appId,normalRect,mode},rank)=>({slotId:uid(),appId,normalRect,mode,rank}));
 if(!slots.length)throw Error('没有可保存的可见普通窗口');
 return {templateId:uid(),slots,splitRatio};
}
export function match(t:WindowTemplate,pool:Saved[],uid:()=>string):Saved[]{
 const free=new Set(pool.slice().sort((a,b)=>b.rank-a.rank));
 const slots=t.slots.slice().sort((a,b)=>a.rank-b.rank);
 const result=new Map<string,Saved>();
 // Reserve every original window before any fallback consumes a same-app slot.
 for(const exact of [true,false])for(const slot of slots){
  if(result.has(slot.slotId))continue;
  const w=[...free].find(w=>w.appId===slot.appId&&(!exact||w.slotId===slot.slotId));
  if(w)free.delete(w);
  if(w||!exact)result.set(slot.slotId,{...slot,recordId:w?.recordId??uid(),minimized:false,...(w?.installation?{installation:w.installation}:{})});
 }
 return slots.map(slot=>result.get(slot.slotId)!);
}
// Preview and execution must reserve the same instances, including minimized ones.
export function planLayout(s:Work,id:string,t:WindowTemplate,local:Saved[],uid:()=>string){
 const d=s.desks.get(id),old=s.pending.get(id);
 const pool:Saved[]=local.filter(w=>locate(s,w.recordId)===id).map(w=>({...w,
  slotId:d?.templateId===t.templateId?d.items.find(x=>x.recordId===w.recordId)?.slotId:undefined}));
 if(old?.templateId===t.templateId)for(const w of old.items)if(!pool.some(x=>x.recordId===w.recordId))pool.push(w);
 return match(t,pool,uid);
}
export function layoutChanges(local:Saved[],targets:Saved[],area:Size,ratio:number,splitRatio:number){
 const visible=local.filter(w=>!w.minimized);
 const minimize=visible.filter(w=>!targets.some(t=>t.recordId===w.recordId)).length;
 const launch=targets.filter(t=>!local.some(w=>w.recordId===t.recordId)).length;
 const same=visible.length===targets.length&&targets.every((t,i)=>{
  const w=visible[i];
  if(w.recordId!==t.recordId||w.mode!==t.mode)return false;
  if(t.mode==='max')return true;
  if(t.mode!=='normal')return Math.round(ratio*area.width)===Math.round(splitRatio*area.width);
  const a=inflate(w.normalRect,area),b=inflate(t.normalRect,area);
  return a.x===b.x&&a.y===b.y&&a.width===b.width&&a.height===b.height;
 });
 return {same,minimize,launch};
}
export function pairSize(area:Size,ratio:number,left:Size,right:Size){
 const width=area.width-snapGap(area);
 if(width<left.width+right.width||area.height<Math.max(left.height,right.height))return null;
 return Math.max(left.width,Math.min(width-right.width,Math.round(width*ratio)))/width;
}
export function desk(s:Work,id:string){
 if(s.removed.has(id))throw Error('桌面已删除');
 const d:Desk=s.desks.get(id)??{revision:0,ratio:.5,items:[]};s.desks.set(id,d);return d;
}
export function locate(s:Work,id:string){
 for(const [group,d] of s.desks)if(d.items.some(w=>w.recordId===id))return group;
}
export function select(s:Work,id:string,reopen=false){
 if(s.removed.has(id))throw Error('桌面已删除');
 if(!s.open.includes(id)){if(!reopen)return;s.open.push(id);}
 s.selected=id;
}
function touch(d:Desk){d.revision++;d.items.forEach((w,i)=>w.rank=i);}
// Membership is changed by an explicit command only. An older page may omit
// a newly received member, or still display a window already moved elsewhere.
export function resizePair(d:Desk,value:number,at:number){
 if(at<(d.ratioAt??0))return;
 d.ratio=value;d.ratioAt=at;d.revision++;
}
// Capture time at the UI event, before any delayed queue or IDB open.
// Late membership deltas still count, but cannot replace a newer arrangement.
export function arrange(s:Work,id:string,items:Saved[],add:string[]=[],remove:string[]=[],ratio?:number,at?:number){
 const d=desk(s,id),old=new Map(d.items.map(w=>[w.recordId,w]));
 if(at!==undefined&&at<(d.layoutAt??0)){
  const additions=items.filter(x=>add.includes(x.recordId)&&!locate(s,x.recordId));
  d.items=d.items.filter(x=>!remove.includes(x.recordId)).concat(additions);
  if(ratio!==undefined)resizePair(d,ratio,at);
  touch(d);return;
 }
 if(at!==undefined)d.layoutAt=at;
 const next:Saved[]=[];
 for(const item of items){
  const prev=old.get(item.recordId);
  if(!prev&&(!add.includes(item.recordId)||locate(s,item.recordId)))continue;
  next.push({...item,slotId:prev?.slotId});old.delete(item.recordId);
 }
 d.items=[...next,...[...old.values()].filter(w=>!remove.includes(w.recordId))];
 if(ratio!==undefined)resizePair(d,ratio,at??d.ratioAt??0);
 touch(d);
}
export function move(s:Work,record:string,from:string,to:string){
 if(from===to||!s.open.includes(to)||locate(s,record)!==from)throw Error('目标或窗口归属已变化，请刷新后核对');
 const a=desk(s,from),b=desk(s,to),w=a.items.splice(a.items.findIndex(x=>x.recordId===record),1)[0];
 delete w.slotId;
 if((w.mode==='left'||w.mode==='right')&&b.items.some(x=>x.mode===w.mode&&!x.minimized))w.mode='normal';
 b.items.push(w);touch(a);touch(b);s.pending.delete(from);s.pending.delete(to);
 return w;
}
export function reconcile(s:Work,p:DesktopPreferences,live:Map<string,Saved[]>){
 const ids=new Set(p.groups.map(g=>g.id)),home=homeOf(p);
 const gone=new Set([...s.open,...s.desks.keys(),...s.pending.keys(),...live.keys()].filter(id=>!ids.has(id)));
 for(const id of gone){
  const incoming=live.get(id)??[];
  s.open=s.open.filter(x=>x!==id);
  if(s.selected===id||incoming.length||!s.open.length){
   if(!s.open.includes(home))s.open.push(home);
   if(s.selected===id)s.selected=home;
  }
  s.removed.add(id);s.desks.delete(id);s.pending.delete(id);
  // Another tab may deliver the same migration after the user has already
  // closed the received window. Only transfer each live identity once.
  const transfers=s.transferred??=new Map<string,Set<string>>();
  const handled=transfers.get(id)??new Set<string>();
  for(const item of incoming){
   if(handled.has(item.recordId))continue;
   handled.add(item.recordId);
   if(locate(s,item.recordId))continue;
   const target=desk(s,home);target.items.push({...item,slotId:undefined});touch(target);
  }
  if(handled.size)transfers.set(id,handled);
 }
}
export function validateWork(w:Work){
 if(w?.schema!==1||w.transferred!==undefined&&!(w.transferred instanceof Map)||!(w.desks instanceof Map)||!(w.pending instanceof Map)||!(w.removed instanceof Set)
  ||!Array.isArray(w.open)||!w.open.includes(w.selected)||new Set(w.open).size!==w.open.length||!Number.isSafeInteger(w.revision))
  throw Error('未能读取上次排列，原记录已保留');
 for(const id of w.open)if(typeof id!=='string'||!id||w.removed.has(id))throw Error('桌面打开记录无效');
 for(const d of w.desks.values())if(![d.layoutAt??0,d.ratioAt??0].every(Number.isFinite))throw Error('排列时间无效');
 const seen=new Set<string>();
 for(const [id,plan] of w.pending){
  if(!plan?.templateId||typeof plan.auto!=='boolean'||!Array.isArray(plan.items)||!plan.items.length||
    plan.items.some(item=>!item.slotId||item.minimized||!!locate(w,item.recordId)&&locate(w,item.recordId)!==id))throw Error('布局计划损坏，未覆盖原排列');
 }
 for(const [id,d] of [...w.desks,...Array.from(w.pending,([id,plan])=>[id,{ratio:.5,items:plan.items}] as const)]){
  const checkingPlan=w.pending.get(id)?.items===d.items;
  const keys=checkingPlan?new Set<string>():seen;
  if(w.removed.has(id)||!Number.isFinite(d.ratio)||d.ratio<=0||d.ratio>=1||!Array.isArray(d.items))throw Error('桌面记录无效');
  for(const x of d.items){
   const b=x.normalRect;
   if(!x.recordId||keys.has(x.recordId)||!x.appId||!['normal','left','right','max'].includes(x.mode)||
    ![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<=0||b.height<=0||b.x<0||b.y<0||b.x+b.width>1.000001||b.y+b.height>1.000001)
    throw Error('窗口记录损坏，未覆盖原排列');
   keys.add(x.recordId);
  }
 }
}
// One aggregate per instance. All membership and geometry changes share the
// same IDB transaction. No server request or debounce inside the transaction.
export function transaction(key:string,init:(()=>Work)|null,edit:(w:Work)=>void):Promise<Work>{
 return new Promise((resolve,reject)=>{
  if(!key)throw Error('尚未确认实例身份');
  const request=indexedDB.open('ksf-desktop-work-v1',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('workspace');
  request.onerror=()=>reject(Error('无法打开浏览器存储，未覆盖上次排列'));
  request.onsuccess=()=>{
   const db=request.result;
   try{
    const tx=db.transaction('workspace','readwrite'),store=tx.objectStore('workspace'),get=store.get(key);
    let result:Work,error:unknown,read=false;
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(error??(read?(tx.error??Error('排列未保存')):Error('未能读取上次排列，原记录已保留')));
    get.onsuccess=()=>{
     read=true;
     try{
      if(get.result===undefined&&!init)throw Error('浏览器记录已移除，请重新打开工作台');
      result=get.result===undefined?init!():get.result;
      validateWork(result);edit(result);validateWork(result);result.revision++;
      store.put(result,key);
     }catch(e){error=e;tx.abort();}
    };
   }finally{db.close();}
  };
 });
}
