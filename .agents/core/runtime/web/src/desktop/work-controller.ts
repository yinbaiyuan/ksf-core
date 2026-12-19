import type {AppWindow} from './desktop';
import type {DesktopPreferences,DesktopGroup,WindowTemplate} from '../desktop-model';
import {appSearch} from '../apps/app-services';
import {randomId} from '../random-id';
import {applicationShortcuts,apps} from './registry';
import {mountedWindows,waitForMount} from './window-lifecycle';
import {arrange,desk,homeOf,inflate,fitSavedGaps,seedWork,type BrowserSeed,keyOf,locate,match,planLayout,move,project,reconcile,resizePair,select,shared,template,transaction,type Saved,type Size,type Work} from './work-records';
import {desktopPreferences} from '../instance-preferences';

export const ordinary=(w:AppWindow)=>w.recordId!==undefined||!!apps.find(a=>a.id===w.appId)?.multiInstance;
const installation=(id:string)=>applicationShortcuts().find(a=>a.id===id)?.installationId;
const uid=()=>randomId();
const eventTime=()=>performance.timeOrigin+performance.now();
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
export interface Host{
 prefs:()=>DesktopPreferences; frames:()=>AppWindow[]; replace:(v:AppWindow[])=>void;
 size:()=>Size; nextZ:()=>number; refresh:()=>void;
 foreground:(id:string,focused?:string,reveal?:boolean)=>void; release:(list:AppWindow[])=>void;
 ratio:(id:string,n:number)=>void;
}
export class WorkController {
 host!:Host;
 instance='';
 current='';
 open:string[]=[];
 history:string[]=[];
 state?:Work;
 message='';
 follow='';
 busy=false;
 broken=false;
 ready=false;
 private jobs=new Map<string,Promise<void>>();
 private active=new Map<string,Promise<string>>();
 private cancelled=new Set<string>();
 private scheduled=new Set<string>();
 private saves=new Map<string,Promise<void>>();
 private unsaved=new Map<string,{items:Saved[];add:string[];remove:string[];at:number}>();
 progress=new Map<string,string>();
 retryable=new Set<string>();
 constructor() {}
 notify=(message:string,follow='')=>{this.message=message;this.follow=follow;this.host.refresh();};
 restoring=(id:string)=>this.jobs.has(id);
 fail=(e:unknown)=>{this.notify(e instanceof Error?e.message:'未能保存排列，请核对浏览器存储');};
 frames=(id:string,list=this.host.frames())=>list.filter(w=>ordinary(w)&&w.groupId===id);
 group=(id:string)=>this.host.prefs().groups.find(g=>g.id===id);
 private snapshot(id:string,list?:AppWindow[]){
  return project(this.frames(id,list).map(w=>({...w,installation:w.installation??installation(w.appId)})),this.host.size());
 }
 private async edit(change:(s:Work)=>void,init:(()=>Work)|null=null){
  const updated=await transaction(this.instance,init,change);
  if(!this.state||updated.revision>=this.state.revision)this.state=updated;
  return updated;
 }
 private async exclusive(action:()=>Promise<void>){
  if(this.busy)return;
  this.busy=true;this.host.refresh();
  try{await action();}catch(e){this.fail(e);}finally{this.busy=false;this.host.refresh();}
 }
 private ensure(s:Work,g:DesktopGroup){
  if(s.desks.has(g.id))return;
  const t=g.windowTemplate;
  if(!t){desk(s,g.id);s.pending.delete(g.id);return;}
  if(s.pending.get(g.id)?.templateId!==t.templateId)
   s.pending.set(g.id,{auto:true,templateId:t.templateId,items:match(t,[],uid)});
 }
 async start(instance:string,p:DesktopPreferences,resume?:AppWindow[],active?:string){
  this.instance=instance;
  const next=await this.edit(s=>{
   reconcile(s,p,new Map());
   if(resume){
    if(active&&p.groups.some(g=>g.id===active))select(s,active,true);
    for(const w of resume)if(ordinary(w)){
     // Only a valid controlled hand-off may supply an old runtime identity.
     w.recordId=this.handoff(w.id)??w.id;
     const owner=locate(s,w.recordId);
     if(owner)w.groupId=owner;
     if(!s.open.includes(w.groupId))s.open.push(w.groupId);
    }
    for(const id of new Set(resume.filter(ordinary).map(w=>w.groupId))){
     const items=this.snapshot(id,resume);arrange(s,id,items,items.map(x=>x.recordId));
    }
   }
   for(const g of p.groups)if(s.open.includes(g.id))this.ensure(s,g);
  },()=>seedWork(p,this.seed,!!resume));
  this.open=[...next.open];this.current=next.selected;
  this.ready=true;this.broken=false;
  for(const [id,d] of next.desks)this.host.ratio(id,d.ratio);
  if(resume)this.host.replace(resume);
  this.host.foreground(this.current);this.host.refresh();
 }
 seed?:BrowserSeed;
 private handoff(id:string){
  try{return sessionStorage.getItem('ksf.desk.link:'+this.instance+':'+id)??undefined;}catch{return;}
 }
 remember(){
  try{for(const w of this.host.frames())if(w.recordId)sessionStorage.setItem('ksf.desk.link:'+this.instance+':'+w.id,w.recordId);}catch{}
 }
 async restoreOpen(){
  const queue=this.scheduled=new Set(this.open);
  while(queue.size){
   const id=queue.has(this.current)?this.current:[...queue][0];
   queue.delete(id);
   if(this.open.includes(id))await this.restore(id);
   await pause();
  }
 }
 openPlanned(appId:string){
  const id=this.current;
  if(!this.scheduled.has(id)&&!this.jobs.has(id))return false;
  if(this.frames(id).some(w=>w.appId===appId))return false;
  const items=this.state?.pending.get(id)?.items??this.state?.desks.get(id)?.items??[];
  if(!items.some(w=>w.appId===appId))return false;
  this.scheduled.delete(id);
  void this.restore(id);return true;
 }
 private switchTo(id:string){
  if(id===this.current)return;
  const from=this.current;
  this.history=[from,...this.history.filter(v=>v!==id&&v!==from)].filter(v=>this.open.includes(v));
  this.current=id;this.host.foreground(id);this.host.refresh();
 }
 go(id:string){
  if(!this.group(id)||this.busy||id===this.current)return;
  if(!this.open.includes(id)){
   void this.exclusive(async()=>{
    const group=this.group(id)!;
    await this.edit(s=>{select(s,id,true);this.ensure(s,group);});
    if(!this.group(id))return;
    this.open.push(id);this.switchTo(id);void this.restore(id);
   });return;
  }
  this.switchTo(id);
  if(this.ready){void this.edit(s=>select(s,id)).catch(this.fail);if(this.scheduled.delete(id))void this.restore(id);}
 }
 preference(field:'size'|'auto',value:number|boolean|undefined){
  void this.edit(s=>{if(field==='size')s.size=Number(value);else s.auto=value===undefined?undefined:Boolean(value);}).then(()=>this.host.refresh()).catch(this.fail);
 }
 saveRatio(id:string,value:number){
  const at=eventTime();
  if(this.ready)void this.edit(s=>resizePair(desk(s,id),value,at)).catch(this.fail);
 }
 // Called only on host user actions, never on mount, pagehide or passive resize.
 changed(before:AppWindow[],after:AppWindow[]){
  if(!this.ready)return;
  const groups=new Set([...before,...after].filter(ordinary).map(w=>w.groupId));
  for(const id of groups){
   const old=this.snapshot(id,before),items=this.snapshot(id,after);
   if(JSON.stringify(old)===JSON.stringify(items))continue;
   const add=items.filter(w=>!old.some(x=>x.recordId===w.recordId)).map(w=>w.recordId);
   const remove=old.filter(w=>!items.some(x=>x.recordId===w.recordId)).map(w=>w.recordId);
   for(const r of remove)this.cancelled.add(r);
   const at=eventTime();
   const save=(this.saves.get(id)??Promise.resolve()).then(async()=>{
    const old=this.unsaved.get(id);
    const added=new Set(old?.add),removed=new Set(old?.remove);
    for(const key of add){removed.delete(key);added.add(key);}
    for(const key of remove){added.delete(key);removed.add(key);}
    this.unsaved.set(id,{items,at,add:[...added],remove:[...removed]});
    await this.write(id);
   }).catch(this.fail);
   this.saves.set(id,save);
  }
 }
 private async write(id:string){
  const draft=this.unsaved.get(id);if(!draft)return;
  await this.edit(s=>{
   arrange(s,id,draft.items,draft.add,draft.remove,undefined,draft.at);
   if(draft.remove.length)s.pending.delete(id);
  });
  if(this.unsaved.get(id)===draft)this.unsaved.delete(id);
 }
 private async flush(id:string){
  const save=(this.saves.get(id)??Promise.resolve()).then(()=>this.write(id));
  this.saves.set(id,save.catch(()=>{}));await save;
 }
 async catalog(p:DesktopPreferences){
  if(!this.ready)return;
  const home=homeOf(p),valid=new Set(p.groups.map(g=>g.id));
  const gone=[...new Set([...this.open,...(this.state?.desks.keys()??[])])].filter(id=>!valid.has(id));
  if(!gone.length)return;
  const homeWasOpen=this.open.includes(home);
  const live=new Map(gone.map(id=>[id,this.snapshot(id)]));
  this.open=this.open.filter(id=>valid.has(id));
  const affected=!valid.has(this.current),count=[...live.values()].flat().length;
  if((affected||count||!this.open.length)&&!this.open.includes(home))this.open.push(home);
  this.history=this.history.filter(id=>valid.has(id));
  for(const id of gone){this.progress.delete(id);this.retryable.delete(id);}
  this.host.replace(this.host.frames().map(w=>valid.has(w.groupId)?w:{...w,groupId:home,minimized:ordinary(w)?w.minimized:true}));
  if(affected)this.switchTo(home);
  this.notify(count?'桌面已删除，'+count+' 个窗口已保留在「'+p.groups.find(g=>g.id===home)?.name+'」':'已删除桌面');
  try{await this.edit(s=>reconcile(s,p,live));if(!homeWasOpen&&this.open.includes(home))void this.restore(home);}
  catch{this.notify('当前窗口已保留，排列尚未保存');}
 }
 move(runtime:string,target:string){
  return this.exclusive(async()=>{
   const w=this.host.frames().find(w=>w.id===runtime);
   if(!w||!ordinary(w)||!this.open.includes(target)||!this.group(target))throw Error('目标不可用，窗口仍在原桌面');
   await this.flush(w.groupId);await this.flush(target);
   let mode=w.mode;
   await this.edit(s=>{mode=move(s,keyOf(w),w.groupId,target).mode;});
   if(!this.group(target))return;
   this.host.replace(this.host.frames().map(x=>x.id===runtime?{...x,groupId:target,mode,z:this.host.nextZ()}:x));
   this.host.foreground(this.current);this.notify('已移到「'+this.group(target)?.name+'」',runtime);
  });
 }
 private async publish(next:DesktopPreferences){
  const store=desktopPreferences;
  if(store.getSnapshot().dirty)await store.flush();
  if(store.getSnapshot().dirty)throw Error('请先在设置中处理尚未保存的修改');
  store.update(shared(next));await store.flush();
  const value=store.getSnapshot();
  if(value.dirty||value.status!=='saved')throw Error(value.error||'尚未确认保存结果，请在设置中核对');
 }
 private async publishTemplate(id:string,expected:string|undefined,t:WindowTemplate|undefined,slots:Map<string,string|undefined>){
  const p=this.host.prefs(),g=p.groups.find(x=>x.id===id);
  if(!g||g.windowTemplate?.templateId!==expected)throw Error('默认布局已变化，请重新核对');
  await this.publish({...p,groups:p.groups.map(x=>x.id===id?{...x,windowTemplate:t}:x)});
  await this.edit(s=>{
   const d=s.desks.get(id);s.pending.delete(id);if(!d)return;
   d.templateId=t?.templateId;
   for(const w of d.items)w.slotId=slots.get(w.recordId);
  });
 }
 defaults(id:string,kind:'save'|'clear'){
  return this.exclusive(async()=>{
   const group=this.group(id);if(!group)return;
   await this.flush(id);
   const items=this.snapshot(id).filter(x=>!x.minimized);
   const t=kind==='save'?template(items,this.state?.desks.get(id)?.ratio??.5,uid):undefined;
   await this.publishTemplate(id,group.windowTemplate?.templateId,t,new Map(items.map((w,i)=>[w.recordId,t?.slots[i]?.slotId])));
   this.notify('');
  });
 }
 private existing(item:Saved){return this.host.frames().find(w=>keyOf(w)===item.recordId);}
 private launch(id:string,item:Saved):Promise<string>{
  const ongoing=this.active.get(item.recordId);
  if(ongoing)return ongoing;
  const task=this.mount(id,item).finally(()=>this.active.delete(item.recordId));
  this.active.set(item.recordId,task);return task;
 }
 private async mount(id:string,item:Saved){
  const def=apps.find(a=>a.id===item.appId);
  if(!def?.multiInstance)return def?def.name+' 需更新应用后重试':item.appId+' 不可用';
  if(item.installation&&item.installation!==installation(item.appId))return def.name+' 的安装身份已变化';
  let w=this.existing(item);
  if(w&&w.groupId!==id)return '窗口归属已变化';
  if(w&&mountedWindows.get(w.id)==='failed'){
   this.host.release([w]);w=undefined;
  }
  if(!w){
   const normal=inflate(item.normalRect,this.host.size());
   w={id:'window-'+uid(),recordId:item.recordId,appId:item.appId,groupId:id,installation:installation(item.appId),
    releaseDigest:def.release?.digest,search:appSearch(item.appId,''),bounds:normal,normal,mode:item.mode,z:this.host.nextZ(),minimized:item.minimized};
   this.host.replace([...this.host.frames(),w]);
  }
  const status=def.release?await waitForMount(w.id):'ready';
  return status==='ready'?'':def.name+(status==='failed'?' 启动失败':' 等待启动确认');
 }
 restore(id:string,manual=false){
  const prior=this.jobs.get(id);if(prior)return prior;
  const job=this.run(id,manual).catch(e=>{this.retryable.add(id);this.progress.set(id,'尚未完成，请重试');this.fail(e);}).finally(()=>{this.jobs.delete(id);this.host.refresh();});
  this.jobs.set(id,job);return job;
 }
 private async run(id:string,manual:boolean){
  const g=this.group(id);if(!g||!this.open.includes(id)||!this.ready)return;
  const t=g.windowTemplate;
  const at=eventTime();
  const local=this.snapshot(id);
  if(manual){this.notify('');await this.flush(id);}
  if(manual&&t)await this.edit(s=>{
   s.pending.set(id,{templateId:t.templateId,items:planLayout(s,id,t,local,uid),auto:false});
  });
  const pending=this.state?.pending.get(id);
  const plan=pending&&(manual||pending.auto)?pending:undefined;
  const targets=fitSavedGaps(plan?.items??this.state?.desks.get(id)?.items??[],this.host.size());
  const live=()=>this.open.includes(id)&&!!this.group(id)&&(!plan||this.group(id)?.windowTemplate?.templateId===plan.templateId);
  const errors:string[]=[];let done=0;
  this.retryable.delete(id);
  const progress=()=>{if(manual&&!this.retryable.has(id))this.progress.delete(id);else this.progress.set(id,'已就绪 '+done+' / '+targets.length+(errors.length?' · '+errors.join('、'):''));this.host.refresh();};
  if(targets.length)progress();
  for(let i=0;i<targets.length;i+=2){
   if(!live())return;
   const batch=targets.slice(i,i+2).filter(x=>!this.cancelled.has(x.recordId));
   const launches=batch.map(x=>this.launch(id,x));
   if(!local.length&&!i&&this.current===id)this.host.foreground(id);
   const results=await Promise.all(launches);
   if(!live())return;
   for(const error of results)if(error)errors.push(error);else done++;
   progress();await pause();
  }
  if(!live())return;
  if(done!==targets.length){this.retryable.add(id);progress();return;}
  if(plan&&t){
   const slots=new Map(targets.map(w=>[w.recordId,w]));
   if(targets.some(x=>this.existing(x)?.groupId!==id))throw Error('窗口已变化，请重试');
   const stack=new Map(targets.slice().sort((a,b)=>a.rank-b.rank).map(w=>[w.recordId,this.host.nextZ()]));
   const layout=this.host.frames().map(w=>{
    if(!ordinary(w)||w.groupId!==id)return w;
    const item=slots.get(keyOf(w));
    if(!item)return {...w,minimized:true};
    const normal=inflate(item.normalRect,this.host.size());
    return {...w,normal,bounds:normal,mode:item.mode,z:stack.get(item.recordId)!,minimized:false};
   });
   const items=this.snapshot(id,layout);
   await this.edit(s=>{
    const d=desk(s,id);
    if(s.pending.get(id)?.templateId!==plan.templateId||JSON.stringify(s.pending.get(id)?.items)!==JSON.stringify(plan.items)||!live())throw Error('布局已更新，请重新核对');
    if(targets.some(x=>{const owner=locate(s,x.recordId);return owner&&owner!==id;}))throw Error('窗口已移动，请重试');
    if((d.layoutAt??0)>at)throw Error('排列已变化，请重新应用');
    arrange(s,id,items,targets.map(x=>x.recordId),[],t.splitRatio,at);
    d.templateId=t.templateId;
    for(const item of d.items)item.slotId=slots.get(item.recordId)?.slotId;
    s.pending.delete(id);
   });
   this.host.ratio(id,t.splitRatio);
   this.host.replace(this.host.frames().map(w=>{
    const planned=layout.find(x=>x.id===w.id&&x.groupId===w.groupId);
    if(!planned||w.groupId!==id||!ordinary(w))return w;
    const {normal,bounds,mode,z,minimized}=planned;
    return {...w,normal,bounds,mode,z,minimized};
   }));
  }
  if(pending&&!plan){this.retryable.add(id);this.progress.set(id,'上次布局尚未完成');}
  else this.progress.delete(id);
  if(this.current===id&&(manual||plan))this.host.foreground(id,undefined,manual);
  this.host.refresh();
 }
}
