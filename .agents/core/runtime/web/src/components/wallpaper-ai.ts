import {createAIClient, type AITask} from '@ksf/sdk/ai-tasks';
import {randomId} from '@ksf/sdk/random-id';
import {createWorkbenchClient} from '../apps/request-client';
import {finishJob,transact,type Job} from './wallpaper-store';

const client=createWorkbenchClient();
const ai=createAIClient({services:{
 call<T>(_service:string,method:string,params:unknown[]=[]){
  return client.request<T>('/api/ai/wallpaper',{method,params,confirm:method==='submit'},AbortSignal.timeout(30000));
 }
}});
const delay=()=>new Promise(resolve=>setTimeout(resolve,1800));

async function thumbnail(blob:Blob){
 const image=await createImageBitmap(blob);
 try{
  const canvas=document.createElement('canvas');
  canvas.width=360;
  canvas.height=Math.min(360,Math.max(1,Math.round(360*image.height/image.width)));
  canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/webp',.85);
 }finally{image.close();}
}

export async function generateBackground(groupId:string,existing:Job|undefined,instruction:string|undefined,status:(text:string)=>void,changed:()=>void){
 let job=existing,task:AITask|null=null;
 if(!globalThis.crypto?.subtle)throw Error('请先使用本机 ksf.localhost 或安全连接打开工作台。');
 if(!job){
  if(!instruction?.trim())throw Error('请先填写提示词。');
  // Reserve a single generation across tabs. Labels never enter the prompt.
  const key=randomId();
  job=await transact('readwrite',({job},store)=>{
   if(job)return job;
   const started=Date.now();
   const label=new Date(started).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
   const next={key,label,started,groupId};
   store.put(next,'job');
   return next;
  });
  if(job.key===key){
   let profileId:string;
   try{
    const profile=(await ai.describe()).profiles.find(p=>p.kind==='codex'&&p.capabilities.includes('image'));
    if(!profile)throw Error('请先在「AI 服务」中启用支持图片生成的调用方案。');
    profileId=profile.id;
   }catch(error){
    await finishJob(key);
    throw error;
   }
   status('正在生成背景图…');
   try{
    task=await ai.generateImage({idempotencyKey:job.key,profileId,instruction,inputs:[]});
   }catch(error){
    // Lost responses are reconciled by business key. Never resubmit on reload.
    task=await ai.lookup(job.key);
    if(!task){await finishJob(job.key);throw error;}
   }
   changed();
  }
 }
 const {key,label,started}=job;
 if(!task){
  task=await ai.lookup(key);
  while(!task&&Date.now()-started<35000){await delay();task=await ai.lookup(key);}
  if(!task){await finishJob(key);throw Error('未找到生成任务，请在活动监视器中核对。');}
 }
 while(['queued','running','retry_wait'].includes(task.status)){
  status((task.status==='queued'?'正在排队':'正在生成')+'，可以关闭设置。');
  await delay();
  task=await ai.get(task.aiTaskId);
 }
 if(task.status!=='succeeded'){
  await finishJob(key);
  if(task.status==='reconciling'||task.error?.outcomeUnknown)throw Error('生成结果待核对，请查看活动监视器，避免重复生成。');
  throw Error(task.status==='cancelled'?'生成已取消。':'生成失败，请检查 AI 服务或查看活动监视器。');
 }
 status('正在保存背景图…');
 const bytes=await ai.readImage(task.aiTaskId);
 const blob=new Blob([bytes],{type:'image/png'});
 const entry={id:'ai-'+key,label,thumbnail:await thumbnail(blob)};
 if(await finishJob(key,{entry,blob})){
  changed();
  if(task.delivery)await ai.deliveries.acknowledge(task.delivery).catch(()=>{ /* The local copy is already durable. */ });
 }
}
