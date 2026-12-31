import {createAgents} from './agent-service.js';
import { decodeImage, imageBytes, imageDigests, maxImageBytes, readImagePart } from './image.js';
import {readConfigFile,expectConfig} from '../configuration/storage.js';
import {activityReport,activitySelection,category,stopVersion,managementTask,completionTime} from './activity.js';
import {storageReport,space} from './storage-report.js';
import {openTaskIndex} from './task-index.js';
import {scheduler} from './scheduling.js';
import {mailbox,receipt,cleanup} from './delivery.js';
import {contextService} from './contexts.js';
import {agyPlan} from './executors/agy.js';
import {codexPrompt, maxPromptChars} from './executors/codex.js';
import {createExecutionGrants} from './execution-grants.js';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createCoordinator } from '../services/workbench-common.js';
import { createAIStore, atomicBytes, atomicJSON, readJSON } from './store.js';
import { suspendedRoute, readConfig, writeConfig, connectionContract, profileContract, profileIssue, checkProfileCapabilities } from './profiles.js';
import { registerMaterial, materialSnapshot } from './materials.js';
import { capacity,assess,modelCatalog,observedWindows } from './capacity.js';
import { maxRequestBytes,requestContract, checkIdempotencyKey, outputValue, canonical, clone, sha256, requireAI, fail, terminal, identifier } from './schema.js';

// Retain historical receipts for their owning app, outside the managed views.
function visibleTask(task) {
  return !suspendedRoute(task.snapshot.connection) && !suspendedRoute(task.snapshot.profile) &&
    !suspendedRoute({model:task.attempts.at(-1)?.actualModel});
}

// Recompute from attempts so receipt reconciliation cannot double-count a retry.
function taskUsage(attempts) {
  const known = attempts.map(a => a.usage).filter(Boolean);
  if (!known.length) return null;
  if (attempts.length === 1) return known[0];
  const sum = key => {
    const values = known.map(u => u[key]).filter(Number.isFinite);
    return values.length ? values.reduce((a,b) => a+b, 0) : null;
  };
  const partial = known.length !== attempts.length || known.some(u => u.partial || u.inputTokens == null || u.outputTokens == null);
  return {source:known[0].source, inputTokens:sum('inputTokens'), outputTokens:sum('outputTokens'),
    cost:known.length === attempts.length && known.every(u => Number.isFinite(u.cost)) ? sum('cost') : null, partial};
}

function capabilitiesFor(profile, connection) {
  if (connection.protocolId === 'openai-transcription-v1') return ['audio-transcription','json'];
  if (!['codex','agy'].includes(connection.kind)) return ['text','json'];
  return ['text','json','vision','stream',...(profile.imageTimeoutMs ? ['image','reference_image'] : [])];
}

async function verifiedResult(store, task, checkImage = true) {
  const id = task.aiTaskId, ref = task.output?.artifacts?.[0];
  requireAI(!store.damagedResults.has(id),'AI_STORAGE_INVALID','历史成果缺失或损坏，请恢复结果文件后重启。');
  const artifact = await readJSON(join(store.home, 'results', id + '.json'));
  const attemptId = task.attempts.at(-1)?.attemptId;
  requireAI(artifact?.schemaVersion === 1 && artifact.aiTaskId === id && ref?.resultId === id
    && attemptId && artifact.attemptId === attemptId && artifact.format === task.request.outputSpec.format
    && task.output.format === artifact.format && Object.hasOwn(artifact, 'value')
    && sha256(canonical(artifact.value)) === ref.sha256,
    'AI_STORAGE_INVALID', '结果与任务、执行轮次、格式或摘要不一致。');
  if(artifact.commit!==undefined||ref.commit!==undefined){
    const {commit,...data}=artifact;
    requireAI(commit===sha256(canonical([task.appId,task.requestDigest,data]))&&
      (ref.commit===undefined||ref.commit===commit),'AI_STORAGE_INVALID','结果附件或提交摘要已变化。');
  }
  if (checkImage && artifact.format === 'image') await imageBytes(join(store.home,'results',id+'.png'),artifact.value);
  return artifact;
}

// Recover the narrow interval between publishing a validated result and
// committing its final task state. Older unsealed artifacts require a receipt.
async function preparedResult(store,task){
  const path=join(store.home,'results',task.aiTaskId+'.json');
  const artifact=await readJSON(path,null);
  if(!artifact?.commit)return null;
  const {commit,...data}=artifact;
  requireAI(commit===sha256(canonical([task.appId,task.requestDigest,data]))&&
    data.aiTaskId===task.aiTaskId&&data.attemptId===task.attempts.at(-1)?.attemptId&&
    data.attempt.attemptId===data.attemptId&&data.attempt.stopConfirmed&&
    data.format===task.request.outputSpec.format&&Object.hasOwn(data,'value'),
    'AI_STORAGE_INVALID','未完成提交的结果校验失败。');
  if(data.format==='image')await imageBytes(join(store.home,'results',task.aiTaskId+'.png'),data.value);
  const next=clone(task);
  next.attempts[next.attempts.length-1]=data.attempt;
  next.usage=data.usage;next.warnings=data.warnings;
  next.output={format:data.format,value:data.value,artifacts:[{resultId:data.aiTaskId,commit,sha256:sha256(canonical(data.value))}]};
  next.status='succeeded';next.error=null;next.timestamps.finishedAt=data.attempt.finishedAt;
  return next;
}

// Only the managed service bridge constructs caller. User parameters are never
// spread into it; trusted application code is still not an OS security boundary.
export function createAITaskService(root, { executors = {}, now = Date.now, pollMs = 250, env = process.env, sessionStore, openAgent, wakeAgent } = {}) {
  const grants=createExecutionGrants(root);
  const coordinator = createCoordinator(), active = new Map();
  let held=false,dispatchVersion=randomUUID();
  let agents, store, scheduling, contexts, starting, timer, closing = false, paused = false, startupError;
  const iso = () => new Date(now()).toISOString();
  function event(task, type, fields = {}) { task.revision++; task.events.push({ ...fields, seq: task.revision, type, status: task.status, at: iso() }); task.timestamps.updatedAt = iso(); }
  function view(task) {
    requireAI(!store.damagedResults.has(task.aiTaskId),'AI_STORAGE_INVALID','历史成果缺失或损坏，请恢复原件，不能重发。');
    const attempt = task.attempts.at(-1);
    const stopState = task.status !== 'cancelled' ? null : !attempt || attempt.stopConfirmed
      ? 'confirmed' : attempt.executionOutcome === 'unknown' || !active.has(task.aiTaskId) ? 'unknown' : 'pending';
    const validation = task.status === 'succeeded' ? 'passed'
      : task.error?.code?.startsWith('AI_OUTPUT_') ? 'failed' : 'unchecked';
    return clone({ contextBudget:task.snapshot.contextBudget,outputFormat:task.request.outputSpec.format,delivery:receipt(store,task),snapshotId:task.builder?.snapshotId,sessionId:task.builder?.sessionId,turn:task.builder?.turn,stopState, validation, aiTaskId: task.aiTaskId, application:task.caller,status: task.status, revision: task.revision, context: task.request.context ?? {}, output: task.output ?? null, warnings: task.warnings, timestamps: task.timestamps, usage: task.usage ?? null, error: task.error ?? null, execution: { executorId: task.snapshot.connection.id, profileId: task.request.profileId, profileRevision: task.snapshot.profileRevision, connectionRevision: task.snapshot.connectionRevision, model: task.snapshot.profile.model ?? null, reasoningEffort: task.snapshot.profile.reasoningEffort ?? null, attempts: task.attempts } });
  }
  const start=()=>initialize(true);
  async function initialize(autoClean) {
    requireAI(!closing, 'AI_SERVICE_STOPPED', 'AI 服务已停止。');
    if (!starting) starting = (async () => {
      store = await createAIStore(root,error=>{startupError=error});
      contexts = contextService(store,sessionStore);
      const keys = new Set(),prepared=new Map();
      for (const task of store.tasks.values()) {
        if (task.builder || task.builderDigest) {
          requireAI(task.builder && task.builderDigest===sha256(canonical([task.aiTaskId,task.appId,task.requestDigest,task.builder])),
            'AI_STORAGE_INVALID','上下文快照与任务不一致，请保留记录核对。');
        }
        const key = canonical([task.appId, task.request.idempotencyKey]);
        requireAI(!keys.has(key), 'AI_STORAGE_INVALID', '存在重复幂等记录，拒绝派发。'); keys.add(key);
        for(const m of task.snapshot.materials??[]){
          identifier(m.materialId);
          await materialSnapshot(store,task.caller,m);
        }
        if(['running','reconciling'].includes(task.status)){
          const ready=await preparedResult(store,task);
          if(ready)prepared.set(task.aiTaskId,ready);
        }
        if (task.status === 'succeeded') {
          let artifact;
          try { artifact = await verifiedResult(store, task, false); }
          catch (error) {
            // Only quarantine a historical artifact, never an unverified task or in-flight attempt.
            // openTaskIndex must corroborate this exact result before any work may run.
            if (!['ENOENT','AI_STORAGE_INVALID'].includes(error.code) || !task.output?.artifacts?.[0]?.sha256) throw error;
            store.damagedResults.add(task.aiTaskId);
            delete task.output.value;
            continue;
          }
          requireAI(!Object.hasOwn(task.output, 'value') || canonical(task.output.value) === canonical(artifact.value),
            'AI_STORAGE_INVALID', '任务中的结果副本与结果文件不一致。');
          task.output.value = artifact.value;
        }
      }

      store.index=await openTaskIndex(store,contexts.verifyLinks);
      agents=await createAgents(store,coordinator,env,openAgent,wakeAgent,()=>scheduling.nextOrder(),()=>!paused&&!closing);
      scheduling=scheduler(store.index,env,now,[...store.tasks.values(),...agents.history()]);
      for(const task of store.tasks.values()){
        acknowledgeProbe(task);
        const ready=prepared.get(task.aiTaskId);
        if(ready){event(ready,'succeeded');await saveOutcome(ready);continue}
        if (task.status === 'running'||(task.status==='retry_wait'&&task.attempts.at(-1)?.stopConfirmed===false)) { const next = clone(task); next.status = 'reconciling'; next.error = { code: 'AI_EXECUTION_UNKNOWN', message: '服务恢复，原执行需核对；不会自动重复执行。', outcomeUnknown: true }; event(next, 'recovery-required'); await store.save(next); }
      }
      if(autoClean)await cleanup(store,now(),false,verifiedResult);
      if(closing)return;
      timer = setInterval(() => { void tick().catch(error => { startupError = error; }); }, pollMs); timer.unref();
    })().catch(error => { startupError = error; throw error; });
    await starting;
    if (startupError) throw startupError;
  }
  function own(caller, id) { identifier(id); const task = store.tasks.get(id); requireAI(task && task.appId === caller.appId, 'AI_TASK_NOT_FOUND', '任务不存在或不属于此应用。', { status: 404 }); return task; }
  function callerCheck(caller) { requireAI(caller && typeof caller.appId === 'string' && caller.appId.length > 0, 'AI_CALLER_INVALID', '缺少受管应用身份。', { status: 403 }); }
  async function session(caller, action, input) {
    callerCheck(caller); await start();
    return coordinator.run('state', async () => clone(await contexts.session(caller.appId,action,input)));
  }
  async function contextSnapshot(caller,id) {
    callerCheck(caller); await start();
    return contexts.snapshot(caller.appId,id);
  }
  // A diagnostic is consumed by Runtime. No open settings window is required.
  function acknowledgeProbe(task) {
    if (task.appId === 'ksf.ai-diagnostics' && task.status === 'succeeded' && !store.index.confirmed(task.aiTaskId))
      store.index.acknowledge(task,iso());
  }
  function submitProbe(caller,input,versions) {
    requireAI(caller?.appId==='ksf.ai-diagnostics' && ['connections','profiles'].every(k=>typeof versions?.[k]==='string'&&/^[a-f0-9]{64}$/.test(versions[k])),
      'AI_CONFIG_CONFLICT','请重新打开设置并确认当前连接和模型。',{status:409});
    return runSubmission(caller,input,undefined,undefined,versions);
  }
  const submit = (caller,input) => runSubmission(caller,input);
  const previewTask = (caller,input) => runSubmission(caller,input,'estimate');
  const previewContext = (caller,input) => runSubmission(caller,input,'preview');
  const submitContext = (caller,input,seal) => runSubmission(caller,input,'commit',seal);
  // Private HTTP adapter only. Never expose the grant or reference through SDK methods.
  const submitLocal=(caller,input,grant)=>runSubmission(caller,input,undefined,undefined,undefined,grant);
  async function runSubmission(caller, input, mode, seal, probeVersions, localGrant) {
    requireAI(!paused,'AI_SERVICE_STOPPING','AI 服务正在停止接收新任务。',{status:409});
    callerCheck(caller);
    const estimate=mode==='estimate';
    const contextMode=mode==='preview'||mode==='commit';
    if (contextMode) checkIdempotencyKey(input?.options?.idempotencyKey);
    const plain = contextMode ? null : requestContract(input);
    if (contextMode) input = clone(input);
    await start();
    const result = await coordinator.run('state', async () => {
      if(startupError)throw startupError;
      requireAI(!paused&&!closing,'AI_SERVICE_STOPPING','AI 服务正在停止接收新任务。',{status:409});
      const key = contextMode ? input.options.idempotencyKey : plain.idempotencyKey;
      requireAI(!store.index.missing(caller.appId,key),'AI_STORAGE_INVALID','原请求的任务文件缺失，请恢复原件，不可重发。');
      const existing = store.index.lookup(caller.appId,key);
      const inputDigest = contextMode ? sha256(canonical(input)) : null;
      if (!estimate && existing && mode!=='preview') {
        const same = mode ? existing.builder?.inputDigest===inputDigest && existing.builder?.snapshotId===seal :
          !existing.builder && existing.requestDigest===sha256(canonical(plain));
        requireAI(same, 'AI_IDEMPOTENCY_CONFLICT', '相同幂等键对应不同请求。', { status: 409 });
        return view(existing);
      }
      const built = contextMode && await contexts.build(caller.appId,input);
      const builder = built?.builder;
      const request = plain ?? requestContract(built.request);
      const requestDigest = sha256(canonical(request));
      // Check the exact settings the user saw after looking up possible duplicates.
      const config = kind => {
        const current = readConfigFile(root,'.agents/user-data/ai/'+kind+'.json');
        expectConfig(current,probeVersions[kind]);
        return current.document;
      };
      const profiles = probeVersions ? config('profiles') : await readConfig(store.home,'profiles');
      const connections = probeVersions ? config('connections') : await readConfig(store.home,'connections');
      const configured = profiles.items.find(item => item.id === request.profileId);
      requireAI(configured?.enabled, 'AI_PROFILE_UNAVAILABLE', '执行配置不存在或已停用。');
      const profile = profileContract(configured), configuredConnection = connections.items.find(item => item.id === profile.executorId);
      requireAI(configuredConnection?.enabled, 'AI_PROFILE_UNAVAILABLE', '执行连接不存在或已停用。');
      const connection = connectionContract(configuredConnection), kind = connection.kind === 'api' ? connection.protocolId : connection.kind;
      const agyImage=connection.kind==='agy' && localGrant?.allowImage===true && request.outputSpec.format==='image' &&
        !localGrant.visionImages && !localGrant.stream && !request.outputSpec.referenceTaskId && !request.inputs.length;
      if(localGrant) requireAI(connection.kind===(localGrant.kind ?? 'codex') &&
        (connection.kind==='codex' || (connection.kind==='agy' && (agyImage || !localGrant.reference) && !localGrant.clientTools?.length && (agyImage || ['text','json'].includes(request.outputSpec.format)))) &&
        connection.id===localGrant.executorId &&
        (profile.model||'ksf-default')===localGrant.model && !request.executionGrant && !request.generation,
        'AI_LOCAL_SCOPE','本机调用方案已变化。',{status:403});
      checkProfileCapabilities(profile, connection);
      requireAI(executors[kind], 'AI_CAPABILITY_UNSUPPORTED', '此执行适配器未安装。');
      if (connection.kind === 'agy') {
        requireAI(!request.executionGrant && !builder && !request.generation?.reasoningEffort && !request.generation?.defaults?.reasoningEffort,
          'AI_CAPABILITY_UNSUPPORTED','agy 仅支持独立任务，请通过模型选择推理强度。');
      }
      if(request.generation && connection.kind==='api'){
        const {model,reasoningEffort,defaults={}}=request.generation;
        requireAI(!builder && connection.protocolId==='openai-responses-v1' &&
          !model && !reasoningEffort && !defaults.model && !defaults.reasoningEffort,
          'AI_CAPABILITY_UNSUPPORTED','API 请使用指定方案，模型覆盖和会话需要 CLI。');
      } else if (request.generation) {
        const { model, reasoningEffort, defaults = {} } = request.generation;
        const selected = model ?? defaults.model ?? profile.model;
        requireAI(selected === undefined || profiles.items.some(p => p.enabled && p.executorId === connection.id && p.model === selected),
          'AI_MODEL_UNAVAILABLE', '请选择此连接下已启用配置中的模型。');
        requireAI(!request.strictProfile || (selected===profile.model &&
          (reasoningEffort??defaults.reasoningEffort??profile.reasoningEffort)===profile.reasoningEffort),
          'AI_PROFILE_MISMATCH','严格模式下模型和强度须匹配原方案，请改选完整方案。');
        if (selected !== undefined) profile.model = selected;
        profile.reasoningEffort = reasoningEffort ?? defaults.reasoningEffort ?? profile.reasoningEffort;
      }
      const capabilities = capabilitiesFor(profile,connection);
      const image = request.outputSpec.format === 'image';
      let imageReference=localGrant?.reference;
      if (image) {
        requireAI((localGrant && connection.kind==='agy') ? agyImage : capabilities.includes('image'), 'AI_CAPABILITY_UNSUPPORTED','请在调用方案中开启图片生成。');
        if (profile.imageTimeoutMs) profile.timeoutMs = profile.imageTimeoutMs;
        profile.maxOutputBytes = maxImageBytes;
        profile.maxAttempts = 1;
        if (request.outputSpec.referenceTaskId !== undefined) {
          const source = own(caller, request.outputSpec.referenceTaskId);
          requireAI(source.status === 'succeeded' && source.output?.format === 'image',
            'AI_CONTEXT_UNAVAILABLE','请选择本应用已经保存的图片。');
          const {value} = await verifiedResult(store, source);
          imageReference = {id:source.aiTaskId,value};
        }
      }
      requireAI((request.requirements ?? []).every(item => capabilities.includes(item)), 'AI_CAPABILITY_UNSUPPORTED', '执行连接不支持任务要求。');
      for (const [key, limit] of Object.entries(request.limits ?? {})) {
        const ceiling=key==='maxSegments' && connection.kind==='agy' && !image ? 10 : profile[key];
        requireAI(Number.isSafeInteger(limit) && limit>0 && limit<=ceiling,'AI_REQUEST_INVALID','任务限制只能收紧配置。');
        if(key!=='maxSegments')profile[key]=limit;
      }
      const materials = []; let bytes = Buffer.byteLength(request.instruction);
      const attachments=[];
      for (const input of request.inputs) {
        if (input.kind !== 'material') { bytes+=Buffer.byteLength(input.text); continue; }
        const material=await materialSnapshot(store,caller,input);
        materials.push(material);
        if(material.mimeType!=='image/png') { bytes+=material.size; continue; }
        requireAI(!localGrant && !builder && !request.executionGrant && !request.visionTaskIds && capabilities.includes('vision') &&
          attachments.length < (image ? 1 : 4) && !imageReference, 'AI_CAPABILITY_UNSUPPORTED','请选择同一种图片来源，生图限一张参考图，识图最多四张。');
        attachments.push({material:true,id:material.materialId,value:{mediaType:'image/png',sha256:material.sha256,size:material.size}});
      }
      if(image && attachments.length) imageReference=attachments[0];
      if (builder && bytes > profile.maxInputBytes) {
        let total = Buffer.byteLength(request.instruction), cause = '指令';
        for (const block of builder.blocks) {
          if (total > profile.maxInputBytes) break;
          total += block.bytes;
          cause = block.source;
        }
        throw fail('AI_INPUT_TOO_LARGE','输入超过配置字节上限，首次超限位置为 '+cause);
      }
      requireAI(bytes <= profile.maxInputBytes, 'AI_INPUT_TOO_LARGE', '输入超过当前执行配置上限。');
      requireAI(connection.kind !== 'codex' || !request.executionGrant, 'AI_CAPABILITY_UNSUPPORTED', 'Codex App Server 仅支持无工具模型调用。');
      const executionGrant=request.executionGrant?await grants.resolveGrant(caller,request.executionGrant):null;
      requireAI(executionGrant?.scope.capability!=='project'&&!executionGrant?.scope.shell&&!executionGrant?.scope.network,'AI_CAPABILITY_UNSUPPORTED','目录、工具或网络授权需要选择 Desktop。');
      if(executionGrant)profile.maxAttempts=1;
      const task = { schemaVersion: 1, aiTaskId: randomUUID(), appId: caller.appId, caller: clone(caller), request, requestDigest, snapshot: { ...(imageReference ? {imageReference} : {}), ...(executionGrant?{executionGrant}:{}), profile, connection, profileRevision: profiles.revision, connectionRevision: connections.revision, materials }, status: 'queued', revision: 0, attempts: [], events: [], warnings: [], timestamps: { receivedAt: iso(), updatedAt: iso() } };
      if(profile.model!==configured.model)task.warnings.push('AI_MODEL_OVERRIDE_INHERITS_PROFILE');
      let images = !image && attachments.length ? attachments : localGrant?.visionImages;
      if (request.visionTaskIds) {
        requireAI(!localGrant && !builder && !image && !request.executionGrant && capabilities.includes('vision'),
          'AI_CAPABILITY_UNSUPPORTED','该任务不支持图片理解。');
        images=[];
        for (const id of request.visionTaskIds) {
          const source=own(caller,id);
          requireAI(source.status==='succeeded' && source.output?.format==='image','AI_CONTEXT_UNAVAILABLE','请选择本应用已经保存的图片。');
          const {value}=await verifiedResult(store,source);
          images.push({id:source.aiTaskId,value});
        }
      }
      if (images) {
        requireAI(!image && capabilities.includes('vision') && Array.isArray(images) && images.length>0 && images.length<=4 &&
          images.reduce((sum,item)=>sum+item.value.size,0)<=12*1024*1024,
          'AI_CAPABILITY_UNSUPPORTED','每次最多 4 张图片，转换后合计不超过 12 MiB。');
        task.snapshot.visionImages=clone(images);
      }
      if (request.stream || localGrant?.stream) {
        requireAI(capabilities.includes('stream') && request.outputSpec.format==='text',
          'AI_CAPABILITY_UNSUPPORTED','该方案不支持文本增量预览。');
        task.snapshot.localStream = true;
      }
      if (localGrant?.clientTools?.length) {
        requireAI(connection.kind==='codex' && request.outputSpec.format==='text' &&
          bytes + Buffer.byteLength(JSON.stringify(localGrant.clientTools)) <= profile.maxInputBytes,
          'AI_INPUT_TOO_LARGE','工具定义或输入超出方案限制。');
        task.snapshot.clientTools = clone(localGrant.clientTools);
      }
      let prompt;
      if(connection.kind==='agy'&&!image)requireAI(bytes<=1400000,'AI_INPUT_TOO_LARGE','agy 单任务超过分段上限。');
      if(connection.kind==='codex')requireAI(bytes<=4*maxPromptChars,'AI_INPUT_TOO_LARGE','输入超过 Codex 字符容量，请缩减材料。');
      if (connection.kind==='codex' || connection.kind==='agy') {
        const cap=capacity(profile,connection,await modelCatalog(connection,env),observedWindows(store.tasks,connections.revision,profiles.revision));
        const tools=task.snapshot.clientTools?Buffer.byteLength(JSON.stringify(task.snapshot.clientTools)):0;
        prompt=connection.kind==='codex'?await codexPrompt(task,store):null;
        const plan=connection.kind==='agy'&&!image ? await agyPlan(task,store) : null;
        const budget=assess(cap,bytes+tools,(prompt===null?(plan?.bytes??bytes):Buffer.byteLength(prompt))+tools,
          prompt===null?0:[...prompt].length,images?.length??0);
        if(plan)Object.assign(budget,{plannedSegments:plan.count,encodedBytes:plan.bytes});
        task.snapshot.contextBudget=budget;
        if(budget.pressure!=='normal')task.warnings.push('AI_CONTEXT_PRESSURE');
        if(plan?.count>1)task.warnings.push('AI_CONTEXT_SEGMENTED');
        if(profile.extendedContext && !cap.selectedTokens)task.warnings.push('AI_CONTEXT_WINDOW_UNKNOWN');
      }
      if (connection.kind === 'codex') {
        if (builder) {
          const snapshotId = sha256(canonical([caller.appId,inputDigest,requestDigest,builder,task.snapshot,prompt]));
          const metadata = {...builder,contextBudget:task.snapshot.contextBudget,inputDigest,snapshotId,outputFormat:request.outputSpec.format,...(imageReference?{imageReference}:{}),model:profile.model??null,reasoningEffort:profile.reasoningEffort??null,
            profileId:profile.id,inputBytes:bytes,remainingBytes:profile.maxInputBytes-bytes,
            promptChars:[...prompt].length,maxPromptChars};
          if (mode==='preview') return {...metadata,prompt,instruction:request.instruction,
            blocks:builder.blocks.map((block,i)=>({...block,text:request.inputs[i].text}))};
          requireAI(seal===snapshotId,'AI_CONTEXT_CHANGED','材料、会话或执行配置已变化，请重新预览。',{status:409});
          task.builder = metadata;
          task.builderDigest = sha256(canonical([task.aiTaskId,task.appId,requestDigest,metadata]));
        }
      }
      if(estimate)return {contextBudget:task.snapshot.contextBudget??null,warnings:task.warnings,
        model:profile.model??null,reasoningEffort:profile.reasoningEffort??null,profileId:profile.id,limits:{maxInputBytes:profile.maxInputBytes,
        maxOutputBytes:profile.maxOutputBytes,timeoutMs:profile.timeoutMs},capabilities};
      task.acceptedOrder=scheduling.nextOrder();
      event(task, 'accepted'); await store.save(task); return view(task);
    });
    if (mode==='preview'||estimate) return result;
    queueMicrotask(() => { void tick().catch(error => { startupError = error; }); }); return result;
  }
  async function describe(caller, options){
    callerCheck(caller);await start();const profiles=await readConfig(store.home,'profiles'),connections=await readConfig(store.home,'connections');
    const catalogs=new Map(),observed=observedWindows(store.tasks,connections.revision,profiles.revision);
    for (const c of connections.items) if(c.enabled && c.kind==='codex') catalogs.set(c.id,await modelCatalog(c,env));
    return {contractVersion:'ai-task-v1',features:['task-preview-v1','context-budget-v1','request-lookup-v1','codex-generation-v1','agy-task-v1','vision-task-v1',...(process.platform==='darwin'?['agy-image-v1']:[]),'context-session-v1','delivery-v1','codex-image-v1'],limits:{requestBytes:maxRequestBytes,textMaterialBytes:512*1024,uploadBytes:128*1024*1024},profiles:profiles.items.flatMap(profile=>{
      if (!profile.enabled) return [];
      const connection=connections.items.find(c=>c.id===profile.executorId);
      if (connection?.kind === 'agy' && options?.agy !== true) return []; // Older bundled clients reject unknown provider kinds.
      if (!connection?.enabled || !executors[connection.kind === 'api' ? connection.protocolId : connection.kind]) return [];
      if (profileIssue(profile,connection)) return [];
      const operations=['submit'];
      if(connection.protocolId!=='openai-transcription-v1')operations.push('generate','previewTask');
      if(connection.kind!=='api')operations.push('modelOverride');
      if(connection.kind==='codex')operations.push('session','previewContext');
      if(capabilitiesFor(profile,connection).includes('image'))operations.push('generateImage');
      return {operations,id:profile.id,executorId:connection.id,kind:connection.kind,...(connection.protocolId?{protocolId:connection.protocolId}:{}),model:profile.model??null,reasoningEffort:profile.reasoningEffort??null,capabilities:capabilitiesFor(profile,connection),limits:{...(['agy','codex'].includes(connection.kind)?{contextWindow:capacity(profile,connection,catalogs.get(connection.id),observed)}:{}),...(profile.imageTimeoutMs?{imageTimeoutMs:profile.imageTimeoutMs,maxImageBytes}:{}),...(connection.kind==='codex'?{maxPromptChars}:{}),maxInputBytes:profile.maxInputBytes,maxOutputBytes:profile.maxOutputBytes,timeoutMs:profile.timeoutMs,maxAttempts:profile.maxAttempts}};
    })};
  }
  async function get(caller, id) { callerCheck(caller); await start(); return view(own(caller, id)); }
  async function lookup(caller,idempotencyKey){callerCheck(caller);checkIdempotencyKey(idempotencyKey);await start();requireAI(!store.index.missing(caller.appId,idempotencyKey),'AI_STORAGE_INVALID','原任务文件缺失，请先核对。');const found=store.index.lookup(caller.appId,idempotencyKey);return found?view(found):null;}
  async function readResult(caller, id) {
    callerCheck(caller); await start();
    const task = own(caller, id);
    requireAI(task.status === 'succeeded', 'AI_RESULT_UNAVAILABLE', '任务尚无可采用的成功结果。');
    const artifact = await verifiedResult(store, task);
    return { resultId: id, format: artifact.format, value: artifact.value, sha256: task.output.artifacts[0].sha256,
      ...(artifact.executionFiles ? { executionFiles: artifact.executionFiles } : {}) };
  }
  async function readImageChunk(caller, id, offset = 0) {
    callerCheck(caller); await start();
    const task = own(caller,id);
    requireAI(task.status === 'succeeded' && task.output?.format === 'image',
      'AI_RESULT_UNAVAILABLE','此任务没有已保存的图片。');
    const artifact = await verifiedResult(store, task, false);
    return readImagePart(join(store.home,'results',id+'.png'),artifact,offset);
  }
  async function adminGet(id){identifier(id);await start();const task=store.tasks.get(id);requireAI(task && visibleTask(task),'AI_TASK_NOT_FOUND','任务不存在。',{status:404});return managementTask(task);}
  async function events(caller, id, afterSeq = 0) {
    callerCheck(caller);
    await start();
    const task = own(caller, id);
    requireAI(Number.isSafeInteger(afterSeq) && afterSeq >= 0 && afterSeq <= task.revision,
      'AI_REQUEST_INVALID', '事件游标超出任务范围。');
    // The store verifies contiguous, one-based sequence numbers on load.
    const items = task.events.slice(afterSeq, afterSeq + 100);
    const cursor = items.at(-1)?.seq ?? afterSeq;
    return { events: clone(items), afterSeq: cursor, hasMore: cursor < task.revision, snapshot: view(task) };
  }
  async function cancel(caller, id, expectedRevision) {
    callerCheck(caller); await start();
    const result = await coordinator.run('state', async () => {
      const task = clone(own(caller, id));
      requireAI(expectedRevision===undefined||(!terminal(task.status)&&stopVersion(task)===expectedRevision),
        'MONITOR_STALE','AI 任务状态已变化，请刷新。',{status:409});
      if (!terminal(task.status)) {
        if (task.status==='retry_wait') task.error=null;
        task.status = 'cancelled';
        task.output = null;
        task.timestamps.cancelRequestedAt = iso();
        task.timestamps.finishedAt = iso();
        event(task, 'cancelled');
        await store.save(task);
      }
      return view(task);
    });
    active.get(id)?.controller.abort('cancelled'); return result;
  }
  function expired(task) { return task.request.deadlineAt && Date.parse(task.request.deadlineAt) <= now(); }
  function progress(id, attemptId, text) {
    return coordinator.run('state', async () => {
      const current = store.tasks.get(id);
      if (current.request.stream === false || current.status !== 'running' || current.attempts.at(-1)?.attemptId !== attemptId) return;
      const next = clone(current);
      event(next, 'text-delta', {attemptId, text});
      await store.save(next);
    });
  }
  // Adapter diagnostics must never change scheduler-owned attempt state.
  const reservedAttemptFields=new Set(['attemptId','startedAt','finishedAt','executionOutcome','stopConfirmed','recoveredFromReceipt','usage','__proto__']);
  function mergeExecution(attempt,metadata){
    if(!metadata||typeof metadata!=='object'||Array.isArray(metadata))return;
    for(const [key,value] of Object.entries(metadata)){
      if(!reservedAttemptFields.has(key))attempt[key]=value;
    }
  }
  async function updateAttempt(id, attemptId, patch) {
    return coordinator.run('state', async () => { const current = store.tasks.get(id); if (current.attempts.at(-1)?.attemptId !== attemptId) return; const next = clone(current); mergeExecution(next.attempts.at(-1),patch);
      if (patch.segmentUsage && next.snapshot.connection.kind==='agy')next.usage=patch.segmentUsage;
      event(next, 'execution-identity'); await store.save(next); });
  }
  // Publish the first preview immediately. Coalesce later fragments of large
  // prompts. Only committed events receive sequence numbers and are replayed.
  function previews(id,attemptId,task) {
    const save=text=>progress(id,attemptId,text);
    if(task.request.stream===false)return {push:async()=>{},finish:async()=>{}};
    if((task.snapshot.contextBudget?.inputBytes??0)<128*1024)return {push:save,finish:async()=>{}};
    let first=true, buffer='', timer, failure;
    let writes=Promise.resolve();
    function flush(){
      clearTimeout(timer);
      timer=undefined;
      if(!buffer)return writes;
      const text=buffer;
      buffer='';
      writes=writes.then(()=>failure?undefined:save(text)).catch(error=>{failure=error;});
      return writes;
    }
    return {
      async push(text){
        buffer+=text;
        if(first || buffer.length>=8192){
          first=false;
          await flush();
        } else timer??=setTimeout(flush,250);
        if(failure)throw failure;
      },
      async finish(){
        await flush();
        if(failure)throw failure;
      }
    };
  }
  async function execute(id, attemptId, controller, recovered) {
    const initial = store.tasks.get(id), profile = initial.snapshot.profile;
    const remaining = initial.request.deadlineAt ? Date.parse(initial.request.deadlineAt) - now() : Infinity;
    const budget = Math.min(profile.timeoutMs, remaining);
    const generationDeadline = Date.now() + budget;
    const timeout = setTimeout(() => controller.abort('timeout'), Math.max(1, budget));
    const executor = executors[initial.snapshot.connection.kind === 'api' ? initial.snapshot.connection.protocolId : initial.snapshot.connection.kind];
    let result, error;
    const preview=previews(id,attemptId,initial);
    try {
      checkProfileCapabilities(initial.snapshot.profile, initial.snapshot.connection);
      if(initial.request.executionGrant)await grants.resolveGrant(initial.caller,initial.request.executionGrant);
      result = recovered ? await recovered.read() : await executor.execute({ task: clone(initial), attemptId, store, signal: controller.signal, env, generationDeadline, progress: preview.push, record: patch => updateAttempt(id, attemptId, patch) }); }
    catch (caught) { error = caught; }
    finally { clearTimeout(timeout); }
    try { await preview.finish(); }
    catch(caught) { error??=caught; }
    await coordinator.run('state', async () => {
      const current = store.tasks.get(id); if (current.attempts.at(-1)?.attemptId !== attemptId) return;
      const next = clone(current), attempt = next.attempts.at(-1);
      // On recovery this is when we verified the receipt, not when the worker exited.
      if (recovered && !recovered.noReceipt) attempt.recoveredFromReceipt = true;
      attempt.finishedAt = iso(); attempt.stopConfirmed = error?.stopConfirmed===undefined ? !error?.outcomeUnknown : error.stopConfirmed===true; attempt.executionOutcome = error?.outcomeUnknown ? 'unknown' : error ? 'failed' : 'completed';
      // Keep reported usage and identity even on cancellation, rejection or timeout.
      if(!attempt.stopConfirmed){
        error=fail(error?.code??'AI_EXECUTION_UNKNOWN',error?.message??'原执行尚未确认退出。',{outcomeUnknown:true,stopConfirmed:false,execution:error?.execution,usage:error?.usage});
        attempt.executionOutcome='unknown';
      }
      const report = result ?? error;
      mergeExecution(attempt,report?.execution);
      // A later receipt can lack counters already observed on this attempt.
      const priorUsage=attempt.usage??attempt.segmentUsage;
      delete attempt.segmentUsage;
      attempt.usage = report?.usage ?? priorUsage ?? null;
      if (recovered && priorUsage && report?.usage) {
        // These are alternate snapshots of one attempt, not additional usage.
        attempt.usage = {...priorUsage,...report.usage};
        for (const key of ['inputTokens','outputTokens','cost']) {
          if (report.usage[key] == null && priorUsage[key] != null) attempt.usage[key]=priorUsage[key];
        }
      }
      if (recovered) delete attempt.errorCode;
      next.usage = next.snapshot.connection.kind === 'codex' ? taskUsage(next.attempts) : attempt.usage;
      if (attempt.modelReroutes?.length && !next.warnings.includes('AI_MODEL_REROUTED')) next.warnings.push('AI_MODEL_REROUTED');
      if (terminal(next.status)) {
        // A late receipt can settle an attempt, never reverse cancellation or a deadline.
        if (error) attempt.errorCode = error.code?.startsWith('AI_') ? error.code : 'AI_EXECUTION_FAILED';
        if (next.status === 'cancelled') {
          next.error = error?.outcomeUnknown
            ? {code:'AI_EXECUTION_UNKNOWN',message:'已取消任务，原轮次结果未知，请勿重复提交。',outcomeUnknown:true}
            : null;
        } else if (next.error?.code === 'AI_DEADLINE_EXCEEDED' && !error?.outcomeUnknown) {
          next.error = {code:'AI_DEADLINE_EXCEEDED',message:'任务已截止，原执行已确认退出。',outcomeUnknown:false};
        }
        event(next, 'late-execution-settled');
        await store.save(next);
        return;
      }
      // A verified turn can finish before its local process is reaped. An
      // explicit cancellation already won above and must never publish output.
      const timely = next.snapshot.connection.kind === 'codex' && result?.execution?.completedInTime === true;
      if (!error && (timely || (!controller.signal.aborted && !expired(next)))) {
        let validated;
        try {
          const image = next.request.outputSpec.format === 'image' ? decodeImage(result.imageBase64, profile.maxOutputBytes) : null;
          const value = image ? image.value : outputValue(result.text, next.request.outputSpec, profile.maxOutputBytes);
          if (image) attempt.imageStage = 'saved';
          const artifact = { schemaVersion: 1, aiTaskId: id, attemptId, format: next.request.outputSpec.format, value, ...(result.executionFiles?{executionFiles:result.executionFiles}: {}) };
          const warnings=[...new Set([...next.warnings,...(result.warnings??[])])];
          const data=clone({...artifact,...(image?{imageChunks:imageDigests(image.bytes)}:{}),attempt,usage:next.usage,warnings});
          const commit=sha256(canonical([next.appId,next.requestDigest,data]));
          validated={data,commit,image};
        } catch (caught) { error = caught; }
        if(validated){
          // Publication failure is not a model failure. Keep the attempt open
          // for the original receipt, including rename and directory errors.
          const {data,commit}=validated,{value,warnings}=data;
          if (validated.image) await atomicBytes(join(store.home,'results',id+'.png'),validated.image.bytes);
          await atomicJSON(join(store.home,'results',id+'.json'),{...data,commit});
          next.output = { format: next.request.outputSpec.format, value, artifacts: [{ resultId: id, commit, sha256: sha256(canonical(value)) }] };
          next.warnings = warnings; next.status = 'succeeded'; next.error = null;
        }
      }
      if (next.status !== 'succeeded') {
        if (!timely && expired(next)) error = fail('AI_DEADLINE_EXCEEDED', '任务已超过总截止时间。', { outcomeUnknown: error?.outcomeUnknown });
        else if (controller.signal.aborted && !error) error = fail('AI_EXECUTION_TIMEOUT', '执行超过时限。');
        error ??= fail('AI_OUTPUT_INVALID', '执行未产生可采用结果。');
        next.error = { code: error.code?.startsWith('AI_') ? error.code : 'AI_EXECUTION_FAILED', message: error.code?.startsWith('AI_') ? error.message : '执行失败，请检查连接及认证。', outcomeUnknown: !!error.outcomeUnknown };
        attempt.errorCode = next.error.code;
        if (error.outcomeUnknown) next.status = attempt.stopConfirmed ? 'failed' : 'reconciling';
        else if (error.retryable && next.attempts.length < profile.maxAttempts && !expired(next) && !closing) { next.status = 'retry_wait'; next.retryAt = now() + profile.retryDelayMs; }
        else next.status = 'failed';
      }
      if (terminal(next.status)) next.timestamps.finishedAt = iso();
      event(next,next.status);
      await saveOutcome(next);
    });
  }
  let outcomeOrder=0;
  async function saveOutcome(next){
    const change=scheduling.change(next);
    if(change)next.poolUpdate={revision:next.revision,order:++outcomeOrder,change};
    else delete next.poolUpdate;
    try{
      await store.save(next);
      acknowledgeProbe(next);
      // Keep the full crash-recovery receipt until the sealed PNG and task
      // commit are durable. A failed compaction cannot invalidate a result.
      const attempt=next.attempts.at(-1);
      if(next.status==='succeeded' && next.output?.format==='image' && attempt?.receiptName===attempt.attemptId+'.receipt.json'){
        const path=join(store.runtime,attempt.receiptName);
        const receipt=await readJSON(path,null).catch(()=>null);
        if(receipt?.aiTaskId===next.aiTaskId && receipt.attemptId===attempt.attemptId && receipt.result?.imageBase64){
          delete receipt.result.imageBase64;
          receipt.result.image=next.output.value;
          await atomicJSON(path,receipt).catch(()=>{});
        }
      }
    }
    finally{
      // A file commit survives an index error. Count it for other attempts
      // already running while dispatch is stopped until the next restart.
      if(store.tasks.get(next.aiTaskId)===next)scheduling.applied(change);
    }
  }
  async function tick() {
    if (closing || paused || !scheduling || startupError) return;
    await coordinator.run('dispatch', async () => {
      if(closing||paused||startupError)return;
      for (const saved of store.live.values()) {
        if(saved.request.executionGrant&&!terminal(saved.status)){try{await grants.resolveGrant(saved.caller,saved.request.executionGrant);}catch{await cancel(saved.caller,saved.aiTaskId);continue;}}
        if (closing || paused) return;
        if (active.has(saved.aiTaskId)) continue;
        const attempt = saved.attempts.at(-1);
        if (attempt && !attempt.stopConfirmed && (saved.status === 'reconciling' || terminal(saved.status))) {
          const executor = executors[saved.snapshot.connection.kind === 'api' ? saved.snapshot.connection.protocolId : saved.snapshot.connection.kind];
          const recovered = await executor?.recover?.({ task: clone(saved), attemptId: attempt.attemptId, store });
          if (recovered?.settled) {
            const controller = new AbortController(), entry = { controller }; active.set(saved.aiTaskId, entry);
            entry.promise = execute(saved.aiTaskId, attempt.attemptId, controller, recovered).catch(error => { startupError = error; }).finally(() => active.delete(saved.aiTaskId));
          }else if(saved.status==='reconciling'&&expired(saved)){
            await coordinator.run('state',async()=>{const next=clone(store.tasks.get(saved.aiTaskId));if(next.status!=='reconciling')return;next.status='failed';next.error={code:'AI_DEADLINE_EXCEEDED',message:'任务已截止，原执行停止状态仍待核对。',outcomeUnknown:true};next.timestamps.finishedAt=iso();event(next,'deadline');await store.save(next);});
          }
          continue;
        }
      }
      if(!agents.queue.size&&![...store.live.values()].some(t=>t.status==='queued'||t.status==='retry_wait'))return;
      // Select and reserve from one live queue/configuration under the state lock.
      await coordinator.run('state',async()=>{
        const connections=(await readConfig(store.home,'connections')).items;
        const available=scheduling.capacity([...store.live.values(),...agents.reservations()],connections);
        for(const saved of scheduling.ordered([...store.live.values(),...agents.candidates()])){
          if(closing||paused||startupError)return;
          if(saved.agentRunId){
            if(!held && await agents.dispatch(saved,available,connections))scheduling.dispatched(saved);
            continue;
          }
          if(active.has(saved.aiTaskId))continue;
          if (!visibleTask(saved)) {
            const next=clone(saved);
            next.status='failed';
            next.error={code:'AI_PROFILE_UNAVAILABLE',message:'原执行配置已停用，未继续派发。',outcomeUnknown:false};
            next.timestamps.finishedAt=iso();
            event(next,'failed');
            await store.save(next);
            continue;
          }
          if(!expired(saved)&&(held||!available(saved)))continue;
          const task=clone(saved);
          if (expired(task)) { task.status = 'failed'; task.error = { code: 'AI_DEADLINE_EXCEEDED', message: '任务在派发前已截止。', outcomeUnknown: false }; task.timestamps.finishedAt = iso(); event(task, 'deadline'); await store.save(task); continue; }
          task.dispatchOrder=scheduling.nextOrder();
          task.status = 'running'; task.error = null; task.timestamps.startedAt ??= iso();
          const attemptId = randomUUID(); task.attempts.push({ attemptId, startedAt: iso(),
            ...(task.snapshot.connection.kind==='codex' && executors.codex?.tracksProcess ? {codexTracking:1} : {}),
            ...(task.snapshot.connection.kind==='agy' && executors.agy?.tracksProcess ? {agyTracking:1} : {}), stopConfirmed: false, executionOutcome: 'running' }); event(task, 'dispatched', {attemptId}); await store.save(task);
          scheduling.dispatched(task);
          const id=task.aiTaskId,controller=new AbortController(),entry={controller};
          active.set(id,entry);
          entry.promise=execute(id,attemptId,controller).catch(error=>{startupError=error}).finally(()=>active.delete(id));
        }
      });
    });
  }
  async function config(kind, input, options={}) { requireAI(['connections', 'profiles'].includes(kind), 'AI_REQUEST_INVALID', '未知配置类型。'); await start(); return coordinator.run('state', () => input === undefined ? readConfig(store.home, kind) : writeConfig(store.home, kind, input,{...options,beforePublish:agents.invalidateGrants})); }
  async function inspect() {
    await start();
    const config=await readConfig(store.home,'connections');
    const profiles=await readConfig(store.home,'profiles');
    return {
      pauses:scheduling.status().filter(p => !suspendedRoute({id:p.pool})),
      tasks:[...store.tasks.values()].filter(visibleTask).sort((a,b)=>b.timestamps.receivedAt.localeCompare(a.timestamps.receivedAt))
        .slice(0,100).map(managementTask),
      connections:{revision:config.revision,items:config.items.map(({id,kind,enabled,protocolId,concurrency})=>
        ({id,kind,enabled,protocolId,concurrency}))},
      profiles:{revision:profiles.revision,items:profiles.items.map(({id,executorId,model,reasoningEffort,enabled})=>
        ({id,executorId,model,reasoningEffort,enabled}))},
    };
  }
  async function configureExecution(caller,input){
    requireAI(caller?.appId==='com.ksf.cooperation-center'&&caller.source==='surface'&&caller.humanWindow===true,'AI_HUMAN_REQUIRED','规则授权只能在合作中心窗口设置。',{status:403});
    return coordinator.run('execution-grants',()=>grants.configure(caller,input,{validate:async()=>{
      if(input.published===true&&['plan','auto'].includes(input.handling)&&input.target?.provider!=='codex-desktop'){
        await start();const profiles=await readConfig(store.home,'profiles'),connections=await readConfig(store.home,'connections'),profile=profiles.items.find(p=>p.id===input.scope?.profileId&&p.enabled),connection=connections.items.find(c=>c.id===profile?.executorId&&c.enabled);
        requireAI(profile&&connection,'AI_PROFILE_UNAVAILABLE','请选择可用的 AI 执行配置。');
        requireAI(connection.kind === 'api', 'AI_CAPABILITY_UNSUPPORTED', '本机 CLI 不接受执行授权，请选择 Desktop 或无工具 API。');
        requireAI(!input.target||input.target.provider==='profile'||input.target.provider==='api','AI_PROFILE_UNAVAILABLE','执行配置与所选 API/CLI 方式不一致。');
        requireAI(input.scope.capability!=='project'&&!input.scope.shell&&!input.scope.network,'AI_CAPABILITY_UNSUPPORTED','指定项目、命令工具或工具网络权限需要选择 Desktop。');
      }
    }}));
  }
  const modelReads=new Map();
  async function checkConnection(id,version,models=false){
    identifier(id);
    await start();
    const current=()=>readConfigFile(root,'.agents/user-data/ai/connections.json');
    const before=current();
    if(version!==undefined)expectConfig(before,version);
    const connection=before.document?.items.find(item=>item.id===id);
    requireAI(connection && !suspendedRoute(connection),'AI_PROFILE_UNAVAILABLE','连接不存在或已停用。');
    const executor=executors[connection.kind === 'api' ? connection.protocolId : connection.kind];
    requireAI(executor?.check,'AI_CAPABILITY_UNSUPPORTED','适配器不提供连接检查。');
    // Do not hold the state lock while an external CLI checks its login.
    try {
      if (!models) return await executor.check({connection,env});
      requireAI(connection.kind!=='api','AI_CAPABILITY_UNSUPPORTED','请选择本机 CLI 连接。');
      const key=JSON.stringify([id,before.etag]);
      if (!modelReads.has(key)) {
        const pending=Promise.resolve().then(()=>executor.check({connection,env,models:true}))
          .finally(()=>modelReads.delete(key));
        modelReads.set(key,pending);
      }
      return await modelReads.get(key);
    }
    finally { expectConfig(current(),before.etag); }
  }
  async function register(caller, metadata, text) { callerCheck(caller); requireAI(typeof text === 'string' && Buffer.byteLength(text) <= 512 * 1024, 'AI_INPUT_TOO_LARGE', 'RPC 材料不超过 512 KiB，较大材料请用流式上传。'); await start();
    const png=metadata?.mimeType==='image/png', bytes=Buffer.from(text,png?'base64':'utf8');
    if(png)requireAI(bytes.toString('base64')===text,'AI_MATERIAL_INVALID','图片需要标准 Base64 内容。');
    return registerMaterial(store,caller,[bytes],metadata); }
  async function upload(caller, metadata, stream) { callerCheck(caller); await start(); return registerMaterial(store, caller, stream, metadata); }
  async function close() {
    if (closing) return; closing = true; clearInterval(timer);
    if (!starting) return; await starting.catch(() => {});
    await coordinator.run('dispatch', async () => {});
    await agents?.close();
    for (const entry of active.values()) entry.controller.abort('shutdown');
    await Promise.allSettled([...active.values()].map(entry => entry.promise));
    await coordinator.run('state',async()=>{
      try{store?.index?.close()}finally{await store?.close()}
    });
  }
  const runtimeStatus=()=>({error:startupError?{code:startupError.code??'AI_SERVICE_FAILED',message:'AI 服务初始化或执行恢复失败，请检查受管 AI 数据。'}:null,active:active.size+(agents?.reservations().length??0),queued:(agents?.queue.size??0)+(store?[...store.live.values()].filter(task=>['queued','retry_wait'].includes(task.status)).length:0),paused});
  const pauseDispatch=async()=>{paused=true;await coordinator.run('dispatch',async()=>{});};
  const resumeDispatch=()=>{paused=false;void tick().catch(()=>{});};
  async function monitorSnapshot(){
    if(!starting)return {tasks:[],owners:[]};await starting;if(startupError)throw startupError;
    const all=[...store.tasks.values()].filter(visibleTask).sort((a,b)=>b.timestamps.receivedAt.localeCompare(a.timestamps.receivedAt));
    const live=task=>!terminal(task.status)||active.has(task.aiTaskId)||task.attempts.some(a=>!a.stopConfirmed);
    const selected=[...all.filter(live),...all.filter(t=>!live(t)).sort((a,b)=>completionTime(b).localeCompare(completionTime(a))).slice(0,100)];
    return {tasks:agents.monitor().concat(selected.map(task=>{const attempt=task.attempts.at(-1),pending=terminal(task.status)&&attempt&&!attempt.stopConfirmed;
      return {id:'ai:'+task.aiTaskId,nativeId:task.aiTaskId,kind:'ai',appId:task.appId,name:'AI · '+task.request.profileId,status:pending?(task.status==='cancelled'&&active.has(task.aiTaskId)?'cancelling':'unknown'):task.status,version:stopVersion(task),startedAt:task.timestamps.startedAt??task.timestamps.receivedAt,receivedAt:task.timestamps.receivedAt,finishedAt:pending||!terminal(task.status)?null:completionTime(task),...activitySelection(task),error:task.error?{message:category(task)}:null,stopConfirmed:attempt?.stopConfirmed??null,actions:!terminal(task.status)?['stop']:[],resourceNote:task.snapshot.connection.kind==='api'?'远端 API 资源不可统计':'本地受管执行',historyScope:'AI 服务保存的近期记录'};
    })),owners:agents.owners().concat(all.filter(live).flatMap(t=>{const a=t.attempts.at(-1);return a?.workerPid && !a.stopConfirmed?[{id:'ai:'+t.aiTaskId,pid:a.workerPid}]:[];}))};
  }
  async function monitorCancel(id,version){if(id.startsWith('agent-'))return agents.stop(id.slice(6),version);requireAI(store?.tasks.has(id),'AI_TASK_NOT_FOUND','AI 任务不存在。',{status:404});const result=await cancel({appId:store.tasks.get(id).appId},id,version);return {status:result.status,stopState:result.stopState};}
  const delivery=mailbox({start,callerCheck,own,readResult,coordinator,iso,storage:()=>store});
  async function cleanTemporary({dryRun=true}={}){
    await initialize(false);
    return coordinator.run('state',()=>cleanup(store,now(),dryRun!==false,verifiedResult));
  }
  async function activity(input){
    if(starting)await starting;
    requireAI(!startupError,'AI_SERVICE_FAILED','AI 服务不可用，请检查磁盘空间与 AI 配置。');
    const connections=store?(await readConfig(store.home,'connections')).items:[];
    const free=await space(root);
    const tasks = [...(store?.tasks.values()??[])].filter(visibleTask).map(t =>
      store.damagedResults.has(t.aiTaskId) ? {...t,status:'failed',error:{code:'AI_STORAGE_INVALID'}} : t);
    return {...activityReport(tasks.concat(agents?.history()??[]),connections,scheduling,now(),input,active),
      held,dispatchVersion,free,incomplete:!!store?.index.incomplete};
  }
  async function controlDispatch(value,version){
    await coordinator.run('dispatch',async()=>{
      requireAI(!closing&&!paused&&version===dispatchVersion&&held!==value,'MONITOR_STALE','派发状态已变化，请刷新。',{status:409});
      held=value;dispatchVersion=randomUUID();
    });
    if(!held)void tick().catch(error=>{startupError=error});
    return {held};
  }
  async function storage(version){
    await initialize(false);
    return coordinator.run('state',()=>storageReport(store,now(),verifiedResult,version));
  }
  async function agent(caller,action,input){callerCheck(caller);await start();return agents.call(caller,action,input)}
  async function agentAdmin(input){await start();return agents.admin(input)}
  async function agentReview(input){await start();return agents.review(input)}
  return { agent,agentAdmin,agentReview,submitProbe,submitLocal,activity,controlDispatch,storage,delivery,cleanTemporary,session, previewTask, previewContext, submitContext, contextSnapshot, executionRules:caller=>coordinator.run('execution-grants',()=>grants.read(caller)),configureExecution, monitorSnapshot,monitorCancel,runtimeStatus,pauseDispatch,resumeDispatch,start, describe, submit, get,lookup, readResult,readImageChunk,adminGet,cancel, events, config, inspect, checkConnection,register, upload, close, tick };
}
