import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync, utimesSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fixture } from './helpers/governance-fixture.js';
import { taskCaptureFixture } from './helpers/task-capture-fixture.js';
import { bindCurrentWork, readCurrentWork } from '../src/services/work-context.js';
import { projectGovernance } from '../src/services/project-governance.js';
import { runProjectGovernanceCommand } from '../src/commands/project-governance.js';
import { taskHook } from '../src/services/tasks.js';
import { readTurn, turnPath } from '../src/task-capture/storage.js';
import { reviewSignals } from '../src/task-capture/project-review.js';
import { location } from '../src/chat-state/storage.js';

function setup(t, options) {
  const f = taskCaptureFixture(t, options), g = fixture(t, 'primary');
  const second = g.tp.replace('T1-验证','T2-复核');
  g.m.tasks.push({id:'t2',path:second});
  assert.deepEqual(g.apply([g.change(g.pp,g.p),g.change(g.mp,g.m),g.change(g.tp,g.task),
    g.change(second,{...g.task,id:'t2',task_code:'T2',name:'复核'})]).errors,[]);
  cpSync(join(g.root,'项目/primary'), join(f.root,'项目/primary'),{recursive:true});
  const call = (operation,data,hooks={},dryRun=false) => {
    const out = projectGovernance({root:f.root,name:'primary',operation,data,dryRun},{env:f.env,...hooks});
    assert.deepEqual(out.errors,[]); return out.data;
  };
  const review = (turnId='one',taskId,env=f.env) => call('review-turn',undefined,{turnId,taskId,env});
  const bind = (path,turnId) => bindCurrentWork({...f.o,turnId,ifMatch:readCurrentWork(f.o).etag,
    current:path?{...f.work,taskRef:path}:null});
  const hook = (hook_event_name,turn_id='one') => taskHook({root:f.root,env:f.env,
    input:{session_id:f.identity.sessionId,transcript_path:f.path,turn_id,hook_event_name}});
  const open = async (text='先不接入新服务',id='one',at) => {
    f.start(id,at);f.message('u-'+id,'user',text);return hook('UserPromptSubmit',id);
  };
  const close = async (id='one',text='明白') => {
    f.message('a-'+id,'assistant',text);f.finish(id);return hook('Stop',id);
  };
  let count=0;
  const patch = (path=g.tp,extra={}) => {
    const s=call('read'), d=s.documents.find(d=>d.path===path);
    return {operationId:'project-write-'+(++count),ifMatch:s.etag,
      changes:[{path,ifMatch:d.etag,body:'范围已收窄 '+count,...extra}]};
  };
  const state = (id='one') => readTurn(f.root,f.taskId,id);
  const initial = () => {
    bind(g.tp);
    const date = new Date('2026-01-01T01:00:00Z');
    utimesSync(join(f.root,location(f.taskId)),date,date);
  };
  return {...f,tp:g.tp,second,review,bind,open,close,call,patch,state,initial,hook};
}

test('opening binding catches discussion without tools and retains no dialogue in review',async t=>{
  const f=setup(t);f.initial();await f.open('先不增加这个能力 PRIVATE');await f.close();
  const facts=f.state().routeFacts;
  assert.equal(facts.startingTask.taskId,'t1');
  assert.equal(facts.review[0].state,'review');
  assert.deepEqual(facts.review[0].reasons,['no-linked-write']);
  const before=readFileSync(join(f.root,turnPath(f.taskId,'one')));
  assert.deepEqual(f.review().tasks[0].signals,['defer']);
  assert.doesNotMatch(JSON.stringify(f.review()),/PRIVATE/);
  assert.deepEqual(f.review('one','t2').tasks,[]);
  assert.deepEqual(f.review('one',undefined,{CODEX_THREAD_ID:'other'}).tasks,[]);
  await f.sync();assert.deepEqual(readFileSync(join(f.root,turnPath(f.taskId,'one'))),before);
});
test('bind, switch tasks with identical roles and exit within one turn isolate evidence',async t=>{
  const f=setup(t);await f.open();f.bind(f.tp,'one');
  const op=f.patch(); const preview=f.call('apply',op,{turnId:'one'},true);
  assert(!preview.writeReceipt);assert(!f.state().routeFacts.writes);
  const r=f.call('apply',op,{turnId:'one'});assert.equal(r.writeReceipt?.state,'linked');
  assert.equal(r.writeReceipt.files[0].path,f.tp);
  assert.equal(f.call('apply',op,{turnId:'one'}).replayed,true);
  f.bind(f.second,'one');f.bind(null,'one');await f.close();
  assert.deepEqual(f.state().routeFacts.workChanges.map(w=>w.task?.taskId),['t1','t2',undefined]);
  assert.equal(f.state().routeFacts.workChanges[1].projectChanged,false);
  assert.equal(f.review('one','t1').tasks[0].operations.length,1);
  assert.deepEqual(f.review('one','t1').tasks[0].reasons,['check-original','check-next-action']);
  assert.deepEqual(f.review('one','t2').tasks[0].reasons,['no-linked-write']);
  assert.equal(f.state().routes.length,0);
});
test('new user input, changed file, unrelated task, missing receipt and stale native identity',async t=>{
  const f=setup(t);f.initial();await f.open();
  for(const [path,turnId] of [[f.second,'one'],[f.tp,'old']]){
    assert.equal(f.call('apply',f.patch(path),{turnId}).writeReceipt.state,'unknown');
  }
  const op=f.patch(); f.call('apply',op,{turnId:'one'});
  f.message('later','user','改成只读展示');await f.close();
  assert(f.review().tasks[0].reasons.includes('new-input'));
  const other=f.call('apply',f.patch());
  assert.equal(other.writeReceipt,undefined);
  assert(f.review().tasks[0].reasons.includes('version-changed'));
  const journal=join(f.root,'.agents/runtime-data/projects/governance/operations/'+op.operationId+'.json');
  const j=JSON.parse(readFileSync(journal));j.phase='rolled-back';writeFileSync(journal,JSON.stringify(j));
  assert(f.review().tasks[0].reasons.includes('unverified-operation'));
  assert.equal(f.review().tasks[0].operations.length,0);
});
test('linked current task and numbered original, changed action, CLI and no double counting',async t=>{
  const f=setup(t);f.initial();await f.open();
  const op=f.patch(f.tp,{metadata:{next_action:'验收保留的范围'}});
  op.changes.push({path:dirname(f.tp)+'/10方案：范围.md',ifMatch:'missing',body:'首版暂缓。'});
  const out=f.call('apply',op,{turnId:'one'});
  assert.equal(out.writeReceipt.files.length,2);
  await f.close();const r=f.review().tasks[0];
  assert.equal(r.state,'linked');assert.equal(r.operations[0].matchesInput,true);
  const args=['review-turn','primary','--task','t1','--turn','one','--json'];
  assert.equal(runProjectGovernanceCommand(args.slice(0,2),f.root).exitCode,2);
  assert.notEqual(runProjectGovernanceCommand([...args,'--dry-run'],f.root).exitCode,0);
  const original=process.env.KSF_SESSION_ID,host=process.env.KSF_SESSION_HOST;
  try {
    process.env.KSF_SESSION_HOST='codex';process.env.KSF_SESSION_ID=f.identity.sessionId;
    const result=runProjectGovernanceCommand(args,f.root);
    assert.deepEqual(JSON.parse(result.stdout).data.tasks,[r]);
  } finally {
    for (const [key,value] of Object.entries({KSF_SESSION_ID:original,KSF_SESSION_HOST:host}))
      if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
});
test('a later capture restriction removes project evidence and all hints',async t=>{
  const f=setup(t);f.initial();await f.open();f.call('apply',f.patch(),{turnId:'one'});
  f.message('last','user','本轮不记录对话');await f.close();
  assert.equal(f.review().state,'restricted');
  assert.equal(f.state().routeFacts.writes,undefined);assert.equal(f.state().routeFacts.review,undefined);
  assert.equal(f.state().routeFacts.startingTask,undefined);
});
test('read-only, repeated questions and interrupted input never request continuation',async t=>{
  const f=setup(t);f.initial();await f.open('只读，先不改');await f.close();
  assert.equal(f.state().routeFacts.review,undefined);assert.equal(f.review().tasks[0].state,'restricted');
  await f.open('在吗','two','2026-01-03T00:00:00Z');await f.close('two','在');
  assert.equal(f.review('two').tasks[0].state,'quiet');
  await f.open('取消这个设计','three','2026-01-04T00:00:00Z');
  await f.sync({hook:{session_id:f.identity.sessionId,turn_id:'three',hook_event_name:'Interrupt'}});
  assert.equal(f.review('three').state,'restricted');
});
test('only visible user and final answers supply cues; tool payloads and drafts do not',()=>{
  const cue=(role,phase,text)=>({role,phase,content:[{type:'text',text}]});
  assert.deepEqual(reviewSignals([cue('assistant','commentary','发现问题'),cue('tool','final','已验证')]),[]);
  assert.deepEqual(reviewSignals([cue('assistant','final','隔离测试已复现')]),['finding']);
  assert.deepEqual(reviewSignals([cue('user','input','先停开发，讨论新安排')]),['defer']);
});

test('a numeric decision with a contradictory action is flagged even without a cue',async t=>{
  const f=setup(t);f.initial();await f.open('每人4分钟');
  const op=f.patch(f.tp,{metadata:{next_action:'讨论每人2分钟'},body:'每人4分钟，主持人待定'});
  f.call('apply',op,{turnId:'one'});await f.close();
  assert(f.review().tasks[0].reasons.includes('check-action-quantity'));
  const msg=await f.open('接着讨论','two','2026-01-03T00:00:00Z');
  assert.match(msg.hookSpecificOutput.additionalContext,/下一行动与正文的数值/);
});
test('a hint is limited to one subsequent prompt on the same task, never blocks Stop',async t=>{
  const f=setup(t);f.initial();await f.open('先不做 PRIVATE');
  assert.deepEqual(await f.close(),{});
  const a=await f.open('继续','two','2026-01-03T00:00:00Z');
  assert.match(a.hookSpecificOutput.additionalContext,/KSF 项目复核/);
  assert.doesNotMatch(a.hookSpecificOutput.additionalContext,/PRIVATE/);
  await f.close('two');
  const b=await f.open('继续','three','2026-01-04T00:00:00Z');
  assert.doesNotMatch(b.hookSpecificOutput.additionalContext,/KSF 项目复核/);
});
test('no carryover reminder for another task or a disabled record',async t=>{
  const f=setup(t);f.initial();await f.open('暂缓');await f.close();
  f.bind(f.second);
  const result=await f.open('继续','two','2026-01-03T00:00:00Z');
  assert.doesNotMatch(result.hookSpecificOutput.additionalContext,/KSF 项目复核/);
});

test('a disabled capture neither links nor reviews edits, even with a previously valid ID',async t=>{
  const f=setup(t);f.initial();await f.open();
  const {configureCapture}=await import('../src/services/tasks.js');
  configureCapture({root:f.root,enabled:false,at:'2026-01-02T01:00:00Z'});
  const old=readFileSync(join(f.root,turnPath(f.taskId,'one')));
  assert.equal(f.call('apply',f.patch(),{turnId:'one'}).writeReceipt.state,'unknown');
  assert.equal(f.review().state,'disabled');
  assert.deepEqual(readFileSync(join(f.root,turnPath(f.taskId,'one'))),old);
});
test('the same task is not credited for an old operation or timestamps alone',async t=>{
  const f=setup(t);f.initial();await f.open();
  const op=f.patch();const before=f.call('read').documents.find(d=>d.path===f.tp);
  op.changes[0].body=before.body;
  f.call('apply',op,{turnId:'one'});await f.close();
  const review=f.review().tasks[0];
  assert.notEqual(review.state,'linked');
  assert(review.reasons.some(r=>['no-linked-write','timestamp-only'].includes(r)));
});
test('project restrictions are distinct from product behavior',()=>{
  const classify=text=>reviewSignals([{role:'user',phase:'input',content:[{type:'input_text',text}]}]);
  assert.deepEqual(classify('这段不要写进项目，取消原计划'),['restricted']);
  assert.deepEqual(classify('用户页改成只读展示'),['direction']);
  assert(classify('先不记录页面滚动位置').includes('defer'));
});
test('a handoff may change through planning, an audit or a concrete proposal without a user decision',()=>{
  const classify=text=>reviewSignals([{role:'assistant',phase:'final_answer',content:[{type:'text',text}]}]);
  assert.deepEqual(classify('已经新建了复核任务，分工待讨论。'),['finding']);
  assert.deepEqual(classify('完成核查，仍有 6 处重复。'),['finding']);
  assert.deepEqual(classify('我建议分为准备和执行两个阶段。'),['assessment']);
  assert.deepEqual(classify('之前的假设不成立。'),['assessment']);
  assert.deepEqual(reviewSignals([{role:'user',content:[{type:'text',text:'我倾向于第三项。'}]}]),['direction']);
  assert.deepEqual(classify('准备盘点。我建议先喝口水。'),[]);
});

function cliWrite(f,turn,op,flags=[]) {
  return runProjectGovernanceCommand(['apply','primary','--data',JSON.stringify(op),'--turn',turn,'--json',...flags],f.root,f.env);
}
function follow(f,id,text) {
  f.append({type:'response_item',timestamp:'2026-01-04T00:00:02Z',payload:{type:'function_call_output',
    namespace:'codex_app',name:'send_message_to_thread',id,
    internal_chat_message_metadata_passthrough:{turn_id:'two'},
    output:'<codex_delegation><source_thread_id>source</source_thread_id><input>'+text+'</input></codex_delegation>'}});
}
async function pendingFollow(t){
  const f=setup(t,{metadata:{thread_source:'agent_created_thread'}});
  f.initial();await f.open();await f.close();
  f.append({type:'event_msg',timestamp:'2026-01-04T00:00:01Z',payload:{type:'task_started',turn_id:'two',turn_attribution:{turn_trigger:'app_tool_send_message'}}});
  await f.hook('UserPromptSubmit','two');
  assert.equal(f.state('two').policyEvidence.inputs.length,0);
  return f;
}

test('CLI refreshes a delayed delegated input before the transaction without Web, dry run remains read-only',async t=>{
  const f=await pendingFollow(t);
  follow(f,'delegated','我决定取消原来的全场分享');
  const op=f.patch(f.tp,{metadata:{next_action:'试走两桌分享'}});
  op.changes.push({path:dirname(f.tp)+'/10方案：现场.md',ifMatch:'missing',body:'改为两桌分享。'});
  const preview=await cliWrite(f,'two',op,['--dry-run']);
  assert.equal(preview.exitCode,0);
  assert.equal(f.state('two').policyEvidence.inputs.length,0);
  const reply=JSON.parse((await cliWrite(f,'two',op)).stdout);
  assert.equal(reply.data.writeReceipt.state,'linked');assert.equal(reply.data.writeReceipt.scope.count,1);
  assert.equal(reply.data.writeReceipt.files.length,2);
  assert.equal(f.state('two').messages[0].origin.kind,'codex-app-send-message');
  await f.close('two','已更新。');
  assert.equal(f.review('two').tasks[0].state,'linked');
  assert.equal(f.review('two').tasks[0].operations[0].matchesInput,true);
  assert.equal(f.state('one').routeFacts.writes,undefined);
});

test('direct typed late inputs join the same turn and the second write covers the new scope',async t=>{
  const f=setup(t);f.initial();f.start('one');await f.hook('UserPromptSubmit');
  f.message('u1','user','已决定调整');
  const apply=async()=>JSON.parse((await cliWrite(f,'one',f.patch())).stdout).data.writeReceipt;
  assert.equal((await apply()).scope.count,1);
  f.message('u2','user','另一个修改');
  assert.equal((await apply()).scope.count,2);
  assert.deepEqual(f.review().tasks[0].operations.map(o=>o.matchesInput),[false,true]);
});

test('a delegated recording restriction arriving after the hook prevents a receipt, without cancelling the document edit',async t=>{
  const f=await pendingFollow(t);
  follow(f,'hold','这轮不记录对话 PRIVATE_LATE');
  const out=JSON.parse((await cliWrite(f,'two',f.patch())).stdout);
  assert.equal(out.data.changed,true);assert.equal(out.data.writeReceipt.state,'unknown');
  assert.equal(f.state('two').capturePolicyHeld,true);assert.equal(f.state('two').routeFacts.writes,undefined);
  assert.doesNotMatch(JSON.stringify(f.state('two')),/PRIVATE_LATE/);
});

test('an unverified native source never links a write against an older archive entry',async t=>{
  const f=setup(t);f.initial();await f.open();
  writeFileSync(f.path,JSON.stringify({type:'session_meta',payload:{cwd:f.root,id:'other'}})+'\n');
  const result=JSON.parse((await cliWrite(f,'one',f.patch())).stdout);
  assert.equal(result.data.changed,true);assert.equal(result.data.writeReceipt.state,'unknown');
  assert.equal(f.state().routeFacts.writes,undefined);
});

test('same session with a different native head cannot borrow the prior turn scope',async t=>{
  const f=setup(t);f.initial();await f.open();
  f.start('new','2026-01-05T00:00:00Z');f.message('late','user','另起问题');
  const out=JSON.parse((await cliWrite(f,'one',f.patch())).stdout);
  assert.equal(out.data.changed,true);assert.equal(out.data.writeReceipt.state,'unknown');
  assert.equal(f.state('one').routeFacts.writes,undefined);
});
