import React,{useEffect,useRef,useState} from 'react';
import {Dialog} from '@ksf/sdk/dialog';
import {Trash2} from 'lucide-react';
import {useApp} from './state';
import {Button} from './components';
import {Data,operationId} from './shared';

export function ObjectDeleteDialog(){
 const a=useApp(),target=a.ui.objectDelete,[preview,setPreview]=useState<Data|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[retry,setRetry]=useState(0),lock=useRef(false),request=useRef<Data|null>(null);
 useEffect(()=>{if(!target)return;let alive=true;setLoading(true);setPreview(null);setError('');request.current=null;a.read(target.kind+'.deletePreview',{id:target.id}).then((r:Data)=>{if(alive)setPreview(r);}).catch((e:Error)=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[target?.kind,target?.id,retry]);
 if(!target)return null;
 const close=()=>{if(lock.current||a.unknown)return false;a.updateUi({objectDelete:null});},kindName=target.kind==='projects'?'项目':'标签',counts=preview?.data.counts;
 function finish(out:Data){request.current=null;
  a.updateUi({objectDelete:null,[target.kind+'Id']:null,selectedTask:null,inspectorKind:null,objectReveal:null});
  a.setToastAction(null);
  a.setNotice('已删除'+kindName+'“'+out.data.name+'”');
 }
 async function check(){const pending=a.unknown;if(!pending)return;setError('');try{const receipt=await a.read('operations.get',{id:pending.input.operationId});await a.reconcile();if(pending.method===target.kind+'.delete'&&pending.input.id===target.id&&receipt.data?.result?.data?.deleted)finish(receipt.data.result);}catch(e){setError((e as Error).message);}}
 async function save(){if(lock.current||!preview||a.unknown)return;lock.current=true;setSaving(true);setError('');
  const args=request.current||{id:target.id,previewToken:preview.data.previewToken,confirmed:true,ifMatch:preview.versions[target.id],operationId:operationId()};request.current=args;
  try{const out=await a.write(target.kind+'.delete',args,{local:true,quiet:true});finish(out);
  }catch(e){const err=e as Error&{code?:string};setError(err.message);if(err.code==='CONFLICT'){request.current=null;setPreview(null);}else if(err.code&&!['OUTCOME_UNKNOWN','INVALID_RESPONSE','INTERNAL_ERROR'].includes(err.code))request.current=null;
  }finally{lock.current=false;setSaving(false);}
 }
 return <Dialog open title={'删除'+kindName} width={440} centered closeOnOutside={false} onClose={close} footer={false}><div className="tm-app object-delete-dialog">
  <div className="object-delete-title"><span><Trash2 size={20}/></span><strong>{preview?.data.name||target.name}</strong></div>
  {loading?<p role="status">正在核对相关内容…</p>:counts&&<div className="object-delete-impact">
   <p>{target.kind==='projects'?counts.tasks?`${counts.tasks} 个任务会移回待分配，子任务层级保持。`:'此项目没有任务。':counts.children?`${counts.children} 个子标签会提升到上一级。`:'此标签没有子标签。'}</p>
   <p>{target.kind==='projects'?'任务自身的标签、日期、预计时长及推进记录保留。':`任务本身保留${counts.assignments?'；会从 '+counts.assignments+' 个任务或项目中移除此标签':''}。`}</p>
   {(counts.views>0||counts.preferences>0)&&<p>同时移除关联的 {counts.views} 个个人视图、{counts.preferences} 条匹配偏好。</p>}
  </div>}
  {error&&<p className="field-error" role="alert">{error}</p>}
  {a.unknown&&<div className="object-delete-unknown"><p>保存结果待核对，请勿重复删除。</p><Button size="small" onClick={()=>void check()}>核对原操作</Button></div>}
  <div className="object-delete-actions"><Button autoFocus onClick={close} disabled={saving||!!a.unknown}>取消</Button>{!preview&&!loading?<Button onClick={()=>setRetry(x=>x+1)}>重新核对</Button>:<Button tone="danger" variant="solid" loading={saving} disabled={loading||!preview||!!a.unknown} onClick={()=>void save()}>删除{kindName}</Button>}</div>
 </div></Dialog>;
}
