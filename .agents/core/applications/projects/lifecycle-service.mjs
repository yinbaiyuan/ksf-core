import {createHash} from 'node:crypto';
import {readdir,lstat,readlink,open} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {constants} from 'node:fs';
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(stable(x))).digest('hex');
const fail=(code,message)=>{throw Object.assign(Error(message),{code});};
const missing=e=>['PROJECT_NOT_FOUND','PROJECT_DIRECTORY_MISSING','FILE_NOT_FOUND','ENOENT'].includes(e.code);
const sourceScope=op=>op==='archive'?'current':'archived',targetScope=op=>op==='archive'?'archived':'current';
const location=(name,scope)=>(scope==='current'?'项目/':'档案/项目/')+name;
const friendly={PROJECT_DIRECTORY_MISSING:'项目已移动或不在原位置，请刷新项目列表。',PROJECT_TRANSITION_PENDING:'已有项目操作尚未完成，请先核对原操作，避免重复归档。',PROJECT_DESTINATION_EXISTS:'目标位置已有同名项目，请先处理重名项目，不能覆盖。',PROJECT_EMBEDDED_REPOSITORY:'项目目录内含Git工程，需先将工程关联到项目目录外，再归档。',PROJECT_RESOURCE_BUSY:'项目内有尚未完成的文件操作，请处理后重试。',PROJECT_LINK_RELOCATION_UNSUPPORTED:'项目内有移动后会失效的链接，请先处理该链接。',PROJECT_CROSS_DEVICE:'项目不能直接跨磁盘归档，请先由Agent核对迁移方案。'};
export function createLifecycleService({workspace,readProject,transition,governance}){
 const root=resolve(workspace);
 async function optional(name,scope){try{return await readProject({name,scope});}catch(e){if(missing(e))return null;throw e;}}
 async function witness(p){
  const expected=location(p.name,p.scope);if(p.directory!==expected||p.path!==expected+'/project.md')fail('PROJECT_TRANSITION_INPUT','项目位置不明确，请刷新后重试。');
  const dir=join(root,expected),entries=[];let count=0;
  async function fileHash(path){const h=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));try{const a=await h.stat(),sum=createHash('sha256');for await(const chunk of h.createReadStream({autoClose:false}))sum.update(chunk);const b=await h.stat();if(a.ino!==b.ino||a.size!==b.size||a.mtimeMs!==b.mtimeMs||a.ctimeMs!==b.ctimeMs)fail('PROJECT_CONFLICT','读取期间文件变化，请重新检查归档条件。');return sum.digest('hex');}finally{await h.close();}}
  async function walk(path,rel=''){const s=await lstat(path);if(++count>200000)fail('PROJECT_RESOURCE_UNSUPPORTED','项目文件过多，请交给Agent核对归档。');if(s.isSymbolicLink()){entries.push([rel,'link',s.mode&511,await readlink(path)]);return;}if(s.isDirectory()){entries.push([rel,'directory',s.mode&511]);for(const e of(await readdir(path)).sort())await walk(join(path,e),rel?rel+'/'+e:e);return;}if(!s.isFile())fail('PROJECT_RESOURCE_UNSUPPORTED','项目包含不支持移动的文件类型。');if(rel!=='project.md')entries.push([rel,'file',s.mode&511,await fileHash(path)]);}
  const ds=await lstat(dir);if(!ds.isDirectory()||ds.isSymbolicLink())fail('PROJECT_PATH_INVALID','项目目录不是普通文件夹。');await walk(dir);
  const {status,archive_history:history=[],repositories,...metadata}=p.metadata??{};
  const normalized={...metadata,...(repositories?{repositories:repositories.map(v=>resolve(dir,v))}:{})};
  return{root:hash({metadata:normalized,body:p.body}),resources:hash(entries),history:hash(history),status:status??null,raw:await fileHash(join(dir,'project.md'))};
 }
 const identity=p=>({name:p.name,title:p.metadata?.name||p.name,scope:p.scope,path:p.path,status:p.metadata?.status??null});
 const normalize=(op,p,value,format)=>({...value,format,project:identity(p),targets:value.targets??[{name:p.name,from:location(p.name,sourceScope(op)),to:location(p.name,targetScope(op)),scope:targetScope(op)}],allowed:value.allowed??true,blockers:value.blockers??[],warnings:value.warnings??[]});
 async function preview(params){
  const op=params.scope==='archived'?'restore':'archive',p=await readProject(params),reason=params.data?.reason?.trim()||(op==='archive'?'从项目应用手动归档':'从项目应用恢复项目'),actor='本地用户';
  if(reason.length>4000)fail('PROJECT_TRANSITION_REASON','备注不能超过4000字。');
  if(p.metadata?.governance_schema!==undefined){
   const g=await governance('read',params),data={targets:[{id:p.metadata.id,path:p.path}],reason,actor};
   const value=normalize(op,p,await transition(op,{name:p.name,data,dryRun:true}),'documents');
   let pauseRequest=null;
   if(op==='archive'&&p.metadata.governance_schema===2&&g.valid&&['planned','active','review'].includes(p.metadata.status)){
    const m=p.metadata,change={status:'paused',status_reason:reason,resume_status:m.status,resume_condition:m.resume_condition||'恢复项目后，核对当前目标、任务及下一步再决定继续。',next_action:m.next_action||'恢复项目后核对当前进度与下一步。'};
    const request={operationId:'pause_preview_'+hash([p.path,g.etag,reason]).slice(0,32),ifMatch:g.etag,changes:[{path:p.path,ifMatch:g.project.etag,metadata:change}]};
    const check=await governance('check',{...params,data:request});
    if(check.valid!==false&&!(value.blockers??[]).some(b=>b.code!=='PROJECT_ARCHIVE_STATE'))pauseRequest=request;
   }
   return{...value,needsPause:!!pauseRequest,pauseRequest,requestData:{...data,ifMatch:value.ifMatch,format:'documents'}};
  }
  const previous=[...(p.metadata?.archive_history??[])].reverse().find(e=>e.action==='archive')?.previous_status;
  const status=op==='restore'&&typeof previous==='string'&&previous&&previous!=='archived'?previous:undefined;
  const raw=await transition(op,{name:p.name,reason,...(status?{status}:{}),dryRun:true}),guard=await witness(p);
  return{...normalize(op,p,raw,'legacy'),needsPause:false,pauseRequest:null,requestData:{format:'legacy',reason,actor,status:status??null,guard,ifMatch:hash(guard)},warnings:[{code:'LEGACY_REFERENCE_REVIEW',message:'归档保留原文件；旧格式中的跨项目手写链接可能需要重新定位。'}]};
 }
 async function legacyCommit(op,params){
  const data=params.data;
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/.test(data.operationId??'')||!Number.isFinite(Date.parse(data.requestedAt)))fail('PROJECT_TRANSITION_INPUT','操作记录不完整，请重新检查。');
  const source=await optional(params.name,sourceScope(op)),target=await optional(params.name,targetScope(op));
  if(!data.guard||data.ifMatch!==hash(data.guard))fail('PROJECT_TRANSITION_PREVIEW_REQUIRED','请重新打开归档窗口检查项目。');
  if(!source&&target){
   const actual=await witness(target),history=target.metadata?.archive_history??[],event=history.at(-1);
   if(actual.root!==data.guard.root||actual.resources!==data.guard.resources||hash(history.slice(0,-1))!==data.guard.history||event?.action!==op||event.reason!==data.reason||event.from!==location(params.name,sourceScope(op))||event.to!==location(params.name,targetScope(op))||event.previous_status!==data.guard.status||Date.parse(event.at)<Date.parse(data.requestedAt))fail('PROJECT_CONFLICT','项目位置或内容已变化，无法确认这次操作，请保留窗口核对。');
   return{...normalize(op,target,{changed:false,replayed:true},'legacy'),project:{...identity(target),scope:targetScope(op)}};
  }
  if(!source)fail('PROJECT_NOT_FOUND','项目已不存在，请刷新列表。');
  if(source.metadata?.governance_schema!==undefined||hash(await witness(source))!==data.ifMatch)fail('PROJECT_CONFLICT','预览后项目文件已变化，请重新检查。');
  const value=await transition(op,{name:params.name,reason:data.reason,...(op==='restore'&&data.status?{status:data.status}:{})});
  return normalize(op,source,value,'legacy');
 }
 return{async call(method,params){try{
  if(method==='preview')return await preview(params);
  if(method==='pause')return await governance('apply',params);
  const op=method;
  // Old pending document-format requests remain replayable through Core.
  if(params.data?.format!=='legacy')return await transition(op,{name:params.name,data:params.data});
  return await legacyCommit(op,params);
 }catch(e){if(friendly[e.code])e.message=friendly[e.code];throw e;}}};
}
