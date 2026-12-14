import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,renameSync,rmSync,linkSync,symlinkSync,lstatSync,existsSync} from 'node:fs';
import {join,dirname,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';
import {createWorkspaceIndex} from '../src/services/workspace-index.js';
import {manageStorage} from '../src/services/storage-maintenance.js';

function fixture(t){
  const base=mkdtempSync(join(tmpdir(),'ksf-files-')),root=join(base,'root');
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const file=(path,data='one')=>{
    const full=join(root,path);
    mkdirSync(dirname(full),{recursive:true});writeFileSync(full,data);return full;
  };
  const scan=(move=f=>renameSync(f,join(base,basename(f))))=>{
    const index=createWorkspaceIndex(root,move);
    for(const _ of index.scan()){} // Drive the same iterator as the worker.
    const list=(path='',extra={})=>index.action({operation:'workspace-list',path,...extra});
    const preview=(...items)=>index.action({operation:'workspace-preview',paths:items.map(r=>r.path),stamps:items.map(r=>r.stamp)});
    const trash=({ticket},confirmed=true)=>index.action({operation:'workspace-trash',ticket,confirmed});
    return {list,preview,trash,index};
  };
  return {file,root,scan,base};
}

test('all levels and hidden data, allocated bytes counted once, no symlink descent',t=>{
  const {file,root,scan,base}=fixture(t);
  const original=file('档案/视频/a.mov',Buffer.alloc(21*2**20,7));
  linkSync(original,join(root,'档案/视频/b.mov'));
  file('.agents/runtime-data/service/current');file('项目/工程/project.md');file('USER.md');file('repositories/tool/.ksf-local/packages/build.ksfapp');
  if(process.platform!=='win32')symlinkSync(base,join(root,'escape'));
  const {index,list,preview}=scan();
  const movies=list('档案/视频').items;
  assert.equal(movies.length,2);assert.equal(movies[0].size+movies[1].size,process.platform==='win32'?lstatSync(original).size:lstatSync(original).blocks*512);
  assert.equal(index.overview.largeCount,1);assert.equal(list('',{big:true,q:'视频'}).total,1);
  for(const item of [...movies,...list().items,...list('.agents/runtime-data/service').items,...list('项目/工程').items,...list('repositories/tool/.ksf-local/packages').items]){
    assert.ok(item.reason,item.path);assert.throws(()=>preview(item));
  }
  for(const path of ['..','../root','escape','/etc','档案/..','.','档案//视频'])assert.throws(()=>list(path));
});

test('preview binds identities, checks nested changes, overlap, tickets and parent symlinks',t=>{
  const {file,root,scan,base}=fixture(t);
  const path=file('资料/说明.txt');file('资料/子目录/附件.pdf');
  const {list,preview,trash}=scan();
  const dir=list().items[0],child=list('资料').items.find(i=>i.path.endsWith('txt'));
  assert.throws(()=>preview(dir,child));assert.throws(()=>preview(dir,dir));assert.throws(()=>preview({...child,stamp:'other'}));
  const ticket=preview(dir);
  assert.throws(()=>trash(ticket,false));assert.throws(()=>trash({ticket:'wrong'}));
  file('资料/子目录/附件.pdf','different content');
  assert.throws(()=>trash(ticket));assert.ok(existsSync(path));
  const saved=preview(child);
  renameSync(join(root,'资料'),join(base,'elsewhere'));
  if(process.platform!=='win32')symlinkSync(join(base,'elsewhere'),join(root,'资料'));
  assert.throws(()=>trash(saved));assert.ok(existsSync(join(base,'elsewhere/说明.txt')));
});

test('folder removal updates ancestors and large files, failure stops the batch, no replay',t=>{
  const {file,root,scan,base}=fixture(t);
  file('档案/照片/1.jpg',Buffer.alloc(21*2**20,1));
  const kept=file('档案/2.txt');
  let calls=0;
  const {list,preview,trash,index}=scan(f=>{
    if(++calls===2)throw Error('failed');
    renameSync(f,join(base,'Trash'));
  });
  const old=index.overview.size,items=list('档案').items;
  const ticket=preview(...items);
  assert.ok(existsSync(join(root,'档案/照片')));
  const result=trash(ticket);
  assert.equal(result.moved,1);assert.deepEqual(result.failed,['档案/2.txt']);
  assert.equal(index.overview.size,old-items[0].size);assert.equal(list('档案').total,1);
  assert.equal(index.overview.largeCount,0);assert.ok(existsSync(kept));assert.throws(()=>trash(ticket));
});

test('service worker shares scan, supports filtering, pagination and read-only mode',async t=>{
  const {root,file,scan}=fixture(t);
  for(let i=1;i<=102;i++)file('项目/样本/成果/item'+i+'.txt');
  assert.ok(scan(null).list('项目/样本/成果').items.every(i=>i.reason));
  const api=(operation,args={})=>manageStorage(root,{operation,...args});
  assert.equal((await api('workspace')).visited,0);
  let info;
  for(let i=0;i<200&&!info?.at;i++){await wait(25);info=await api('workspace');}
  assert.equal(info.count,105);assert.equal((await api('workspace')).at,info.at);
  const next=await api('workspace-list',{path:'项目/样本/成果',sort:'path',desc:false,page:1,q:'ITEM'});
  assert.equal(next.total,102);assert.equal(next.items.length,2);assert.match(next.items[0].path,/item101/);
  await assert.rejects(api('workspace-preview',{paths:['../x']}),{code:'STORAGE_CHANGED'});
  await assert.rejects(api('workspace-trash',{ticket:'invalid',confirmed:true}),{code:'STORAGE_CHANGED'});
});

test('no trash before scan completion, stale confirmations expire, protected children win',t=>{
  const {file,root}=fixture(t);
  file('one.txt');file('资料/工程/.git/config');
  let moves=0;
  const index=createWorkspaceIndex(root,()=>{moves++});
  const read=()=>index.action({operation:'workspace-list'}).items;
  const preview=item=>index.action({operation:'workspace-preview',paths:[item.path],stamps:[item.stamp]});
  const early=read();assert.equal(early[0].dir,true);assert.equal(early[0].pending,true);
  assert.throws(()=>preview(early.find(r=>r.path==='one.txt')));
  for(const _ of index.scan()){}
  const rows=read(),dir=rows.find(r=>r.dir);
  assert.ok(dir.reason);assert.throws(()=>preview(dir));
  const {ticket}=preview(rows.find(r=>!r.dir));
  const future=Date.now()+121000;
  t.mock.method(Date,'now',()=>future);
  assert.throws(()=>index.action({operation:'workspace-trash',ticket,confirmed:true}));
  assert.equal(moves,0);
});

test('rejects a new system file inside an offered folder and stale file identities',t=>{
  const {file,scan}=fixture(t);
  file('work/note.txt');
  const {list,preview}=scan();
  const folder=list().items[0],note=list('work').items[0];
  file('work/note.txt','replacement');
  assert.throws(()=>preview(note));
  file('work/00task.md');
  assert.throws(()=>preview(folder));
});
