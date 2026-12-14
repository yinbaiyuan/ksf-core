import React,{useEffect,useRef,useState} from 'react';
import {Check,LoaderCircle,AlertCircle} from 'lucide-react';
import {useApp,useDraft} from './state';import {Data,datesEqual} from './shared';
import {fieldCommitQueue} from './edit-queue.mjs';
import {Button,TextField} from './components';
export function InstantField({kind='tasks',row,version,field,label,children,onConfirmed}:{kind?:string,row:Data,version:string,field:string,label:string,onConfirmed?:(value:any)=>void,children?:(value:any,change:(v:any)=>void,commit:(v:any)=>void)=>React.ReactNode}){
 const a=useApp(),d=useDraft('instant:'+kind+':'+row.id+':'+field,{value:row[field]},version),[error,setError]=useState(''),[conflict,setConflict]=useState<Data|null>(null),[pending,setPending]=useState(0),[saved,setSaved]=useState(false),current=useRef(d.value.value),live=useRef({a,d}),mounted=useRef(true),timer=useRef<ReturnType<typeof setTimeout>|null>(null),serial=useRef(0);current.current=d.value.value;live.current={a,d};
 const commits=useRef<any>(null);if(!commits.current)commits.current=fieldCommitQueue(row[field],async(value:any,base:any)=>{const out=await live.current.a.patch(kind,row.id,{[field]:value},{[field]:base});return {value:out.data[field],version:out.versions[row.id]};});
 useEffect(()=>()=>{mounted.current=false;if(timer.current)clearTimeout(timer.current);},[]);
 if(!d.dirty&&!pending)commits.current.accept(row[field]);
 useEffect(()=>{if(!a.unknown&&error&&datesEqual(row[field],current.current)){commits.current=fieldCommitQueue(row[field],async(value:any,base:any)=>{const out=await live.current.a.patch(kind,row.id,{[field]:value},{[field]:base});return {value:out.data[field],version:out.versions[row.id]};});setError('');setConflict(null);setSaved(true);}},[row[field],a.unknown,error]);
 const change=(value:any)=>{current.current=value;d.set({value});setSaved(false);};
 async function commit(value=current.current,override=false,retry=false){
  if(!d.dirty&&datesEqual(value,row[field])&&!pending&&!override&&!retry)return;
  const n=++serial.current;setPending(v=>v+1);setSaved(false);setError('');
  try{const out=await commits.current.submit(value,{retry,baseOverride:override?conflict?.latest?.[field]:undefined});
   const latest=live.current.d;live.current.a.confirmDraft('instant:'+kind+':'+row.id+':'+field,{value},{value:out.value},out.version||version);
   // Never replace newer typing with an earlier receipt. Its draft remains available.
   if(mounted.current&&n===serial.current){setConflict(null);setSaved(true);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setSaved(false),2400);if(datesEqual(current.current,value))onConfirmed?.(value);}
  }catch(e){if(mounted.current&&n===serial.current){setError((e as Error).message);setConflict((e as any).details||null);}}
  finally{if(mounted.current)setPending(v=>Math.max(0,v-1));}
 }
 return <div className="instant-field" data-field={field}>{children?children(d.value.value,change,v=>{change(v);void commit(v);}):<TextField label={label} value={d.value.value??''} onValueChange={change} onBlur={()=>void commit()} onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(e.key==='Enter'){e.preventDefault();void commit();}if(e.key==='Escape'&&!pending){d.clear();setError('');}}}/>}
 {(pending>0||error||d.dirty||saved)&&<div className={'field-status '+(error?'field-error':saved&&!d.dirty?'save-confirmed':'')} role={error?'alert':'status'}>{pending>0?<LoaderCircle size={12} className="saving-spinner"/>:error?<AlertCircle size={12}/>:saved&&!d.dirty?<Check size={12}/>:<i className="draft-indicator"/>}<span>{pending>0?(pending>1?'连续修改依次保存中…':'正在保存…'):error|| (saved&&!d.dirty?'已保存到本地':'有修改待确认')}</span>{error&&!a.unknown&&<Button size="small" variant="text" onClick={()=>void commit(current.current,false,true)}>重试</Button>}</div>}
 {conflict?.latest&&<div className="field-conflict"><span>最新内容：{typeof conflict.latest[field]==='string'?conflict.latest[field]:JSON.stringify(conflict.latest[field])}</span><Button size="small" onClick={()=>{d.clear();commits.current=fieldCommitQueue(conflict.latest[field],async(value:any,base:any)=>{const out=await live.current.a.patch(kind,row.id,{[field]:value},{[field]:base});return {value:out.data[field],version:out.versions[row.id]};});setConflict(null);setError('');}}>采用最新</Button><Button size="small" onClick={()=>void commit(current.current,true,true)}>保留我的输入</Button></div>}</div>;
}
