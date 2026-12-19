import {request} from '../apps/client';
import type {BackgroundSnapshot} from './background-apps-model';

export type Pairing={requestId:string;appId:string;appName?:string;name:string;host:string;code:string;direction:string;status:string};
type DesktopStatus=BackgroundSnapshot & {
  revision:number;
  failures:{id:string;error:string}[];
  pairings:Pairing[]|null;
  versions:Record<string,string|null>;
};
type Listener=(status:DesktopStatus|null)=>void;
const listeners=new Set<Listener>();
let timer:ReturnType<typeof setInterval>|undefined, pending=false;

// One request per visible workbench. Null lets old hosts keep using the
// original routes during a rolling frontend / service update.
async function update(){
  if(pending||document.hidden||!listeners.size)return;
  pending=true;
  try{
    const value=await request<DesktopStatus>('/api/runtime/desktop').catch(()=>null);
    for(const receive of listeners)receive(value);
  }finally{pending=false;}
}

let watch:AbortController|undefined;
function subscribeChanges(){
  watch?.abort();
  if(document.hidden||!listeners.size)return;
  const {signal}=watch=new AbortController();
  void (async()=>{
    let since=-1;
    while(!signal.aborted){
      const {generation}=await request<{generation:number}>('/api/runtime/desktop-watch',{since},signal);
      if(!Number.isSafeInteger(generation))return;
      if(generation!==since&&since>=0)void update();
      since=generation;
    }
  })().catch(()=>{/* Previous hosts and offline clients retain status polling. */});
}
export function watchDesktopStatus(receive:Listener){
  listeners.add(receive);
  if(!timer){
    timer=setInterval(update,3000);
    subscribeChanges();document.addEventListener('visibilitychange',subscribeChanges);
    document.addEventListener('visibilitychange',update);
    void update();
  }
  return ()=>{
    listeners.delete(receive);
    if(!listeners.size){
      clearInterval(timer);timer=undefined;
      watch?.abort();document.removeEventListener('visibilitychange',subscribeChanges);
      document.removeEventListener('visibilitychange',update);
    }
  };
}
