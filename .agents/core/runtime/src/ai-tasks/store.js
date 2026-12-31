import { randomUUID } from 'node:crypto';
import {acquireServiceLock} from '../services/service-lock.js';
import { hostname } from 'node:os';
import { mkdir, lstat, readFile, open, link, rm, readdir } from 'node:fs/promises';
import { join, dirname, resolve, relative } from 'node:path';
import { requireAI, fail,sha256,canonical } from './schema.js';
import {replaceFile,syncDirectory} from '../platform/index.js';
export {syncDirectory};

export function snapshotDigest(t){
  return sha256(canonical([t.aiTaskId,t.appId,t.requestDigest,JSON.parse(JSON.stringify(t.snapshot))]));
}

export async function safeDirectory(root, target) {
  const base = resolve(root), rel = relative(base, resolve(target));
  requireAI(rel === '' || (!rel.startsWith('..') && !rel.includes(':')), 'AI_PATH_INVALID', 'AI 数据路径越界。');
  let current = base;
  for (const part of rel.split(/[\\/]/).filter(Boolean)) {
    current = join(current, part);
    try { await mkdir(current, { mode: 0o700 }); } catch (error) { if (error.code !== 'EEXIST') throw error; }
    const stat = await lstat(current);
    requireAI(stat.isDirectory() && !stat.isSymbolicLink(), 'AI_PATH_INVALID', 'AI 数据目录不能是符号链接。');
  }
}
// An image supervisor receipt contains at most one bounded base64 PNG.
const recordLimit = path => path.endsWith('.receipt.json') ? 18 * 1024 * 1024 : 8 * 1024 * 1024;
export async function atomicJSON(path, value) {
  const bytes = JSON.stringify(value) + '\n';
  requireAI(Buffer.byteLength(bytes) <= recordLimit(path), 'AI_STORAGE_LIMIT', '任务记录超过存储上限，已保留原件。');
  await atomicBytes(path, bytes);
}
export async function atomicBytes(path, bytes) {
  const temp = `${path}.${randomUUID()}.tmp`;
  let fd;
  try { fd = await open(temp, 'wx', 0o600); await fd.writeFile(bytes); await fd.sync(); await fd.close(); fd = undefined; await replaceFile(temp, path); await syncDirectory(dirname(path)); }
  finally { await fd?.close(); await rm(temp, { force: true }); }
}
export async function readJSON(path, fallback) {
  try {
    const stat = await lstat(path);
    requireAI(stat.isFile() && !stat.isSymbolicLink() && stat.size <= recordLimit(path), 'AI_STORAGE_INVALID', 'AI 数据必须是有界普通文件。');
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; if (error instanceof SyntaxError) throw fail('AI_STORAGE_INVALID', 'AI 记录损坏；请保留原件并检查。'); throw error; }
}
function deadWriter(owner){
  if(owner?.schemaVersion!==1||owner.hostname!==hostname()||!Number.isSafeInteger(owner.pid)||
    owner.pid<=0||typeof owner.nonce!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(owner.nonce))return false;
  try{process.kill(owner.pid,0);return false}
  catch(error){return error.code==='ESRCH'}
}

async function acquireWriter(path){
  const owner={schemaVersion:1,pid:process.pid,hostname:hostname(),nonce:randomUUID()};
  const busy=()=>fail('AI_SERVICE_BUSY','本实例已有 AI 协调进程，或写锁归属无法核实。',{status:409});
  const claim=path+'.claim.'+owner.nonce;
  try{
    // Publish a complete owner in one exclusive operation, even on a crash.
    const file=await open(claim,'wx',0o600);
    try{await file.writeFile(JSON.stringify(owner));await file.sync()}finally{await file.close()}
    for(;;){
      try{await link(claim,path);break}
      catch(error){if(error.code!=='EEXIST')throw error}
      const old=await readJSON(path,null);
      if(!deadWriter(old))throw busy();
      // Two stale-owner observers must not remove the winner's new lock.
      const release=await acquireServiceLock(path+'.reap').catch(error=>{
        if(error.code==='SERVICE_ALREADY_RUNNING')throw busy();
        throw error;
      });
      try{
        const current=await readJSON(path,null);
        if(current?.nonce!==old.nonce||!deadWriter(current))throw busy();
        await rm(path);
      }finally{await release()}
    }
  }finally{await rm(claim,{force:true})}
  return async()=>{
    if((await readJSON(path,null))?.nonce===owner.nonce)await rm(path);
  };
}

// Compare cleanup candidates to the durable representation, without hydrated output.
export function taskRecord(task) {
  return task.output ? { ...task, output: { format: task.output.format, artifacts: task.output.artifacts } } : task;
}

export async function createAIStore(root,onIndexError) {
  const home = join(root, '.agents/user-data/ai'), runtime = join(root, '.agents/runtime-data/ai');
  await safeDirectory(root, home); await safeDirectory(root, runtime);
  for (const dir of ['tasks', 'materials', 'results']) await safeDirectory(root, join(home, dir));
  const close=await acquireWriter(join(runtime,'writer.lock'));
  try {
    const tasks = new Map(), live = new Map(), bySession = new Map(), damagedResults = new Set();
    function remember(task) {
      const id = task.aiTaskId, session = task.builder?.sessionId;
      if (session && !tasks.has(id)) {
        const key = canonical([task.appId,session]);
        if (!bySession.has(key)) bySession.set(key, []);
        bySession.get(key).push(id);
      }
      tasks.set(id,task);
      if (!['succeeded','failed','cancelled'].includes(task.status) || task.attempts.at(-1)?.stopConfirmed === false)
        live.set(id,task);
      else live.delete(id);
    }
    for (const name of await readdir(join(home, 'tasks'))) if (name.endsWith('.json')) {
      requireAI(/^[a-f0-9-]{36}\.json$/.test(name), 'AI_STORAGE_INVALID', '未知任务记录，请保留并检查。');
      const task = await readJSON(join(home, 'tasks', name));
      requireAI(task.schemaVersion === 1 && task.aiTaskId === name.slice(0, -5) && task.request && task.snapshot && task.events?.length && Array.isArray(task.attempts), 'AI_STORAGE_VERSION', '任务存储格式未知或损坏，拒绝覆盖。');
      requireAI(['queued','running','retry_wait','reconciling','succeeded','failed','cancelled'].includes(task.status)&&Number.isSafeInteger(task.revision)&&task.events.length===task.revision&&task.events.every((event,index)=>event.seq===index+1)&&task.events.at(-1).status===task.status&&task.requestDigest===sha256(canonical(task.request))&&task.appId===task.caller?.appId,'AI_STORAGE_INVALID','任务状态、请求摘要或事件序列损坏，拒绝派发。');
      for(const key of ['acceptedOrder','dispatchOrder']){
        if(Object.hasOwn(task,key))requireAI(Number.isSafeInteger(task[key])&&task[key]>0&&task[key]<Number.MAX_SAFE_INTEGER,
          'AI_STORAGE_INVALID','任务顺序记录无效。');
      }
      const attempts=task.attempts;
      requireAI(attempts.every((a,i)=>a && typeof a.stopConfirmed==='boolean' &&
        (a.stopConfirmed || i===attempts.length-1)) &&
        (!['running','reconciling'].includes(task.status)||attempts.at(-1)?.stopConfirmed===false) &&
        (task.status!=='queued'||!attempts.length) &&
        (task.status!=='succeeded'||attempts.at(-1)?.stopConfirmed===true),
        'AI_STORAGE_INVALID','任务执行与退出记录不完整。');
      requireAI(!Object.hasOwn(task,'snapshotDigest')||task.snapshotDigest===snapshotDigest(task),
        'AI_STORAGE_INVALID','执行快照摘要不匹配。');
      remember(task);
    }
    return { root, home, runtime, tasks, live, damagedResults, close,
      turns:(app,id)=>(bySession.get(canonical([app,id]))??[]).map(key=>tasks.get(key)),
      async save(task) {
        task.snapshotDigest??=snapshotDigest(task);
        // Persist the reference only. The in-memory view is hydrated from results on restart.
        const record = taskRecord(task);
        await atomicJSON(join(home, 'tasks', task.aiTaskId + '.json'), record);
        remember(task);
        try{this.index.save(task)}
        catch(cause){
          // The file may already be visible on restart. Never report a clean rejection.
          const error=fail('AI_INDEX_WRITE_FAILED','任务已落盘，索引写入失败。请修复存储并重启后按原业务键核对。',{cause,outcomeUnknown:true});
          onIndexError?.(error);
          throw error;
        }
      }
    };
  } catch (error) { await close(); throw error; }
}
