import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstatSync } from 'node:fs';
import { lstat, readdir, realpath, rename, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { checksum } from '../applications/protocol.js';
import {
  localStorage, recoveryInventory, deleteRecovery, directory, locked, idle, check, bytes, json
} from '../applications/local-retention.js';

const hex=/^[a-f0-9]{64}$/;
const archiveId=/^\d{13}-[a-f0-9-]{36}$/;
const history=root=>join(root,'.agents/runtime-data/core-history');
const exists=path=>lstatSync(path,{throwIfNoEntry:false})!==undefined;
const sum=rows=>rows.reduce((n,row)=>n+row.size,0);
const sorted=rows=>rows.sort((a,b)=>a.key.localeCompare(b.key));
const token=value=>checksum(JSON.stringify(value));

// Work on a worker thread. Group blocks by the exact set of archives using them.
// The browser can price any selection without receiving 38,000 file paths.
async function archives(root) {
  const base=history(root), items=[], blocks=new Map(), groups=new Map();
  if(!exists(base))return {items,groups:[],blocks,size:0};
  await directory(root,base);
  for(const filename of (await readdir(base)).sort()){
    if(!filename.endsWith('.json')||filename==='automatic.json')continue;
    const key=filename.slice(0,-5);
    check(archiveId.test(key));
    const raw=await bytes(join(base,filename),64*1024*1024), rec=JSON.parse(raw);
    check(rec.format===1 && rec.id===key && hex.test(rec.sha256) && Array.isArray(rec.blocks) &&
      rec.blocks.length && rec.blocks.every(b=>typeof b==='string'&&hex.test(b)));
    const folder=join(root,'.agents/runtime-data/system/backups',key);
    let reason='待核实';
    try {
      await directory(root,folder);
      const receipt=await json(join(folder,'archive.json')), retired=await json(join(folder,'retention.json'));
      const meta=await json(join(folder,'meta.json'));
      if(receipt.id===key && receipt.sha256===rec.sha256 && retired.schemaVersion===1 &&
         retired.rollbackRetired===true && retired.reason==='superseded-official-rollback' &&
         ['update','rollback'].includes(meta.operation) && meta.from===rec.meta?.from &&
         (await bytes(join(folder,'committed'))).toString().trim()===key &&
         !['old-core','.history-compare','archive-deleted.json'].some(p=>exists(join(folder,p)))) {
        reason=exists(join(folder,'keep'))||exists(join(base,filename+'.keep'))?'已固定':'';
      }
    } catch { /* Still count every reference, even when a receipt is missing. */ }
    const row={key,name:'Core '+(rec.meta?.from||'历史版本'),version:rec.meta?.to,reason,automatic:rec.automatic===true,
      at:Number(key.slice(0,13)),size:0,stamp:checksum(raw)};
    items.push(row);
    for(const hash of new Set(rec.blocks)) {
      if(!blocks.has(hash))blocks.set(hash,[]);
      blocks.get(hash).push(row);
    }
  }
  const checked=new Set();
  for(const [hash,owners] of blocks){
    const dir=join(base,'blocks',hash.slice(0,2));
    if(!checked.has(dir)){await directory(root,dir);checked.add(dir);}
    const file=lstatSync(join(dir,hash+'.zst'));
    check(file.isFile()&&file.nlink===1&&file.size>0);
    if(owners.length===1)owners[0].size+=file.size;
    const keys=owners.map(r=>r.key), signature=keys.join(',');
    if(!groups.has(signature))groups.set(signature,{keys,size:0});
    groups.get(signature).size+=file.size;
  }
  const shares=[...groups.values()];
  return {items,blocks,groups:shares,size:sum(shares)};
}

async function builds(root,selection) {
  const inventory=[];
  const plan=await localStorage(root,{inventory,selection});
  const items=inventory.map(row=>{
    const candidate=plan.candidates.find(c=>c.digest===row.digest);
    const unknown=plan.skipped.some(c=>c.digest===row.digest);
    return {...row,key:row.digest,size:row.size+(candidate?.size??0),duplicate:candidate?.size??0,
      reason:unknown?'待核实':candidate?'':row.reason};
  });
  return {items,size:sum(items),plan:plan.token,unavailable:plan.skipped.filter(s=>!s.digest).length};
}

export async function browse(root) {
  root=await realpath(root);
  const data={finder:process.platform==='darwin'};
  // Damaged or incomplete categories must not hide the remaining inventory.
  try {
    const {items,automatic}=await recoveryInventory(root);
    data.packages={items,size:sum(items)};
    data.automatic=automatic;
  }catch { data.packages=null; }
  try {
    const {items,groups,size}=await archives(root);
    data.core={items,groups,size};
  }catch { data.core=null; }
  try { data.local=await builds(root); }catch { data.local=null; }
  return data;
}

async function selection(root,category,keys){
  check(Array.isArray(keys)&&keys.length>0&&keys.length<=10000&&new Set(keys).size===keys.length);
  check(['core','packages','local'].includes(category)&&keys.every(key=>typeof key==='string'&&
    (category==='core'?archiveId:hex).test(key)));
  const data=category==='core'?await archives(root):category==='packages'?await recoveryInventory(root):await builds(root,keys);
  const selected=new Set(keys);
  const rows=sorted(data.items.filter(r=>selected.has(r.key)));
  check(rows.length===keys.length&&rows.every(row=>!row.reason));
  const size=category==='core'?sum(data.groups.filter(g=>g.keys.every(k=>selected.has(k)))):
    sum(rows);
  return {data,rows,size,signature:token([category,rows,size,data.plan,category==='core'?data.items:null])};
}

// Rotation uses the same receipts, stale-selection checks and last-owner
// accounting as the workbench. Manual and unverified saves never count.
export async function rotateCoreHistory(root,created,keep,preserve){
  check(Number.isSafeInteger(keep)&&keep>=1&&typeof preserve==='function');
  root=await realpath(root);
  const {items}=await archives(root);
  const eligible=items.filter(row=>row.automatic&&!row.reason).sort((a,b)=>b.at-a.at);
  if(eligible.length<=keep||eligible[0].key!==created)return;
  const keys=[eligible.at(-1).key];
  const plan=await selection(root,'core',keys);
  check(token(items)===token(plan.data.items));
  return dropArchives(root,keys,plan.signature,preserve);
}

async function dropArchives(root,keys,expected,preserve){
  const base=await directory(root,history(root));
  return locked(join(base,'.write.lock'),async()=>{
    idle(root);
    const {data,rows,size,signature}=await selection(root,'core',keys);
    check(signature===expected);
    if(preserve){
      check(rows.length===1&&rows[0].automatic);
      await preserve(rows[0]);
      idle(root);
      check((await selection(root,'core',keys)).signature===expected);
    }
    const selected=new Set(keys);
    const reclaim=[...data.blocks].filter(([,owners])=>owners.every(owner=>selected.has(owner.key)));
    // Retire indexes before reclaiming any chunks. Interruption can leave
    // unclaimed blocks, never a retained index pointing into the deleted set.
    let removed=0,freed=0;
    try{
      for(const row of rows){
        const folder=await directory(root,join(root,'.agents/runtime-data/system/backups',row.key));
        const index=join(base,row.key+'.json');
        idle(root);
        check(!exists(join(folder,'keep'))&&!exists(index+'.keep')&&
          checksum(await bytes(index,64*1024*1024))===row.stamp);
        await rename(join(folder,'archive.json'),join(folder,'archive-deleted.json'));
        try {await unlink(index);}
        catch(e){await rename(join(folder,'archive-deleted.json'),join(folder,'archive.json'));throw e;}
        removed++;
      }
      for(const [hash] of reclaim){
        const path=join(await directory(root,join(base,'blocks',hash.slice(0,2))),hash+'.zst');
        const st=await lstat(path);
        check(st.isFile()&&st.nlink===1);
        await unlink(path);
        freed+=st.size;
      }
      return {removed,size:freed,incomplete:freed!==size};
    }catch {return {removed,size:freed,incomplete:true};}
  });
}

export async function storageSelection(root,{category,keys,operation,signature,retain=false}) {
  root=await realpath(root);
  check(!retain||category==='local');
  if(operation==='remove'&&category==='core')return dropArchives(root,keys,signature);
  const result=await selection(root,category,keys);
  if(operation==='estimate')return {signature:result.signature,
    size:retain?result.rows.reduce((n,r)=>n+r.duplicate,0):result.size,count:result.rows.length};
  check(operation==='remove'&&signature===result.signature);
  if(category==='packages')return deleteRecovery(root,keys,token(result.rows));
  check(category==='local');
  const report=await localStorage(root,{apply:true,expected:result.data.plan,selection:keys});
  if(retain)return {removed:report.moved,size:report.bytes,incomplete:report.moved!==keys.length};
  // Stage through the verified compact path. If a race prevents staging the
  // full set, keep every staged package recoverable and report partial work.
  if(report.moved!==keys.length)return {removed:0,size:report.bytes,incomplete:true};
  try {
    const staged=await selection(root,'packages',keys);
    const outcome=await deleteRecovery(root,keys,token(staged.rows));
    return {...outcome,size:outcome.size+report.bytes};
  }catch {return {removed:0,size:report.bytes,incomplete:true};}
}

// Resolve a current record, never a caller-supplied path or a command string.
export async function revealItem(root,{category,key}) {
  root=await realpath(root);
  check(process.platform==='darwin'&&typeof key==='string');
  let path;
  if(category==='core'){
    check(archiveId.test(key));
    path=join(history(root),key+'.json');
  } else if(category==='packages'){
    const row=(await recoveryInventory(root)).items.find(r=>r.key===key);
    check(row);
    path=join(root,'.agents/runtime-data/storage/recovery',row.id,key,'original.ksfapp');
  } else {
    check(category==='local'&&hex.test(key));
    const row=(await builds(root)).items.find(r=>r.key===key);
    check(row);
    const state=await json(join(root,'.agents/user-data/applications/state.json'));
    const dir=state.installed[row.id]?.local?.appDirectory;
    check(dir);
    path=join(dir,'.ksf-local/packages',key+'.ksfapp');
  }
  await directory(root,dirname(path));
  check((await lstat(path)).isFile());
  await promisify(execFile)('/usr/bin/open',['-R',path]);
  return {revealed:true};
}
