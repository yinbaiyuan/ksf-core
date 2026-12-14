import React,{useEffect,useRef,useState} from 'react';
import {AlertCircle,Check,LoaderCircle} from 'lucide-react';
import {useApp} from './state';
import {Button} from './components';
import {Data,operationId} from './shared';

export function useReferenceData(id?:string|null){
 const a=useApp(),[result,setResult]=useState<Data|null>(()=>id?a.peek('referenceLists',id):null),[error,setError]=useState(''),[serial,retry]=useState(0);
 useEffect(()=>{let alive=true;setError('');a.read(id?'referenceLists.get':'referenceLists.list',id?{id}:{}).then((out:Data)=>{if(alive)setResult(out);}).catch((e:Error)=>{if(alive)setError(e.message);});return()=>{alive=false;};},[id,a.collectionRevision.records,id?a.collectionRevision.tasks:0,serial]);
 return {result:!id||result?.data.id===id?result:null,error,retry:()=>retry(n=>n+1)};
}
/** One durable request per editing surface; a lost response is always reconciled by its original ID. */
export function useReferenceSubmission(key:string,onSuccess:(out:Data,saved:Data)=>void){
 const a=useApp(),[saving,setSaving]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false),busy=useRef(false),live=useRef<any>(null),mounted=useRef(true),pending=a.ui.referencePending?.[key];
 live.current={onSuccess,pending};useEffect(()=>()=>{mounted.current=false;},[]);
 function setPending(value:Data|null){a.updateUi((ui:Data)=>({referencePending:{...(ui.referencePending||{}),[key]:value}}));}
 async function finish(out:Data,request:Data){setPending(null);if(mounted.current){setError('');setSaved(true);}live.current.onSuccess(out,request);}
 async function recover(){const request=live.current.pending;if(!request||busy.current)return;busy.current=true;setSaving(true);setError('');try{const receipt=await a.read('operations.get',{id:request.operationId});if(!receipt.data?.result){setError('原操作尚无确定结果，输入和操作号已保留。');return;}if(a.unknown?.input?.operationId===request.operationId)await a.reconcile();await finish(receipt.data.result,request);}catch{if(mounted.current)setError('暂未查到确定回执，请稍后核对原操作。');}finally{busy.current=false;if(mounted.current)setSaving(false);}}
 useEffect(()=>{if(live.current.pending)void recover();},[key]);
 async function submit(method:string,args:Data,value:Data,prepare?:(fresh:Data)=>Data){
  if(busy.current||live.current.pending||a.unknown)return false;busy.current=true;setSaving(true);setError('');setSaved(false);
  const request={operationId:operationId(),value:structuredClone(value)};setPending(request);
  try{const opts={local:true,quiet:true,draftKey:key,draftValue:request.value,prepare},out=await (args.id?a.referenceWrite(method,{...args,operationId:request.operationId},opts):a.write(method,{...args,operationId:request.operationId},opts));await finish(out,request);return true;}
  catch(e){const err=e as Error&{code?:string};if(mounted.current)setError(err.message);if(err.code&&!['OUTCOME_UNKNOWN','INVALID_RESPONSE','INTERNAL_ERROR'].includes(err.code))setPending(null);throw e;}
  finally{busy.current=false;if(mounted.current)setSaving(false);}
 }
 return {saving,error,saved,pending,submit,recover,clearError:()=>{setError('');setSaved(false);},canClose:()=>!busy.current,blocked:!!pending||!!a.unknown};
}
export function ReferenceStatus({operation,dirty=false}:{operation:ReturnType<typeof useReferenceSubmission>,dirty?:boolean}){
 return <div className="ref-save-status" aria-live="polite">{operation.error?<p className="field-error" role="alert"><AlertCircle size={14}/>{operation.error}</p>:operation.saving?<p><LoaderCircle size={13} className="saving-spinner"/>正在保存…</p>:dirty?<p><i className="draft-indicator"/>修改尚未保存</p>:operation.saved?<p className="save-confirmed"><Check size={13}/>已保存</p>:null}{operation.pending&&!operation.saving&&<Button size="small" onClick={()=>void operation.recover()}>核对原操作</Button>}</div>;
}
export function ReferenceLoadError({message,onRetry}:{message:string,onRetry:()=>void}){return <div className="ref-load-error" role="alert"><AlertCircle size={18}/><span>{message}</span><Button size="small" onClick={onRetry}>重新读取</Button></div>;}
