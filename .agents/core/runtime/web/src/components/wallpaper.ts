import {useEffect,useState,useSyncExternalStore} from 'react';
import {defaultWallpaper as initial,wallpapers} from './wallpaper-catalog';

import {desktopPreferences} from '../instance-preferences';
import {currentGroup} from '../desktop-model';
import {bindWallpaperStore,database,type Choices,finishJob,readWallpaper,saveChoice,removeEntry,type Entry,type Job} from './wallpaper-store';
import {generateBackground} from './wallpaper-ai';
export type Wallpaper={id:string;label:string;url:string;thumbnail:string};
type State={deskId?:string;choices:Choices;gallery:Entry[];progress:string;job?:Job;current:Wallpaper;ready:boolean;pending:string;error:string};
let state:State={choices:new Map(),gallery:[],progress:'',current:initial,ready:false,pending:'',error:''};
const listeners=new Set<()=>void>();
const getSnapshot=()=>state;
function publish(update:Partial<State>){
 state={...state,...update};
 listeners.forEach(notify=>notify());
}
const subscribe=(notify:()=>void)=>{listeners.add(notify);return()=>{listeners.delete(notify);};};

let version=0;
let channel:BroadcastChannel|undefined;
function release(image:Wallpaper){if(image.url.startsWith('blob:'))URL.revokeObjectURL(image.url);}
function displayFallback(error:string){
 const previous=state.current;
 publish({current:initial,ready:true,pending:'',error});
 requestAnimationFrame(()=>release(previous));
}
async function display(value:unknown,ticket:number,entry?:Entry){
 if(ticket!==version)return;
 const url=value instanceof Blob?URL.createObjectURL(value):'';
 const next=entry&&url?{...entry,url}:url?{id:'local',label:'本地图片',url,thumbnail:url}:wallpapers.find(item=>item.id===value)??initial;
 if(next===state.current&&state.ready){publish({ready:true,pending:'',error:''});return true;}
 const image=new Image();
 image.src=next.url;
 try{await image.decode();}catch{
  release(next);
  if(ticket===version)displayFallback('图片加载失败，请重新选择。');
  return false;
 }
 if(ticket!==version){release(next);return false;}
 const previous=state.current;
 publish({current:next,ready:true,pending:'',error:''});
 requestAnimationFrame(()=>release(previous));
 return true;
}
let groupId='',selectedDesk='';
export function selectWallpaperDesk(id:string,instance:string,legacy:boolean){
 if(!selectedDesk){
  bindWallpaperStore(instance,legacy);
  try{channel=new BroadcastChannel(database);channel.onmessage=()=>void restore();}catch{/* Single-tab use. */}
 }
 selectedDesk=id;syncDesktop();
}
let confirmed='';
async function restore(resume=true,ids?:string[]){
 if(!groupId)return;
 const ticket=++version;
 try{
  const {active,choices,gallery,entry,photo,job}=await readWallpaper(groupId,ids);
  if(ticket!==version)return;
  publish({choices,gallery,job});
  await display(photo?.result??active,ticket,entry);
  if(resume&&job&&ticket===version&&!state.progress)void generateWallpaper();
 }catch{
  if(ids)confirmed='';
  if(ticket===version)displayFallback('无法读取浏览器中的背景，请检查网站存储权限。');
 }
}
function syncDesktop(){
 const {ready,value,status,dirty}=desktopPreferences.getSnapshot();
 if(!ready||!selectedDesk)return;
 const next=value.groups.some(g=>g.id===selectedDesk)?selectedDesk:currentGroup(value).id;
 const ids=value.groups.map(group=>group.id);
 const key=JSON.stringify(ids);
 const reconcile=!dirty&&(status==='saved'||status==='default')&&key!==confirmed;
 if(next===groupId&&!reconcile)return;
 groupId=next;
 if(state.deskId!==next)publish({deskId:next,ready:false,pending:'',error:''});
 if(reconcile)confirmed=key;
 void restore(true,reconcile?ids:undefined);
}
let started=false;
export function useWallpaper(){
 const snapshot=useSyncExternalStore(subscribe,getSnapshot);
 useEffect(()=>{
  if(started)return;
  started=true;
  desktopPreferences.subscribe(syncDesktop);
  syncDesktop();
 },[]);
 return snapshot;
}
export function useWallpaperThumbnail(id:string){
 const {choices,gallery}=useSyncExternalStore(subscribe,getSnapshot);
 const choice=choices.get(id);
 const [url,setUrl]=useState('');
 useEffect(()=>{
  if(!(choice instanceof Blob))return;
  const src=URL.createObjectURL(choice);
  setUrl(src);
  return ()=>URL.revokeObjectURL(src);
 },[choice]);
 if(choice instanceof Blob)return url;
 return gallery.find(entry=>entry.id===choice)?.thumbnail??
  wallpapers.find(entry=>entry.id===choice)?.thumbnail??initial.thumbnail;
}
async function localPhoto(file:File){
 if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)||file.size>32*1024*1024)
  throw Error('请选择 32 MB 以内的 JPG、PNG、WebP 或 AVIF 图片。');
 const photo=await createImageBitmap(file);
 try{
  const scale=Math.min(1,3840/Math.max(photo.width,photo.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(photo.width*scale));canvas.height=Math.max(1,Math.round(photo.height*scale));
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#29466f';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(photo,0,0,canvas.width,canvas.height);
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(), 'image/webp',.94));
 }finally{photo.close();}
}
// File conversion can outlive a desktop switch. Only supersede earlier
// requests for the same desktop, independently of the display decode ticket.
const choosing=new Map<string,symbol>();
export async function chooseWallpaper(choice:string|File){
 if(!groupId||!state.ready)return;
 const target=groupId,token=Symbol();
 choosing.set(target,token);
 ++version;
 publish({pending:typeof choice==='string'?choice:'local',error:''});
 try{
  const value=typeof choice==='string'?choice:await localPhoto(choice);
  if(choosing.get(target)!==token)return;
  if(!desktopPreferences.getSnapshot().value.groups.some(g=>g.id===target))return;
  if(await saveChoice(target,value))channel?.postMessage('changed');
  await restore();
 }catch(error){
  if(target===groupId&&choosing.get(target)===token)publish({pending:'',error:
   error instanceof Error&&error.message.startsWith('请选择')?error.message:
   typeof choice==='string'?'无法保存背景，请检查浏览器存储权限。':'无法导入图片，请检查图片格式和浏览器可用空间。'});
 }finally{
  if(choosing.get(target)===token)choosing.delete(target);
 }
}

export async function generateWallpaper(instruction?:string){
 if(!groupId||state.progress||state.pending||!state.ready||(!state.job&&!instruction?.trim()))return;
 publish({progress:'正在连接 AI 服务…',error:''});
 let error='';
 try{
  await generateBackground(groupId,state.job,instruction,progress=>publish({progress}),()=>channel?.postMessage('changed'));
 }catch(e){
  error=e instanceof Error&&/^(请先|生成|未找到)/.test(e.message)?e.message:
    '暂时无法生成或保存背景，请检查连接和浏览器存储空间。';
 }
 await restore(false);
 publish({progress:'',...(error?{error}:{})});
}

export async function dismissWallpaperJob(){
 const job=state.job;
 if(!job||state.progress)return;
 try{
  if(await finishJob(job.key))channel?.postMessage('changed');
  await restore(false);
 }catch{publish({error:'未能清除等待记录，请检查浏览器存储权限。'});}
}

export async function deleteWallpaper(id:string){
 if(state.current.id===id||state.pending)return;
 try{
  const removed=await removeEntry(id);
  if(removed)channel?.postMessage('changed');
  await restore(false);
  if(!removed&&[...state.choices.values()].includes(id)){
   publish({error:'有桌面正在使用这张背景，请先更换背景再删除。'});
  }
 }catch{publish({error:'无法删除背景，请检查浏览器存储权限。'});}
}
