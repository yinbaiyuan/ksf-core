import type { ApplicationBackendContext } from './application-sdk';
export interface ConversationProject {name:string;scope:'current'|'archived'}
export interface ConversationExecutionGrant {id:string;revision:number;taskId:string;contentDigest:string;phase:'plan'|'execute'}
export interface ConversationOperation {operationId:string;method:string;status:'queued'|'preparing'|'opening'|'dispatching'|'accepted'|'succeeded'|'unknown'|'failed';threadId:string|null;turnId?:string;error?:{code:string;message:string;outcomeUnknown:boolean};createdAt:string;updatedAt:string}
export interface NativeRequestRef {type:'number'|'string';value:string}
export interface ConversationQuestion {request:NativeRequestRef;turnId:string;questions:{id:string;header?:string;question:string;isOther?:boolean;options?:{label:string;description?:string}[]}[]}
export type ConversationItemStatus='queued'|'running'|'completed'|'failed'|'cancelled'|'unknown';
export interface ConversationToolEvent {id:string;turnId:string;kind:'command'|'mcp'|'file-change';status:ConversationItemStatus;nativeStatus?:string;startedAt:string|null;finishedAt:string|null;durationMs?:number;exitCode?:number;server?:string;tool?:string;changeCount?:number}
export interface ConversationTools {scope:'latest-turn';turnId:string|null;records:ConversationToolEvent[];total:number;truncated:boolean}
export interface ConversationViewCapabilities {toolEvents:'native-metadata-v1';toolKinds:('command'|'mcp'|'file-change')[];publicQuestions:'single-text-v1';nativeApprovals:boolean;privateInput:'native-only';turnOutcomes:boolean}
export interface ConversationMessage {id:string;turnId:string;role:'user'|'assistant';text:string;phase?:string;truncated?:boolean}
export interface ConversationSnapshot {threadId:string;version:string;title:string;status:'idle'|'running'|'question'|'approval';turnId:string|null;questions:ConversationQuestion[];approvals:boolean;privateInput?:boolean;viewCapabilities?:ConversationViewCapabilities;lastTurn?:{turnId:string;status:ConversationItemStatus;startedAt:string|null;finishedAt:string|null}|null;tools?:ConversationTools;plan:{text:string;revision:string;turnId:string}|null;messages:ConversationMessage[];ksf:{taskId:string|null;route:unknown;routeTurnId?:string|null;chat:unknown;hookState:'observed'|'unconfirmed'}}
export interface ConversationEvents {version:string;changed:boolean;events:{seq:number;type:'snapshot'}[];snapshot:ConversationSnapshot|null}
export interface ConversationHistory {version:string;total:number;nextOffset:number|null;records:ConversationMessage[]}
export function createCodexConversationsClient(context:Pick<ApplicationBackendContext,'services'>) {
  function call<T>(method:string,params:unknown={}):Promise<T>{if(!context.services)throw new Error('Codex 会话需要 SDK v1 公共服务桥。');return context.services.call<T>('codex-conversations',method,[params]);}
  return {
    check:(params:{intent?:'create'}={})=>call<{available:boolean;projectlessCreate?:boolean;message?:string;code?:string;transport?:'desktop-ipc'|'desktop-queue';contractVersion:'codex-conversations-v1'}>('check',params),
    create:(params:{operationId:string;project:ConversationProject|null;text:string;title?:string;executionGrant?:ConversationExecutionGrant;includeProjectContext?:boolean})=>call<ConversationOperation>('create',params),
    attach:(params:{taskId:string;project:ConversationProject})=>call<{attached:boolean;threadId?:string;reason?:string}>('attach',params),
    read:(threadId:string)=>call<ConversationSnapshot>('read',{threadId}),
    history:(params:{threadId:string;offset?:number;limit?:number;version?:string})=>call<ConversationHistory>('history',params),
    send:(params:{operationId:string;threadId:string;text:string;mode:'new'|'steer';expectedTurnId?:string;executionGrant?:ConversationExecutionGrant})=>call<ConversationOperation>('send',params),
    events:(threadId:string,afterVersion?:string)=>call<ConversationEvents>('events',{threadId,afterVersion}),
    interrupt:(params:{operationId:string;threadId:string;expectedTurnId:string})=>call<ConversationOperation>('interrupt',params),
    answer:(params:{operationId:string;threadId:string;version:string;request?:NativeRequestRef;answers?:Record<string,string[]>;planRevision?:string})=>call<ConversationOperation>('answer',params),
    openDesktop:(threadId:string)=>call<{opened:boolean}>('openDesktop',{threadId}),
    executionFiles:(threadId:string)=>call<{name:string;path:string;sha256:string;size:number;mediaType:string}[]>('executionFiles',{threadId}),
    operation:(operationId:string)=>call<ConversationOperation>('operation',{operationId}),
  };
}
