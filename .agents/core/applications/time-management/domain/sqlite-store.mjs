import {withHistory} from './history-store.mjs';
import {backupTarget} from './backup-target.mjs';
import {APPLICATION_ID} from './identity.mjs';
import {INBOX_CLEAR_HISTORY,clearedInboxHistory} from './inbox-history.mjs';
/** App-owned SQLite records, indexed queries, atomic receipts and durable revision feed. */
import fs from 'node:fs';import path from 'node:path';import {DatabaseSync} from 'node:sqlite';
import {canonical,clone,hash,safe,GROUPS,encode} from './storage.mjs';import {need,fail} from './dates.mjs';
export const SQLITE_FILE='time-management.sqlite';
const STATE='机器/同步状态.json';
const SCHEMA=`
CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
INSERT INTO meta VALUES('revision','0'),('application','${APPLICATION_ID}');
CREATE TABLE objects(kind TEXT NOT NULL,id TEXT NOT NULL,value TEXT NOT NULL,version TEXT NOT NULL,name TEXT,status TEXT,parent_kind TEXT,parent_id TEXT,order_no REAL,modified TEXT,defer_kind TEXT,defer_value TEXT,planned_kind TEXT,planned_value TEXT,due_kind TEXT,due_value TEXT,PRIMARY KEY(kind,id));
CREATE INDEX objects_status ON objects(kind,status,order_no,id);
CREATE INDEX objects_parent ON objects(kind,parent_kind,parent_id,order_no,id);
CREATE INDEX objects_planned ON objects(kind,planned_value);
CREATE INDEX objects_due ON objects(kind,due_value);
CREATE TABLE object_tags(kind TEXT NOT NULL,id TEXT NOT NULL,tag_id TEXT NOT NULL,PRIMARY KEY(kind,id,tag_id),FOREIGN KEY(kind,id) REFERENCES objects(kind,id) ON DELETE CASCADE);
CREATE INDEX tag_objects ON object_tags(tag_id,kind,id);
CREATE TABLE reference_items(list_kind TEXT NOT NULL DEFAULT 'records',list_id TEXT NOT NULL,id TEXT NOT NULL,parent_id TEXT,order_no REAL,value TEXT NOT NULL,PRIMARY KEY(list_id,id),FOREIGN KEY(list_kind,list_id) REFERENCES objects(kind,id) ON DELETE CASCADE);
CREATE INDEX reference_parent ON reference_items(list_id,parent_id,order_no);
CREATE TABLE operations(id TEXT PRIMARY KEY,payload TEXT NOT NULL,at TEXT NOT NULL,result TEXT NOT NULL);
CREATE TABLE operation_events(operation_id TEXT NOT NULL,ordinal INTEGER NOT NULL,task_id TEXT,at TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(operation_id,ordinal),FOREIGN KEY(operation_id) REFERENCES operations(id) ON DELETE CASCADE);
CREATE INDEX events_task ON operation_events(task_id,at,operation_id,ordinal);
CREATE TABLE machine(key TEXT PRIMARY KEY,value TEXT NOT NULL,version TEXT NOT NULL);
CREATE TABLE sync_links(kind TEXT NOT NULL,id TEXT NOT NULL,scope TEXT,value TEXT NOT NULL,PRIMARY KEY(kind,id));
CREATE INDEX sync_scope ON sync_links(scope,kind,id);
CREATE TABLE changes(revision INTEGER PRIMARY KEY,value TEXT NOT NULL);
PRAGMA user_version=1;`;
export class SQLiteStore {
 constructor(root,options={}){this.root=path.resolve(root);this.path=path.join(this.root,SQLITE_FILE);this.failAfter=options.failAfter;this.cache=new Map();this.machineCache=new Map();this.statements=new Map();this.engine='sqlite';this.depth=0;}
 open(write=false){
  if(this.db)return this.db;if(!fs.existsSync(this.path)&&!write)return null;
  safe(this.root,SQLITE_FILE);need(!fs.existsSync(this.path+'.initializing'),'数据库正在初始化，请稍后重试','BUSY');if(write)fs.mkdirSync(this.root,{recursive:true});let created=false;const lock=this.path+'.initializing';let lockFd;try{if(!fs.existsSync(this.path)){try{lockFd=fs.openSync(lock,'wx',0o600);}catch(e){throw fail('BUSY','数据库正在初始化，请稍后重试');}if(!fs.existsSync(this.path)){const fd=fs.openSync(this.path,'wx',0o600);fs.closeSync(fd);created=true;}}}catch(e){if(lockFd!=null){fs.closeSync(lockFd);fs.unlinkSync(lock);}throw e;}let db;
  try{db=new DatabaseSync(this.path);db.exec('PRAGMA busy_timeout=2000;PRAGMA foreign_keys=ON;PRAGMA synchronous=FULL;');const version=db.prepare('PRAGMA user_version').get().user_version;
   need(created||version===1,'SQLite版本不兼容，保留数据库并停止读取','DATA_INCOMPATIBLE');if(created){db.exec('BEGIN IMMEDIATE;'+SCHEMA+'COMMIT;');}
   need(db.prepare("SELECT value FROM meta WHERE key='application'").get()?.value===APPLICATION_ID,'数据库不属于当前应用，请使用显式身份交接工具','CORRUPT_RECORD');db.exec('PRAGMA journal_mode=WAL;');this.db=db;return db;
  }catch(e){db?.close();throw e.code&&['DATA_INCOMPATIBLE','CORRUPT_RECORD'].includes(e.code)?e:fail('CORRUPT_RECORD','SQLite无法读取，未退回旧Markdown：'+e.message);}finally{if(lockFd!=null){fs.closeSync(lockFd);fs.unlinkSync(lock);}}
 }
 stmt(sql){const db=this.open();if(!db)return null;if(!this.statements.has(sql))this.statements.set(sql,db.prepare(sql));return this.statements.get(sql);}
 ready(){this.open();}
 revision(){return Number(this.stmt("SELECT value FROM meta WHERE key='revision'")?.get()?.value||0);}
 snapshot(read){const db=this.open();if(!db||this.depth)return read();db.exec('BEGIN');this.depth++;try{const out=read();db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}finally{this.depth--;}}
 relative(kind,id){need(GROUPS[kind],'未知数据类型');need(typeof id==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(id),'对象ID无效');return GROUPS[kind]+'/'+encodeURIComponent(id)+'.md';}
 row(row){if(!row)return null;const key=row.kind+':'+row.id,cached=this.cache.get(key);let value=cached?.version===row.version?cached.data:JSON.parse(row.value);this.cache.set(key,{version:row.version,data:value});return {data:clone(value),version:row.version};}
 get(kind,id){this.relative(kind,id);return this.row(this.stmt('SELECT kind,id,value,version FROM objects WHERE kind=? AND id=?')?.get(kind,id));}
 list(kind){need(GROUPS[kind],'未知数据类型');return (this.stmt('SELECT kind,id,value,version FROM objects WHERE kind=? ORDER BY order_no,id')?.all(kind)||[]).map(x=>this.row(x));}
 json(key){if(key==='机器/代次.json')return {id:String(this.revision())};const row=this.stmt('SELECT value,version FROM machine WHERE key=?')?.get(key);if(!row)return null;const cached=this.machineCache.get(key);if(cached?.version===row.version)return clone(cached.data);let data=JSON.parse(row.value);if(key===STATE&&data){data.links={tags:{},projects:{},tasks:{}};for(const link of this.stmt('SELECT kind,id,value FROM sync_links').all())data.links[link.kind][link.id]=JSON.parse(link.value);}this.machineCache.set(key,{version:row.version,data});return clone(data);}
 syncStateForStatus(){const row=this.stmt('SELECT value,version FROM machine WHERE key=?')?.get(STATE);if(!row)return null;if(this.statusState?.version===row.version)return this.statusState.data;const data=JSON.parse(row.value);data.links={tags:{},projects:{},tasks:{}};for(const row of this.stmt('SELECT kind,id,value,scope FROM sync_links').all()){const link=JSON.parse(row.value);data.links[row.kind][row.id]={scope:link.scope,base:link.base,initialArrangement:link.initialArrangement,localOnlyFields:link.localOnlyFields,historyRestore:link.historyRestore,...(row.kind==='projects'?{remoteId:link.remoteId}:{}),...(row.kind==='tasks'?{raw:{projectId:link.raw?.projectId??null}}:{})};}this.statusState={version:row.version,data};return data;}

 receipt(id){need(typeof id==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(id),'需要稳定操作编号');const r=this.stmt('SELECT * FROM operations WHERE id=?')?.get(id);return r?{id:r.id,payload:r.payload,at:r.at,result:JSON.parse(r.result)}:null;}
 operations(){return (this.stmt('SELECT * FROM operations ORDER BY at,id')?.all()||[]).map(r=>({id:r.id,payload:r.payload,at:r.at,result:JSON.parse(r.result)}));}
 eventReceipts(){const map=new Map();for(const r of this.stmt('SELECT operation_id,at,value FROM operation_events ORDER BY at,operation_id,ordinal')?.all()||[]){if(!map.has(r.operation_id))map.set(r.operation_id,{id:r.operation_id,at:r.at,result:{events:[]}});map.get(r.operation_id).result.events.push(JSON.parse(r.value));}return [...map.values()];}
 putObject(kind,data,version){
  const value=canonical(data),parent=data.container||{kind:kind==='tags'?'tag':null,id:data.parentId||null};
  this.stmt('INSERT INTO objects(kind,id,value,version,name,status,parent_kind,parent_id,order_no,modified,defer_kind,defer_value,planned_kind,planned_value,due_kind,due_value) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET value=excluded.value,version=excluded.version,name=excluded.name,status=excluded.status,parent_kind=excluded.parent_kind,parent_id=excluded.parent_id,order_no=excluded.order_no,modified=excluded.modified,defer_kind=excluded.defer_kind,defer_value=excluded.defer_value,planned_kind=excluded.planned_kind,planned_value=excluded.planned_value,due_kind=excluded.due_kind,due_value=excluded.due_value').run(kind,data.id,value,version,data.name||'',data.status||null,parent.kind||null,parent.id||null,data.order??0,data.modified||null,data.deferDate?.kind||null,data.deferDate?.value||null,data.plannedDate?.kind||null,data.plannedDate?.value||null,data.dueDate?.kind||null,data.dueDate?.value||null);
  this.stmt('DELETE FROM object_tags WHERE kind=? AND id=?').run(kind,data.id);for(const tag of data.tagIds||[])this.stmt('INSERT INTO object_tags VALUES(?,?,?)').run(kind,data.id,tag);
  if(kind==='records'&&data.category==='reference-list'){this.stmt('DELETE FROM reference_items WHERE list_id=?').run(data.id);for(const item of data.items||[])this.stmt('INSERT INTO reference_items(list_id,id,parent_id,order_no,value) VALUES(?,?,?,?,?)').run(data.id,item.id,item.parentId||null,item.order,canonical(item));}
  this.cache.delete(kind+':'+data.id);
 }
 putMachine(key,data){let value=data;if(key===STATE){this.stmt('DELETE FROM sync_links').run();for(const[k,links]of Object.entries(data?.links||{}))for(const[id,link]of Object.entries(links))this.stmt('INSERT INTO sync_links VALUES(?,?,?,?)').run(k,id,link.scope||null,canonical(link));if(data){value={...data};delete value.links;}}this.stmt('INSERT INTO machine VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,version=excluded.version').run(key,canonical(value),hash(data));this.machineCache.delete(key);if(key===STATE)this.statusState=null;}
 putReceipt(receipt){this.stmt('INSERT INTO operations VALUES(?,?,?,?)').run(receipt.id,receipt.payload,receipt.at,canonical(receipt.result));for(const [i,e]of(receipt.result.events||[]).entries())this.stmt('INSERT INTO operation_events VALUES(?,?,?,?,?)').run(receipt.id,i,e.taskId||null,receipt.at,canonical(e));}
 inboxCount(){return Number(this.stmt("WITH RECURSIVE inbox(id) AS (SELECT id FROM objects WHERE kind='tasks' AND status='active' AND parent_kind='inbox' UNION SELECT child.id FROM objects child JOIN inbox parent ON child.parent_kind='task' AND child.parent_id=parent.id WHERE child.kind='tasks' AND child.status='active') SELECT COUNT(*) AS count FROM inbox").get().count);}
 transaction(request,prepare){
  let committing=false;const db=this.open(true);need(!this.depth,'不支持嵌套写事务','BUSY');try{db.exec('BEGIN IMMEDIATE');}catch(e){throw fail('BUSY','其他操作正在保存，输入已保留');}this.depth++;
  try{const payload=hash(request),prior=this.receipt(request.operationId);if(prior){need(prior.payload===payload,'同一操作编号对应不同内容','OPERATION_CONFLICT');db.exec('COMMIT');return {...prior.result,replayed:true};}
   const mutations=new Map(),machine=new Map(),versions={},tx={get:(k,id)=>this.get(k,id),list:k=>this.list(k),put:(kind,data,expected)=>{const old=this.get(kind,data.id);need((old?.version||'missing')===expected,'内容已改变，请重新读取并合并','CONFLICT');mutations.set(kind+':'+data.id,{kind,data:clone(data),expected});},remove:(kind,id,expected)=>{const old=this.get(kind,id);need(old&&old.version===expected,'归档前内容已改变','CONFLICT');mutations.set(kind+':'+id,{kind,id,expected,remove:true});},machine:(key,value)=>{need(key.startsWith('机器/'),'机器数据路径无效');machine.set(key,clone(value));}};
   const result=withHistory(this,request,tx,prepare)||{},upsert=[],removed=[],tasksChanged=[...mutations.values()].some(x=>x.kind==='tasks'),inboxBefore=tasksChanged?this.inboxCount():0;let n=0;
   for(const x of mutations.values()){const id=x.id||x.data.id,current=this.get(x.kind,id);need((current?.version||'missing')===x.expected,'保存前对象已改变','CONFLICT');if(x.remove){this.stmt('DELETE FROM objects WHERE kind=? AND id=?').run(x.kind,id);this.cache.delete(x.kind+':'+id);removed.push({kind:x.kind,id});}else{const version=hash(x.data);this.putObject(x.kind,x.data,version);versions[id]=version;upsert.push({kind:x.kind,id,data:x.data,version});}if(++n===this.failAfter)throw fail('INTERRUPTED','模拟SQLite提交前中断');}
   if(tasksChanged&&inboxBefore>0){const after=this.inboxCount();if(after===0){const history=clearedInboxHistory(machine.get(INBOX_CLEAR_HISTORY)||this.json(INBOX_CLEAR_HISTORY),inboxBefore,after,this.get('timetable','personal')?.data.timezone,request.operationId);if(history)machine.set(INBOX_CLEAR_HISTORY,history);}}
   for(const[k,v]of machine){this.putMachine(k,v);if(++n===this.failAfter)throw fail('INTERRUPTED','模拟SQLite提交前中断');}
   const revision=this.revision()+1;this.stmt("UPDATE meta SET value=? WHERE key='revision'").run(String(revision));const changeSet={revision,upsert,removed,invalidated:[...new Set([...upsert.map(x=>x.kind),...removed.map(x=>x.kind),...(machine.size?['sync']:[]),...(machine.has('机器/中国节假日.json')?['timetable']:[])])]},out={...result,versions,operationId:request.operationId,changeSet};
   this.stmt('INSERT INTO changes VALUES(?,?)').run(revision,canonical(changeSet));this.putReceipt({id:request.operationId,payload,at:new Date().toISOString(),result:out});committing=true;db.exec('COMMIT');return out;
  }catch(e){let rolledBack=false;try{db.exec('ROLLBACK');rolledBack=true;}catch{}this.cache.clear();this.machineCache.clear();this.statusState=null;if(committing&&!rolledBack)throw fail('OUTCOME_UNKNOWN','提交结果未知，请核对原操作编号：'+request.operationId);throw e;}finally{this.depth--;}
 }
 changes(since){need(Number.isSafeInteger(since)&&since>=0,'修订号无效');return (this.stmt('SELECT value FROM changes WHERE revision>? ORDER BY revision')?.all(since)||[]).map(r=>JSON.parse(r.value));}
 inspect(){const db=this.open();return {format:'ksf-time-sqlite-v1',engine:'sqlite',schemaVersion:1,root:this.root,database:this.path,exists:!!db,revision:this.revision(),recoveryRequired:false,...(db?{integrity:db.prepare('PRAGMA quick_check').all().map(x=>Object.values(x)[0]),foreignKeys:db.prepare('PRAGMA foreign_key_check').all()}:{} )};}
 recover(){this.open();return {recovered:false};}
 reindex(request){return this.transaction(request,()=>{for(const kind of Object.keys(GROUPS))for(const row of this.list(kind))this.putObject(kind,row.data,row.version);return {data:{rebuilt:true}};});}
 backup(destination,operationId){const target=path.resolve(destination);need(target!==this.root&&!target.startsWith(this.root+path.sep),'备份位置不能在原目录内');const output=backupTarget(target,this.root,operationId);if(output.complete)return output.complete;const dest=path.join(output.stage,SQLITE_FILE);try{const reader=new DatabaseSync(this.path,{readOnly:true});try{reader.exec('VACUUM INTO '+"'"+dest.replaceAll("'","''")+"'");}finally{reader.close();}const check=new DatabaseSync(dest,{readOnly:true});try{need(check.prepare('PRAGMA quick_check').get().quick_check==='ok','备份完整性检查失败');}finally{check.close();}if(this.backupFailAt==='copied')throw fail('INTERRUPTED','模拟SQLite备份复制后中断');return output.finish({path:target,source:this.root,operationId,at:new Date().toISOString(),engine:'sqlite'});}catch(e){throw fail(e.code||'BACKUP_FAILED','备份未完成，原数据库保留：'+e.message);}}
 exportMarkdown(destination,operationId){const target=path.resolve(destination),marker=path.join(target,'导出回执.json');if(fs.existsSync(marker)){const out=JSON.parse(fs.readFileSync(marker,'utf8'));need(out.operationId===operationId&&out.source===this.root,'导出目录不属于本次操作','OPERATION_CONFLICT');for(const item of out.files)need(hash(fs.readFileSync(path.join(target,item.path)))===item.hash,'已导出文件发生变化','VERIFICATION_FAILED');return out;}const staging=target+'.incomplete';if(fs.existsSync(staging))fs.rmSync(staging,{recursive:true});need(!fs.existsSync(target),'导出位置已存在');return this.snapshot(()=>{const files=[];for(const kind of Object.keys(GROUPS))for(const row of this.list(kind)){const rel=this.relative(kind,row.data.id),p=path.join(staging,rel),bytes=encode(row.data,kind);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,bytes);files.push({path:rel,hash:hash(bytes)});}const out={path:target,source:this.root,operationId,engine:'sqlite',revision:this.revision(),files};fs.writeFileSync(path.join(staging,'导出回执.json'),canonical(out));fs.renameSync(staging,target);return out;});}
 close({checkpoint=false}={}){if(checkpoint&&this.db)this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');this.db?.close();this.db=null;this.statements.clear();this.cache.clear();this.machineCache.clear();}
}
