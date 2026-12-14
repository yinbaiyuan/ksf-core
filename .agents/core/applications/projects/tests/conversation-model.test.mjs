import test from 'node:test';
import assert from 'node:assert/strict';
import {createConversationWorkspace} from '../conversation-model.js';
import {RunController} from '../../sdk/src/controllers/run-controller.ts';
import {createDesktopRunAdapter} from '../../sdk/src/controllers/run-adapters.ts';
import {SaveController} from '../../sdk/src/controllers/save-controller.ts';
import {createSessionSaveAdapter} from '../../sdk/src/controllers/session-adapter.ts';
import {projectFileResource} from '../../sdk/src/resource-model.ts';
function storage(){let revision=0;const records=new Map();return {records,failed:false,lostResult:false,resultUnreadable:false,unreadable:false,async read(key){if(this.unreadable||this.resultUnreadable&&key.startsWith('projects-run-result-'))throw Error('storage offline');return structuredClone(records.get(key)??{exists:false,etag:null,record:null});},async write(key,input){if(this.failed)throw Object.assign(Error('write denied'),{code:'APP_PERMISSION_REQUIRED'});if(this.conflictResult&&key.startsWith('projects-run-result-')){this.conflictResult=false;const remote=structuredClone(input.value);remote.result.value='Concurrent saved copy';records.set(key,{exists:true,etag:String(++revision),record:{key,recordVersion:1,value:remote}});}const old=records.get(key);if((old?.etag??null)!==input.ifMatch)throw Object.assign(Error('conflict'),{code:'APP_DATA_CONFLICT'});const result={exists:true,etag:String(++revision),record:{key,recordVersion:1,value:structuredClone(input.value)}};records.set(key,result);if(this.lostResult&&key.startsWith('projects-run-result-')){this.lostResult=false;this.resultUnreadable=true;throw Error('saved reply lost');}return structuredClone(result);}};}
function peer(store){
 const operations=new Map(),writes=[];let seq=0,version=1;const view={threadId:'fixture-thread',version:'1',title:'Protocol fixture',status:'running',turnId:'turn-1',lastTurn:{turnId:'turn-1',status:'running',startedAt:null,finishedAt:null},questions:[],approvals:false,privateInput:false,plan:null,messages:[],ksf:{taskId:null,route:null,chat:null,hookState:'unconfirmed'},viewCapabilities:{turnOutcomes:true,toolEvents:'native-metadata-v1',toolKinds:['mcp'],publicQuestions:'single-text-v1',nativeApprovals:true,privateInput:'native-only'},tools:{scope:'latest-turn',turnId:'turn-1',records:[],total:0,truncated:false}};
 const state={view,operations,writes,lostSubmit:false,offline:false,staleAnswer:false,recent:{},bump(){view.version=String(++version);},complete(status='completed'){view.status='idle';view.turnId=null;view.lastTurn.status=status;view.messages=[{id:'final-1',turnId:view.lastTurn.turnId,role:'assistant',phase:'final_answer',text:'Fixture result'}];this.bump();},question(){view.status='question';view.questions=[{request:{type:'number',value:'9007199254740993'},turnId:view.lastTurn.turnId,questions:[{id:'q1',question:'Fixture choice',options:[{label:'One'},{label:'Two'}]}]}];this.bump();},
  async call(method,input){const action=method.slice('conversation.'.length);if(this.offline&&['read','events','operation'].includes(action))throw Error('connection interrupted');if(action==='check')return {available:true,contractVersion:'codex-conversations-v1'};if(action==='resume')return this.recent;
   if(['create','send','interrupt','answer'].includes(action)){writes.push({action,input:structuredClone(input)});if(action==='create'||action==='send'){assert.ok([...store.records.values()].some(row=>row.record.value.checkpoint?.identity.operationId===input.operationId),'original identity must be durable before dispatch');if(action==='send'){view.lastTurn={turnId:'turn-'+(++seq+1),status:'running',startedAt:null,finishedAt:null};view.turnId=view.lastTurn.turnId;view.tools.turnId=view.turnId;view.status='running';view.messages=[];this.bump();}const op={operationId:input.operationId,method:action,status:'accepted',threadId:view.threadId,turnId:view.lastTurn.turnId};operations.set(input.operationId,op);if(this.lostSubmit){this.lostSubmit=false;throw Error('submit reply lost');}return structuredClone(op);}
    if(action==='answer'&&this.staleAnswer)throw Object.assign(Error('stale question'),{code:'CODEX_QUESTION_STALE',outcomeUnknown:false});const op={operationId:input.operationId,method:action,status:action==='answer'?'succeeded':'accepted',threadId:view.threadId,turnId:view.lastTurn.turnId};operations.set(input.operationId,op);if(action==='answer'){view.questions=[];view.status='running';this.bump();}return structuredClone(op);}
   if(action==='operation'){const op=operations.get(input.operationId);if(!op)throw Object.assign(Error('missing'),{code:'CODEX_OPERATION_MISSING'});return structuredClone(op);}
   if(action==='read')return structuredClone(view);if(action==='events')return {version:view.version,changed:input.afterVersion!==view.version,snapshot:input.afterVersion!==view.version?structuredClone(view):null,events:[]};if(action==='openDesktop')return {opened:true};if(action==='attach')return {attached:true,threadId:view.threadId};if(action==='history')return {version:view.version,total:view.messages.length,nextOffset:null,records:structuredClone(view.messages)};throw Error('Unhandled '+action);
  }};return state;
}
const project={name:'fixture',scope:'current'};
function workspace(store,service,surface='window-one',options={}){let id=0;return createConversationWorkspace({surfaceId:surface,durableSession:store,call:service.call.bind(service)},{RunController,createDesktopRunAdapter,SaveController,createSessionSaveAdapter,randomId:()=>surface+'-operation-'+(++id),projectFileResource,files:{async stat(ref){return {ref,kind:'file',version:'v1',writable:true};},async pickFile(){return {scope:'workspace',path:'项目/fixture/input.md'};}},...options});}
const entry=model=>model.getSnapshot().entry;
const draft=model=>({draft:entry(model).record.draft,draftVersion:entry(model).record.draftVersion,resources:entry(model).record.resources});
async function submit(model,text='Fixture prompt'){model.draft(text);await model.submit(draft(model));}
test('lost acceptance, close and reopen retain the original request and never execute twice',async()=>{
 const store=storage(),service=peer(store),first=workspace(store,service);let restored;
 try{await first.select(project);service.lostSubmit=true;await submit(first);assert.equal(service.writes.length,1);assert.equal(entry(first).record.draft,'Fixture prompt');assert.equal(entry(first).run.identity.operationId,'window-one-operation-1');await first.flush();first.dispose();assert.equal(service.writes.filter(w=>w.action==='interrupt').length,0);
  service.complete();restored=workspace(store,service);await restored.select(project);await restored.reconcile();assert.equal(service.writes.length,1);assert.equal(entry(restored).run.observation.phase,'succeeded');assert.equal(entry(restored).run.observation.result.record.runId,'fixture-thread/turn-1');assert.equal(entry(restored).record.draft,'Fixture prompt');
 }finally{first.dispose();restored?.dispose();}
});
test('checkpoint denial prevents dispatch and an explicit retry uses the exact same operation',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service);try{await model.select(project);store.failed=true;await submit(model);assert.equal(service.writes.length,0);assert.equal(entry(model).run.submission.state,'failed');assert.equal(entry(model).record.checkpoint.identity.operationId,'window-one-operation-1');store.failed=false;await model.retryOriginal();assert.equal(service.writes.length,1);assert.equal(service.writes[0].input.operationId,'window-one-operation-1');}finally{model.dispose();}
});
test('connection failure retains the last execution fact; stop receipt is not actual stop',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service);try{await model.select(project);await submit(model);service.offline=true;await model.reconcile();assert.equal(entry(model).run.connection,'disconnected');assert.equal(entry(model).run.observation.phase,'running');service.offline=false;await model.reconcile();await model.cancel();assert.equal(entry(model).run.cancellation.state,'accepted');assert.equal(entry(model).run.observation.stopConfirmed,false);service.complete('cancelled');await model.reconcile();assert.equal(entry(model).run.cancellation.state,'confirmed');assert.equal(entry(model).run.observation.phase,'cancelled');assert.equal(service.writes.filter(w=>w.action==='interrupt').length,1);}finally{model.dispose();}
});
test('public questions preserve original ref/version and stale failures keep the answer draft',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service);try{await model.select(project);await submit(model);service.question();await model.reconcile();let q=entry(model).run.observation.questions[0];model.answerValues(q,{q1:'Two'});service.bump();await model.reconcile();q=entry(model).run.observation.questions[0];assert.equal(model.values(q).q1,'Two');service.staleAnswer=true;await model.answer({version:q.version,turnId:q.turnId,request:q.request,answers:{q1:'Two'}});assert.equal(entry(model).run.answer.state,'failed');assert.equal(model.values(q).q1,'Two');assert.equal(service.writes.at(-1).input.request.value,'9007199254740993');assert.deepEqual(service.writes.at(-1).input.answers,{q1:['Two']});assert.equal(service.writes.filter(w=>w.action==='create').length,1);}finally{model.dispose();}
});
test('result persistence is independent and a lost save response is reconciled after reopening',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service);let restored;try{await model.select(project);await submit(model);service.complete();await model.reconcile();store.lostResult=true;await model.saveResult();assert.equal(entry(model).save.status,'unknown');assert.equal(entry(model).run.observation.phase,'succeeded');await model.flush();model.dispose();store.resultUnreadable=false;restored=workspace(store,service);await restored.select(project);await restored.reconcile();assert.equal(entry(restored).save.status,'saved');assert.equal(entry(restored).savedResult.runId,'fixture-thread/turn-1');assert.equal(service.writes.length,1);}finally{model.dispose();restored?.dispose();}
});
test('a retry gets a new operation and preserves the previous result and current draft',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service);try{await model.select(project);await submit(model);service.complete('failed');await model.reconcile();model.draft('Second request');await model.submit(draft(model));assert.deepEqual(service.writes.filter(w=>['create','send'].includes(w.action)).map(w=>w.input.operationId),['window-one-operation-1','window-one-operation-2']);assert.equal(entry(model).record.draft,'Second request');assert.equal(entry(model).run.identity.threadId,'fixture-thread');}finally{model.dispose();}
});
test('two windows and two projects own independent drafts and recent project chats require explicit continuation',async()=>{
 const store=storage(),service=peer(store);service.recent={threadId:'fixture-thread'};const one=workspace(store,service,'one'),two=workspace(store,service,'two');try{await one.select(project);await two.select(project);one.draft('First');two.draft('Second');assert.equal(entry(one).record.threadId,null);assert.equal(entry(two).record.threadId,null);await one.select({...project,name:'other'});one.draft('Other');await one.select(project);assert.equal(entry(one).record.draft,'First');assert.equal(entry(two).record.draft,'Second');await one.flush();await two.flush();assert.equal(service.writes.length,0);}finally{one.dispose();two.dispose();}
});
test('legacy pending requests remain read-only and changed resource versions prevent dispatch',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service,'legacy',{readLegacy:async()=>({text:'Old draft',sending:{operationId:'legacy-original',text:'Old draft'}})});try{await model.select(project);assert.equal(entry(model).record.legacyPending.operationId,'legacy-original');assert.equal(model.canSubmit(),false);await model.reconcile();assert.equal(service.writes.length,0);assert.equal(entry(model).record.draft,'Old draft');}finally{model.dispose();}
 const resourceFiles={async pickFile(){return {scope:'workspace',path:'项目/fixture/input.md'};},async stat(ref){return {ref,kind:'file',version:this.changed?'v2':'v1',writable:true};},changed:false};const clean=workspace(store,service,'resources',{files:resourceFiles});try{await clean.select(project);await clean.addResource();clean.draft('Use file');const snapshot=draft(clean);resourceFiles.changed=true;await clean.submit(snapshot);assert.equal(service.writes.length,0);assert.match(entry(clean).issue,/资源版本已变化/);}finally{clean.dispose();}
});
test('explicit closed-window restore copies the original checkpoint into the new independent window',async()=>{
 const store=storage(),service=peer(store),old=workspace(store,service,'old'),fresh=workspace(store,service,'fresh');try{await old.select(project);await submit(old,'Retain original');await old.flush();const restoreKey=old.getLocation().aiSessionKey;old.dispose();await fresh.select(project);assert.equal(entry(fresh).record.checkpoint,null);await fresh.select(project,{restoreKey});await fresh.reconcile();assert.equal(entry(fresh).record.checkpoint.identity.operationId,'old-operation-1');assert.equal(entry(fresh).record.draft,'Retain original');assert.notEqual(fresh.getLocation().aiSessionKey,restoreKey);assert.equal(service.writes.length,1);}finally{old.dispose();fresh.dispose();}
});

test('result conflicts keep the current service result and local draft until an explicit read of the remote copy',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service);try{await model.select(project);await submit(model);service.complete();await model.reconcile();store.conflictResult=true;await model.saveResult();assert.equal(entry(model).save.status,'conflict');assert.equal(entry(model).save.value.result.value,'Fixture result');assert.equal(entry(model).save.remote.value.result.value,'Concurrent saved copy');assert.equal(entry(model).run.observation.result.record.value,'Fixture result');assert.equal(await model.reloadSave(),true);assert.equal(entry(model).save.value.result.value,'Concurrent saved copy');assert.equal(entry(model).run.observation.result.record.value,'Fixture result');assert.equal(service.writes.length,1);}finally{model.dispose();}
});
test('an incompatible persisted result is preserved and cannot be reported as saved or overwritten',async()=>{
 const store=storage(),service=peer(store),model=workspace(store,service);try{await model.select(project);await submit(model);service.complete();await model.reconcile();const result=entry(model).run.observation.result.record,key='projects-run-result-'+encodeURIComponent(result.runId)+':'+encodeURIComponent(result.version);store.records.set(key,{exists:true,etag:'incompatible',record:{key,recordVersion:1,value:{unrecognized:true}}});await model.saveResult();assert.equal(entry(model).save.ready,false);assert.equal(entry(model).save.status,'failed');assert.equal(store.records.get(key).record.value.unrecognized,true);assert.equal(entry(model).run.observation.phase,'succeeded');assert.match(entry(model).issue,/尚未读取成功/);}finally{model.dispose();}
});

// The task-header launcher has an independent durable request, never the composer draft.
import {createTaskReadyLauncher} from '../task-ready.js';
function readyLauncher(store,{lost=false,unknown=false,offline=false,surface='ready-window'}={}){
 const requests=[],operations=new Map();let seq=0,lose=lost;
 const sdk={surfaceId:surface,durableSession:store,async call(method,input){requests.push({method,input:structuredClone(input)});
  if(method==='conversation.check')return{available:!offline,message:'Codex离线'};
  if(method==='conversation.prepareTask')return{text:'只读取'+input.task.path+'后待命，不修改项目文件',title:'示例·M01·T00 工作'};
  if(method==='conversation.prepareObject')return{text:'只读取'+input.object.path+'及上级主文后待命，不修改项目文件',title:'示例·'+input.object.id};
  if(method==='conversation.create'){
   assert([...store.records.values()].some(r=>r.record.value.pending?.operationId===input.operationId),'request must be durable before dispatch');
   if(!operations.has(input.operationId))operations.set(input.operationId,{operationId:input.operationId,status:unknown?'unknown':'accepted',threadId:'native-'+operations.size});
   if(lose){lose=false;throw Error('创建回执丢失');}return structuredClone(operations.get(input.operationId));
  }
  if(method==='conversation.openDesktop'){assert.equal(input.name,project.name);assert.equal(input.scope,project.scope);return{opened:true};}
  if(method==='conversation.operation'){assert.equal(input.name,project.name);assert.equal(input.scope,project.scope);const op=operations.get(input.operationId);if(!op)throw Object.assign(Error('missing'),{code:'CODEX_OPERATION_MISSING'});return structuredClone(op);}
  throw Error('Unexpected '+method);
 }};
 const model=createTaskReadyLauncher(sdk,{SaveController,createSessionSaveAdapter,randomId:()=>surface+'-request-'+(++seq),wait:async()=>{}});return{model,requests,operations,sdk};
}
const readyTask={id:'ready-task',path:'项目/fixture/M01-阶段/T00-工作/00task.md'};
test('project, milestone and task summons keep independent durable requests and recovery',async()=>{
 const f=readyLauncher(storage(),{unknown:true});
 const objects=[{id:'ready-project',path:'项目/fixture/project.md',kind:'project'},{id:'ready-milestone',path:'项目/fixture/M01-阶段/milestone.md',kind:'milestone'},{...readyTask,kind:'task'}];
 try{
  for(const object of objects)await f.model.launch(project,object);
  assert.equal(f.operations.size,3);assert.equal(new Set(objects.map(o=>f.model.key(project,o))).size,3);
  assert.equal(f.requests.filter(r=>r.method==='conversation.prepareObject').length,2);assert.equal(f.requests.filter(r=>r.method==='conversation.prepareTask').length,1);
  for(const object of objects){assert.equal(f.model.getSnapshot().entries[f.model.key(project,object)].status,'unknown');await f.model.launch(project,object);}
  assert.equal(f.requests.filter(r=>r.method==='conversation.create').length,3);
  assert(f.requests.filter(r=>r.method==='conversation.create').every(r=>r.input.includeProjectContext===false));
 }finally{f.model.dispose();}
});
test('task-header launches create distinct native chats and leave the existing conversation draft intact',async()=>{
 const store=storage();store.records.set('existing-composer',{exists:true,etag:'old',record:{value:{draft:'未发送的原文'}}});
 const f=readyLauncher(store);try{await f.model.launch(project,readyTask);await f.model.launch(project,readyTask);assert.equal(f.operations.size,2);assert.equal(f.requests.filter(r=>r.method==='conversation.create').length,2);assert.equal(f.requests.find(r=>r.method==='conversation.create').input.includeProjectContext,false);assert.equal(f.model.getSnapshot().entries[f.model.key(project,readyTask)].status,'opened');assert.equal(store.records.get('existing-composer').record.value.draft,'未发送的原文');}finally{f.model.dispose();}
});
test('lost task-header creation acknowledgement survives reopen and reconciles without creating another chat',async()=>{
 const store=storage(),f=readyLauncher(store,{lost:true});await f.model.launch(project,readyTask);assert.equal(f.model.getSnapshot().entries[f.model.key(project,readyTask)].status,'unknown');f.model.dispose();
 const restored=createTaskReadyLauncher(f.sdk,{SaveController,createSessionSaveAdapter,randomId:()=>{throw Error('must retain original operation');},wait:async()=>{}});
 try{await restored.launch(project,readyTask);assert.equal(f.requests.filter(r=>r.method==='conversation.create').length,1);assert.equal(restored.getSnapshot().entries[restored.key(project,readyTask)].status,'opened');}finally{restored.dispose();}
});
test('task-header unknown outcomes and rapid double clicks never dispatch a second creation',async()=>{
 const store=storage(),f=readyLauncher(store,{unknown:true});try{await Promise.all([f.model.launch(project,readyTask),f.model.launch(project,readyTask)]);await f.model.launch(project,readyTask);assert.equal(f.requests.filter(r=>r.method==='conversation.create').length,1);assert.equal(f.model.getSnapshot().entries[f.model.key(project,readyTask)].status,'unknown');}finally{f.model.dispose();}
});
test('offline Codex and failed recovery storage do not dispatch task-header creation',async()=>{
 const f=readyLauncher(storage(),{offline:true});try{await f.model.launch(project,readyTask);assert.equal(f.requests.some(r=>r.method==='conversation.create'),false);}finally{f.model.dispose();}
 const store=storage();store.failed=true;const denied=readyLauncher(store);try{await denied.model.launch(project,readyTask);assert.equal(denied.requests.some(r=>r.method==='conversation.create'),false);store.failed=false;await denied.model.launch(project,readyTask);assert.equal(denied.requests.filter(r=>r.method==='conversation.create').length,1);}finally{denied.model.dispose();}
});

test('long Chinese identities restore the same pending summon across different load orders',async()=>{
 const store=storage(),surface='projects-window-一',long={...readyTask,id:'项目当前任务'.repeat(14)};
 const other={...long,id:long.id+'乙'};
 const f=readyLauncher(store,{surface,lost:true});
 try{
  await f.model.launch(project,long);
  assert.equal(f.operations.size,1);
  assert.equal(f.model.getSnapshot().entries[f.model.key(project,long)].status,'unknown');
  const [stored]=store.records.keys();
  assert.match(stored,/^projects-task-ready-v2-[a-f0-9]{64}$/);
  const reopened=createTaskReadyLauncher(f.sdk,{randomId:()=>{throw Error('must recover earlier operation')},wait:async()=>{}});
  try{
   await reopened.restore(reopened.key(project,other));
   assert.equal(reopened.getSnapshot().entries[reopened.key(project,other)].status,'idle');
   await reopened.launch(project,long);
   assert.equal(f.requests.filter(r=>r.method==='conversation.create').length,1);
   assert.equal(store.records.get(stored).record.value.pending,null);
   assert.ok(store.records.get(stored).record.value.last?.threadId);
  }finally{reopened.dispose();}
 }finally{f.model.dispose();}
});
test('short ready identities keep the existing storage key',async()=>{
 const store=storage(),f=readyLauncher(store);
 try{
  await f.model.launch(project,readyTask);
  assert.ok(store.records.has('projects-task-ready-ready-window:current%3Afixture%3Aready-task'));
 }finally{f.model.dispose();}
});
