// Only local SDK builds have a recoverable counterpart. Formal package history
// is also the version-reuse ledger and is deliberately outside this service.
import { constants, existsSync } from 'node:fs';
import { lstat, rmdir, readdir, open, readFile, rename, rm, mkdir, copyFile, realpath, unlink } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { gunzipSync, constants as zlib } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';
import { validId, checksum, decodePackage, MAX_PACKAGE } from './protocol.js';
import { safeDirectory, atomicJSON, syncDirectory } from '../shared/durable-json.js';
import { problem } from '../services/workbench-common.js';

const hex = /^[a-f0-9]{64}$/;
const week = 7 * 86400000;
const check = (ok, message='文件已变化，保留原件。') => {
  if (!ok) throw problem('STORAGE_CHANGED', message, 409);
};
const entries = async path => readdir(path).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
async function directory(root, path) {
  const rel=relative(root, path);
  check(rel && !rel.startsWith('..') && !rel.includes(':'));
  let here=root;
  for (const part of rel.split(sep)) {
    here=join(here,part);
    check((await lstat(here)).isDirectory());
  }
  return path;
}
async function bytes(path, limit=8*1024*1024) {
  const s=await lstat(path);
  check(s.isFile() && s.size<=limit);
  return readFile(path);
}
// Read only the bounded v2 manifest prefix for display. Never use this as
// authorization to remove files. The commit path hashes and decodes full bytes.
async function packageLabel(path,id) {
  const fd=await open(path,constants.O_RDONLY | (constants.O_NOFOLLOW??0));
  try {
    const chunk=Buffer.alloc(8192);
    const {bytesRead}=await fd.read(chunk,0,chunk.length,0);
    const prefix=gunzipSync(chunk.subarray(0,bytesRead),{
      finishFlush:zlib.Z_SYNC_FLUSH,maxOutputLength:256*1024
    }).toString('utf8');
    const end=prefix.indexOf(',"files":{');
    if(end<0)return;
    const header=JSON.parse(prefix.slice(0,end)+'}');
    if(header.protocol==='ksf-app-package-v2'&&header.manifest?.id===id&&
      typeof header.manifest.version==='string')return header.manifest.version;
  } catch { /* Legacy and long manifests use the regular validator. */ }
  finally {await fd.close();}
}
async function json(path) { return JSON.parse(await bytes(path)); }
async function locked(path, action) {
  let lock;
  for(let i=0; !lock; i++) {
    try { lock=await open(path,'wx',0o600); }
    catch(e) {
      if(e.code!=='EEXIST'||i>=12)throw e;
      await new Promise(done=>setTimeout(done,40));
    }
  }
  try {
    await lock.writeFile(JSON.stringify({pid:process.pid, nonce:randomUUID()}));
    return await action();
  } finally { await lock.close(); await unlink(path); }
}
function refs(state) {
  check(typeof state.installed==="object" && state.schemaVersion===1 && Number.isSafeInteger(state.revision) && state.installed && !Array.isArray(state.installed));
  const keep=new Set();
  for (const [id,app] of Object.entries(state.installed)) {
    check(validId(id) && app.active);
    for(const release of [app.active,app.pending,app.previous].filter(Boolean)) {
      check(release.manifest?.id===id && hex.test(release.digest));
      keep.add(release.digest);
    }
    if(app.local?.lastDigest) keep.add(app.local.lastDigest);
  }
  return keep;
}
async function leases(root,keep) {
  const dir=join(root,'.agents/runtime-data/applications/instances');
  if(!existsSync(dir)) return;
  await directory(root,dir);
  for(const name of await entries(dir)) if(name.endsWith('.json')) {
    const record=await json(join(dir,name));
    check(hex.test(record.digest),'运行实例信息不完整，暂不整理。');
    keep.add(record.digest);
  }
}
async function project(root,id,app) {
  const path=app.local?.appDirectory;
  if (!path) return null;
  const rel=relative(root,path).split(sep).join('/');
  if(!/^(repositories\/[^/]+(?:\/[^/]+)*|\.agents\/core\/applications\/[^/]+)$/.test(rel)) return null;
  await directory(root,join(path,'.ksf-local/packages'));
  const latest=await json(join(path,'.ksf-local/latest.json'));
  check((await json(join(path,'manifest.json'))).id===id && latest.manifest?.id===id && hex.test(latest.package?.sha256));
  return {path,latest:latest.package.sha256};
}
async function candidates(directory, keep) {
  const items=[];
  for(const name of await entries(directory)) if(/^[a-f0-9]{64}\.ksfapp$/.test(name)) {
    const file=join(directory,name), st=await lstat(file);
    if(st.isFile() && st.size<=MAX_PACKAGE) items.push({digest:name.slice(0,64),mtime:st.mtimeMs,size:st.size});
  }
  items.sort((a,b)=>b.mtime-a.mtime || a.digest.localeCompare(b.digest));
  const unpinned=items.filter(({digest})=>!existsSync(join(directory,digest+'.ksfapp.keep')));
  for(const {digest} of unpinned.slice(0,3))keep.add(digest);
  return items;
}
async function validateTree(dir, decoded, digest) {
  const receipt=await json(join(dir,'release.json'));
  check(receipt.release?.digest===digest && receipt.release.localBuild &&
    isDeepStrictEqual(receipt.release.manifest,decoded.manifest) &&
    Object.keys(receipt.files).length===decoded.files.size);
  let count=0, size=0;
  const folders=new Set();
  for (const name of decoded.files.keys()) {
    const parts=name.split('/');
    for(let i=1;i<parts.length;i++)folders.add(parts.slice(0,i).join('/'));
  }
  async function visit(path,prefix) {
    for(const name of await readdir(path)) {
      const file=join(path,name), key=prefix+name, stat=await lstat(file);
      if(stat.isDirectory()) {
        check(folders.has(key));
        await visit(file,key+'/');
      } else if(key!=='release.json') {
        const entry=decoded.files.get(key);
        check(stat.isFile() && entry && stat.size===entry.data.length &&
          entry.sha256===receipt.files[key]?.sha256 && entry.mode===receipt.files[key]?.mode &&
          entry.data.equals(await readFile(file)));
        count++;size+=stat.blocks*512;
      }
    }
  }
  await visit(dir,'');
  check(count===decoded.files.size);
  return {size,receipt};
}

function idle(root) {
  for(const item of ['system/transaction','service/deployment.json','assistant-migration/active.lock']) {
    check(!existsSync(join(root,'.agents/runtime-data',item)),'系统正在切换，暂不整理。');
  }
}

// Check the expensive package data before locking. While holding the same
// locks as buildApplication and the host, recheck all mutable references.
async function compact(ctx,item,decoded,receipt) {
  const {root,home,appId,path,dest,raw,original,expanded}=ctx;
  const key=item.digest;
  await safeDirectory(root,dest);
  const target=join(dest,key), temp=join(dest,'.prepare-'+randomUUID());
  await mkdir(temp,{mode:0o700});
  try {
    const copy=join(temp,'original.ksfapp');
    await copyFile(original,copy,constants.COPYFILE_EXCL);
    // Windows requires write access to flush the recovery copy. Do not truncate it.
    const fd=await open(copy,'r+');
    try { await fd.sync(); } finally {await fd.close();}
    check(checksum(await bytes(copy,MAX_PACKAGE))===key);
    await atomicJSON(join(temp,'record.json'),{schemaVersion:1,appId,digest:key,at:Date.now(),receipt});
    await locked(join(path,'.ksf-build.lock'),()=>locked(join(home,'.lock'),async()=>{
      idle(root);
      const now=await bytes(join(home,'state.json'));
      check(isDeepStrictEqual(JSON.parse(now).installed[appId], JSON.parse(raw).installed[appId]));
      const state=JSON.parse(now), keep=refs(state);
      await leases(root,keep);
      const current=await project(root,appId,state.installed[appId]);
      check(current?.path===path);
      keep.add(current.latest);
      await candidates(join(path,'.ksf-local/packages'),keep);
      check(!keep.has(key) && !existsSync(original+'.keep') && !existsSync(expanded+'.keep') && !existsSync(target));
      check(checksum(await bytes(original,MAX_PACKAGE))===key);
      await rename(temp,target);
      await syncDirectory(dest);
      if(receipt) {
        const hold=join(target,'expanded');
        await rename(expanded,hold);
        try {
          const verified=await validateTree(hold,decoded,key);
          check(isDeepStrictEqual(verified.receipt,receipt));
        } catch(error) {
          await rename(hold,expanded);
          throw error;
        }
      } else check(!existsSync(expanded));
      await unlink(original);
    }));
    // The recovery copy is durable before either hot copy leaves its slot.
    if(receipt)await rm(join(target,'expanded'),{recursive:true});
  } finally {await rm(temp,{recursive:true,force:true});}
}

export async function localStorage(root,{apply=false,only,limit=Infinity,expected,selection,inventory}={}) {
  root=await realpath(root);
  const home=await directory(root,join(root,'.agents/user-data/applications'));
  const raw=await bytes(join(home,'state.json')),state=JSON.parse(raw), keep=refs(state);
  idle(root);
  await leases(root,keep);
  const report={apps:[],skipped:[],candidates:[],moved:0,bytes:0,eligibleBytes:0};
  const plan=[];
  for (const [appId,app] of Object.entries(state.installed)) {
    if(!app.local?.appDirectory || (only && only!==appId))continue;
    try {
      const source=await project(root,appId,app);
      if(!source)continue;
      const {path,latest}=source, pkgs=join(path,'.ksf-local/packages');
      const installed=join(home,'local/packages',appId);
      await directory(root,installed);
      const dest=join(root,'.agents/runtime-data/storage/recovery',appId);
      if(existsSync(dest))await directory(root,dest);
      keep.add(latest);
      const items=await candidates(pkgs,keep);
      const row={id:appId,name:app.active.manifest.name,packages:items.length,packageBytes:items.reduce((s,p)=>s+p.size,0),
        expanded:(await entries(installed)).filter(x=>hex.test(x)).length,eligible:0,bytes:0};
      report.apps.push(row);
      for(const item of items) {
        if(plan.length>=limit) break;
        const key=item.digest,original=join(pkgs,key+'.ksfapp'),expanded=join(installed,key);
        if(inventory) {
          const hasTree=existsSync(expanded);
          let release;
          if(hasTree){
            await directory(root,expanded);
            release=(await json(join(expanded,'release.json'))).release;
          }
          const version=hasTree?release?.manifest?.version:await packageLabel(original,appId);
          inventory.push({id:appId,name:row.name,digest:key,at:item.mtime,build:release?.localBuild?.number,version,size:item.size,hasTree,
            reason:app.active.digest===key?'当前版本':app.previous?.digest===key?'回退版本':app.pending?.digest===key?'待切换':
              existsSync(original+'.keep')?'已固定':latest===key?'最新版本':keep.has(key)?'近期或在用':'保留'});
        }
        if(keep.has(key)||existsSync(original+'.keep')||existsSync(join(dest,key)))continue;
        try {
          const hasTree=existsSync(expanded);
          if(existsSync(expanded+'.keep'))continue;
          const recent=!hasTree && Date.now()-item.mtime<week;
          if(recent && !inventory && !selection?.includes(key))continue;
          if(selection && !selection.includes(key))continue;
          let size=0;
          // The seven-day grace period still applies to unattended and CLI
          // cleanup. A manual selection may include a more recent idle package.
          const light=recent && (inventory?.at(-1)?.version || (selection && await packageLabel(original,appId)));
          if(!light){
            const pack=await bytes(original,MAX_PACKAGE);
            check(checksum(pack)===key);
            const decoded=decodePackage(pack);
            check(decoded.manifest.id===appId);
            if(hasTree) {
              await directory(root,expanded);
              size=(await validateTree(expanded,decoded,key)).size;
            }
          }
          row.bytes+=size;row.eligible++;report.eligibleBytes+=size;
          report.candidates.push({appId,digest:key,size,expanded:hasTree});
          plan.push({appId,path,dest,original,expanded,item,hasTree,size});
        } catch(e) {report.skipped.push({appId,digest:key,reason:e.code??'unverified'});}
      }
    } catch(e) {report.skipped.push({appId,reason:e.code??'unavailable'});}
  }
  report.token=checksum(JSON.stringify([checksum(raw),report.candidates]));
  if(expected!==undefined)check(expected===report.token,'候选已变化，请重新扫描。');
  if(selection)check(selection.length && selection.every(key=>plan.some(p=>p.item.digest===key)));
  if(apply)for(const ctx of plan) {
    if(selection&&!selection.includes(ctx.item.digest))continue;
    const {item,appId,original,expanded,hasTree}=ctx;
    try {
      const pack=await bytes(original,MAX_PACKAGE);
      check(checksum(pack)===item.digest);
      const decoded=decodePackage(pack);
      check(decoded.manifest.id===appId);
      const receipt=hasTree?(await validateTree(expanded,decoded,item.digest)).receipt:null;
      await compact({...ctx,root,home,raw},item,decoded,receipt);
      report.moved++;report.bytes+=ctx.size;
    } catch(e) {
      report.skipped.push({appId,digest:item.digest,reason:e.code??'changed'});
      if(e.code==='EEXIST'||e.code==='STORAGE_CHANGED')break;
    }
  }
  return report;
}

// Restore the original (and pin it) without installing, starting, or rolling
// back any application. The recovery copy survives a failed or repeated call.
export async function restoreBuild(root,id,key) {
  check(validId(id) && typeof key==='string' && hex.test(key));
  root=await realpath(root);
  const home=await directory(root,join(root,'.agents/user-data/applications'));
  const folder=await directory(root,join(root,'.agents/runtime-data/storage/recovery',id,key));
  const record=await json(join(folder,'record.json'));
  const source=join(folder,'original.ksfapp'), pack=await bytes(source,MAX_PACKAGE);
  check(record.schemaVersion===1 && record.appId===id && record.digest===key && checksum(pack)===key && decodePackage(pack).manifest.id===id);
  const state=await json(join(home,'state.json'));
  const current=await project(root,id,state.installed[id]??{});
  check(current,'请先恢复工程关联，原包仍保留在恢复目录。');
  const {path}=current;
  return locked(join(path,'.ksf-build.lock'),()=>locked(join(home,'.lock'),async()=>{
    idle(root);
    const next=await json(join(home,'state.json'));
    check((await project(root,id,next.installed[id]??{}))?.path===path);
    const target=join(path,'.ksf-local/packages',key+'.ksfapp');
    if(!existsSync(target))await copyFile(source,target,constants.COPYFILE_EXCL);
    check(checksum(await bytes(target,MAX_PACKAGE))===key);
    const pin=await open(target+'.keep','ax',0o600).catch(e=>{if(e.code!=='EEXIST') throw e;});
    await pin?.close();
    return {appId:id,digest:key,pinned:true};
  }));
}

const storageRoot=root=>join(root,'.agents/runtime-data/storage');
export async function setAutomatic(root,enabled) {
  check(typeof enabled==='boolean');
  root=await realpath(root);
  await safeDirectory(root,storageRoot(root));
  await atomicJSON(join(storageRoot(root),'policy.json'),{schemaVersion:1,automatic:enabled});
  return {automatic:enabled};
}
async function automatic(root) {
  const dir=storageRoot(root);
  if(!existsSync(join(dir,'policy.json')))return false;
  await directory(root,dir);
  const policy=await json(join(dir,'policy.json'));
  check(policy.schemaVersion===1 && typeof policy.automatic==='boolean');
  return policy.automatic;
}
export async function storageSummary(root,{packagesOnly=false}={}) {
  root=await realpath(root);
  const result={automatic:await automatic(root),history:0,archiveBytes:0,recoveryBytes:0,recovery:[]};
  const history=join(root,'.agents/runtime-data/core-history');
  const recovery=join(storageRoot(root),'recovery');
  if(!packagesOnly && existsSync(history)){
    await directory(root,history);
    result.history=(await entries(history)).filter(k=>/^[0-9]{13}-[a-f0-9-]{36}\.json$/.test(k)).length;
    const blocks=join(history,'blocks');
    if(existsSync(blocks)) {
      await directory(root,blocks);
      for(const sub of await readdir(blocks,{withFileTypes:true})){
        if(!sub.isDirectory()||!/^\w{2}$/.test(sub.name))continue;
        const dir=join(blocks,sub.name);
        const sizes=await Promise.all((await readdir(dir)).filter(k=>k.endsWith('.zst')).map(k=>lstat(join(dir,k))));
        result.archiveBytes+=sizes.reduce((n,s)=>n+(s.isFile()?s.size:0),0);
      }
    }
  }
  if(existsSync(recovery)){
    await directory(root,recovery);
    for(const id of await entries(recovery)){
      if(!validId(id))continue;
      const folder=await directory(root,join(recovery,id));
      for(const digest of await entries(folder)){
        if(!hex.test(digest))continue;
        const dir=await directory(root,join(folder,digest));
        const record=await json(join(dir,'record.json'));
        const file=await lstat(join(dir,'original.ksfapp'));
        check(file.isFile() && record.appId===id && record.digest===digest);
        result.recoveryBytes+=file.size;
        const release=record.receipt?.release;
        result.recovery.push({id,digest,at:record.at,build:release?.localBuild?.number,size:file.size,
          name:release?.manifest?.name,version:release?.manifest?.version??(packagesOnly?await packageLabel(join(dir,'original.ksfapp'),id):undefined),installedAt:Date.parse(release?.installedAt)||undefined});
      }
    }
  }
  result.recovery.sort((a,b)=>b.at-a.at);
  return result;
}

// Limit foreground work even if an instance already has years of history.
export async function afterLocalInstall(root,appId) {
  root=await realpath(root);
  if(await automatic(root))return localStorage(root,{apply:true,only:appId,limit:2});
}

// Only expose receipt-backed recovery files. Project and live installation paths
// are deliberately outside the delete set, including previously restored copies.
export async function recoveryInventory(root) {
  const home=await directory(root,join(root,'.agents/user-data/applications'));
  const state=await json(join(home,'state.json')),keep=refs(state);
  await leases(root,keep);
  const {automatic,recovery}=await storageSummary(root,{packagesOnly:true});
  const items=[];
  for(const row of recovery) {
    const dir=join(storageRoot(root),'recovery',row.id,row.digest);
    const app=state.installed[row.id], file=await lstat(join(dir,'original.ksfapp'));
    const raw=await bytes(join(dir,'record.json')), record=JSON.parse(raw);
    const exact=(await readdir(dir)).sort().join(',')==='original.ksfapp,record.json';
    const valid=exact && file.isFile() && file.nlink===1 && file.size<=MAX_PACKAGE &&
      record.schemaVersion===1 && record.appId===row.id && record.digest===row.digest &&
      (record.receipt===null || record.receipt?.release?.digest===row.digest);
    items.push({...row,key:row.digest,name:app?.active.manifest.name||row.name||row.id,
      reason:!valid?'待核实':keep.has(row.digest)?'正在使用':'',
      stamp:checksum(JSON.stringify([checksum(raw),file.ino,file.ctimeMs,file.size]))});
  }
  return {items,automatic};
}

export async function deleteRecovery(root,keys,expected) {
  const home=await directory(root,join(root,'.agents/user-data/applications'));
  // Hash outside the app lock, then recheck identities, leases and timestamps
  // under the lock used by restore, compact and install.
  const chosen=async()=>{
    const {items}=await recoveryInventory(root);
    const rows=items.filter(row=>keys.includes(row.key)).sort((a,b)=>a.key.localeCompare(b.key));
    check(rows.length===keys.length && rows.every(r=>!r.reason) && checksum(JSON.stringify(rows))===expected);
    return rows;
  };
  const folder=r=>join(storageRoot(root),'recovery',r.id,r.digest);
  for(const row of await chosen()){
    const pack=await bytes(join(folder(row),'original.ksfapp'),MAX_PACKAGE);
    check(checksum(pack)===row.digest && decodePackage(pack).manifest.id===row.id);
  }
  return locked(join(home,'.lock'),async()=>{
    idle(root);
    const rows=await chosen();
    let removed=0,size=0;
    for(const row of rows){
      const dir=folder(row);
      const hold=join(storageRoot(root),'recovery',row.id,'.deleting-'+randomUUID());
      try {
        await directory(root,dir);
        await rename(dir,hold);
        try {
          await directory(root,hold);
          check((await readdir(hold)).sort().join(',')==='original.ksfapp,record.json');
          const file=await lstat(join(hold,'original.ksfapp'));
          const raw=await bytes(join(hold,'record.json'));
          check(file.isFile() && checksum(JSON.stringify([checksum(raw),file.ino,file.ctimeMs,file.size]))===row.stamp);
          await unlink(join(hold,'original.ksfapp'));
        } catch(error){await rename(hold,dir);throw error;}
        removed++;size+=row.size;
        await unlink(join(hold,'record.json'));
        await rmdir(hold);
      } catch {return {removed,size,incomplete:true};}
    }
    return {removed,size};
  });
}
export {directory,locked,idle,check,bytes,json};
