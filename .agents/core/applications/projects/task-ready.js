import {createCodexChatController} from '@ksf/sdk/codex-chat-controller';
import {contextOwners} from './context-scopes.js';

function projectTitle({short_name,name}){
 return (typeof short_name==='string' && short_name.trim()) || name;
}

export function objectReadyRequest(record,reference){
 const current=[record.project,...(record.documents??[])].find(d=>d.metadata.id===reference?.id&&d.path===reference?.path);
 const kind=current?.metadata.kind;
 if(kind==='task')return taskReadyRequest(record,reference);
 const owners=current?contextOwners(record,current):[];
 if(!['project','milestone'].includes(kind)||owners.length!==(kind==='project'?1:2)||owners.at(-1)!==record.project)throw Error('对象身份或所属项目、里程碑已变化，请刷新后再准备。');
 const project=record.project,milestoneCode=current.path.split('/').at(-2)?.match(/^M\d+(?=-|$)/)?.[0]??current.metadata.name;
 const title=projectTitle(project.metadata);
 return {title:(kind==='project'?title:[title,milestoneCode,current.metadata.name].join('·')).slice(0,200),text:[
  kind==='project'?'我要了解项目「'+project.metadata.name+'」。':'我要了解「'+project.metadata.name+'」中的里程碑「'+current.metadata.name+'」。',
  '请按 KSF 规则关联当前项目，先阅读以下核心文件，了解背景和当前进展：','',
  '项目：'+project.path,...(kind==='milestone'?['里程碑：'+current.path]:[]),'',
  '本轮只读这'+(kind==='project'?'一':'两')+'份业务主文，不扩展读取，暂不推进项目、里程碑或任务，不修改业务文件。读完回复“已就绪”，等待我安排下一步。'
 ].join('\n')};
}

export function taskReadyRequest(record,reference){
 const task=record.documents?.find(d=>d.metadata.kind==='task'&&d.metadata.id===reference?.id&&d.path===reference?.path);
 const owners=task?contextOwners(record,task):[];
 if(owners.length!==3||owners[2]!==record.project)throw Error('任务身份或所属项目、里程碑已变化，请刷新后再准备。');
 const [current,milestone,project]=owners;
 const name=(current.metadata.task_code?current.metadata.task_code+' ':'')+current.metadata.name;
 const milestoneCode=milestone.path.split('/').at(-2)?.match(/^M\d+(?=-|$)/)?.[0]??milestone.metadata.name;
 return {title:[projectTitle(project.metadata),milestoneCode,name].map(part=>part.trim()).join('·').slice(0,200),text:[
  '我要继续推进「'+project.metadata.name+'」中的「'+current.metadata.name+'」。请按 KSF 规则关联当前项目和任务，先阅读以下核心文件，了解背景和当前进展：',
  '', '项目：'+project.path,'里程碑：'+milestone.path,'任务：'+current.path,
  '', '本轮只读这三份业务主文，不扩展读取，暂不推进任务或修改业务文件。读完回复“已就绪”，等待我安排下一步。'
 ].join('\n')};
}


// The SDK requires a synchronous key of at most 256 characters. URI-encoded
// Chinese names can exceed this before the host even receives the first read.
// Keep all previously valid keys. Only the adapter sees the short local handle;
// persisted keys always include the identity of both the window and object.
function readyCheckpoints(sdk){
 const aliases=new Map(),identities=new Map();
 function storageKey(key){
  const legacy='projects-task-ready-'+encodeURIComponent(sdk.surfaceId)+':'+encodeURIComponent(key);
  if(legacy.length<=256)return legacy;
  if(!aliases.has(legacy)){
   const handle='ready:'+aliases.size;
   identities.set(handle,legacy);aliases.set(legacy,handle);
  }
  return aliases.get(legacy);
 }
 async function resolve(handle){
  if(!identities.has(handle))return handle;
  const bytes=new TextEncoder().encode(identities.get(handle));
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return 'projects-task-ready-v2-'+Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
 }
 const source=sdk.durableSession;
 return {storageKey,storage:source&&{
  async read(handle,version){
   const key=await resolve(handle),result=await source.read(key,version);
   if(key===handle||!result.exists)return result;
   if(result.record?.key!==key)throw Error('恢复记录与当前对象不匹配。');
   return {...result,record:{...result.record,key:handle}};
  },
  async write(handle,input){return source.write(await resolve(handle),input);}
 }};
}

/** Project-only context construction; dispatch and recovery belong to the SDK. */
export function createTaskReadyLauncher(sdk,{randomId,wait}={}){
 const projects=new Map();
 const key=(project,task)=>{const key=project.scope+':'+project.name+':'+task.id;projects.set(key,{...project});return key;};
 const controller=createCodexChatController({
  ...readyCheckpoints(sdk),
  operationId:randomId,wait,
  validateRequest(request,key){
   if(typeof request.text!=='string'||typeof request.title!=='string'||typeof request.name!=='string'||!['current','archived'].includes(request.scope)||!key.startsWith(request.scope+':'+request.name+':'))throw Error('创建请求所属项目不一致，原记录已保留。');
  },
  client:key=>({
   check:input=>sdk.call('conversation.check',input),
   create:request=>sdk.call('conversation.create',request),
   operation:operationId=>sdk.call('conversation.operation',{...projects.get(key),operationId}),
   openDesktop:threadId=>sdk.call('conversation.openDesktop',{...projects.get(key),threadId}),
  })
 });
 const prepare=async(project,object)=>{const isTask=!object.kind||object.kind==='task';const prepared=await sdk.call(isTask?'conversation.prepareTask':'conversation.prepareObject',{...project,[isTask?'task':'object']:{id:object.id,path:object.path}});return {...project,text:prepared.text,title:prepared.title,includeProjectContext:false};};
 return {controller,key,prepare,...controller,launch:(project,task)=>controller.launch(key(project,task),()=>prepare(project,task))};
}
