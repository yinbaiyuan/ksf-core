import test from 'node:test';
import assert from 'node:assert/strict';
import {join,dirname} from 'node:path';
import {mkdtempSync,mkdirSync,writeFileSync,utimesSync,lutimesSync,existsSync,renameSync,rmSync,symlinkSync,linkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';
import {createWorkspaceIndex} from '../src/services/workspace-index.js';
import {manageStorage} from '../src/services/storage-maintenance.js';

const prefix='.agents/runtime-data/';
const draft=prefix+'daily-upgrade-012/20261010-work/draft',keep=prefix+'daily-upgrade-012/20261010-before/snapshot';
const body=Buffer.alloc(9*2**20,7),past=new Date(Date.now()-72*3600000);
function fixture(t){
  const base=mkdtempSync(join(tmpdir(),'ksf-copy-')),root=join(base,'root');
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const full=p=>join(root,p);
  function write(p,data=body){
    const file=full(p);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data);
    utimesSync(file,past,past);utimesSync(dirname(file),past,past);
  }
  for(const dir of [draft,keep])write(dir+'/项目/资料.bin');
  function scan(){
    const index=createWorkspaceIndex(root,file=>renameSync(file,join(base,'removed')));
    for(const _ of index.scan()){}
    const list=(extra={})=>index.action({operation:'workspace-list',copies:true,...extra});
    const preview=(row,copies=true)=>index.action({operation:'workspace-preview',copies,paths:[row.path],stamps:[row.stamp]});
    const trash=ticket=>index.action({operation:'workspace-trash',ticket,confirmed:true});
    for(const _ of index.audit()){}
    return {list,preview,trash,index};
  }
  return {root,full,scan,write};
}

test('only matching old rehearsal data is offered, kept copy cannot be selected or removed',t=>{
  const {scan,write,full}=fixture(t);
  for(const dir of [draft,keep])write(dir+'/.agents/user-data/private.db');
  const {index,preview,list,trash}=scan();
  const {items,audit}=list();
  assert.equal(audit.done,true);assert.equal(items.length,1);assert.equal(items[0].retained,keep+'/项目');
  assert.equal(list({q:'升级演练'}).total,1);
  const regular=list({copies:false,path:draft}).items.find(i=>i.path===items[0].path);
  assert.ok(regular.reason);assert.throws(()=>preview(regular,false));
  assert.throws(()=>preview({...items[0],path:keep+'/项目'}));
  const old=index.overview.size;
  const {ticket}=preview(items[0]);
  assert.ok(existsSync(full(items[0].path)));
  assert.equal(trash(ticket).moved,1);
  assert.ok(existsSync(full(keep+'/项目/资料.bin')));
  assert.ok(existsSync(full(draft+'/.agents/user-data/private.db')));
  assert.equal(list().items.length,0);assert.equal(index.overview.size,old-items[0].size);
  assert.throws(()=>trash(ticket));
});

test('same-size differences, recent files, linked copies, Git, keep markers and active instances are excluded',t=>{
  const {scan,write,full}=fixture(t);
  write(keep+'/项目/资料.bin',Buffer.alloc(body.length,9));
  assert.equal(scan().list().total,0);
  write(keep+'/项目/资料.bin');
  utimesSync(full(draft+'/项目/资料.bin'),new Date(),new Date());
  assert.equal(scan().list().total,0);write(draft+'/项目/资料.bin');
  for(const marker of ['.keep','.git','.agents/runtime-data/service']){
    mkdirSync(full(draft+'/'+marker),{recursive:true});
    assert.equal(scan().list().total,0);rmSync(full(draft+'/'+marker),{recursive:true});
  }
  linkSync(full(draft+'/项目/资料.bin'),full('linked'));
  assert.equal(scan().list().total,0);
});

test('a changed, missing or redirected counterpart cancels the approved operation',t=>{
  const {scan,write,full}=fixture(t);
  const {list,preview,trash}=scan(),item=list().items[0];
  const {ticket}=preview(item);
  write(keep+'/项目/资料.bin',Buffer.alloc(body.length,2));
  assert.throws(()=>trash(ticket));assert.throws(()=>preview(item));
  write(keep+'/项目/资料.bin');
  const next=scan(),approved=next.preview(next.list().items[0]);
  renameSync(full(keep),full('moved'));
  if(process.platform!=='win32')symlinkSync(full('moved'),full(keep));
  assert.throws(()=>next.trash(approved.ticket));
  assert.ok(existsSync(full(draft+'/项目/资料.bin')));
});

test('restore probe compares against protected preimage, newest visual trial is never offered',t=>{
  const {write,scan}=fixture(t);
  for(const dir of ['m1-candidate/original-restore-probe','m1-rollout/20261101-0.6.1/preimage',
    ...[1,2,3].map(i=>'m2-ui-20261101/visual-bench/candidate-r'+i+'/workspace')]){
    write(prefix+dir+'/.agents/core/runtime/packages/node.zip');
  }
  const {list}=scan();
  const rows=list().items;
  assert.equal(rows.length,4);
  assert.ok(rows.some(r=>r.retained.includes('preimage')));
  assert.equal(rows.filter(r=>r.retained.includes('candidate-r3')).length,2);
  assert.ok(rows.every(r=>!r.path.includes('candidate-r3')));
});

test('worker audits on demand, supports progress and keeps ordinary listings locked',async t=>{
  const {root}=fixture(t);
  const api=(operation,extra={})=>manageStorage(root,{operation,...extra});
  let result;
  for(let n=0;n<150;n++){
    if((await api('workspace')).at)break;
    await wait(20);
  }
  assert.ok((await api('workspace-list',{path:draft})).items[0].reason);
  for(let n=0;n<150;n++){
    result=await api('workspace-list',{copies:true});
    if(result.audit.done)break;
    await wait(20);
  }
  assert.equal(result.audit.checked,1);assert.equal(result.total,1);
  const item=result.items[0];
  if(!item.reason)assert.equal((await api('workspace-preview',{paths:[item.path],stamps:[item.stamp],copies:true})).count,1);
});

test('an unverified directory never leaks into a batch and changes to the retained tree stop all moves',t=>{
  const {scan,write,full}=fixture(t);
  for(const dir of [draft,keep]){
    write(dir+'/知识/data.bin');
    write(dir+'/other/test.bin');
  }
  const {index,list,trash}=scan();
  const {items}=list();
  assert.equal(items.length,2);
  assert.ok(items.every(r=>!r.path.endsWith('/other')));
  const command={operation:'workspace-preview',copies:true,paths:items.map(i=>i.path),stamps:items.map(i=>i.stamp)};
  assert.throws(()=>index.action({...command,paths:[items[0].path,keep+'/知识']}));
  const {ticket}=index.action(command);
  write(items[1].retained+'/added.txt','added');
  assert.throws(()=>trash(ticket));
  assert.ok(items.every(i=>existsSync(full(i.path))));
});

test('no path under an unrecognized instance or missing source becomes a candidate',t=>{
  const {root,scan,full,write}=fixture(t);
  const anchor='/.agents/core/runtime/packages/node.zip';
  for(const path of ['system/backups/older','system/backups/latest','unknown/visual-bench/candidate-r1/workspace',
     'unknown/visual-bench/candidate-r2/workspace','m2-candidate/original-restore-probe',
     'm2-rollout/20261101-0.6.1/preimage','m2-rollout/20261101-0.6.2/preimage']){
    write(prefix+path+anchor);
  }
  renameSync(full(keep),join(root,'unmatched'));
  const {list}=scan();
  assert.equal(list().total,0);
});

test('during a long audit, ordinary reads work and a partially verified list cannot be submitted',t=>{
  const {write,root,full}=fixture(t);
  for(const dir of [draft,keep]){
    for(let i=0;i<505;i++)write(dir+'/项目/file-'+i+'.txt','content');
    write(dir+'/知识/data.bin',Buffer.alloc(20*2**20,1));
  }
  const index=createWorkspaceIndex(root,()=>assert.fail('no move expected'));
  for(const _ of index.scan()){}
  const audit=index.audit();
  const listing=()=>index.action({operation:'workspace-list',copies:true});
  audit.next();audit.next();
  const item=listing().items[0];
  assert.equal(item.path,draft+"/知识");
  assert.equal(listing().audit.done,false);
  assert.ok(index.action({operation:'workspace-list',path:draft}).items.every(r=>r.reason));
  assert.throws(()=>index.action({operation:'workspace-preview',copies:true,paths:[item.path],stamps:[item.stamp]}));
  audit.next();
  assert.ok(listing().audit.files>=500);
  renameSync(full(keep+'/项目'),full('retained-out-of-place'));
  for(const _ of audit){}
  const result=listing();
  assert.equal(result.audit.done,true);
  assert.equal(result.audit.skipped,1);
  assert.equal(result.items.length,1);
});

test('matching dependency links are compared as links, no traversal through an outer link', {skip:process.platform==='win32'},t=>{
  const {write,scan,full}=fixture(t);
  const suffix='/.agents/core/runtime/web/node_modules';
  for(const dir of [draft,keep]){
    write(dir+suffix+'/library.bin');
    symlinkSync('/nonexistent-external-sdk',full(dir+suffix+'/sdk'));
    const stamp=new Date(Date.now()-72*3600000);
    utimesSync(full(dir+suffix),stamp,stamp);
  }
  // Freshly created symlinks prevent removal even when the link texts match.
  assert.equal(scan().list({q:'工程依赖'}).items.length,0);
  for(const dir of [draft,keep])lutimesSync(full(dir+suffix+'/sdk'),past,past);
  assert.equal(scan().list({q:'工程依赖'}).items.length,1);
  renameSync(full(keep+suffix),full('elsewhere'));
  symlinkSync(full('elsewhere'),full(keep+suffix));
  assert.equal(scan().list({q:'工程依赖'}).items.length,0);
});
