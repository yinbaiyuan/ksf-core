import React,{useEffect,useId,useRef,useState} from 'react';
import {Dialog} from '@ksf/sdk/dialog';
import {useApp,useDraft} from './state';
import {Button,TextField} from './components';
import {Data,datesEqual,operationId,tagPath} from './shared';

export function CreateObject({kind,open,onClose,onCreated,parentId=null}:{kind:'projects'|'tags',open:boolean,onClose:()=>void,onCreated:(id:string)=>void,parentId?:string|null}){
 const a=useApp(),project=kind==='projects',name=project?'项目':'标签',key='new:'+kind+':'+(parentId||'root'),d=useDraft(key,{name:''},'missing',{active:open,exclusive:true}),formId=useId();
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),lock=useRef(false),latest=useRef<any>(null),pending=a.ui.objectCreationPending?.[key];
 latest.current={d,pending,onClose,onCreated};
 const setPending=(value:Data|null)=>a.updateUi((ui:Data)=>({objectCreationPending:{...(ui.objectCreationPending||{}),[key]:value}}));
 function close(){if(lock.current)return false;onClose();}
 function finish(out:Data,submitted:Data){
  const current=latest.current.d,unchanged=datesEqual(current.value,submitted.value)||!a.drafts[key];
  a.clearDraftIf(key,submitted.value);setPending(null);setError('');a.setToastAction(null);
  a.setNotice('已创建'+name+'“'+out.data.name+'”'+(unchanged?'':'，新的输入已保留'));
  if(unchanged){latest.current.onClose();latest.current.onCreated(out.data.id);}
 }
 async function recover(){
  const saved=latest.current.pending;if(!saved||lock.current)return;
  lock.current=true;setSaving(true);setError('');
  try{const receipt=await a.read('operations.get',{id:saved.operationId});
   if(!receipt.data?.result?.data?.id){setError('原操作尚无确定结果，请稍后核对。');return;}
   if(a.unknown?.input?.operationId===saved.operationId)await a.reconcile();
   finish(receipt.data.result,saved);
  }catch{setError('暂未查到确定回执，名称和原操作号已保留。');}
  finally{lock.current=false;setSaving(false);}
 }
 useEffect(()=>{if(open){setError('');if(latest.current.pending&&!lock.current)void recover();}},[open]);
 async function submit(){
  if(lock.current||pending||a.unknown||!d.value.name.trim())return;
  lock.current=true;setSaving(true);setError('');
  const submitted={operationId:operationId(),value:structuredClone(d.value)};setPending(submitted);
  try{const out=await a.write(kind+'.create',{name:submitted.value.name.trim(),...(project?{}:{parentId}),ifMatch:'missing',operationId:submitted.operationId},{local:true,quiet:true,draftKey:key,draftValue:submitted.value});finish(out,submitted);}
  catch(e){const err=e as Error&{code?:string};setError(err.message);if(err.code&&!['OUTCOME_UNKNOWN','INVALID_RESPONSE','INTERNAL_ERROR'].includes(err.code))setPending(null);}
  finally{lock.current=false;setSaving(false);}
 }
 const parent=kind==='tags'&&parentId?a.w.tags.find((t:Data)=>t.id===parentId):null;
 return <Dialog open={open} title={parent?'新建子标签':'新建'+name} width={440} centered closeOnOutside={false} onClose={close} footer={<div className="object-create-actions"><Button disabled={saving} onClick={close}>取消</Button><Button form={formId} type="submit" variant="solid" tone="primary" loading={saving} disabled={!d.value.name.trim()||!!pending||!!a.unknown}>{'创建'+name}</Button></div>}>
  <form id={formId} className="tm-app object-create-dialog" onSubmit={e=>{e.preventDefault();void submit();}} onKeyDown={e=>{if(e.key==='Enter'&&(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229))e.preventDefault();}}>
   {parent&&<p className="object-create-parent">上级标签<span>{tagPath(parent.id,a.w.tags)}</span></p>}
   <TextField label={name+'名称'} placeholder={project?'例如：网站改版':'例如：专注'} autoFocus disabled={saving||!!pending||!!a.unknown} value={d.value.name} onValueChange={value=>{setError('');d.set({name:value});}}/>
   {error&&<p className="field-error" role="alert">{error}</p>}
   {!!pending&&!saving&&<div className="object-create-recovery"><p>创建结果待核对，名称已保留。</p><Button size="small" onClick={()=>void recover()}>核对原操作</Button></div>}
   {!!a.unknown&&!pending&&<p className="field-error" role="alert">有一笔操作结果待核对，请先核对后再创建。</p>}
  </form>
 </Dialog>;
}
