import {useEffect,useMemo} from 'react';
import {createCodexChatController,type CodexChatRequest,type CodexChatControllerOptions} from '@ksf/sdk/codex-chat-controller';
import type {ConversationOperation} from '@ksf/sdk/codex-conversations';
type SessionRecord<T=unknown>=NonNullable<Awaited<ReturnType<CodexChatControllerOptions['storage']['read']>>['record']>&{value:T};
export type DemoMode='success'|'slow'|'lost'|'failed'|'offline';

/** Local fixture only: no host service, model, external app or persistent data. */
export function useCodexChatDemo(mode:DemoMode='success'){
  const demo=useMemo(()=>{
    let revision=0,polls=0;const records=new Map<string,SessionRecord>(),operations=new Map<string,ConversationOperation>();
    const storage:CodexChatControllerOptions['storage']={
      async read<T>(key:string){const record=records.get(key);return {exists:!!record,etag:record?String(revision):null,record:record as SessionRecord<T>??null};},
      async write<T>(key:string,input:{recordVersion:number;value:T;ifMatch:string|null}){const record:SessionRecord<T>={schemaVersion:1,instanceId:'demo',appId:'demo.codex',key,recordVersion:input.recordVersion,appVersion:'1',updatedAt:new Date().toISOString(),value:structuredClone(input.value)};records.set(key,record);return {etag:String(++revision),record};},
    };
    const controller=createCodexChatController({storage,storageKey:key=>'codex-demo:'+key,client:{
      async check(){return {available:mode!=='offline',message:'演示：Codex 暂不可用，未创建聊天。'};},
      async create(request){
        const now=new Date().toISOString(),op:ConversationOperation={operationId:request.operationId,method:'create',status:mode==='failed'?'failed':mode==='slow'?'queued':'accepted',threadId:'demo-'+request.operationId,createdAt:now,updatedAt:now,...(mode==='failed'?{error:{code:'DEMO_REJECTED',message:'演示：创建被拒绝',outcomeUnknown:false}}:{})};
        operations.set(op.operationId,op);polls=0;if(mode==='lost')throw Error('演示：创建回执丢失');return op;
      },
      async operation(id){const op=operations.get(id);if(!op)throw Object.assign(Error('未找到操作'),{code:'CODEX_OPERATION_MISSING'});if(mode==='slow'&&++polls>=4)op.status='accepted';return op;},
      async openDesktop(){/* The example deliberately never opens an external application. */},
    }});
    const prepare=(subject='示例任务'):CodexChatRequest=>({project:{name:'虚构项目',scope:'current'},title:subject+' · 上下文聊天',text:'请阅读'+subject+'的必要背景，读完后待命。'});
    return {controller,prepare};
  },[mode]);
  useEffect(()=>()=>demo.controller.dispose(),[demo]);return demo;
}
