// Explicit, offline identity migration. Historical chats/evidence are never rewritten.
import {existsSync,readFileSync,writeFileSync,mkdirSync,readdirSync,lstatSync,unlinkSync,renameSync,realpathSync} from 'node:fs';
import {join,dirname,relative,resolve,posix} from 'node:path';
import {randomUUID} from 'node:crypto';
import {sha256} from '../shared/hash.js';
import {withExclusiveLock} from '../shared/files.js';
import {parseFrontmatter,encodeFrontmatter,setField} from '../metadata/frontmatter.js';
export const migrationDirectory='.agents/runtime-data/assistant-migration';
const fail=(message,code='MIGRATION_CONFLICT')=>{throw Object.assign(new Error(message),{code});};
export function assistantId(id){if(typeof id!=='string')return id;return id.replace(/^partner\.ksf\.runtime$/,'assistant.ksf.entry').replace(/^(?:cooperation|workflow)\./,'assistant.').replace(/^competency\.ksf\.(?:cooperation|workflow)-design$/,'competency.ksf.assistant-design');}
export function rewriteAssistantText(text){return text.replace(/\.agents\/core\/abilities\/partners\/ksf-runtime\/partner\.md/g,'.agents/core/abilities/assistants/ksf-entry/assistant.md').replace(/\bpartner\.ksf\.runtime\b/g,'assistant.ksf.entry').replace(/\b(?:cooperation|workflow)\.[\p{L}\p{N}_-]+\.[\p{L}\p{N}_-]+/gu,assistantId).replace(/competency\.ksf\.(?:cooperation|workflow)-design/g,'competency.ksf.assistant-design').replace(/cooperation-design/g,'assistant-design').replace(/能力\/(?:协同|工作流)/g,'能力/助理').replace(/abilities\/(?:cooperations|workflows)/g,'abilities/assistants').replace(/\b(?:cooperation|workflow)\.md\b/g,'assistant.md').replace(/\bksf (?:cooperation|workflow)\b/g,'ksf assistant').replace(/routing\.(?:cooperations|workflows)/g,'routing.assistants');}
const read=p=>existsSync(p)?readFileSync(p):null;
const hash=p=>{const b=read(p);return b===null?null:sha256(b);};
function safe(root,path){const target=resolve(root,path),rel=relative(root,target);if(rel==='..'||rel.startsWith('../')||rel.startsWith('..\\')||resolve(target)===root)fail('Migration path escapes root.','MIGRATION_PATH_INVALID');let at=root;for(const part of rel.split(/[\\/]/)){at=join(at,part);try{if(lstatSync(at).isSymbolicLink())fail('Migration refuses symlinks: '+path,'MIGRATION_PATH_INVALID');}catch(e){if(e.code!=='ENOENT')throw e;}}return target;}
function files(root,folder){const base=safe(root,folder);if(!existsSync(base))return [];return readdirSync(base,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{if(['node_modules','.git','.venv','__pycache__','.cache'].includes(e.name))return [];const p=posix.join(folder,e.name);if(e.isSymbolicLink())fail('Migration refuses symlink: '+p,'MIGRATION_PATH_INVALID');return e.isDirectory()?files(root,p):e.isFile()?[p]:[];});}
const canonical=v=>JSON.stringify(Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):v);
function mergeValues(records){const values={};for(const r of records)for(const [key,value]of Object.entries(r.values??{})){if(Object.hasOwn(values,key)&&canonical(values[key])!==canonical(value))fail('Conflicting variable or setting: '+key);values[key]=value;}return values;}
export function mergeAssistantRecords(records,turnIds){
 if(!records.length)return null;
 const chosen=records.find(r=>r.objectId==='partner.ksf.runtime')??records[0];
 if(records.some(r=>r.chatId!==chosen.chatId||r.kind!=='scope'||!Array.isArray(r.turnIds)||!Number.isSafeInteger(r.revision)))fail('Invalid source participation record.','MIGRATION_DATA_INVALID');
 const wanted=new Set(records.flatMap(r=>r.turnIds));if([...wanted].some(id=>!turnIds.includes(id)))fail('Participation turn is missing from its native ledger.','MIGRATION_DATA_INVALID');
 return {...chosen,objectId:assistantId(chosen.objectId),revision:Math.max(...records.map(r=>r.revision))+1,turnIds:turnIds.filter(id=>wanted.has(id)),values:mergeValues(records)};
}
function mapValue(v){if(typeof v==='string')return rewriteAssistantText(v);if(Array.isArray(v))return v.map(mapValue);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,mapValue(x)]));return v;}
export function planAssistantMigration(root){
 root=realpathSync(root);const actions=new Map(),identityRuns=[];
 function add(path,bytes){safe(root,path);const before=read(join(root,path));const after=bytes===null?null:Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);if(before===null&&after===null||before!==null&&after!==null&&before.equals(after))return;const item={path,before:before?.toString('base64')??null,after:after?.toString('base64')??null,beforeHash:before?sha256(before):null,afterHash:after?sha256(after):null,mode:before?lstatSync(join(root,path)).mode&0o777:0o600};if(actions.has(path)&&actions.get(path).after!==item.after)fail('Multiple migration destinations: '+path);actions.set(path,item);}
 function moved(source,target,bytes){if(source!==target&&existsSync(join(root,target)))fail('Target already exists: '+target);add(target,bytes);if(source!==target){if(actions.has(target))actions.get(target).mode=lstatSync(join(root,source)).mode&0o777;add(source,null);}}
 for(const folder of ['能力/协同','能力/工作流','能力/搭档','能力/基本功','能力/数据包'])for(const path of files(root,folder)){
  const bytes=readFileSync(join(root,path));let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{const target=rewriteAssistantText(path);if(target!==path)moved(path,target,bytes);continue;}
  if(path.includes('/.upstream/')){const target=rewriteAssistantText(path);if(target!==path)moved(path,target,bytes);continue;}
  const target=rewriteAssistantText(path),next=rewriteAssistantText(text);if(next!==text||target!==path){let result=next;if(/\/(?:cooperation|workflow|partner|competency|datapackage)\.md$/.test(path)){const p=parseFrontmatter(Buffer.from(next),path);if(p.state==='present'&&p.values.user_revision){setField(p,'user_revision',p.values.user_revision+1);result=encodeFrontmatter(p);}}moved(path,target,result);}
 }
 for(const path of files(root,'项目').filter(p=>/\/(?:project|milestone|00task)\.md$/.test(p))){const original=readFileSync(join(root,path),'utf8'),p=parseFrontmatter(Buffer.from(original),path);if(['completed','cancelled','archived'].includes(p.values.status))continue;const next=rewriteAssistantText(original).replace(/^(\s*)cooperations:/mg,'$1assistants:');if(next!==original)add(path,next);}
 const settings=files(root,'.agents/user-data/abilities').filter(p=>p.endsWith('.json')),groups=new Map();
 for(const path of settings){const d=JSON.parse(readFileSync(join(root,path)));const id=assistantId(d.object_id);if(id!==d.object_id&&(!Number.isSafeInteger(d.revision)||!path.endsWith('/'+sha256(d.object_id)+'.json')))fail('Invalid settings identity.','MIGRATION_DATA_INVALID');if(id!==d.object_id){if(!groups.has(id))groups.set(id,[]);groups.get(id).push({path,d});}}
 for(const [id,items]of groups){const target='.agents/user-data/abilities/'+sha256(id)+'.json';if(existsSync(join(root,target)))fail('Target settings already exist: '+id);const d={...items[0].d,object_id:id,revision:Math.max(...items.map(x=>x.d.revision))+1,values:mapValue(mergeValues(items.map(x=>x.d)))};add(target,JSON.stringify(d)+'\n');for(const item of items)add(item.path,null);}
 for(const path of files(root,'.agents/user-data/chats').filter(p=>p.endsWith('/shared.json'))){const d=JSON.parse(readFileSync(join(root,path))),work=d.values?.['ksf.currentWork'];if(work){const next=mapValue(work);if(JSON.stringify(work)!==JSON.stringify(next)){d.values['ksf.currentWork']=next;d.revision++;add(path,JSON.stringify(d)+'\n');}}}
 const chats=new Map();for(const path of files(root,'.agents/user-data/chats').filter(p=>/\/abilities\/[a-f0-9]{64}\.json$/.test(p))){const d=JSON.parse(readFileSync(join(root,path)));if(assistantId(d.objectId)===d.objectId)continue;if(!path.endsWith('/'+sha256(d.objectId)+'.json'))fail('Invalid participation filename.','MIGRATION_DATA_INVALID');const key=d.chatId+':'+assistantId(d.objectId);if(!chats.has(key))chats.set(key,[]);chats.get(key).push({path,d});}
 for(const items of chats.values()){const first=items[0].d,id=assistantId(first.objectId),target='.agents/user-data/chats/'+first.chatId+'/abilities/'+sha256(id)+'.json';if(existsSync(join(root,target)))fail('Target participation already exists: '+id);const turns=JSON.parse(readFileSync(join(root,'.agents/user-data/chats',first.chatId,'turns.json'))).turnIds;const d=mergeAssistantRecords(items.map(x=>x.d),turns);d.values=mapValue(d.values);add(target,JSON.stringify(d)+'\n');for(const item of items){identityRuns.push({chatId:first.chatId,from:item.d.objectId,runId:item.d.runId,to:id,targetRunId:d.runId});add(item.path,null);}}
 // Non-identity settings may also reference renamed abilities. Never rewrite communication/application histories.
 for(const path of ['.agents/user-data/sources.json','.agents/user-data/eval-routing.json'])if(existsSync(join(root,path))){const text=readFileSync(join(root,path),'utf8'),next=rewriteAssistantText(text);if(next!==text)add(path,next);}
 return {schemaVersion:1,root,status:'applying',operationId:randomUUID(),actions:[...actions.values()],identityRuns};
}
function persist(file,state){mkdirSync(dirname(file),{recursive:true});const tmp=file+'.tmp-'+randomUUID();writeFileSync(tmp,JSON.stringify(state)+'\n',{mode:0o600});renameSync(tmp,file);}
export function migrateAssistant({root,apply=false},hooks={}){
 root=realpathSync(root);const home=safe(root,migrationDirectory),file=safe(root,migrationDirectory+'/state.json');
 if(!apply){const existing=existsSync(file)?JSON.parse(readFileSync(file)):null;const p=existing?.status==='applying'?existing:planAssistantMigration(root);return {complete:true,dryRun:true,files:p.actions.length,changes:p.actions.map(a=>({path:a.path,before:a.beforeHash,after:a.afterHash})),identityRuns:p.identityRuns};}
 mkdirSync(home,{recursive:true});
 return withExclusiveLock(join(home,'active.lock'),{pid:process.pid},()=>{
  let state=existsSync(file)?JSON.parse(readFileSync(file)):null;
  if(state?.root&&state.root!==root&&state.status!=='complete')fail('Instance moved during migration.');
  if(state?.status==='complete'){const pending=planAssistantMigration(root);if(pending.actions.length)fail('New old-format data appeared after completed migration.');return {complete:true,replayed:true,operationId:state.operationId,changed:false,files:state.actions.length};}
  if(!state)state=planAssistantMigration(root);
  if(!apply)return {complete:true,dryRun:true,files:state.actions.length,changes:state.actions.map(a=>({path:a.path,before:a.beforeHash,after:a.afterHash})),identityRuns:state.identityRuns};
  // All current inputs must still match before the first write; resumptions allow only exact before/after states.
  for(const a of state.actions){const actual=hash(safe(root,a.path));if(actual!==a.beforeHash&&actual!==a.afterHash)fail('Concurrent modification preserved: '+a.path);}
  persist(file,state);
  for(let i=0;i<state.actions.length;i++){const a=state.actions[i],target=safe(root,a.path),actual=hash(target);if(actual===a.afterHash)continue;if(actual!==a.beforeHash)fail('Concurrent modification preserved: '+a.path);hooks.beforeAction?.(i,a);if(a.after===null){if(existsSync(target))unlinkSync(target);}else{mkdirSync(dirname(target),{recursive:true});const tmp=target+'.assistant-'+randomUUID();writeFileSync(tmp,Buffer.from(a.after,'base64'),{mode:a.mode??0o600});if(hash(target)!==a.beforeHash){unlinkSync(tmp);fail('Concurrent modification preserved: '+a.path);}renameSync(tmp,target);}hooks.afterAction?.(i,a);}
  mkdirSync(join(root,'能力/助理'),{recursive:true});state.status='complete';persist(file,state);return {complete:true,changed:!!state.actions.length,files:state.actions.length,operationId:state.operationId,identityRuns:state.identityRuns.length};
 },{reclaimStale:true,onLocked(){fail('Another migration is running.','MIGRATION_LOCKED');}});
}
