import test from 'node:test';
import assert from 'node:assert/strict';
import {realpath, mkdtemp, mkdir, readFile, writeFile, rm, symlink, utimes, readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localStorage, restoreBuild} from '../src/applications/local-retention.js';
import {encodePackage,decodePackage,checksum} from '../src/applications/protocol.js';
const id='com.example.local-app';
const manifest={schemaVersion:1,sdkVersion:1,minCoreVersion:'0.3.0',id,name:'本地应用',description:'Synthetic',version:'1.0.0',dataStores:[{name:'state.json',scope:'user',schemaVersion:1,migrateFrom:[]}],permissions:[],window:{entry:'frontend/index.js'},cards:[],backend:{runtime:'node',entry:'backend/index.mjs',lifecycle:'on-demand'}};
const file=text=>({content:Buffer.from(text).toString('base64'),sha256:checksum(Buffer.from(text)),mode:0o644});
function pack(marker,m=manifest){return encodePackage(m,{'frontend/index.js':file(`export function mount(root){root.textContent=${JSON.stringify(marker)}}`),'backend/index.mjs':file(`export function activate(ctx){return{async call(method,p){const fs=await import('node:fs/promises');if(method==='write')await fs.writeFile(ctx.dataDirectory+'/notes.txt',p.text);return {marker:${JSON.stringify(marker)},text:await fs.readFile(ctx.dataDirectory+'/notes.txt','utf8').catch(e=>e.code==='ENOENT'?'':Promise.reject(e))};}}}`)});}
async function setup(t){
  const root=await realpath(await mkdtemp(join(tmpdir(),'ksf-storage-')));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const app=join(root,'repositories','sample'), home=join(root,'.agents/user-data/applications');
  const pkgs=join(app,'.ksf-local/packages'), expanded=join(home,'local/packages',id);
  await mkdir(pkgs,{recursive:true});
  await writeFile(join(app,'manifest.json'),JSON.stringify(manifest));
  const keys=[], releases=[];
  for(let i=0;i<10;i++){
    const raw=pack('v'+i), digest=checksum(raw),dir=join(expanded,digest);
    const file=join(pkgs,digest+'.ksfapp');
    await writeFile(file,raw);
    await utimes(file,i+1,i+1);
    const release={digest,manifest,localBuild:{number:i+1}},files={};
    for(const [path,entry] of decodePackage(raw).files){
      await mkdir(join(dir,path,'..'),{recursive:true});
      await writeFile(join(dir,path),entry.data);
      files[path]={sha256:entry.sha256,mode:entry.mode};
    }
    await writeFile(join(dir,'release.json'),JSON.stringify({release,files}));
    keys.push(digest);releases.push(release);
  }
  const state={schemaVersion:1,revision:10,installed:{[id]:{active:releases[0],pending:releases[1],previous:releases[2],local:{appDirectory:app,lastDigest:keys[3]}}}};
  await writeFile(join(home,'state.json'),JSON.stringify(state));
  await writeFile(join(app,'.ksf-local/latest.json'),JSON.stringify({manifest,package:{sha256:keys[4]}}));
  return {root,home,pkgs,expanded,keys,state};
}
test('keeps active, pending, previous, linked, latest, recent, pinned and in-use builds',async t=>{
  const {root,pkgs,keys}=await setup(t);
  await writeFile(join(pkgs,keys[5]+'.ksfapp.keep'),'');
  const dir=join(root,'.agents/runtime-data/applications/instances');
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'live.json'),JSON.stringify({digest:keys[6]}));
  assert.equal((await localStorage(root,{apply:true})).moved,0);
});
test('preview is read-only; stale previews and unrecognized contents are protected',async t=>{
  const {root,keys,expanded,pkgs}=await setup(t);
  const before=await localStorage(root);
  assert.equal(before.candidates.length,2);
  assert.equal((await readdir(pkgs)).length,10);
  await writeFile(join(expanded,keys[5],'extra'),'unique');
  await rm(join(expanded,keys[6],'release.json'));
  await symlink(join(expanded,keys[7],'release.json'),join(expanded,keys[6],'release.json'));
  await assert.rejects(localStorage(root,{apply:true,expected:before.token}),{code:'STORAGE_CHANGED'});
  assert.equal((await localStorage(root,{apply:true})).moved,0);
});
test('compact preserves exact recovery package; restore is pinned and does not switch the running version',async t=>{
  const {root,home,pkgs,expanded,keys,state}=await setup(t);
  const plan=await localStorage(root);
  const result=await localStorage(root,{apply:true,expected:plan.token});
  assert.equal(result.moved,2,JSON.stringify(result.skipped));
  assert.equal((await localStorage(root)).candidates.length,0);
  await assert.rejects(readFile(join(expanded,keys[5],'release.json')),{code:'ENOENT'});
  await restoreBuild(root,id,keys[5]);
  assert.equal(checksum(await readFile(join(pkgs,keys[5]+'.ksfapp'))),keys[5]);
  assert.equal((await localStorage(root)).candidates.length,0);
  assert.deepEqual(JSON.parse(await readFile(join(home,'state.json'))),state);
});

test('install housekeeping is opt-in, bounded and respects the build lock',async t=>{
  const {afterLocalInstall,setAutomatic,storageSummary}=await import('../src/applications/local-retention.js');
  const {root,pkgs}=await setup(t);
  assert.equal(await afterLocalInstall(root,id),undefined);
  await setAutomatic(root,true);
  const lock=join(pkgs,'../..','.ksf-build.lock');
  await writeFile(lock,'reserved');
  assert.equal((await afterLocalInstall(root,id)).moved,0);
  assert.equal(await readFile(lock,'utf8'),'reserved');
  await rm(lock);
  assert.equal((await afterLocalInstall(root,id)).moved,2);
  assert.equal((await storageSummary(root)).recovery.length,2);
  assert.equal((await afterLocalInstall(root,id)).moved,0);
});
test('workbench preview and compact require the same plan',async t=>{
  const {manageStorage}=await import('../src/services/storage-maintenance.js');
  const {root}=await setup(t);
  await assert.rejects(manageStorage(root,{operation:'compact'}),{code:'INVALID_ARGUMENTS'});
  const p=await manageStorage(root,{operation:'preview'});
  assert.equal((await manageStorage(root,{operation:'compact',token:p.token})).moved,2);
  await assert.rejects(manageStorage(root,{operation:'compact',token:p.token}),{code:'STORAGE_CHANGED'});
});

test('ten actual local installs retain three hot builds and seven recoverable originals',async t=>{
  const {createApplicationManager}=await import('../src/applications/manager.js');
  const {setAutomatic,storageSummary}=await import('../src/applications/local-retention.js');
  const root=await realpath(await mkdtemp(join(tmpdir(),'ksf-install-cycle-')));
  const app=join(root,'repositories','demo'), pkgs=join(app,'.ksf-local/packages');
  const manager=createApplicationManager(root,{defaultSource:null,storeDirectory:join(root,'store')});
  t.after(async()=>{await manager.close();await rm(root,{force:true,recursive:true});});
  await mkdir(pkgs,{recursive:true});
  await writeFile(join(app,'manifest.json'),JSON.stringify(manifest));
  await setAutomatic(root,true);
  const keys=[];
  for(let i=0;i<10;i++){
    const raw=pack('cycle'+i),digest=checksum(raw),packagePath=join(pkgs,digest+'.ksfapp');
    keys.push(digest);
    await writeFile(packagePath,raw);
    await utimes(packagePath,100+i,100+i);
    await writeFile(join(app,'.ksf-local/latest.json'),JSON.stringify({manifest,package:{sha256:digest},packagePath}));
    await manager.localApplication({action:'install',appId:id,packagePath,appDirectory:app,digest,trusted:true});
  }
  const hot=keys.slice(-3).sort();
  assert.deepEqual((await readdir(pkgs)).sort(),hot.map(k=>k+'.ksfapp'));
  assert.deepEqual((await readdir(join(root,'.agents/user-data/applications/local/packages',id))).sort(),hot);
  assert.deepEqual((await storageSummary(root)).recovery.map(r=>r.digest).sort(),keys.slice(0,7).sort());
});

test('storage browser stages only the selected build, removes it permanently and protects active builds',async t=>{
  const {manageStorage}=await import('../src/services/storage-maintenance.js');
  const {root,keys,expanded,pkgs}=await setup(t);
  const run=(operation,params={})=>manageStorage(root,{operation,...params});
  const query={category:'local',keys:[keys[5]]};
  const list=await run('browse');
  assert.equal(list.local.items.length,10);
  assert.equal(list.local.items.filter(i=>!i.reason).length,2);
  await assert.rejects(run('estimate',{...query,keys:[keys[0]]}));
  const plan=await run('estimate',query);
  await assert.rejects(run('remove',{ticket:plan.ticket}));
  const result=await run('remove',{ticket:plan.ticket,confirmed:true});
  assert.equal(result.removed,1);
  assert.equal(result.size,plan.size);
  await assert.rejects(readFile(join(pkgs,keys[5]+'.ksfapp')));
  await assert.rejects(readFile(join(expanded,keys[5],'release.json')));
  await readFile(join(expanded,keys[6],'release.json'));
  assert.equal((await run('browse')).packages.items.length,0);
  await assert.rejects(run('remove',{ticket:plan.ticket,confirmed:true}));
});

test('recovery deletion rechecks the selected bytes, rejects extra files and supports multiple items',async t=>{
  const {manageStorage}=await import('../src/services/storage-maintenance.js');
  const {root,keys}=await setup(t);
  await localStorage(root,{apply:true});
  const dir=join(root,'.agents/runtime-data/storage/recovery',id,keys[6]);
  const input={operation:'estimate',category:'packages',keys:keys.slice(5,7)};
  const plan=await manageStorage(root,input);
  const remove=p=>manageStorage(root,{operation:'remove',ticket:p.ticket,confirmed:true});
  const file=join(dir,'original.ksfapp'), raw=await readFile(file);
  await writeFile(file,'bad');
  await assert.rejects(remove(plan));
  await assert.rejects(remove(await manageStorage(root,input)));
  await writeFile(file,raw);
  await writeFile(join(dir,'keep'),'');
  await assert.rejects(manageStorage(root,input));
  await rm(join(dir,'keep'));
  assert.equal((await remove(await manageStorage(root,input))).removed,2);
  assert.equal((await manageStorage(root,{operation:'browse'})).packages.items.length,0);
});

test('explicit retain leaves selected package recoverable, refresh honors pinned local source',async t=>{
  const {manageStorage}=await import('../src/services/storage-maintenance.js');
  const {root,keys,pkgs,expanded}=await setup(t);
  const file=join(pkgs,keys[5]+'.ksfapp');
  await rm(join(expanded,keys[5]),{recursive:true});
  await utimes(file,Date.now()/1000,Date.now()/1000);
  // A recent package protected by the three-version floor must not become selectable.
  const input={operation:'estimate',category:'local',keys:[keys[5]],retain:true};
  await assert.rejects(manageStorage(root,input));
  for(const i of [7,8,9])await utimes(join(pkgs,keys[i]+'.ksfapp'),Date.now()/1000+2,Date.now()/1000+2);
  assert.ok(!(await localStorage(root)).candidates.some(row=>row.digest===keys[5]));
  const {ticket,size}=await manageStorage(root,input);
  assert.equal(size,0);
  const outcome=await manageStorage(root,{operation:'remove',ticket,confirmed:true});
  assert.equal(outcome.removed,1);
  assert.equal((await manageStorage(root,{operation:'browse'})).packages.items[0].key,keys[5]);
  await restoreBuild(root,id,keys[5]);
  await readFile(file);
  await assert.rejects(manageStorage(root,input));
});

test('recent manual packages display a version but a valid prefix never authorizes deletion of changed bytes',async t=>{
  const {manageStorage}=await import('../src/services/storage-maintenance.js');
  const {root,keys,pkgs,expanded}=await setup(t);
  const key=keys[5],file=join(pkgs,key+'.ksfapp');
  await rm(join(expanded,key),{recursive:true});
  await utimes(file,Date.now()/1000-40,Date.now()/1000-40);
  for(const i of [7,8,9])await utimes(join(pkgs,keys[i]+'.ksfapp'),Date.now()/1000,Date.now()/1000);
  const list=await manageStorage(root,{operation:'browse'});
  assert.equal(list.local.items.find(row=>row.key===key)?.version,'1.0.0');
  const args={operation:'estimate',category:'local',keys:[key]};
  const {ticket}=await manageStorage(root,args);
  await writeFile(file,pack('modified'));
  await assert.rejects(manageStorage(root,{operation:'remove',ticket,confirmed:true}));
  assert.deepEqual(await readFile(file),pack('modified'));
  await assert.rejects(manageStorage(root,{...args,keys:['../']}));
});
