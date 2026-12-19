// Isolated, reproducible browser acceptance. No personal data or model calls.
import {mkdtemp,cp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {types} from '../src/objects/schema.js';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {startWebServer} from '../src/services/web.js';



import {createApplicationManager} from '../src/applications/manager.js';

import {writeUserData} from '../src/services/user-data.js';


const source=fileURLToPath(new URL('../../',import.meta.url)),root=await mkdtemp(join(tmpdir(),'ksf-t04-browser-'));
const core=join(root,'.agents/core'),web=join(core,'runtime/web'),storeDirectory=join(root,'fixture-apps');
for(const name of ['src','scripts','package.json','package-lock.json','tsconfig.json','vite.config.ts','index.html','dist'])await cp(join(source,'runtime/web',name),join(web,name),{recursive:true});
await cp(join(source,'applications/sdk/src'),join(core,'applications/sdk/src'),{recursive:true});
await cp(join(source,'applications/sdk/package.json'),join(core,'applications/sdk/package.json'));
await cp(join(source,'applications/sdk/server'),join(core,'applications/sdk/server'),{recursive:true});
await cp(join(source,'runtime/src/applications/icon-layers'),join(core,'runtime/src/applications/icon-layers'),{recursive:true});
await mkdir(join(core,'runtime/src/routing'),{recursive:true});
for(const name of ['route-evolution.js','view-targets.js'])await cp(join(source,'runtime/src/routing',name),join(core,'runtime/src/routing',name));
await cp(join(source,'distribution.json'),join(core,'distribution.json'));
for(const name of ['build.json','data-compatibility.json'])await cp(join(source,name),join(core,name));
await writeFile(join(root,'USER.md'),'# 示例用户\r\n\r\n这是隔离验收数据，保留原文与换行。\r\n');
await writeFile(join(root,'BOT.md'),'# 示例 Agent\n\n协作设定只用于本次隔离验收。\n');
await cp(join(source,'abilities'),join(core,'abilities'),{recursive:true});
await cp(join(source,'../../AGENTS.md'),join(root,'AGENTS.md'));
for(const paths of Object.values(types))await mkdir(join(root,paths.user),{recursive:true});
const ability='partner.example.settings';await mkdir(join(root,types.partner.user,ability),{recursive:true});
await writeFile(join(root,types.partner.user,ability,'partner.md'),`---\nid: ${ability}\nname: 示例能力设置\ndescription: 用于表单与复杂 JSON 配置验收\nversion: 1.0.0\nuser_revision: 1\nstatus: active\n---\n隔离验收能力。\n`);
writeUserData({root,objectId:ability,ifMatch:'missing',values:{enabled:true,title:'验收配置',complex:{steps:['read','check','save']}}});
execFileSync('git',['init','--quiet',root]);execFileSync('git',['-C',root,'config','user.name','KSF 验收用户']);execFileSync('git',['-C',root,'config','user.email','fixture@example.invalid']);

writeUserData({root,namespace:'instance',ifMatch:'missing',values:{name:'桌面验收'}});
for(const path of ['项目','档案/项目','知识'])await mkdir(join(root,path),{recursive:true});
const prefs={version:3,grid:'square-v1',bounds:{x:20,y:30,width:840,height:620},activeGroupId:'a',groups:['研发','创作','日常'].map((name,i)=>({id:'abc'[i],name,layout:[],icon:'home'})),dock:{iconSize:38,pinnedAppIds:[]}};
await mkdir(storeDirectory);
const entries=[], imports=[];
for(const filename of process.argv.slice(2)){
 const pkg=JSON.parse(await readFile(filename,'utf8'));
 prefs.dock.pinnedAppIds.push(pkg.manifest.id);
 if(pkg.manifest.id.startsWith('com.ksf.')){
  const url=pkg.package.sha256+'.ksfapp';
  await cp(pkg.packagePath,join(storeDirectory,url));
  entries.push({manifest:pkg.manifest,listing:pkg.listing,package:{...pkg.package,url}});
 }else imports.push(pkg);
}
await writeFile(join(storeDirectory,'index.json'),JSON.stringify({protocol:'ksf-app-registry-v1',name:'T04',apps:entries}));
const manager=createApplicationManager(root,{storeDirectory,defaultSource:null});
await manager.ensureDefaults();
for(const pkg of imports){
 const preview=await manager.prepareImport(await readFile(pkg.packagePath),pkg.package.url);
 if(preview.package.sha256!==pkg.package.sha256)throw Error('候选包摘要不匹配');
 await manager.installImport({importId:preview.importId,digest:preview.package.sha256,trusted:true});
}
await manager.close();
writeUserData({root,namespace:'desktop',ifMatch:'missing',values:{preferences:prefs}});
const blockedExecutor={async execute(){throw Object.assign(Error('Browser fixture forbids real model execution.'),{code:'FIXTURE_NO_MODEL'});}};
const server=await startWebServer({root,port:0,capture:false,webDirectory:web,applications:{storeDirectory,defaultSource:null},ai:{executors:Object.fromEntries(['codex','openai-responses-v1','deepseek-responses-v1','openai-transcription-v1'].map(key=>[key,blockedExecutor]))}});
console.log(JSON.stringify({url:server.url,root,mode:'isolated-T04-browser-fixture',legacySeeded:true}));
async function close(){await server.close();await rm(root,{recursive:true,force:true});process.exit(0);}process.on('SIGTERM',close);process.on('SIGINT',close);
