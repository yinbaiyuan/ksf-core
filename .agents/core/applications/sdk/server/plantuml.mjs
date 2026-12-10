import {spawn} from 'node:child_process';
import {access} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const statuses={PLANTUML_INPUT:400,PLANTUML_RESOURCE:400,PLANTUML_UNAVAILABLE:503,PLANTUML_BUSY:429,PLANTUML_TIMEOUT:504,PLANTUML_TOO_LARGE:413,PLANTUML_SYNTAX:422};
const issue=(code,message)=>Object.assign(new Error(message),{code,status:statuses[code]??500});
/** Local, text-in/SVG-out renderer. No input Markdown or project data is written. */
export function createPlantUMLRenderer({workspace,jar=process.env.PLANTUML_JAR??join(workspace,'.agents/runtime-data/plantuml/plantuml.jar'),java=process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin/java'):'java',timeout=12000}={}){
 let running=0;const waiters=[],cache=new Map(),inflight=new Map();
 async function render({code}={}){
  if(typeof code!=='string'||Buffer.byteLength(code)>100000)throw issue('PLANTUML_INPUT','图源为空或过长，请缩小到100 KB以内。');
  if((code.match(/^\s*@startuml\b/gm)??[]).length!==1||(code.match(/^\s*@enduml\b/gm)??[]).length!==1)throw issue('PLANTUML_INPUT','每个图块须包含一对 @startuml 和 @enduml。');
  if(/^\s*!(?:include\w*|import)\b/im.test(code)||/%(?:load_\w+|getenv|file_exists|filename|dirpath)\s*\(/i.test(code))throw issue('PLANTUML_RESOURCE','预览仅使用当前图源，请移除外部文件或网络资源引用。');
  const sourceHash=createHash('sha256').update(code).digest('hex');if(cache.has(sourceHash))return cache.get(sourceHash);if(inflight.has(sourceHash))return inflight.get(sourceHash);
  const pending=(async()=>{
   try{await access(jar);}catch{throw issue('PLANTUML_UNAVAILABLE','本机尚未配置 PlantUML 渲染器，图源与保存不受影响。');}
   if(running>=2){if(waiters.length>=8)throw issue('PLANTUML_BUSY','图形正在更新，请稍后重试。');await new Promise(resolve=>waiters.push(resolve));}else running++;
   try{
    const svg=await new Promise((resolve,reject)=>{
     const child=spawn(java,['-Xmx192m','-Djava.awt.headless=true','-DPLANTUML_SECURITY_PROFILE=SANDBOX','-DPLANTUML_LIMIT_SIZE=4096','-jar',jar,'-pipe','-tsvg','-charset','UTF-8','-nometadata','-failfast2','-Playout=smetana'],{cwd:workspace,env:{...process.env,PLANTUML_SECURITY_PROFILE:'SANDBOX'},stdio:['pipe','pipe','pipe'],windowsHide:true});
     let output='',error='',settled=false;const finish=(err,value)=>{if(settled)return;settled=true;clearTimeout(timer);err?reject(err):resolve(value);};
     const timer=setTimeout(()=>{child.kill('SIGKILL');finish(issue('PLANTUML_TIMEOUT','图形渲染超时，请缩小图源后重试。'));},timeout);
     child.on('error',()=>finish(issue('PLANTUML_UNAVAILABLE','无法启动本机 Java／PlantUML，图源与保存不受影响。')));
     child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');child.stdin.on('error',()=>{});child.stdout.on('data',chunk=>{output+=chunk;if(output.length>4*1024*1024){child.kill('SIGKILL');finish(issue('PLANTUML_TOO_LARGE','图形过大，请拆分后预览。'));}});child.stderr.on('data',chunk=>{if(error.length<8192)error+=chunk;});
     child.on('close',status=>{if(status!==0||!output.includes('<svg'))finish(issue('PLANTUML_SYNTAX','图源无法渲染：'+(error.trim().slice(0,600)||'请检查当前图块语法。')));else finish(null,output);});child.stdin.end(code);
    });
    const value={svg,sourceHash,layout:'smetana'};cache.set(sourceHash,value);if(cache.size>32)cache.delete(cache.keys().next().value);return value;
   }finally{const next=waiters.shift();if(next)next();else running--;}
  })();inflight.set(sourceHash,pending);try{return await pending;}finally{inflight.delete(sourceHash);}
 }
 return {render};
}
