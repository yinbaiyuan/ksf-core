import {hashFiles} from '../src/testing/fingerprint-worker.js';
import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,realpathSync,existsSync,symlinkSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {sourceIdentity,validateCoverage,validateProof,trustedRun,restorePreparedLinks,runVerification,aggregateReports,validateGroupPreparation} from '../src/testing/ci.js';
import {gitBinary,nullDevice} from './helpers/platform.js';
import {loadCatalog,catalogPath,inputFingerprints,inputFingerprintsAsync} from '../src/testing/catalog.js';
function proofFixture(t){
 const root=mkdtempSync(join(tmpdir(),'ksf-proof-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 mkdirSync(join(root,'.agents/core/runtime/tests'),{recursive:true});mkdirSync(join(root,'.agents/core/runtime/testing'));
 writeFileSync(join(root,'.agents/core/runtime/tests/a.test.js'),'// fixture');writeFileSync(join(root,'.agents/core/build.json'),JSON.stringify({runtime:{version:process.version.slice(1),packages:{fixture:'locked'}}}));
 writeFileSync(join(root,catalogPath),JSON.stringify({schemaVersion:1,components:{core:{directory:'.agents/core/runtime',testRoots:['.agents/core/runtime/tests']}},risks:[],tests:[{id:'a',owner:'core',covers:['core'],path:'.agents/core/runtime/tests/a.test.js',suite:'quick',platforms:['darwin','win32'],inputs:[],requirements:[],timeoutMs:1000}]}));
 for(const args of [['init','--template='],['add','.']])assert.equal(spawnSync(gitBinary,['-C',root,...args],{env:{...process.env,GIT_CONFIG_GLOBAL:nullDevice,GIT_CONFIG_SYSTEM:nullDevice}}).status,0);
 return root;
}
test('CI proof requires complete disjoint native coverage and exact trusted source',t=>{
 const root=proofFixture(t);
 const identity=sourceIdentity(root),paths=['.agents/core/runtime/tests/a.test.js'],reports=['darwin','win32'].map(platform=>({complete:true,status:'passed',suite:'full',scope:'all',component:null,commandExitCode:0,platform,architecture:platform==='darwin'?'arm64':'x64',nodeVersion:process.version,...identity,changedInputs:[],summary:{reused:0},selectedFiles:paths,assignedFiles:paths,results:[{status:'passed',path:paths[0]}]}));
 assert.equal(validateCoverage(root,reports).full,true);
 assert.throws(()=>validateCoverage(root,[...reports,reports[0]]),{code:'TEST_PROOF_INVALID'});
 assert.throws(()=>validateCoverage(root,reports.slice(0,1)),{code:'TEST_PROOF_INVALID'});
 for(const override of [{summary:{reused:1}},{changedInputs:['x']},{catalogDigest:'stale'},{status:'cancelled'},{scope:'files'},{selectedFiles:[]},{assignedFiles:[]},{results:[null]},{commandExitCode:1}])assert.throws(()=>validateCoverage(root,[{...reports[0],...override},reports[1]]),{code:'TEST_PROOF_INVALID'});
 assert.throws(()=>validateCoverage(root,[...reports,{...reports[0],platform:'linux'}]),{code:'TEST_PROOF_INVALID'});
 const proofPath=join(root,'proof.json'),summaryPath=join(root,'coverage.json');
 aggregateReports(root,reports,{proofPath,summaryPath});assert.equal(JSON.parse(readFileSync(summaryPath,'utf8')).complete,true);assert.equal(existsSync(proofPath),true);
 assert.throws(()=>aggregateReports(root,[],{proofPath,summaryPath}),{code:'TEST_PROOF_INVALID'});
 assert.equal(existsSync(proofPath),false);assert.equal(JSON.parse(readFileSync(summaryPath,'utf8')).platforms[0].missing.length,1);
 writeFileSync(join(root,'.agents/core/runtime/tests/a.test.js'),'changed');assert.throws(()=>validateCoverage(root,reports),{code:'TEST_PROOF_INVALID'});
});
test('CRLF-enabled Git checkout preserves the exact bytes used by native source proofs',t=>{
 for(const attributesPath of [new URL('../../../../.gitattributes',import.meta.url),new URL('../../distribution/template/.gitattributes',import.meta.url)]){
 const root=proofFixture(t),clone=root+'-checkout';t.after(()=>rmSync(clone,{recursive:true,force:true}));
 mkdirSync(join(root,'.github/workflows'),{recursive:true});
 writeFileSync(join(root,'.gitattributes'),readFileSync(fileURLToPath(attributesPath)));
 writeFileSync(join(root,'.gitignore'),'.cache/\n');writeFileSync(join(root,'README.md'),'# UTF-8 source\n');writeFileSync(join(root,'.github/workflows/check.yml'),'name: UTF-8 proof\n');
 const git=args=>{const r=spawnSync(gitBinary,['-C',root,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:nullDevice,GIT_CONFIG_SYSTEM:nullDevice}});assert.equal(r.status,0,r.stderr);};
 git(['add','--','.gitattributes','.gitignore','README.md','.github']);git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture']);
 git(['clone','--no-local','--template=','-c','core.autocrlf=true',root,clone]);
 for(const path of ['.gitattributes','.gitignore','README.md','.github/workflows/check.yml'])assert.deepEqual(readFileSync(join(clone,path)),readFileSync(join(root,path)),path);
 assert.deepEqual(sourceIdentity(clone),sourceIdentity(root));
 const digest=sourceIdentity(root).sourceDigest;writeFileSync(join(root,'README.md'),'# Changed public README\n');assert.notEqual(sourceIdentity(root).sourceDigest,digest);
 }
});
test('source proofs exclude only the managed generated manifest and web bundle',t=>{
 const root=proofFixture(t);mkdirSync(join(root,'.agents/core/custom'),{recursive:true});mkdirSync(join(root,'.agents/core/runtime/web/dist'),{recursive:true});
 const generated='.agents/core/manifest.yaml',declared='.agents/core/custom/manifest.yaml',web='.agents/core/runtime/web/dist/index.html';
 for(const path of [generated,declared,web])writeFileSync(join(root,path),'original');
 assert.equal(spawnSync(gitBinary,['-C',root,'add','.agents']).status,0);
 const digest=sourceIdentity(root).sourceDigest;
 for(const path of [generated,web])writeFileSync(join(root,path),'generated change');
 assert.equal(sourceIdentity(root).sourceDigest,digest);
 writeFileSync(join(root,declared),'source declaration change');assert.notEqual(sourceIdentity(root).sourceDigest,digest);
});
test('restored local SDK copies become workspace links before Node imports TypeScript',t=>{
 const root=proofFixture(t),sdk=join(root,'.agents/core/applications/sdk'),app=join(root,'.agents/core/applications/example');
 mkdirSync(join(app,'node_modules/@ksf/sdk'),{recursive:true});mkdirSync(sdk,{recursive:true});
 const sdkPackage={name:'@ksf/sdk',type:'module',exports:'./index.ts'};
 writeFileSync(join(sdk,'package.json'),JSON.stringify(sdkPackage));writeFileSync(join(sdk,'index.ts'),'export const ready: boolean = true;\n');
 writeFileSync(join(app,'node_modules/@ksf/sdk/package.json'),JSON.stringify(sdkPackage));writeFileSync(join(app,'node_modules/@ksf/sdk/index.ts'),'export const ready: boolean = true;\n');
 writeFileSync(join(app,'package.json'),JSON.stringify({type:'module',devDependencies:{'@ksf/sdk':'file:../sdk'}}));
 writeFileSync(join(app,'entry.mjs'),"import {ready} from '@ksf/sdk';if(!ready)process.exit(1);\n");
 const path=join(root,catalogPath),catalog=JSON.parse(readFileSync(path,'utf8'));catalog.components.sdk={directory:'.agents/core/applications/sdk',testRoots:[],noTestsReason:'Synthetic link target only.'};catalog.components.example={directory:'.agents/core/applications/example',testRoots:[],noTestsReason:'Synthetic import consumer only.'};writeFileSync(path,JSON.stringify(catalog));
 const before=spawnSync(process.execPath,[join(app,'entry.mjs')],{encoding:'utf8'});assert.notEqual(before.status,0);assert.match(before.stderr,/ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING/);
 restorePreparedLinks(root);assert.equal(realpathSync(join(app,'node_modules/@ksf/sdk')),realpathSync(sdk));
 const after=spawnSync(process.execPath,[join(app,'entry.mjs')],{encoding:'utf8'});assert.equal(after.status,0,after.stderr);
 writeFileSync(join(app,'package.json'),JSON.stringify({devDependencies:{'@ksf/sdk':'file:../../../outside'}}));assert.throws(()=>restorePreparedLinks(root),{code:'TEST_CI_PREPARATION_INVALID'});assert.equal(realpathSync(join(app,'node_modules/@ksf/sdk')),realpathSync(sdk));
});
test('release proof trust excludes PRs, foreign repositories, other workflows and failed attempts',()=>{
 const run={id:1,run_attempt:1,conclusion:'success',head_sha:'sha',head_branch:'core-main',head_repository:{full_name:'official/core'},path:'.github/workflows/check.yml',event:'push'};
 assert.equal(trustedRun(run,'official/core','sha'),true);
 for(const override of [{event:'pull_request'},{head_repository:{full_name:'fork/core'}},{head_branch:'feature'},{head_branch:'main'},{conclusion:'failure'},{head_sha:'old'},{path:'.github/workflows/release.yml'}])assert.equal(trustedRun({...run,...override},'official/core','sha'),false);
});
test('CI persists failed assertions and startup errors as reports without certifying coverage',async t=>{
 const root=proofFixture(t),report=join(root,'failed.report.json');
 {const linuxCatalog=JSON.parse(readFileSync(join(root,catalogPath),'utf8'));linuxCatalog.tests[0].platforms.push('linux');writeFileSync(join(root,catalogPath),JSON.stringify(linuxCatalog));}
 writeFileSync(join(root,'.agents/core/runtime/package.json'),'{"type":"module"}');
 writeFileSync(join(root,'.agents/core/runtime/tests/a.test.js'),"import{test}from'node:test';test('expected CI assertion',()=>{throw Error('EXPECTED_CI_FAILURE')});\n");
 assert.equal(await runVerification(root,['--suite','full'],report),1);
 const failed=JSON.parse(readFileSync(report,'utf8'));
 assert.equal(failed.complete,false);assert.equal(failed.results[0].status,'failed');assert.equal(failed.commandExitCode,1);
 assert.equal(failed.sourceDigest,sourceIdentity(root).sourceDigest);
 const path=join(root,catalogPath),timedCatalog=JSON.parse(readFileSync(path,'utf8'));timedCatalog.tests[0].timeoutMs=150;writeFileSync(path,JSON.stringify(timedCatalog));
 writeFileSync(join(root,'.agents/core/runtime/tests/a.test.js'),"import{test}from'node:test';test('never',()=>new Promise(()=>{}));setInterval(()=>{},1000);\n");
 assert.equal(await runVerification(root,['--suite','full'],report),1);assert.equal(JSON.parse(readFileSync(report,'utf8')).results[0].status,'timed-out');
 const catalog=JSON.parse(readFileSync(join(root,catalogPath),'utf8'));catalog.tests[0].requirements=['ksf-nonexistent-test-module'];writeFileSync(join(root,catalogPath),JSON.stringify(catalog));
 assert.equal(await runVerification(root,['--suite','full'],report),1);
 const startup=JSON.parse(readFileSync(report,'utf8'));assert.equal(startup.complete,false);assert.equal(startup.errors[0].code,'TEST_DEPENDENCIES_MISSING');
 const proof=join(root,'proof.json'),summary=join(root,'coverage.json');
 assert.throws(()=>aggregateReports(root,[failed,startup],{proofPath:proof,summaryPath:summary}),{code:'TEST_PROOF_INVALID'});
 assert.equal(JSON.parse(readFileSync(summary,'utf8')).complete,false);assert.equal(readFileSync(summary,'utf8').includes('a.test.js'),true);
 assert.equal(existsSync(proof),false);
});
test('CI rejects source edits outside the selected test inputs and still writes their report',async t=>{
 const root=proofFixture(t),report=join(root,'changed.report.json');
 {const linuxCatalog=JSON.parse(readFileSync(join(root,catalogPath),'utf8'));linuxCatalog.tests[0].platforms.push('linux');writeFileSync(join(root,catalogPath),JSON.stringify(linuxCatalog));}
 mkdirSync(join(root,'.github/workflows'),{recursive:true});writeFileSync(join(root,'.github/workflows/check.yml'),'name: before\n');
 assert.equal(spawnSync(gitBinary,['-C',root,'add','.github']).status,0);
 writeFileSync(join(root,'.agents/core/runtime/package.json'),'{"type":"module"}');
 writeFileSync(join(root,'.agents/core/runtime/tests/a.test.js'),"import{test}from'node:test';import{writeFileSync}from'node:fs';test('mutate workflow',()=>writeFileSync('../../../.github/workflows/check.yml','name: changed\\n'));\n");
 assert.equal(await runVerification(root,['--suite','full'],report),1);
 const changed=JSON.parse(readFileSync(report,'utf8'));assert.equal(changed.results[0].status,'passed');assert.equal(changed.complete,false);
 assert.ok(changed.errors.some(e=>e.code==='TEST_INPUT_CHANGED'));
});
test('CI cancellation preserves its status and report while stopping the owned file',async t=>{
 const root=proofFixture(t),report=join(root,'cancelled.report.json'),marker=join(root,'started');
 {const linuxCatalog=JSON.parse(readFileSync(join(root,catalogPath),'utf8'));linuxCatalog.tests[0].platforms.push('linux');writeFileSync(join(root,catalogPath),JSON.stringify(linuxCatalog));}
 writeFileSync(join(root,'.agents/core/runtime/package.json'),'{"type":"module"}');
 writeFileSync(join(root,'.agents/core/runtime/tests/a.test.js'),`import{test}from'node:test';import{writeFileSync}from'node:fs';test('wait',()=>{writeFileSync(${JSON.stringify(marker)},'ready');return new Promise(()=>{setInterval(()=>{},1000)})});\n`);
 const pending=runVerification(root,['--suite','full'],report);
 for(let n=0;n<400&&!existsSync(marker);n++)await new Promise(resolve=>setTimeout(resolve,25));
 const started=existsSync(marker);process.emit('SIGTERM');
 assert.equal(await pending,1);assert.equal(started,true);
 const cancelled=JSON.parse(readFileSync(report,'utf8'));assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.complete,false);assert.equal(cancelled.results[0].status,'cancelled');
});

test('dependency fingerprints follow linked trees and cycles and detect changes without stale type caching',t=>{
 const root=proofFixture(t),base=join(root,'.agents/core/runtime'),modules=join(base,'node_modules'),lib=join(modules,'library'),alternate=join(root,'alternate-library');
 mkdirSync(lib,{recursive:true});mkdirSync(alternate);writeFileSync(join(base,'package.json'),'{}');
 for(const directory of [lib,alternate]){for(const name of ['Z.js','a.js','中文.js'])writeFileSync(join(directory,name),name);symlinkSync(modules,join(directory,'cycle'),process.platform==='win32'?'junction':'dir');}
 const alias=join(modules,'linked');symlinkSync(lib,alias,process.platform==='win32'?'junction':'dir');
 const catalog=loadCatalog(root),fingerprint=()=>inputFingerprints(root,catalog,catalog.tests),before=fingerprint();assert.deepEqual(fingerprint(),before);
 rmSync(alias,{recursive:true});symlinkSync(alternate,alias,process.platform==='win32'?'junction':'dir');assert.deepEqual(fingerprint(),before,'Equivalent linked bytes retain the existing fingerprint format.');
 writeFileSync(join(alias,'a.js'),'new linked dependency bytes');assert.notDeepEqual(fingerprint(),before);writeFileSync(join(alias,'a.js'),'a.js');assert.deepEqual(fingerprint(),before);
 writeFileSync(join(lib,'added.js'),'new dependency');assert.notDeepEqual(fingerprint(),before);rmSync(join(lib,'added.js'));assert.deepEqual(fingerprint(),before);
});

test('runtime-only group validation refuses inherited developer toolchains before executing coverage',t=>{
 const root=proofFixture(t),group={toolchains:false,prepared:'runtime'};assert.doesNotThrow(()=>validateGroupPreparation(root,group));
 for(const path of ['applications/sdk/node_modules','applications/projects/node_modules','applications/time-management/node_modules','runtime/web/node_modules']){
  const directory=join(root,'.agents/core',path);mkdirSync(directory,{recursive:true});assert.throws(()=>validateGroupPreparation(root,group),{code:'TEST_CI_PREPARATION_INVALID'});assert.doesNotThrow(()=>validateGroupPreparation(root,{toolchains:true,prepared:'full'}));rmSync(directory,{recursive:true});
 }
});

test('CI retains only synthetic fixture timing counters without hiding file failures',async t=>{
 const root=proofFixture(t),report=join(root,'timing.report.json'),path=join(root,catalogPath),catalog=JSON.parse(readFileSync(path));catalog.tests[0].platforms.push('linux');writeFileSync(path,JSON.stringify(catalog));
 const timing={phase:'distribution-fixture',fixtureMs:12,gitMs:3,gitCalls:2,packageMs:4,assertionAndOtherMs:8,cleanupMs:1};
 writeFileSync(join(root,'.agents/core/runtime/tests/a.test.js'),`import test from 'node:test';test('synthetic failed scenario',t=>{t.diagnostic(${JSON.stringify(JSON.stringify(timing))});t.diagnostic('unstructured diagnostic');t.diagnostic('{"phase":"other","private":"not in timing receipt"}');throw Error('EXPECTED_TIMING_FAILURE');});\n`);
 assert.equal(await runVerification(root,['--suite','full'],report),1);
 const result=JSON.parse(readFileSync(report));assert.equal(result.complete,false);assert.equal(result.results[0].status,'failed');
 assert.deepEqual(result.results[0].fixtureTiming,{scenarios:1,fixtureMs:12,gitMs:3,gitCalls:2,packageMs:4,assertionAndOtherMs:8,cleanupMs:1});
 assert.equal(JSON.stringify(result.results[0].fixtureTiming).includes('private'),false);
});


test('snapshot hashing retains sync fingerprints and detects fresh input and installed dependency changes',async t=>{
 const root=proofFixture(t),modules=join(root,'.agents/core/runtime/node_modules'),lib=join(modules,'中文');mkdirSync(lib,{recursive:true});
 writeFileSync(join(root,'.agents/core/runtime/package.json'),'{"type":"module"}');writeFileSync(join(lib,'value'),'dependency');
 const catalog=loadCatalog(root),snapshot=()=>inputFingerprintsAsync(root,catalog,catalog.tests);
 const before=inputFingerprints(root,catalog,catalog.tests);assert.deepEqual(await snapshot(),before);
 writeFileSync(join(lib,'value'),'changed');assert.notDeepEqual(await snapshot(),before);writeFileSync(join(lib,'value'),'dependency');assert.deepEqual(await snapshot(),before);
 writeFileSync(join(lib,'added'),'new');assert.notDeepEqual(await snapshot(),before);rmSync(join(lib,'added'));
 writeFileSync(join(root,catalog.tests[0].path),'changed source');assert.notDeepEqual(await snapshot(),before);
 if(process.platform!=='win32'){const prior=await snapshot();chmodSync(join(root,catalog.tests[0].path),0o755);assert.notDeepEqual(await snapshot(),prior);}
});

test('hash workers retain binary and Unicode bytes, drain failures and ignore parent preloads',async t=>{
 const root=proofFixture(t),paths=[join(root,'binary'),join(root,'中文 文件')];
 writeFileSync(paths[0],Buffer.alloc(1024*1024,129));writeFileSync(paths[1],'Unicode bytes\n');
 const expected=new Map(paths.map(path=>[path,createHash('sha256').update(readFileSync(path)).digest('hex')]));assert.deepEqual(await hashFiles(paths,{workers:2}),expected);
 const ports=process.getActiveResourcesInfo().filter(type=>type==='MessagePort').length;
 await assert.rejects(hashFiles([join(root,'missing'),...paths],{workers:2}),{code:'ENOENT'});
 assert.ok(process.getActiveResourcesInfo().filter(type=>type==='MessagePort').length<=ports);assert.deepEqual(await hashFiles(paths,{workers:1}),expected);
 const marker=join(root,'preload-runs'),preload=join(root,'preload.cjs');
 writeFileSync(preload,"require('node:fs').appendFileSync(process.env.KSF_HASH_PRELOAD_MARKER,'loaded\\n');");
 const url=new URL('../src/testing/fingerprint-worker.js',import.meta.url).href;
 const program=`import{hashFiles}from ${JSON.stringify(url)};await hashFiles(${JSON.stringify(paths)},{workers:2});`;
 const child=spawnSync(process.execPath,['--input-type=module','-e',program],{encoding:'utf8',timeout:15000,env:{...process.env,NODE_OPTIONS:'--require '+JSON.stringify(preload),KSF_HASH_PRELOAD_MARKER:marker}});
 assert.equal(child.status,0,child.stderr);assert.equal(readFileSync(marker,'utf8'),'loaded\n');
});
