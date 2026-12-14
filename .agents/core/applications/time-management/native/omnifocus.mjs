#!/usr/bin/env node
/** Local JSON interface to fixed Omni Automation operations. Node built-ins only. */
import fs from 'node:fs';import {source as nativeSource} from './assets.mjs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {OPS,InputError,validateRequest} from './catalog.mjs';
import {strictJson,object,exclusiveLock,sha} from './json_support.mjs';
export const HERE=path.dirname(fileURLToPath(import.meta.url)),VERSION='0.2.1',MAX_FILE=10*1024*1024,TIMEOUT=30000;
export const parseJson=text=>strictJson(text,message=>new InputError(message));
export function failure(op,code,message,details){return {ok:false,op,data:null,errors:[{code,message,...(details===undefined?{}:{details})}],meta:{}};}
const expand=p=>p==='~'?os.homedir():p.startsWith('~/')?path.join(os.homedir(),p.slice(2)):p;
export function appLock(work,root=os.tmpdir()){return exclusiveLock(path.join(root,'ksf-omnifocus-'+(process.getuid?.()??'user')+'.lock.d'),work,(m,c)=>new InputError(m,c));}
export function prepareFiles(request){
  const args=request.args||{};if(request.op==='batch')args.items.forEach(prepareFiles);
  if(request.op==='attachments.add'){const f=fs.realpathSync(expand(args.path));const stat=fs.statSync(f);if(!stat.isFile()||stat.size>MAX_FILE)throw new InputError('Attachment must be a regular file no larger than 10 MiB');args._base64=fs.readFileSync(f).toString('base64');args.name??=path.basename(f);delete args.path;}
}
export function buildSource(request){
  const code=nativeSource;
  const omnijs='(()=>{\n'+code+'\nreturn JSON.stringify(OF.handle('+JSON.stringify(request)+'));\n})()';
  let setup='',restore='';if(request.op==='perspectives.items'){
    setup="var ws=a.defaultDocument.documentWindows();var w=ws.length?ws[0]:null;var search=w?w.searchTerm():null;if(w&&search!==null)w.searchTerm='';";
    restore="if(w&&search!==null){try{if(w.searchTerm()==='')w.searchTerm=search;}catch(e){if(typeof r!=='undefined'){r.meta=r.meta||{};r.meta.searchRestoreFailed=true;}}}";
  }
  return "function run(){console.log('KSF_OMNIFOCUS_STAGE:running-check');var a=Application('OmniFocus');if(!a.running())return JSON.stringify({ok:false,op:"+JSON.stringify(request.op)+",data:null,errors:[{code:'APP_NOT_RUNNING',message:'OmniFocus is not running'}],meta:{}});"+setup+'try{console.log("KSF_OMNIFOCUS_STAGE:evaluate-javascript");var r=JSON.parse(a.evaluateJavascript('+JSON.stringify(omnijs)+'));}finally{'+restore+'}console.log("KSF_OMNIFOCUS_STAGE:app-version");r.meta=r.meta||{};r.meta.appVersion=a.version();return JSON.stringify(r);}';
}
export const runProcess=(cmd,options)=>spawnSync(cmd[0],cmd.slice(1),{...options,encoding:'utf8',maxBuffer:32*1024*1024});
export function targetIds(r){return r.op==='batch'?r.args.items.map(x=>x.args.id).filter(Boolean):r.args?.id?[r.args.id]:[];}
export function execute(request,runner=runProcess){
  const op=request.op;if(process.platform!=='darwin')return failure(op,'UNSUPPORTED_PLATFORM','This transport requires macOS');
  const writes=OPS[op].mutates&&!request.dryRun;let result;
  try{result=appLock(()=>runner(['/usr/bin/osascript','-l','JavaScript'],{input:buildSource(request),timeout:TIMEOUT}));}
  catch(e){if(e instanceof InputError)return failure(op,e.code,e.message,e.details);throw e;}
  if(result.error?.code==='ETIMEDOUT'||result.signal==='SIGTERM'){const stages=[...(result.stderr||'').matchAll(/KSF_OMNIFOCUS_STAGE:(running-check|evaluate-javascript|app-version)/g)],stage=stages.at(-1)?.[1]||'launch';return failure(op,writes?'OUTCOME_UNKNOWN':'TIMEOUT','No automatic retry. Read affected IDs before another write.',{targetIds:targetIds(request),mayHaveApplied:writes,stage,...(stage==='evaluate-javascript'?{hint:'macOS may be waiting for this host to access OmniFocus data. Check the system access prompt; terminal and background-service permissions are separate.'}:{})});}
  if(result.error)throw result.error;
  if(result.status!==0){const stderr=result.stderr||'';const code=/-1743|not authorized/i.test(stderr)?'AUTOMATION_DENIED':/-600|isn.t running/i.test(stderr)?'APP_NOT_RUNNING':writes?'OUTCOME_UNKNOWN':'TRANSPORT_ERROR';return failure(op,code,'macOS automation failed; inspect Automation permission and target IDs.',{targetIds:targetIds(request),mayHaveApplied:writes,exitCode:result.status});}
  try{const out=parseJson(result.stdout);if(!object(out)||typeof out.ok!=='boolean'||out.op!==op||!Array.isArray(out.errors))throw new InputError('Invalid response envelope');return out;}
  catch{return failure(op,writes?'OUTCOME_UNKNOWN':'INVALID_RESPONSE','OmniFocus returned invalid JSON/envelope; do not treat this as an empty result.',{targetIds:targetIds(request),mayHaveApplied:writes});}
}
export function verifyDeletions(request,out,runner){
  const candidates=request.op==='batch'?(out.data?.items||[]).filter(i=>i.state==='applied').map(i=>[request.args.items[i.index],i]):out.ok?[[request,out]]:[];
  for(const [item,envelope] of candidates){if(!item.op.endsWith('.delete'))continue;const check=execute({op:item.op.split('.')[0]+'.get',args:{id:item.args.id},_catalog:request._catalog},runner);
    if(!check.ok&&check.errors[0]?.code==='NOT_FOUND'){envelope.data.verification='read-back-absent';continue;}
    out.ok=false;out.errors.push({code:check.ok?'VERIFICATION_FAILED':'OUTCOME_UNKNOWN',message:'Deletion absence could not be confirmed',details:{id:item.args.id,readBack:check}});if(request.op==='batch')envelope.state='failed-may-have-applied';
  }return out;
}
export function referenceDestination(value){const expanded=expand(value);if(!path.isAbsolute(expanded)||path.extname(expanded).toLowerCase()!=='.md')throw new InputError('Reference path must be an absolute Markdown .md path');const parent=fs.realpathSync(path.dirname(expanded));if(!fs.statSync(parent).isDirectory())throw new InputError('Reference parent is not a directory');const target=path.join(parent,path.basename(expanded));try{fs.lstatSync(target);throw new InputError('Reference file already exists; choose another path','FILE_EXISTS',{path:target});}catch(e){if(e.code!=='ENOENT')throw e;}return target;}
export function saveReferenceFile(target,content){const data=Buffer.from(content,'utf8');if(data.length>MAX_FILE)throw new InputError('Reference note exceeds 10 MiB');let fd;try{fd=fs.openSync(target,fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_RDWR|(fs.constants.O_NOFOLLOW||0),0o600);}catch(e){if(e.code==='EEXIST')throw new InputError('Reference file already exists','FILE_EXISTS',{path:target});throw e;}
  const receipt={path:target,byteLength:data.length,sha256:sha(data)};
  try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);const read=Buffer.alloc(data.length);fs.readSync(fd,read,0,read.length,0);if(!read.equals(data)||fs.statSync(target).ino!==fs.fstatSync(fd).ino)throw new Error('Reference read-back differs');}
  catch{throw new InputError('Reference save may be partial; inspect file before retry','LOCAL_IO_ERROR',{createdFile:receipt,mayHaveApplied:true});}finally{fs.closeSync(fd);}return receipt;
}
export function applyOrganization(request,runner){
  if(request.args.decision.actionability!=='参考资料')return execute(request,runner);
  const preflight=execute({...request,dryRun:true},runner);if(!preflight.ok||request.dryRun)return preflight;
  const plan=preflight.data.preflight,artifact=plan.externalAction;const receipt={...saveReferenceFile(referenceDestination(artifact.path),artifact.content),id:request.args.id,planToken:plan.planToken};request.args._referenceReceipt=receipt;
  let out;try{out=execute(request,runner);}catch(e){out=failure(request.op,'LOCAL_IO_ERROR',e.message,{targetIds:targetIds(request)});}
  if(!out.ok)out.errors.push({code:'REFERENCE_SAVED',message:'File saved; task result needs reconciliation. Do not repeat the save.',details:{createdFile:receipt}});return out;
}
export function call(request,runner=runProcess){
  let op=object(request)?request.op||'':'',out;const requestId=randomUUID().replaceAll('-','');
  try{request=validateRequest(request);op=request.op;
    if(op==='capabilities')out={ok:true,op,data:{operations:Object.fromEntries(Object.entries(OPS).map(([k,v])=>[k,{description:v.description,mutates:v.mutates,supported:v.supported}]))},errors:[],meta:{}};
    else if(op==='schema'){const target=request.args?.op;if(!Object.hasOwn(OPS,target))throw new InputError('Unknown operation','UNSUPPORTED_CAPABILITY');out={ok:true,op,data:{op:target,...OPS[target]},errors:[],meta:{}};}
    else {prepareFiles(request);request._catalog=Object.fromEntries(Object.entries(OPS).map(([k,v])=>[k,{mutates:v.mutates,supported:v.supported}]));out=op==='organization.apply'?applyOrganization(request,runner):execute(request,runner);
      if(op==='organization.preview'&&out.ok){const external=out.data.externalAction;if(external?.type==='reference'&&external.path)try{referenceDestination(external.path);}catch(e){out.data.ready=false;out.data.missing.push({field:'referencePath',reason:e.message,candidates:[]});}}
      if(!request.dryRun)out=verifyDeletions(request,out,runner);
    }
  }catch(e){out=failure(op,e instanceof InputError?e.code:'LOCAL_IO_ERROR',e.message,e.details);}
  out.meta??={};Object.assign(out.meta,{interfaceVersion:VERSION,requestId,observedAt:new Date().toISOString()});return out;
}
export function main(argv=process.argv.slice(2)){
  let out;try{const [command,...args]=argv;if(command==='--help'||!command){console.log('Usage: node omnifocus.mjs doctor | capabilities | schema OP | call [--from FILE|-]');return command?0:2;}
    let request;if(command==='call'){if(args.length&&!(args.length===2&&args[0]==='--from'))throw new InputError('Use call --from FILE|-');const source=args[1]||'-';request=parseJson(fs.readFileSync(source==='-'?0:source,'utf8'));}
    else if(['doctor','capabilities'].includes(command)&&!args.length)request={op:command,args:{}};
    else if(command==='schema'&&args.length===1)request={op:command,args:{op:args[0]}};
    else throw new InputError('Unknown command or arguments');out=call(request);
  }catch(e){out=failure('',e.code||'LOCAL_IO_ERROR',e.message);}console.log(JSON.stringify(out));return out.ok?0:out.errors[0]?.code==='INVALID_INPUT'?2:1;
}
