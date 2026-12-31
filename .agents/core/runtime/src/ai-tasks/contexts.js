import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { readdir } from 'node:fs/promises';
import { atomicJSON, readJSON, safeDirectory } from './store.js';
import { maxRequestBytes, canonical, clone, exact, identifier, requireAI, sha256, terminal } from './schema.js';

const recovery = {recovery:'snapshot-replay', notice:'每轮使用独立线程，按顺序重建成功轮次。失败和取消保留记录，不进入续写。'};
const digest = value => sha256(canonical(value));
const invalid = message => requireAI(false, 'AI_REQUEST_INVALID', message);
const label = value => typeof value === 'string' && value.trim() && value.length <= 128;
const asText = value => typeof value === 'string' ? value : JSON.stringify(value);

// Session metadata is replaceable. The accepted task itself is the turn commit.
export function sessionFiles(store) {
  const folder = app => join(store.home,'sessions',sha256(app));
  return {
    async get(app,id) {
      identifier(id);
      await safeDirectory(store.root,folder(app));
      const record = await readJSON(join(folder(app),id+'.json'),null);
      requireAI(record?.appId === app && record.sessionId === id,'AI_SESSION_NOT_FOUND','会话不存在或不属于此应用。');
      return record;
    },
    async put(record) {
      await safeDirectory(store.root,folder(record.appId));
      await atomicJSON(join(folder(record.appId),record.sessionId+'.json'),record);
    },
    async ids(app) {
      await safeDirectory(store.root,folder(app));
      return (await readdir(folder(app))).filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5));
    }
  };
}

export function contextService(store, sessions = sessionFiles(store)) {
  function turns(app,id) {
    return store.turns(app,id)
      .sort((a,b)=>a.builder.turn-b.builder.turn);
  }
  // A cancelled turn still owns the session until its executor confirms exit.
  const busy = task => !terminal(task.status) || task.attempts.at(-1)?.stopConfirmed === false;
  function requireIdle(state) {
    requireAI(!state.activeTaskId,'AI_SESSION_BUSY','会话仍在执行或等待停止确认，请稍后再试。');
  }
  function requireHistory(state) {
    requireAI(state.historyComplete,'AI_SESSION_HISTORY_INVALID',state.notice);
  }
  function describe(record) {
    const tasks = turns(record.appId,record.sessionId);
    // Count all accepted turns, including failures. Never renumber surviving records.
    const historyComplete = store.index.complete(record.appId,record.sessionId) && tasks.every((task,index)=>task.builder.turn===index+1)
      && record.notes.every(note=>tasks[note.throughTurn-1]?.status==='succeeded');
    return {...record, turnCount:tasks.length, activeTaskId:tasks.find(busy)?.aiTaskId ?? null,
      ...recovery,historyComplete,notice:historyComplete ? recovery.notice :
        '会话轮次缺失、重复或引用失效。请核对原记录，恢复前不能续写或引用此会话。'};
  }
  function messages(task) {
    if (task.status !== 'succeeded' || store.damagedResults.has(task.aiTaskId)) return [];
    const {turn,historyCount} = task.builder;
    const base = {turn,aiTaskId:task.aiTaskId};
    return [
      {...base,id:turn+'.user',role:'user',text:task.request.instruction},
      ...task.request.inputs.slice(historyCount).map((input,i)=>({...base,id:turn+'.input.'+i,role:'material',name:input.name,text:input.text})),
      {...base,id:turn+'.assistant',role:'assistant',text:asText(task.output.value)}
    ];
  }
  async function session(app, action, input) {
    if (action === 'create') {
      const record = {sessionId:randomUUID(),appId:app,createdAt:new Date().toISOString(),status:'open',notes:[]};
      await sessions.put(record);
      return describe(record);
    }
    if (action === 'list') {
      const result = [];
      for (const id of await sessions.ids(app)) result.push(describe(await sessions.get(app,id)));
      return result;
    }
    const record = await sessions.get(app,input?.sessionId);
    const state = describe(record);
    if (action === 'get') return state;
    if (action === 'history') return turns(app,record.sessionId).map(t=>({
      turn:t.builder.turn,aiTaskId:t.aiTaskId,status:t.status,snapshotId:t.builder.snapshotId,messages:messages(t)
    }));
    if (action === 'end') {
      requireIdle(state);
      record.status = 'ended';
    } else if (action === 'note') {
      requireHistory(state);
      exact(input,['sessionId','kind','text','throughTurn']);
      if (!['conclusion','summary'].includes(input.kind) || typeof input.text!=='string' || !input.text.trim() || input.text.length > 65536)
        invalid('请输入已确认结论或摘要。');
      const task = turns(app,record.sessionId).find(t=>t.builder.turn===input.throughTurn);
      requireAI(task?.status==='succeeded','AI_CONTEXT_UNAVAILABLE','请选择摘要或结论覆盖到的成功轮次。');
      record.notes.push({id:randomUUID(),kind:input.kind,throughTurn:input.throughTurn,text:input.text});
    } else invalid('会话操作无效。');
    await sessions.put(record);
    return describe(record);
  }

  function sourceTask(app,id) {
    const task = store.tasks.get(identifier(id));
    requireAI(task?.appId===app,'AI_TASK_NOT_FOUND','任务不存在或不属于此应用。');
    return task;
  }
  function snapshot(app,id) {
    const task = sourceTask(app,id);
    requireAI(task.builder,'AI_CONTEXT_UNAVAILABLE','此任务没有构建器快照。');
    return clone({...task.builder,instruction:task.request.instruction,
      blocks:task.builder.blocks.map((block,i)=>({...block,text:task.request.inputs[i].text}))});
  }
  async function resolve(app,block) {
    if (block.kind==='text') {
      exact(block,['kind','role','source','version','range','text']);
      if (!label(block.role) || !label(block.source) || !label(block.version) || block.role.length + block.source.length > 255 ||
          (block.range!==undefined && !label(block.range)) || typeof block.text!=='string' || !block.text.trim())
        invalid('材料需要用途、来源、版本、正文和有效范围。');
      return {...block,range:block.range??'all'};
    }
    if (block.kind==='result') {
      exact(block,['kind','aiTaskId']);
      const task = sourceTask(app,block.aiTaskId);
      requireAI(task.status==='succeeded'&&!store.damagedResults.has(task.aiTaskId),'AI_CONTEXT_UNAVAILABLE','历史结果尚不可用。');
      return {kind:'result',role:'result',source:task.aiTaskId,version:task.output.artifacts[0].sha256,range:'all',text:asText(task.output.value)};
    }
    exact(block,['kind','sessionId','select','ids','throughTurn']);
    if(block.throughTurn!==undefined)
      requireAI(['history','summary-tail'].includes(block.select) && Number.isSafeInteger(block.throughTurn)
        && turns(app,block.sessionId).some(t=>t.builder.turn===block.throughTurn && t.status==='succeeded'),
        'AI_CONTEXT_UNAVAILABLE','摘要截止轮次必须是成功轮次。');
    if (block.kind!=='session') invalid('未知材料类型。');
    const record = await sessions.get(app,block.sessionId);
    requireHistory(describe(record));
    const history = (after=0) => turns(app,record.sessionId).filter(t=>
      t.builder.turn>after && (block.throughTurn===undefined||t.builder.turn<=block.throughTurn)).flatMap(messages);
    let selected;
    if (block.select==='summary-tail') {
      const note=record.notes.find(n=>n.kind==='summary' && n.id===block.ids?.[0]);
      requireAI(note && Array.isArray(block.ids) && block.ids.length===1 && (block.throughTurn===undefined||note.throughTurn<=block.throughTurn),'AI_CONTEXT_UNAVAILABLE','摘要不可用。');
      selected=[note,...history(note.throughTurn)];
    } else if (block.select==='history') {
      if (block.ids!==undefined) invalid('完整历史不能指定消息编号。');
      selected = history();
    } else {
      const {ids,select} = block;
      if (!['messages','conclusions','summary'].includes(select) || !Array.isArray(ids) || !ids.length ||
          new Set(ids).size!==ids.length || (select==='summary' && ids.length!==1)) invalid('请明确选择引用范围。');
      const pool = select==='messages' ? history() : record.notes.filter(n=>n.kind===(select==='summary'?'summary':'conclusion'));
      const wanted = new Set(ids);
      selected = pool.filter(item=>wanted.has(item.id));
      requireAI(selected.length===ids.length,'AI_CONTEXT_UNAVAILABLE','所选消息、已确认结论或摘要不可用，请先建立或重新选择。');
    }
    requireAI(selected.length,'AI_CONTEXT_UNAVAILABLE','会话暂无可用的成功历史。');
    return {kind:'session',source:record.sessionId,role:block.select,range:block.select,
      version:digest(selected),throughTurn:selected.reduce((latest,item)=>Math.max(latest,item.turn??item.throughTurn),0),ids:selected.map(item=>item.id),text:JSON.stringify(selected)};
  }
  async function build(app,input) {
    exact(input,['draft','options','sessionId','summaryId']);
    if(input.summaryId!==undefined && (!input.sessionId || !label(input.summaryId)))invalid('摘要需属于当前会话。');
    const {draft,options,sessionId} = input;
    exact(draft,['instruction','blocks']);
    exact(options,['strictProfile','idempotencyKey','profileId','outputSpec','generation','requirements','methodRefs','context','limits','deadlineAt','stream']);
    if (!Array.isArray(draft.blocks)) invalid('材料列表格式无效。');
    const blocks = [];
    const request = {...options,generation:options.generation??{},contractVersion:'ai-task-v1',instruction:draft.instruction,inputs:[]};
    let requestBytes = Buffer.byteLength(JSON.stringify(request));
    requireAI(requestBytes <= maxRequestBytes, 'AI_INPUT_TOO_LARGE','指令和输出配置超过 4 MiB 请求限制。');
    function append(block) {
      const item = {kind:'text',name:block.role+' '+block.source,text:block.text};
      requestBytes += Buffer.byteLength(JSON.stringify(item)) + (blocks.length ? 1 : 0);
      requireAI(requestBytes <= maxRequestBytes, 'AI_INPUT_TOO_LARGE',
        '上下文超过 4 MiB 请求限制，首次超限来源为 '+block.source);
      request.inputs.push(item);
      blocks.push(block);
    }
    let turn;
    if (sessionId!==undefined) {
      const state = await session(app,'get',{sessionId});
      requireHistory(state);
      requireAI(state.status==='open','AI_SESSION_ENDED','会话已结束，可引用历史进行独立生成。');
      requireIdle(state);
      turn = state.turnCount+1;
      if(input.summaryId) append(await resolve(app,{kind:'session',sessionId,select:'summary-tail',ids:[input.summaryId]}));
      else if (turns(app,sessionId).some(t=>t.status==='succeeded'))
        append(await resolve(app,{kind:'session',sessionId,select:'history'}));
    }
    const historyCount = blocks.length;
    for (const block of draft.blocks) {
      if (!block || typeof block!=='object') invalid('材料格式无效。');
      if (blocks.length >= 64) {
        const source = block.kind==='text' ? block.source : block.kind==='result' ? block.aiTaskId : block.sessionId;
        requireAI(false,'AI_INPUT_TOO_LARGE','上下文最多 64 项（含历史），第 65 项超限，来源为 '+(label(source)?source:'未命名材料'));
      }
      append(await resolve(app,block));
    }
    const builder = {sessionId,turn,historyCount,...(sessionId ? recovery : {}),blocks:blocks.map(({text,...meta},index)=>({
      ...meta,index,bytes:Buffer.byteLength(text),sha256:sha256(text)
    }))};
    return {request,builder:clone(builder)};
  }
  async function verifyLinks({migrating=false}={}){
    const checked=new Set();
    for(const task of store.tasks.values()){
      if(!task.builder)continue;
      const {appId,builder}=task;
      const ids=new Set(builder.sessionId?[builder.sessionId]:[]);
      for(const block of builder.blocks){
        if(block.kind==='session')ids.add(block.source);
        if(block.kind==='result'){
          const source=store.tasks.get(block.source);
          requireAI(source?.appId===appId&&source.status==='succeeded'&&
            source.output.artifacts[0].sha256===block.version,'AI_STORAGE_INVALID','来源任务缺失或结果已改变。');
        }
      }
      for(const id of ids){
        const key=canonical([appId,id]);
        if(checked.has(key))continue;
        const record=await sessions.get(appId,id);
        requireAI(Array.isArray(record.notes)&&['open','ended'].includes(record.status),'AI_STORAGE_INVALID','会话元数据无效。');
        if(migrating){
          const history=turns(appId,id);
          requireAI(history.every((t,i)=>t.builder.turn===i+1)&&
            record.notes.every(n=>history[n.throughTurn-1]?.status==='succeeded'),
            'AI_STORAGE_INVALID','旧会话存在断号、重号或缺失引用，请恢复后再迁移。');
        }
        checked.add(key);
      }
    }
  }
  return {session,snapshot,build,verifyLinks};
}
