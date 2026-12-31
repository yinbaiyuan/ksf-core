import type {AIContextBudget,AIImage,AISelection,AIStatus,AITask,GenerationRequest} from './ai-tasks';

export type ContextText = {kind:'text';role:string;source:string;version:string;range?:string;text:string};
export type ContextBlock = ContextText | {kind:'result';aiTaskId:string} |
  ({kind:'session';sessionId:string} & ({select:'history';throughTurn?:number} | {select:'summary-tail';ids:[string];throughTurn?:number} | {select:'messages'|'conclusions'|'summary';ids:string[]}));
export interface ContextDraft {instruction:string;blocks:ContextBlock[]}
export type ContextOptions = Omit<GenerationRequest,'instruction'|'inputs'>;
export interface ContextRequest {
  draft:ContextDraft; sessionId?:string; summaryId?:string;
  options:Omit<ContextOptions,keyof AISelection> & {generation:AISelection & {defaults?:AISelection}};
}
export interface ContextSnapshot {
  contextBudget?:AIContextBudget;
  outputFormat?:'text'|'json'|'image';imageReference?:{id:string;value:AIImage};
  recovery?:'snapshot-replay';notice?:string;
  snapshotId:string;sessionId?:string;turn?:number;profileId:string;model:string|null;
  reasoningEffort:string|null;instruction:string;historyCount:number;
  inputBytes:number;remainingBytes:number;promptChars:number;maxPromptChars:number;
  blocks:{kind:ContextBlock['kind'];index:number;role:string;source:string;version:string;range:string;
    text:string;ids?:string[];throughTurn?:number;bytes:number;sha256:string}[];
}
type DeepReadonly<T> = T extends object ? {readonly [K in keyof T]:DeepReadonly<T[K]>} : T;
export type ContextPreview = DeepReadonly<ContextSnapshot & {prompt:string;request:ContextRequest}>;

function freezePreview(value:object):void {
  if(Object.isFrozen(value))return;
  Object.freeze(value);
  for(const child of Object.values(value)){
    if(child && typeof child==='object')freezePreview(child);
  }
}
export interface SessionNote {id:string;kind:'conclusion'|'summary';throughTurn:number;text:string}
export interface AISession {
  sessionId:string;appId:string;status:'open'|'ended';createdAt:string;historyComplete:boolean;turnCount:number;activeTaskId:string|null;
  recovery:'snapshot-replay';notice:string;notes:SessionNote[];
}
export interface SessionTurn {
  turn:number;aiTaskId:string;status:AIStatus;snapshotId:string;
  messages:{id:string;turn:number;aiTaskId:string;role:'user'|'assistant'|'material';name?:string;text:string}[];
}

export function createContextBuilder(initial:string|ContextDraft) {
  const draft:ContextDraft = typeof initial==='string' ? {instruction:initial,blocks:[]} : structuredClone(initial);
  const builder = {
    instruction(text:string){draft.instruction=text;return builder;},
    add(block:ContextBlock){draft.blocks.push(structuredClone(block));return builder;},
    export():ContextDraft{return structuredClone(draft);},
    changes(current:Record<string,string>){
      return draft.blocks.flatMap((b,index)=> b.kind==='text' && Object.hasOwn(current,b.source) && current[b.source]!==b.version
        ? [{index,source:b.source,previous:b.version,current:current[b.source]}] : []);
    },
    replace(index:number,block:ContextBlock){
      if(!Number.isInteger(index)||index<0||index>=draft.blocks.length) throw new RangeError('材料位置无效。');
      draft.blocks[index]=structuredClone(block);
      return builder;
    }
  };
  return builder;
}

// Copy the selected text, never silently resolve a newer version of a referenced session.
export function draftFromSnapshot(snapshot:DeepReadonly<ContextSnapshot>):ContextDraft {
  return {instruction:snapshot.instruction,blocks:snapshot.blocks.map(({role,source,version,range,text})=>
    ({kind:'text',role,source,version,range,text}))};
}

export function contextClient(call:<T>(method:string,...params:unknown[])=>Promise<T>,defaults:AISelection) {
  async function prepare(draft:ContextDraft,{model,reasoningEffort,...options}:ContextOptions,sessionId?:string,summaryId?:string) {
    const request:ContextRequest=structuredClone({draft,options:{...options,generation:{defaults,model,reasoningEffort}},
      ...(sessionId===undefined?{}:{sessionId}),...(summaryId===undefined?{}:{summaryId})});
    const preview=await call<Omit<ContextPreview,'request'>>('previewContext',request);
    const result:ContextPreview={...preview,request};
    freezePreview(result);
    return result;
  }
  const session = <T>(action:string,input?:unknown)=>call<T>('session',action,input);
  return {
    previewContext:(draft:ContextDraft,options:ContextOptions)=>prepare(draft,options),
    submitContext:<T=unknown>(preview:ContextPreview)=>call<AITask<T>>('submitContext',preview.request,preview.snapshotId),
    contextSnapshot:(id:string)=>call<ContextSnapshot>('contextSnapshot',id),
    sessions:{
      create:()=>session<AISession>('create'),
      list:()=>session<AISession[]>('list'),
      get:(sessionId:string)=>session<AISession>('get',{sessionId}),
      history:(sessionId:string)=>session<SessionTurn[]>('history',{sessionId}),
      note:async(sessionId:string,note:Omit<SessionNote,'id'>)=>{
        if(Object.hasOwn(note,'sessionId') && (note as {sessionId?:unknown}).sessionId!==sessionId)
          throw Object.assign(new Error('结论或摘要与目标会话不一致。'),{code:'AI_SESSION_CONFLICT'});
        const {kind,text,throughTurn}=note;
        return session<AISession>('note',{sessionId,kind,text,throughTurn});
      },
      previewSummary:(sessionId:string,options:ContextOptions,range:{summaryId?:string;throughTurn?:number}={})=>prepare({
        instruction:'按讨论顺序摘要，分别列出决定、待定问题和已撤回的意见。请勿将模型建议标为用户决定。',
        blocks:[range.summaryId!==undefined
          ? {kind:'session',sessionId,select:'summary-tail',ids:[range.summaryId],throughTurn:range.throughTurn}
          : {kind:'session',sessionId,select:'history',...(range.throughTurn!==undefined?{throughTurn:range.throughTurn}:{})}]
      },options),
      /** Replace only the covered prefix with a previously saved summary; keep later successful turns. */
      previewFromSummary:(sessionId:string,summaryId:string,draft:ContextDraft,options:ContextOptions)=>{
        if(!sessionId?.trim()||!summaryId?.trim())throw Error('请选择当前会话的摘要。');
        return prepare(draft,options,sessionId,summaryId);
      },
      previewTurn:async(sessionId:string,draft:ContextDraft,options:ContextOptions)=>{
        if(typeof sessionId!=='string'||!sessionId.trim())
          throw Object.assign(new Error('续写前请先选择会话。'),{code:'AI_SESSION_NOT_FOUND'});
        return prepare(draft,options,sessionId);
      },
      end:(sessionId:string)=>session<AISession>('end',{sessionId})
    }
  };
}
