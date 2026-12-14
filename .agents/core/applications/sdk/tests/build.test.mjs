import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink,cp,readdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,dirname} from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {decodePackage} from '../server/protocol.js';
const exec=promisify(execFile),cli=fileURLToPath(new URL('../scripts/ksf-app.mjs',import.meta.url));
async function temp(t){const root=await mkdtemp(join(tmpdir(),'ksf-tool-test-'));t.after(()=>rm(root,{recursive:true,force:true}));return root;}
async function app(root,id){await mkdir(root);await mkdir(join(root,'src'));await writeFile(join(root,'package.json'),JSON.stringify({name:id,type:'module'}));await writeFile(join(root,'manifest.json'),JSON.stringify({schemaVersion:1,minCoreVersion:'0.3.0',dataStores:[],sdkVersion:1,id,name:id,version:'1.0.0',description:'Synthetic',window:{entry:'frontend/index.js'},cards:[{id:'index',name:'Index',description:'Legal card ID',defaultSize:{w:3,h:2},minSize:{w:2,h:1},entry:'frontend/index-card.js'}],permissions:[]}));await writeFile(join(root,'ksf-build.json'),JSON.stringify({entries:{window:'src/window.tsx',cards:{index:'src/card.tsx'}}}));await writeFile(join(root,'src/window.tsx'),'export function mount(root){root.textContent="window"}');await writeFile(join(root,'src/card.tsx'),'export function mount(root){root.textContent="card"}');}
test('build imports toolchains from literal URL-sensitive paths on every platform', async t => {
 const root=await temp(t),target=join(root,'应用 # literal%'),modules=join(target,'node_modules');
 await app(target,'com.example.paths');await mkdir(modules);
 const require=createRequire(import.meta.url),dependencies=dirname(dirname(require.resolve('vite/package.json')));
 for(const entry of await readdir(dependencies,{withFileTypes:true})){
  if(!entry.isDirectory())continue;
  const source=join(dependencies,entry.name),destination=join(modules,entry.name);
  // Copy Vite so resolution retains the sensitive path; junctions avoid copying
  // unrelated native dependencies and also work without symlink privileges.
  if(entry.name==='vite')await cp(source,destination,{recursive:true});
  else await symlink(source,destination,'junction');
 }
 const result=JSON.parse((await exec(process.execPath,[cli,'build',target,'--store',join(root,'store'),'--json'])).stdout);
 assert.equal(result.ok,true);
 assert.equal(result.entry.package.url,'com.example.paths-1.0.0.ksfapp');
 const decoded=decodePackage(await readFile(join(root,'store','com.example.paths-1.0.0.ksfapp')));
 assert.match(decoded.files.get('frontend/index.js').data.toString(),/window/);
 assert.match(decoded.files.get('frontend/cards/index.js').data.toString(),/card/);
});
test('explicit entry builds isolate the legal index card; concurrent publications retain both index entries and immutable versions',async t=>{const root=await temp(t),store=join(root,'store');await Promise.all([app(join(root,'a'),'com.example.a'),app(join(root,'b'),'com.example.b')]);const build=name=>exec(process.execPath,[cli,'build',join(root,name),'--store',store,'--json']);const output=await Promise.all(['a','b'].map(build));for(const result of output)assert.equal(JSON.parse(result.stdout).ok,true);await Promise.all([build('a'),build('a')]);const index=JSON.parse(await readFile(join(store,'index.json'),'utf8'));assert.equal(index.apps.length,2);const bytes=await readFile(join(store,'com.example.a-1.0.0.ksfapp')),decoded=decodePackage(bytes);assert.equal(decoded.manifest.window.entry,'frontend/index.js');assert.equal(decoded.manifest.cards[0].entry,'frontend/cards/index.js');assert.match(decoded.files.get('frontend/index.js').data.toString(),/window/);assert.match(decoded.files.get('frontend/cards/index.js').data.toString(),/card/);await writeFile(join(root,'a/src/card.tsx'),'export function mount(root){root.textContent="changed"}');await assert.rejects(build('a'));assert.deepEqual(await readFile(join(store,'com.example.a-1.0.0.ksfapp')),bytes);assert.equal(JSON.parse(await readFile(join(store,'index.json'),'utf8')).apps.length,2);});
test('CLI executes through package-manager symlinks, creates missing parent directories and reports contract errors as JSON',async t=>{const root=await temp(t),link=join(root,'ksf-app');await symlink(cli,link);const target=join(root,'nested/window');const created=await exec(process.execPath,[link,'create',target,'--template','window','--json']);assert.equal(JSON.parse(created.stdout).ok,true);await writeFile(join(target,'manifest.json'),'{}');await assert.rejects(exec(process.execPath,[link,'check',target,'--json']),error=>{const report=JSON.parse(error.stdout);return report.ok===false&&report.diagnostics[0].severity==='error';});});

test('heuristic model, credential and global-style findings are explicit manual review warnings',async t=>{const root=await temp(t),target=join(root,'review');await exec(process.execPath,[cli,'create',target,'--template','window','--json']);await writeFile(join(target,'review.mjs'),'// api.openai.com and synthetic sk-abcdefghijklmnopqrstuvwxyz123456');await writeFile(join(target,'review.css'),'body {color:red}');const report=JSON.parse((await exec(process.execPath,[cli,'check',target,'--json'])).stdout);assert.equal(report.ok,true);assert.deepEqual(new Set(report.diagnostics.map(d=>d.code)),new Set(['APP_AI_DIRECT','APP_CREDENTIAL_REVIEW','APP_GLOBAL_STYLE']));assert.ok(report.diagnostics.every(d=>d.severity==='warning'));});
test('a source entry cannot leave the app through a symlinked parent directory',{skip:process.platform==='win32'},async t=>{const root=await temp(t),target=join(root,'a'),outside=join(root,'outside');await app(target,'com.example.a');await mkdir(outside);await writeFile(join(outside,'window.tsx'),'export function mount(){}');await writeFile(join(outside,'card.tsx'),'export function mount(){}');await rm(join(target,'src'),{recursive:true});await symlink(outside,join(target,'src'));const {checkApplication}=await import('../scripts/ksf-app.mjs');assert.equal((await checkApplication(target)).ok,false);});
test('store directory ships text and raster assets in one immutable package',async t=>{const root=await temp(t),target=join(root,'a'),store=join(root,'store');await app(target,'com.example.a');const build=()=>exec(process.execPath,[cli,'build',target,'--store',store,'--json']);const initial=JSON.parse((await build()).stdout).entry;const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBncAAAAASUVORK5CYII=','base64');await mkdir(join(target,'store'));await writeFile(join(target,'store/icon.png'),png);await writeFile(join(target,'store/listing.json'),JSON.stringify({subtitle:'新的商店说明',icon:'icon.png',screenshots:[{path:'icon.png',alt:'虚构界面'}]}));const mf=JSON.parse(await readFile(join(target,'manifest.json')));mf.version='1.0.1';await writeFile(join(target,'manifest.json'),JSON.stringify(mf));const updated=JSON.parse((await build()).stdout).entry;assert.notEqual(updated.package.sha256,initial.package.sha256);assert.equal(updated.listing.subtitle,'新的商店说明');assert.equal(updated.listing.icon.url,'store/icon.png');const packed=decodePackage(await readFile(join(store,updated.package.url)));assert.deepEqual(packed.files.get('store/icon.png').data,png);assert.equal(packed.listing.subtitle,'新的商店说明');const initialPacked=decodePackage(await readFile(join(store,initial.package.url)));assert.deepEqual(packed.files.get('frontend/index.js').data,initialPacked.files.get('frontend/index.js').data);await assert.rejects(readFile(join(store,'store/icon.png')),{code:'ENOENT'});await writeFile(join(target,'store/listing.json'),JSON.stringify({icon:'../outside.png'}));await assert.rejects(exec(process.execPath,[cli,'check',target,'--json']),error=>JSON.parse(error.stdout).diagnostics.some(e=>e.file==='store/listing.json'&&e.severity==='error'));await writeFile(join(target,'store/bad.svg'),'<svg/>');await writeFile(join(target,'store/listing.json'),JSON.stringify({icon:'bad.svg'}));await assert.rejects(build());await writeFile(join(target,'store/listing.json'),JSON.stringify({subtitle:'同版本变更'}));await assert.rejects(build());assert.equal(JSON.parse(await readFile(join(store,'index.json'),'utf8')).apps.find(e=>e.manifest.version==='1.0.1').package.sha256,updated.package.sha256);});
test('listing-only rejects separate publication and requires rebuilding a new application version',async t=>{const root=await temp(t),target=join(root,'a'),store=join(root,'store');await app(target,'com.example.a');const initial=JSON.parse((await exec(process.execPath,[cli,'build',target,'--store',store,'--json'])).stdout).entry;const bytes=await readFile(join(store,initial.package.url));await assert.rejects(exec(process.execPath,[cli,'build',target,'--listing-only','--store',store,'--json']),e=>JSON.parse(e.stderr).error.code==='APP_LISTING_REBUILD_REQUIRED');assert.deepEqual(await readFile(join(store,initial.package.url)),bytes);assert.equal(JSON.parse(await readFile(join(store,'index.json'),'utf8')).apps[0].package.sha256,initial.package.sha256);});

test('page-level overlay patterns are reviewable diagnostics, while SDK Sheet needs no exception',async t=>{const root=await temp(t),target=join(root,'overlay');await exec(process.execPath,[cli,'create',target,'--template','window','--json']);let report=JSON.parse((await exec(process.execPath,[cli,'check',target,'--json'])).stdout);assert.equal(report.diagnostics.some(d=>d.code==='APP_OVERLAY_SCOPE'),false);await writeFile(join(target,'unsafe.tsx'),'createPortal(dialog, document.body)');report=JSON.parse((await exec(process.execPath,[cli,'check',target,'--json'])).stdout);assert.equal(report.ok,true);assert.ok(report.diagnostics.some(d=>d.code==='APP_OVERLAY_SCOPE'&&d.severity==='warning'&&d.file==='unsafe.tsx'));});

test('workflow-provider template creates a buildable SDK v1 app with fixed provider contract and callback permission',async t=>{const root=await temp(t),target=join(root,'workflow'),store=join(root,'store');await exec(process.execPath,[cli,'create',target,'--template','workflow-provider','--json']);assert.ok(JSON.parse(await readFile(join(target,'tsconfig.json'),'utf8')).compilerOptions.strict);const built=JSON.parse((await exec(process.execPath,[cli,'build',target,'--store',store,'--json'])).stdout);const pkg=decodePackage(await readFile(join(store,built.entry.package.url)));assert.deepEqual(pkg.manifest.workflows,{contractVersion:1});assert.ok(pkg.manifest.permissions.includes('cooperation.request'));assert.ok(pkg.files.has('backend/index.mjs'));assert.ok(pkg.files.has('cli/index.mjs'));assert.match(pkg.files.get('backend/index.mjs').data.toString(),/workflow.signal/);});

test('local installation builds are content-addressed and never change the release catalog or source version',async t=>{
 const root=await temp(t),target=join(root,'local'),store=join(root,'store');await app(target,'com.example.local');
 const formal=JSON.parse((await exec(process.execPath,[cli,'build',target,'--store',store,'--json'])).stdout).entry;
 const catalog=await readFile(join(store,'index.json')),bytes=await readFile(join(store,formal.package.url)),sourceManifest=await readFile(join(target,'manifest.json'));
 const build=async()=>JSON.parse((await exec(process.execPath,[cli,'local',target,'--build-only','--json'])).stdout).entry;
 const first=await build();await writeFile(join(target,'src/window.tsx'),'export function mount(root){root.textContent="Local iteration"}');const second=await build();
 assert.notEqual(first.package.sha256,second.package.sha256);assert.equal(second.manifest.version,'1.0.0');assert.ok(second.packagePath.includes('.ksf-local'));assert.ok(decodePackage(await readFile(first.packagePath)));assert.ok(decodePackage(await readFile(second.packagePath)));
 assert.deepEqual(await readFile(join(store,'index.json')),catalog);assert.deepEqual(await readFile(join(store,formal.package.url)),bytes);assert.deepEqual(await readFile(join(target,'manifest.json')),sourceManifest);assert.equal(JSON.parse(await readFile(join(target,'.ksf-local/latest.json'),'utf8')).package.sha256,second.package.sha256);
});

test('Windows publication acquisition retries transient denial without entering the action early',{skip:process.platform!=='win32'},async t=>{
 const fs=await import('node:fs/promises'),{syncBuiltinESMExports}=await import('node:module');
 const {withStoreLock}=await import('../server/publication.mjs');
 const root=await temp(t),store=join(root,'store'),original=fs.default.open;let attempts=0,actions=0;
 const mock=t.mock.method(fs.default,'open',async(...args)=>{
  if(args[0].endsWith('.publication.lock')&&++attempts<3)throw Object.assign(Error('Synthetic transient sharing denial'),{code:'EPERM'});
  return original(...args);
 });
 syncBuiltinESMExports();t.after(()=>{mock.mock.restore();syncBuiltinESMExports();});
 await withStoreLock(store,async()=>{actions++;assert.equal(attempts,3);assert.equal(JSON.parse(await readFile(join(store,'.publication.lock'),'utf8')).pid,process.pid);});
 assert.equal(actions,1);assert.equal(attempts,3);await assert.rejects(readFile(join(store,'.publication.lock')),{code:'ENOENT'});
});
test('permanent Windows lock denial retains its original error and never publishes',{skip:process.platform!=='win32'},async t=>{
 const fs=await import('node:fs/promises'),{syncBuiltinESMExports}=await import('node:module');
 const {withStoreLock}=await import('../server/publication.mjs');const root=await temp(t),store=join(root,'store');let attempts=0,actions=0;
 const original=fs.default.open,error=Object.assign(Error('Synthetic permanent denial'),{code:'EPERM'});
 const mock=t.mock.method(fs.default,'open',async(...args)=>{if(args[0].endsWith('.publication.lock')){attempts++;throw error;}return original(...args);});
 syncBuiltinESMExports();t.after(()=>{mock.mock.restore();syncBuiltinESMExports();});
 await assert.rejects(withStoreLock(store,()=>{actions++;}),value=>value===error);
 assert.equal(attempts,100);assert.equal(actions,0);await assert.rejects(readFile(join(store,'.publication.lock')),{code:'ENOENT'});
});
test('publication acquisition preserves other permission errors without retry or action',async t=>{
 const fs=await import('node:fs/promises'),{syncBuiltinESMExports}=await import('node:module');
 const {withStoreLock}=await import('../server/publication.mjs');const root=await temp(t),store=join(root,'store');let attempts=0,actions=0;
 const original=fs.default.open,error=Object.assign(Error('Synthetic access denied'),{code:'EACCES'});
 const mock=t.mock.method(fs.default,'open',async(...args)=>{if(args[0].endsWith('.publication.lock')){attempts++;throw error;}return original(...args);});
 syncBuiltinESMExports();t.after(()=>{mock.mock.restore();syncBuiltinESMExports();});
 await assert.rejects(withStoreLock(store,()=>{actions++;}),value=>value===error);
 assert.equal(attempts,1);assert.equal(actions,0);await assert.rejects(readFile(join(store,'.publication.lock')),{code:'ENOENT'});
});

test('new UI projects include the local guide entry, while background services stay independent', async t => {
  const root = await temp(t);
  for (const template of ['window','cards','ai-task','workflow-provider','collaboration','service']) {
    const target = join(root, template);
    await exec(process.execPath, [cli, 'create', target, '--template', template, '--json']);
    const instructions = join(target, 'AGENTS.md');
    if (template === 'service') {
      await assert.rejects(readFile(instructions), {code:'ENOENT'});
      continue;
    }
    assert.match(await readFile(instructions,'utf8'), /node node_modules\/@ksf\/sdk\/scripts\/ksf-app\.mjs components guide --json/);
    assert.match(await readFile(join(target,'README.md'),'utf8'), /AGENTS\.md/);
  }
});
