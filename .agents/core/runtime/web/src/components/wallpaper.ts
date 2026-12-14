import {useEffect,useSyncExternalStore} from 'react';
import {defaultWallpaper as initial,wallpapers} from './wallpaper-catalog';

const database='ksf-workbench-wallpaper-v1';
export type Wallpaper={id:string;label:string;url:string;thumbnail:string};
type State={current:Wallpaper;ready:boolean;pending:string;error:string};
let state:State={current:initial,ready:false,pending:'',error:''};
const listeners=new Set<()=>void>();
const getSnapshot=()=>state;
function publish(update:Partial<State>){
 state={...state,...update};
 listeners.forEach(notify=>notify());
}
const subscribe=(notify:()=>void)=>{listeners.add(notify);return()=>{listeners.delete(notify);};};

// Store only the current selection. A personal image stays on this browser
// and is released when replaced. No image data goes into instance configuration.
function preference(value?:string|Blob):Promise<unknown>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(database,1);
  req.onupgradeneeded=()=>req.result.createObjectStore('wallpaper');
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(new Error('无法打开壁纸存储'));
  req.onsuccess=()=>{
   const db=req.result;
   try{
    const tx=db.transaction('wallpaper',value===undefined?'readonly':'readwrite');
    const store=tx.objectStore('wallpaper');
    const result=value===undefined?store.get('active'):store.put(value,'active');
    tx.oncomplete=()=>resolve(result.result);
    tx.onabort=()=>reject(tx.error);
   }catch(e){reject(e);}finally{db.close();}
  };
 });
}

let version=0;
let channel:BroadcastChannel|undefined;
function release(image:Wallpaper){if(image.id==='local')URL.revokeObjectURL(image.url);}
async function display(value:unknown,ticket:number){
 if(ticket!==version)return;
 const url=value instanceof Blob?URL.createObjectURL(value):'';
 const next=url?{id:'local',label:'本地图片',url,thumbnail:url}:wallpapers.find(item=>item.id===value)??initial;
 if(next===state.current&&state.ready){publish({ready:true,pending:'',error:''});return true;}
 const image=new Image();
 image.src=next.url;
 try{await image.decode();}catch{
  release(next);
  if(ticket===version)publish({ready:true,pending:'',error:'图片加载失败，请重新选择。'});
  return false;
 }
 if(ticket!==version){release(next);return false;}
 const previous=state.current;
 publish({current:next,ready:true,pending:'',error:''});
 if(previous.id==='local')requestAnimationFrame(()=>release(previous));
 return true;
}
async function restore(){
 const ticket=++version;
 try{await display(await preference(),ticket);}catch{
  if(ticket===version)publish({ready:true,pending:'',error:'无法读取浏览器中的背景，请检查网站存储权限。'});
 }
}
let started=false;
export function useWallpaper(){
 const snapshot=useSyncExternalStore(subscribe,getSnapshot);
 useEffect(()=>{
  if(started)return;
  started=true;
  try{channel=new BroadcastChannel(database);channel.onmessage=()=>void restore();}catch{/* Single-tab use. */}
  void restore();
 },[]);
 return snapshot;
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
export async function chooseWallpaper(choice:string|File){
 const ticket=++version;
 publish({pending:typeof choice==='string'?choice:'local',error:''});
 let value:string|Blob;
 try{value=typeof choice==='string'?choice:await localPhoto(choice);}
 catch(error){
  if(ticket===version)publish({ready:true,pending:'',error:error instanceof Error&&error.message.startsWith('请选择')?error.message:'无法读取这张图片，请换一张试试。'});
  return;
 }
 if(!await display(value,ticket)||ticket!==version)return;
 try{await preference(value);channel?.postMessage('changed');}
 catch{if(ticket===version)publish({error:'背景已切换，但浏览器未能保存。请检查可用空间和网站存储权限。'});}
}
