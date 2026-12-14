import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {DropdownMenu} from '@ksf/sdk/dropdown-menu';
import {ArrowLeft,Plus,ChevronLeft,ChevronRight,MoreHorizontal,Check,RotateCcw} from 'lucide-react';
import {useApp} from './state';
import {Button} from './components';
import {AppError,Data} from './shared';
import {referenceIndex,referencePath,referenceReview,advanceReferenceReview} from '../domain/reference-structure.mjs';
import {useReferenceSubmission,ReferenceStatus} from './reference-state';
import {CaptureReference} from './reference-dialogs';

export function ReferenceRecall({loaded,onOpen,onBrowse}:{loaded:Data,onOpen:(id:string)=>void,onBrowse:()=>void}){
 const a=useApp(),list=loaded.data,index=useMemo(()=>referenceIndex(list.items),[list.items]),state=referenceReview(index,list.review),current=state.current,[capture,setCapture]=useState(false),root=useRef<HTMLElement>(null),nextButton=useRef<HTMLButtonElement>(null),backButton=useRef<HTMLButtonElement>(null),focusAfter=useRef<string|null>(null);
 const operation=useReferenceSubmission('reference-review:'+list.id,(out:Data)=>{focusAfter.current=out.data.review?.currentItemId||'finished';});
 useLayoutEffect(()=>{if(operation.saving||focusAfter.current===null||focusAfter.current!==(current?.id||'finished'))return;focusAfter.current=null;const focused=document.activeElement;if(focused===document.body||root.current?.contains(focused))(current?nextButton:backButton).current?.focus({preventScroll:true});},[current?.id,operation.saving]);
 async function advance(action:string){const expected={roundId:list.review?.roundId||null,currentItemId:current?.id||null};
  try{await operation.submit('referenceLists.update',{id:list.id},{action,...expected},(fresh:Data)=>{const latest=referenceReview(referenceIndex(fresh.data.items),fresh.data.review);if(action!=='restart'&&((fresh.data.review?.roundId||null)!==expected.roundId||(latest.current?.id||null)!==expected.currentItemId))throw new AppError('CONFLICT','另一处已更新回想进度，请核对最新条目后继续。');return {patch:{review:advanceReferenceReview(referenceIndex(fresh.data.items),fresh.data.review,action,crypto.randomUUID())}};});}
  catch(e){if((e as AppError).code==='CONFLICT')void a.refresh();}
 }
 useEffect(()=>{if(a.ui.inspectorKind==='reference'&&a.ui.inspectorOpen){if(current)a.updateUi({referenceEditing:{kind:'item',item:{id:current.id}}});else a.updateUi({inspectorOpen:false});}},[current?.id]);
 const at=current?index.active.findIndex(item=>item.id===current.id):-1,linked=current?(list.linkedTasks||[]).filter((task:Data)=>task.itemId===current.id):[],path=current?referencePath(index,current.id,false):'';
 function inspect(){if(current)a.updateUi({referenceSelected:{...(a.ui.referenceSelected||{}),[list.id]:current.id},referenceEditing:{kind:'item',item:{id:current.id}},inspectorKind:'reference',inspectorOpen:true});}
 const menu:any[]=[...(current?[{id:'inspect',label:'查看与编辑当前条目',onAction:inspect},{id:'skip',label:'跳过此项',disabled:operation.saving||operation.blocked,onAction:()=>advance('skip')},{id:'divider',type:'separator'}]:[]),{id:'restart',label:'重新开始本轮',disabled:!state.total||operation.saving||operation.blocked,onAction:()=>advance('restart')}];
 return <section ref={root} className="ref-recall" aria-label="逐项回想">
  <header className="of-page-heading ref-page-header"><div><h1 title={list.name}>{list.name}</h1><p className="of-count-caption" aria-live="polite">逐项回想 · {list.review?'已浏览 '+state.visited+' / '+state.total:'共 '+state.total+' 项'}</p></div><div className="ref-page-actions"><Button ref={backButton} size="small" variant="text" aria-label="返回清单" title="返回清单，保留回想进度" onClick={onBrowse}><ArrowLeft size={14}/><span>返回清单</span></Button><DropdownMenu label="回想选项" trigger={<MoreHorizontal size={18}/>} triggerMode="click" variant="text" placement="bottom-end" items={menu}/></div></header>
  <div className="ref-recall-body"><div className="ref-recall-content">
   {!state.total?<p className="ref-recall-empty">暂无可回想的条目。</p>:!list.review?<><p className="ref-recall-intro">逐项查看提示，想到具体要做的事时再生成任务。可以随时退出，下次继续。</p><div><Button variant="solid" tone="primary" loading={operation.saving} disabled={operation.blocked} onClick={()=>void advance('restart')}>开始回想<ChevronRight size={15}/></Button></div></>:current?<>
    <article className="ref-recall-prompt" key={current.id}>{path&&<p className="ref-recall-path">{path}</p>}<h2>{current.name}</h2>{current.note&&<div className="ref-recall-note">{current.note}</div>}
     {linked.length>0&&<details className="ref-recall-related"><summary>关联任务 · {linked.length}</summary><div>{linked.map((task:Data)=><button key={task.id} onClick={()=>onOpen(task.id)}>{task.status==='completed'&&<Check size={12}/>}<span>{task.name}</span><small>{task.status==='completed'?'已完成':task.status==='dropped'?'已放弃':'未完成'}</small><ChevronRight size={12}/></button>)}</div></details>}
    </article>
    <div className="ref-recall-actions" role="group" aria-label="回想操作"><Button aria-label="上一项" title="上一项" disabled={at<=0||operation.saving||operation.blocked} onClick={()=>void advance('previous')}><ChevronLeft size={15}/></Button><Button ref={nextButton} variant="solid" tone="primary" onClick={()=>void advance('seen')} loading={operation.saving} disabled={operation.blocked}>看过，下一项<ChevronRight size={15}/></Button><Button disabled={operation.saving||operation.blocked} onClick={()=>setCapture(true)}><Plus size={15}/>生成任务</Button></div>
   </>:<div className="ref-recall-finished"><div><Check size={19}/><h2>本轮已看完</h2></div><p>已看过 {state.seenIds.length} 项{state.skippedIds.length?'，跳过 '+state.skippedIds.length+' 项':''}。</p><Button loading={operation.saving} disabled={operation.blocked} onClick={()=>void advance('restart')}><RotateCcw size={14}/>重新开始</Button></div>}
   {(operation.saving||operation.error||operation.pending)&&<ReferenceStatus operation={operation}/>}
  </div></div>
  {capture&&current&&<CaptureReference list={list} version={loaded.versions[list.id]} item={current} onOpen={onOpen} onClose={()=>setCapture(false)}/>}
 </section>;
}
