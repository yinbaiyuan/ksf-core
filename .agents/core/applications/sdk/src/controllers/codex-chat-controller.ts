import {SaveController} from './save-controller.ts';
import {createSessionSaveAdapter} from './session-adapter.ts';
import {randomId} from '../random-id.ts';
import type {ApplicationSessionStorage} from '../application-session.ts';
import type {ConversationOperation,ConversationProject} from '../codex-conversations.ts';

export interface CodexChatRequest {project:ConversationProject|null;text:string;title?:string;includeProjectContext?:boolean}
export type CodexChatSubmission<T=CodexChatRequest> = T & {operationId:string};
export interface CodexChatClient<T=CodexChatRequest> {
  check(params:{intent:'create'}):Promise<{available:boolean;message?:string}>;
  create(request:CodexChatSubmission<T>):Promise<ConversationOperation>;
  operation(operationId:string):Promise<ConversationOperation>;
  openDesktop(threadId:string):Promise<unknown>;
}
export interface CodexChatEntry {busy:boolean;status:'idle'|'creating'|'opened'|'failed'|'unknown';message:string;threadId:string|null}
export interface CodexChatSnapshot {readonly entries:Readonly<Record<string,CodexChatEntry>>}
export interface CodexChatController<T=CodexChatRequest> {
  getSnapshot():CodexChatSnapshot;
  subscribe(listener:()=>void):()=>void;
  restore(key:string):Promise<void>;
  launch(key:string,prepare:()=>T|Promise<T>,beforeActivate?:()=>boolean|Promise<boolean>):Promise<void>;
  openLast(key:string):Promise<void>;
  flush():Promise<boolean>;
  dispose():void;
}
export interface CodexChatControllerOptions<T=CodexChatRequest> {
  client:CodexChatClient<T>|((key:string)=>CodexChatClient<T>);
  storage:ApplicationSessionStorage;
  /** Stable per window and business object. Preserve this key when upgrading. */
  storageKey:(key:string)=>string;
  validateRequest?:(request:CodexChatSubmission<T>,key:string)=>void;
  operationId?:()=>string;
  wait?:(milliseconds:number)=>Promise<void>;
}
interface Checkpoint<T> {schemaVersion:1;pending:CodexChatSubmission<T>|null;last:{operationId:string;threadId:string}|null}
interface Entry<T> extends CodexChatEntry {key:string;record:Checkpoint<T>|null;unsaved?:Checkpoint<T>|null;writer?:SaveController<Checkpoint<T>>}
const initial=<T>():Checkpoint<T>=>({schemaVersion:1,pending:null,last:null});
const message=(error:unknown)=>error instanceof Error?error.message:String(error);

/** Creation and handoff only. Never reads an AI result or claims context was read. */
export function createCodexChatController<T=CodexChatRequest>(options:CodexChatControllerOptions<T>):CodexChatController<T> {
  const {client,storage,storageKey,validateRequest,operationId=randomId,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}=options;
  const entries=new Map<string,Entry<T>>(),listeners=new Set<()=>void>();
  const transport=(key:string)=>typeof client==='function'?client(key):client;
  let alive=true,snapshot:CodexChatSnapshot=Object.freeze({entries:Object.freeze({})});
  const publish=()=>{if(!alive)return;snapshot=Object.freeze({entries:Object.freeze(Object.fromEntries([...entries].map(([key,e])=>[key,Object.freeze({busy:e.busy,status:e.status,message:e.message,threadId:e.record?.last?.threadId??null})])))});for(const fn of listeners)fn();};
  const entry=(key:string)=>{if(!key.trim())throw Error('Codex 上下文入口需要稳定标识。');let e=entries.get(key);if(!e){e={key,record:null,busy:false,status:'idle',message:'',threadId:null};entries.set(key,e);}return e;};
  function validate(record:Checkpoint<T>,key:string) {
    if(!record||record.schemaVersion!==1||!Object.hasOwn(record,'pending')||!Object.hasOwn(record,'last')||record.pending&&(typeof record.pending!=='object'||typeof record.pending.operationId!=='string'||!record.pending.operationId)||record.last&&(typeof record.last.threadId!=='string'||!record.last.threadId||typeof record.last.operationId!=='string'))throw Error('Codex 创建恢复记录无法读取，原记录已保留。');
    if(record.pending)validateRequest?.(record.pending,key);
    return record;
  }
  async function persist(e:Entry<T>,record:Checkpoint<T>) {
    e.unsaved=record;e.writer!.update(record);await e.writer!.save();let view=e.writer!.getSnapshot();
    if(view.pending){await e.writer!.reconcile();view=e.writer!.getSnapshot();if(view.canRetrySameAttempt)await e.writer!.retry();}
    view=e.writer!.getSnapshot();
    if(!view.ready||view.dirty||view.pending||view.status!=='saved')throw Error(view.error?.message??'创建请求尚未确认保存，请再次核对。');
    e.record=validate(view.value,e.key);e.unsaved=null;
  }
  async function load(e:Entry<T>) {
    if(e.unsaved){await persist(e,e.unsaved);return e.record!;}
    if(e.record)return e.record;
    if(!storage)throw Error('当前宿主不支持保存创建请求，请使用配套 Core。');
    e.writer??=new SaveController(createSessionSaveAdapter(storage,{key:storageKey(e.key),recordVersion:1,initial:initial<T>()}),{initial:initial<T>(),validate:value=>validate(value,e.key)});
    if(e.writer.getSnapshot().pending)await e.writer.reconcile();else await e.writer.refresh();
    const view=e.writer.getSnapshot();if(!view.ready||view.pending)throw Error(view.error?.message??'创建请求恢复记录尚待核对。');
    e.record=validate(view.value,e.key);
    if(e.record.last){e.status='opened';e.message='已召唤 Agent，已发送上下文。';}
    return e.record;
  }
  async function finish(e:Entry<T>,op:ConversationOperation) {
    const id=e.record!.pending!.operationId;
    for(let i=0;alive&&['queued','preparing','opening','dispatching'].includes(op.status)&&i<40;i++){await wait(500);if(!alive)return;op=await transport(e.key).operation(id);}
    if(!alive)return;
    if(op.operationId!==id)throw Error('Codex 返回了其他创建操作的回执，原请求已保留。');
    if(['accepted','succeeded'].includes(op.status)&&op.threadId){
      await persist(e,{...e.record!,pending:null,last:{operationId:id,threadId:op.threadId}});e.status='opened';e.message='已召唤 Agent，已发送上下文。';
    }else if(op.status==='failed'&&op.error?.outcomeUnknown===false){
      await persist(e,{...e.record!,pending:null});e.status='failed';e.message=(op.error.message??'创建未完成')+'；再次点击可重试。';
    }else{e.status='unknown';e.message='召唤结果待核对，再次点击核对原请求。';}
  }
  return {
    getSnapshot:()=>snapshot,
    subscribe(fn){listeners.add(fn);return()=>{listeners.delete(fn);};},
    async restore(key){
      if(!alive)return;const e=entry(key);if(e.busy||e.record)return;e.busy=true;publish();
      try{const record=await load(e);if(record.pending){e.status='unknown';e.message='上次召唤结果待核对，点击核对原请求。';}}
      catch(error){e.status='unknown';e.message='创建恢复记录尚待核对：'+message(error);}
      finally{e.busy=false;publish();}
    },
    async launch(key,prepare,beforeActivate){
      if(!alive)return;const e=entry(key);
      if(e.busy)return;const previous={status:e.status,message:e.message};e.busy=true;e.status='creating';e.message='正在召唤 Agent…';publish();
      try{
        if(beforeActivate&&!await beforeActivate()){Object.assign(e,previous);return;}
        if(!alive)return;await load(e);const client=transport(key);
        if(e.record!.pending){
          const pending=e.record!.pending;let op:ConversationOperation;
          try{op=await client.operation(pending.operationId);}catch(error){if((error as {code?:string}).code!=='CODEX_OPERATION_MISSING')throw error;op=await client.create(pending);}
          await finish(e,op);
        }else{
          const available=await client.check({intent:'create'});if(!available.available)throw Error(available.message??'Codex 暂不可用。');
          const request=structuredClone({...await prepare(),operationId:operationId()}) as CodexChatSubmission<T>;
          validateRequest?.(request,key);if(!alive)return;
          await persist(e,{...e.record!,pending:request});
          if(!alive)return;await finish(e,await client.create(request));
        }
      }catch(error){e.status=e.record?.pending||e.unsaved?'unknown':'failed';e.message=message(error)+(e.record?.pending||e.unsaved?'；再次点击核对原请求。':'');}
      finally{e.busy=false;publish();}
    },
    async openLast(key){const e=entries.get(key);if(!alive||!e?.record?.last||e.busy)return;e.busy=true;publish();try{await transport(key).openDesktop(e.record.last.threadId);}catch(error){e.message='无法打开刚创建的聊天：'+message(error);}finally{e.busy=false;publish();}},
    async flush(){for(const e of entries.values())if(e.writer&&e.record)await persist(e,e.unsaved??e.record);return true;},
    dispose(){alive=false;listeners.clear();},
  };
}
