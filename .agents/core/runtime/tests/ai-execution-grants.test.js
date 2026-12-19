import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {randomUUID} from 'node:crypto';
import {createExecutionGrants} from '../src/ai-tasks/execution-grants.js';
import {permissionConfig} from '../src/ai-tasks/executors/restricted-codex.js';
import {sha256,canonical} from '../src/ai-tasks/schema.js';
const caller={appId:'com.ksf.cooperation-center',source:'surface',humanWindow:true};
async function fixture(t){const root=await realpath(await mkdtemp(join(tmpdir(),'ksf-execution-grants-')));t.after(()=>rm(root,{recursive:true,force:true}));const grants=createExecutionGrants(root),peerId='a'.repeat(64),input={operationId:randomUUID(),offerId:randomUUID(),name:'分析资料',description:'整理资料',inputs:'文本',outputs:'结论',instructions:'核对来源',published:true,handling:'auto',delivery:'confirm',ifRevision:0,scope:{capability:'analysis',profileId:'writer',shell:false,network:false,writeBack:false}};return{root,grants,input};}
test('CLI cannot assert human provenance; grants are instance local and revisions revoke old references',async t=>{const f=await fixture(t);await assert.rejects(f.grants.configure({...caller,source:'cli'},f.input),{code:'AI_HUMAN_REQUIRED'});const configured=await f.grants.configure(caller,f.input),rule=configured.rules.find(r=>r.offerId===f.input.offerId),ref={id:rule.id,revision:1,taskId:randomUUID(),contentDigest:sha256('content'),phase:'execute'};assert.equal((await f.grants.resolveGrant(caller,ref)).offerId,f.input.offerId);await f.grants.configure(caller,{...f.input,operationId:randomUUID(),ifRevision:1,handling:'manual'});await assert.rejects(f.grants.resolveGrant(caller,ref),{code:'AI_EXECUTION_GRANT_REVOKED'});await assert.rejects(f.grants.configure({...caller,appId:'com.example.fake'},f.input),{code:'AI_EXECUTION_FORBIDDEN'});});
test('project paths reject symlinks; default work copy protects original, plan cannot inherit execution writes',async t=>{const f=await fixture(t),project=join(f.root,'project');await mkdir(project);await writeFile(join(project,'notes.txt'),'before');const configured=await f.grants.configure(caller,{...f.input,scope:{...f.input.scope,capability:'project',projectPath:project,shell:true}}),rule=configured.rules.find(r=>r.offerId===f.input.offerId),ref={id:rule.id,revision:1,taskId:randomUUID(),contentDigest:sha256('c'),phase:'plan'};const plan=await f.grants.resolveGrant(caller,ref);assert.equal(plan.scope.capability,'analysis');assert.equal(plan.scope.shell,false);const copy=await f.grants.prepare(rule,ref.taskId,join(f.root,'runs','copy'));await writeFile(join(copy,'notes.txt'),'after');assert.equal(await readFile(join(project,'notes.txt'),'utf8'),'before');await symlink(project,join(f.root,'linked'),process.platform==='win32'?'junction':'dir');await assert.rejects(f.grants.configure(caller,{...f.input,operationId:randomUUID(),ifRevision:1,scope:{...f.input.scope,capability:'project',projectPath:join(f.root,'linked')}}),{code:'AI_EXECUTION_SCOPE_INVALID'});});
test('native profile contains explicit directory and network boundaries and disables inherited capabilities',()=>{const root=resolve('synthetic-instance'),work=resolve('synthetic-work'),privateHome=resolve('synthetic-private'),config=permissionConfig({root,work,privateHome,shell:true,network:false});assert.ok(config.includes(JSON.stringify(root)+' = "deny"'));assert.ok(config.includes(JSON.stringify(work)+' = "write"'));assert.ok(config.includes(JSON.stringify(privateHome)+' = "deny"'));assert.match(config,/enabled = false/);assert.match(config,/multi_agent = false/);assert.match(config,/shell_tool = true/);});

test('window rule save has a stable receipt and exposes its instance binding immediately',async t=>{const f=await fixture(t),one=await f.grants.configure(caller,f.input);assert.equal(one.instanceMatches,true);assert.deepEqual(await f.grants.configure(caller,f.input),one);await assert.rejects(f.grants.configure(caller,{...f.input,delivery:'auto'}),{code:'AI_IDEMPOTENCY_CONFLICT'});});

test('the AI service rejects impossible rule/profile combinations while saving manual rules without a model',async t=>{
 const {createAITaskService}=await import('../src/ai-tasks/service.js'),f=await fixture(t),service=createAITaskService(f.root);
 try{const manual=await service.configureExecution(caller,{...f.input,handling:'manual',scope:{...f.input.scope,profileId:''}});assert.equal(manual.rules.find(r=>r.offerId===f.input.offerId).handling,'manual');await assert.rejects(service.configureExecution(caller,{...f.input,operationId:randomUUID(),ifRevision:1}),{code:'AI_PROFILE_UNAVAILABLE'});}finally{await service.close();}
});

test('default manual offering is permanent and needs no AI configuration; independent offerings coexist',async t=>{
 const f=await fixture(t),initial=await f.grants.read(caller);assert.equal(initial.rules.length,1);assert.equal(initial.rules[0].offerId,'manual');assert.equal(initial.rules[0].scope,null);
 await assert.rejects(f.grants.configure(caller,{...f.input,offerId:'manual',published:false}),{code:'AI_EXECUTION_SCOPE_INVALID'});
 const one=await f.grants.configure(caller,{...f.input,handling:'manual',scope:undefined});assert.equal(one.rules.find(r=>r.offerId===f.input.offerId).scope,null);
 const two=await f.grants.configure(caller,{...f.input,offerId:randomUUID(),operationId:randomUUID(),ifRevision:one.revision});assert.equal(two.rules.length,3);assert.equal(two.rules.filter(r=>r.published).length,3);
 await assert.rejects(f.grants.configure(caller,{...f.input,operationId:randomUUID(),ifRevision:two.revision,peerId:'a'.repeat(64)}),{code:'AI_EXECUTION_SCOPE_INVALID'});
});
test('old per-sender rules become backed-up unpublished drafts and old execution references are revoked',async t=>{
 const {readdir}=await import('node:fs/promises'),f=await fixture(t),home=join(f.root,'.agents/runtime-data/ai/execution-grants');await mkdir(home,{recursive:true});
 const oldRule={id:sha256('old-rule'),peerId:'a'.repeat(64),handling:'auto',delivery:'auto',scope:f.input.scope,revision:7},original={schemaVersion:1,revision:9,rules:[oldRule]};await writeFile(join(home,'rules.json'),JSON.stringify(original));
 const state=await f.grants.read(caller),draft=state.rules.find(r=>!r.builtin);assert.equal(state.schemaVersion,3);assert.equal(draft.published,false);assert.equal(draft.legacy.peerId,oldRule.peerId);assert.deepEqual(draft.scope,oldRule.scope);assert.equal(draft.peerId,undefined);
 const backup=(await readdir(home)).find(n=>n.startsWith('rules.v1.'));assert.deepEqual(JSON.parse(await readFile(join(home,backup))),original);assert.deepEqual(await f.grants.read(caller),state);
 await assert.rejects(f.grants.resolveGrant(caller,{id:oldRule.id,revision:7,taskId:randomUUID(),contentDigest:sha256('c'),phase:'execute'}),{code:'AI_EXECUTION_GRANT_REVOKED'});
 await assert.rejects(f.grants.resolveGrant(caller,{id:draft.id,revision:1,taskId:randomUUID(),contentDigest:sha256('c'),phase:'execute'}),{code:'AI_EXECUTION_GRANT_REVOKED'});
});
test('unpublishing a statement revokes its reference and copied runtime cannot inherit grants',async t=>{
 const f=await fixture(t),state=await f.grants.configure(caller,f.input),rule=state.rules.find(r=>r.offerId===f.input.offerId),ref={id:rule.id,revision:1,taskId:randomUUID(),contentDigest:sha256('x'),phase:'execute'};
 await f.grants.configure(caller,{...f.input,operationId:randomUUID(),ifRevision:state.revision,published:false});await assert.rejects(f.grants.resolveGrant(caller,ref),{code:'AI_EXECUTION_GRANT_REVOKED'});
 const path=join(f.root,'.agents/runtime-data/ai/execution-grants/rules.json'),document=JSON.parse(await readFile(path));document.instance='another-instance';await writeFile(path,JSON.stringify(document));assert.equal((await f.grants.read(caller)).instanceMatches,false);await assert.rejects(f.grants.configure(caller,{...f.input,operationId:randomUUID(),ifRevision:document.revision}),{code:'AI_RULE_CONFLICT'});
});

test('replayed grant operations return the original receipt before revalidating changed profiles',async t=>{
 const f=await fixture(t);let validations=0;const original=await f.grants.configure(caller,f.input,{validate:async()=>{validations++;}});
 await f.grants.configure(caller,{...f.input,operationId:randomUUID(),ifRevision:original.revision,handling:'manual'});
 assert.deepEqual(await f.grants.configure(caller,f.input,{validate:async()=>{throw Error('profile is now unavailable');}}),original);assert.equal(validations,1);assert.equal((await f.grants.read(caller)).rules.find(r=>r.offerId===f.input.offerId).handling,'manual');
});

test('v2 statement migration preserves every grant revision and receipt while backing up the original',async t=>{const f=await fixture(t),state=await f.grants.configure(caller,f.input),path=join(f.root,'.agents/runtime-data/ai/execution-grants/rules.json'),original={...JSON.parse(await readFile(path)),schemaVersion:2};await writeFile(path,JSON.stringify(original));const next=await f.grants.read(caller);assert.equal(next.schemaVersion,3);assert.deepEqual(next.rules,state.rules);assert.equal(next.revision,state.revision);const {readdir}=await import('node:fs/promises'),home=join(f.root,'.agents/runtime-data/ai/execution-grants'),backup=(await readdir(home)).find(n=>n.startsWith('rules.v2.')&&n.includes(sha256(canonical(original))));assert.deepEqual(JSON.parse(await readFile(join(home,backup))),original);assert.deepEqual(await f.grants.configure(caller,f.input),state);});
test('cooperation cannot publish tool grants for App Server, directly or via a profile',async t=>{
  const {createAITaskService}=await import('../src/ai-tasks/service.js');
  const f=await fixture(t),service=createAITaskService(f.root);
  try{
    await service.config('connections',{revision:0,items:[{id:'cli',kind:'codex',executablePath:process.execPath,enabled:true,concurrency:1}]});
    await service.config('profiles',{revision:0,items:[{id:'writer',executorId:'cli',enabled:true,timeoutMs:2000,maxAttempts:1,retryDelayMs:0,maxInputBytes:4096,maxOutputBytes:4096}]});
    for(const provider of ['codex-cli','profile']){
      await assert.rejects(service.configureExecution(caller,{...f.input,operationId:randomUUID(),target:{provider}}),{code:'AI_CAPABILITY_UNSUPPORTED'});
    }
    const saved=await service.configureExecution(caller,{...f.input,target:{provider:'codex-desktop',project:{scope:'current',name:'Example'}}});
    assert.equal(saved.rules.find(r=>r.offerId===f.input.offerId).published,true);
  }finally{await service.close();}
});
