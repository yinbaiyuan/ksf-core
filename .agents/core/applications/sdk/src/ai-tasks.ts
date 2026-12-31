import {agentClient} from './ai-agent.ts';
export * from './ai-agent.ts';
import {deliveryClient,type DeliveryReceipt} from './ai-delivery.ts';
export * from './ai-delivery.ts';
import {contextClient} from './ai-context.ts';
export * from './ai-context.ts';
import type { ApplicationBackendContext } from './application-sdk';

export type AIStatus='queued'|'running'|'retry_wait'|'reconciling'|'succeeded'|'failed'|'cancelled';
export const aiEffortLabels = {
  none:'关闭', minimal:'最低', low:'低', medium:'中', high:'高', xhigh:'超高（xhigh）',
  max:'最大（max）', ultra:'极高（ultra）', persistent:'持续（persistent）',
} as const;
export type AIReasoningEffort = keyof typeof aiEffortLabels;
export interface AISelection {model?:string; reasoningEffort?:AIReasoningEffort}
export type AIImage = { mediaType:'image/png'; width:number; height:number; size:number; sha256:string };
export type AIImageChunk = { offset:number; size:number; sha256:string; base64:string };
export type AIImageSpec = { format:'image'; referenceTaskId?:string };
export interface AIRequest {
  /** Ordered image results owned by the calling application. */
  visionTaskIds?:string[];
  /** Request text previews via generationEvents on stream-capable profiles.
   * Reset previews on each started event. Always use readResult after completion,
   * including when the CLI produced no deltas. false suppresses previews. */
  stream?:boolean;
  /** Reject model or effort overrides that differ from the selected profile. */
  strictProfile?:boolean;
  generation?:AISelection & {defaults?:AISelection};
  contractVersion:'ai-task-v1'; idempotencyKey:string;profileId:string;instruction:string;
  inputs:({kind:'text';name?:string;text:string}|{kind:'material';materialId:string;sha256:string})[];
  outputSpec:{format:'text';mediaType?:'text/plain'|'text/markdown'}|{format:'json';schema:Record<string,unknown>}|AIImageSpec;
  executionGrant?:{id:string;revision:number;taskId:string;contentDigest:string;phase:'plan'|'execute'};
  methodRefs?:[];context?:Record<string,unknown>;requirements?:string[];deadlineAt?:string;
  limits?:{maxSegments?:number;maxAttempts?:number;timeoutMs?:number;maxOutputBytes?:number};
}
export type GenerationRequest = Omit<AIRequest,'contractVersion'|'executionGrant'|'generation'> & AISelection;
export type ImageGenerationRequest = Omit<GenerationRequest,'outputSpec'|'stream'> & {referenceTaskId?:string};
export interface AIError {code:string;message:string;outcomeUnknown:boolean}
export interface AIUsage {
  partial?:boolean;
  inputTokens:number|null;
  outputTokens:number|null;
  source:string;
  cost:number|null;
}
export interface AIAttempt {
  imageStage?:'generating'|'validating'|'saved';
  turnCompletedAt?:number|null;
  completedInTime?:boolean;
  modelReroutes?:{fromModel:string;toModel:string}[];
  modelContextWindow?:number;contextParts?:number;reportedParts?:number;failedPart?:number;cachedReadTokens?:number|null;
  lastRequestUsage?:AIUsage|null;
  usage?:AIUsage|null;actualModel?:string|null;actualReasoningEffort?:string|null;streamMode?:'delta'|'final-only';cliVersion?:string;nativeSessionId?:string|null;attemptId:string;startedAt:string;finishedAt?:string;stopConfirmed:boolean;executionOutcome:'running'|'completed'|'failed'|'unknown';pid?:number;processStart?:string;threadId?:string;turnId?:string;responseId?:string;[key:string]:unknown}
export interface AITimestamps {receivedAt:string;updatedAt:string;startedAt?:string;finishedAt?:string;cancelRequestedAt?:string}
export interface AIResult<T=unknown> {resultId:string;format:'text'|'json'|'image';value:T;sha256:string;executionFiles?:{name:string;path:string;sha256:string;size:number;mediaType:string}[]}
export interface AIContextWindow {
  observedModel?:string;observedAt?:string;
  source:'codex-cache'|'codex-observed'|'unknown'|'agy-acp';defaultTokens:number|null;maximumTokens:number|null;
  segmentBytes?:number;maxSegments?:number;
  selectedTokens:number|null;effectiveTokens:number|null;reservedOutputTokens:number;
  inputBudgetTokens:number|null;maxInputBytes:number;maxPromptChars:number|null;
}
export interface AIContextBudget extends AIContextWindow {
  plannedSegments?:number;encodedBytes?:number;
  inputBytes:number;estimatedInputTokens:number;remainingInputTokens:number|null;pressure:'normal'|'near'|'limit';
}
export interface AITaskPreview {
  contextBudget:AIContextBudget|null;warnings:string[];profileId:string;model:string|null;reasoningEffort:AIReasoningEffort|null;
  capabilities:string[];limits:{maxInputBytes:number;maxOutputBytes:number;timeoutMs:number};
}
export interface AITask<T=unknown> {
  contextBudget?:AIContextBudget;
  delivery?:DeliveryReceipt|null;
  snapshotId?:string;sessionId?:string;turn?:number;
  outputFormat?:AIRequest['outputSpec']['format'];
  stopState?:'pending'|'confirmed'|'unknown'|null;
  validation?:'passed'|'failed'|'unchecked';
  aiTaskId:string;application:{appId:string;version?:string;releaseDigest?:string};status:AIStatus;revision:number;context:Record<string,unknown>;
  output:{format:'text'|'json'|'image';value:T;artifacts:{resultId:string;sha256:string}[]}|null;
  warnings:string[];timestamps:AITimestamps;usage:AIUsage|null;
  error:AIError|null;
  execution:{executorId:string;profileId:string;profileRevision:number;connectionRevision:number;model:string|null;reasoningEffort?:AIReasoningEffort|null;attempts:AIAttempt[]};
}
export interface AIEvents<T=unknown> {events:{text?:string;attemptId?:string;seq:number;type:string;status:AIStatus;at:string}[];afterSeq:number;hasMore?:boolean;snapshot:AITask<T>}
export interface AIServiceDescription {contractVersion:'ai-task-v1';features?:string[];limits:{requestBytes:number;textMaterialBytes:number;uploadBytes:number};profiles:{id:string;executorId:string;kind:'api'|'codex'|'agy';protocolId?:string;model:string|null;reasoningEffort?:AIReasoningEffort|null;operations?:string[];capabilities:string[];limits:{contextWindow?:AIContextWindow;imageTimeoutMs?:number;maxImageBytes?:number;maxPromptChars?:number;maxInputBytes:number;maxOutputBytes:number;timeoutMs:number;maxAttempts:number}}[]}
export interface AIMaterial {materialId:string;version:number;sha256:string;size:number;mimeType:string;name:string}
/** Save afterSeq only after consuming the event. Terminal snapshots can repeat on reattachment. */
export type GenerationEvent<T> = {afterSeq:number} & (
  | {type:'started';aiTaskId:string;attemptId?:string}
  | {type:'text-delta';aiTaskId:string;attemptId:string;text:string}
  | {type:'completed'|'failed'|'cancelled'|'unknown';aiTaskId:string;task:AITask<T>});

// The app backend may expose just this bounded read operation to its own UI.
export function createAIImageReader(readChunk:(id:string,offset:number,signal?:AbortSignal)=>Promise<AIImageChunk>){
  return async function readImage(id:string,signal?:AbortSignal):Promise<Uint8Array<ArrayBuffer>> {
      let data:Uint8Array<ArrayBuffer>|undefined, digest:string|undefined, offset=0;
      do {
        signal?.throwIfAborted();
        const part=await readChunk(id,offset,signal);
        signal?.throwIfAborted();
        if (!Number.isSafeInteger(part.size)||part.size<1||part.size>12*1024*1024||
            part.offset!==offset || !part.base64 || part.base64.length>512*1024) throw Error('图片分段无效。');
        data??=new Uint8Array(part.size);
        digest??=part.sha256;
        const raw=atob(part.base64);
        const chunk=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)chunk[i]=raw.charCodeAt(i);
        if (data.length!==part.size||digest!==part.sha256||chunk.length!==Math.min(384*1024,data.length-offset))
          throw Error('图片分段不一致。');
        data.set(chunk,offset);
        offset+=chunk.length;
      } while (offset<data.length);
      const hash=await globalThis.crypto.subtle.digest('SHA-256',data);
      if (Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')!==digest)
        throw Error('图片摘要不一致。');
      signal?.throwIfAborted();
      return data;
  };
}

// Abort only detaches this reader. A late service reply is consumed but never published.
function interruptible<T>(read:Promise<T>, signal?:AbortSignal):Promise<T|undefined> {
  if(!signal)return read;
  return new Promise((resolve,reject)=>{
    const stop=()=>resolve(undefined);
    signal.addEventListener('abort',stop,{once:true});
    if(signal.aborted)stop();
    read.then(value=>{signal.removeEventListener('abort',stop);resolve(value);},
      error=>{signal.removeEventListener('abort',stop);reject(error);});
  });
}
function pauseWatch(ms:number,signal?:AbortSignal) {
  return new Promise<void>(resolve=>{
    const finish=()=>{clearTimeout(timer);signal?.removeEventListener('abort',finish);resolve();};
    const timer=setTimeout(finish,ms);
    signal?.addEventListener('abort',finish,{once:true});
    if(signal?.aborted)finish();
  });
}
function checkedPage<T>(id:string,cursor:number,page:AIEvents<T>):AIEvents<T> {
  const {afterSeq,events,snapshot,hasMore}=page;
  if(snapshot.aiTaskId!==id || !Number.isSafeInteger(snapshot.revision) ||
    !Number.isSafeInteger(afterSeq) || afterSeq<cursor || afterSeq>snapshot.revision ||
    (hasMore!==undefined && hasMore!==(afterSeq<snapshot.revision)) ||
    (afterSeq===cursor && afterSeq<snapshot.revision))
    throw Error('任务编号或事件游标不一致，请重新读取原任务。');
  let seen=cursor;
  const fresh=events.filter(e=>{
    if(!Number.isSafeInteger(e.seq)||e.seq<1||e.seq>afterSeq)throw Error('任务事件序号无效。');
    if(e.seq<=seen)return false;
    if(e.seq!==++seen)throw Error('任务事件序号不连续。');
    return true;
  });
  if(seen!==afterSeq)throw Error('任务事件序号与游标不一致，请重新读取原任务。');
  return {...page,events:fresh};
}

export function createAIClient(context:Pick<ApplicationBackendContext,'services'>, defaults:AISelection = {}) {
  function call<T>(method:string,...params:unknown[]):Promise<T>{if(!context.services)throw new Error('AI 服务需要 SDK v1 公共服务桥。');return context.services.call<T>('ai',method,params);}
  const readImageChunk=(id:string,offset=0)=>call<AIImageChunk>('readImageChunk',id,offset);
  const client = {
    generateImage:({model,reasoningEffort,referenceTaskId,...request}:ImageGenerationRequest) =>
      call<AITask<AIImage>>('submit',{...request,contractVersion:'ai-task-v1',outputSpec:{format:'image',referenceTaskId},generation:{defaults,model,reasoningEffort}}),
    readImageChunk,
    readImage:createAIImageReader(readImageChunk),
    previewTask:({model,reasoningEffort,...request}:GenerationRequest) =>
      call<AITaskPreview>('previewTask',{...request,contractVersion:'ai-task-v1',generation:{defaults,model,reasoningEffort}}),
    generate:<T=unknown>({model,reasoningEffort,...request}:GenerationRequest) =>
      call<AITask<T>>('submit',{...request,contractVersion:'ai-task-v1',generation:{defaults,model,reasoningEffort}}),
    describe:()=>call<AIServiceDescription>('describe',{agy:true}),
    submit:<T=unknown>(request:AIRequest)=>call<AITask<T>>('submit',request),
    get:<T=unknown>(id:string)=>call<AITask<T>>('get',id),
    lookup:<T=unknown>(idempotencyKey:string)=>call<AITask<T>|null>('lookup',idempotencyKey),
    readResult:<T=unknown>(id:string)=>call<AIResult<T>>('readResult',id),
    cancel:<T=unknown>(id:string)=>call<AITask<T>>('cancel',id),
    events:<T=unknown>(id:string,afterSeq=0)=>call<AIEvents<T>>('events',id,afterSeq),
    /** Standard Base64 without a data URL prefix. For larger PNGs use material upload. */
    registerImage:(name:string,base64:string)=>call<AIMaterial>('register',{name,mimeType:'image/png'},base64),
    register:(metadata:{name:string;mimeType:string},text:string)=>call<AIMaterial>('register',metadata,text),
    // Only retry transient event reads. Never repeat submit, cancel or a client action.
    async *watch<T=unknown>(id:string,{afterSeq=0,signal,intervalMs=1000,reconnectAttempts=3}:{
      afterSeq?:number;signal?:AbortSignal;intervalMs?:number;reconnectAttempts?:number
    }={}) {
      if(!Number.isSafeInteger(afterSeq)||afterSeq<0||!Number.isInteger(reconnectAttempts)||
        reconnectAttempts<0||reconnectAttempts>8)throw RangeError('事件游标或重连次数无效。');
      let cursor=afterSeq, failures=0;
      while (!signal?.aborted) {
        let page:AIEvents<T>|undefined;
        try { page=await interruptible(call<AIEvents<T>>('events',id,cursor),signal); }
        catch (error) {
          if(signal?.aborted)return;
          const code=(error as {code?:string})?.code;
          if(!code || !['ECONNRESET','ETIMEDOUT','EPIPE','ECONNREFUSED','SERVICE_UNAVAILABLE'].includes(code)
            || failures>=reconnectAttempts)throw error;
          await pauseWatch(Math.min(250*2**failures++,4000),signal);
          continue;
        }
        if(signal?.aborted)return;
        if(!page)throw Error('任务事件响应为空。');
        const batch=checkedPage(id,cursor,page);
        failures=0;
        cursor=batch.afterSeq;
        yield batch;
        if(signal?.aborted)return;
        if(cursor<batch.snapshot.revision)continue;
        if(batch.snapshot.stopState!=='pending' && ['succeeded','failed','cancelled','reconciling'].includes(batch.snapshot.status))return;
        await pauseWatch(Math.max(250,intervalMs),signal);
      }
    },
  };
  return {
    ...client,
    ...contextClient(call,defaults),
    agent:agentClient(call,defaults),
    deliveries:deliveryClient(call),
    // Each event retains the task identity. A final-only CLI produces no deltas.
    async *generationEvents<T=unknown>(id:string, options?:Parameters<typeof client.watch>[1]):AsyncGenerator<GenerationEvent<T>> {
      for await (const batch of client.watch<T>(id, options)) {
        for (const event of batch.events) {
          if (options?.signal?.aborted) return;
          if (event.type === 'dispatched') yield {type:'started',aiTaskId:id,afterSeq:event.seq,attemptId:event.attemptId};
          if (event.type === 'text-delta' && event.attemptId && event.text)
            yield {type:'text-delta',aiTaskId:id,afterSeq:event.seq,attemptId:event.attemptId,text:event.text};
        }
        if (options?.signal?.aborted) return;
        if (batch.hasMore ?? batch.afterSeq < batch.snapshot.revision) continue;
        const task = batch.snapshot;
        if (task.stopState === 'pending') continue;
        if (task.stopState === 'unknown' || task.status === 'reconciling' || task.error?.outcomeUnknown)
          yield {type:'unknown',aiTaskId:id,afterSeq:batch.afterSeq,task};
        else if (task.status === 'succeeded') yield {type:'completed',aiTaskId:id,afterSeq:batch.afterSeq,task};
        else if (task.status === 'cancelled' || task.status === 'failed') yield {type:task.status,aiTaskId:id,afterSeq:batch.afterSeq,task};
      }
    },
  };
}
