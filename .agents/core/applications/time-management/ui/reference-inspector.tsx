import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {InspectorDrawer} from './inspector-drawer';
import {TreeSelect} from '@ksf/sdk/tree-select';
import {DropdownMenu} from '@ksf/sdk/dropdown-menu';
import {Plus,MoreHorizontal,Archive} from 'lucide-react';
import {useApp,useDraft} from './state';
import {Button,TextArea,Conflicts} from './components';
import {AppError,Data} from './shared';
import {referenceIndex,referenceParentNodes,referencePath,mergeReferenceFields} from '../domain/reference-structure.mjs';
import {useReferenceData,useReferenceSubmission,ReferenceStatus,ReferenceLoadError} from './reference-state';
const metadata=(list:Data)=>({name:list.name,note:list.note,archived:list.archived});
const cleanItem=(item:Data)=>Object.fromEntries(['id','parentId','name','note','archived','order'].map(key=>[key,item[key]]));

function ReferenceEditor({loaded,target,onOpen,inDrawer=false}:{loaded:Data,target:Data,onOpen:(id:string)=>void,inDrawer?:boolean}){
 const a=useApp(),list=loaded.data,isItem=target.kind==='item',existingId=target.item?.id||target.itemId,[newItem]=useState(()=>({id:'item_'+crypto.randomUUID(),parentId:target.parentId||null,name:'',note:'',archived:false,order:Math.max(-1,...list.items.map((item:Data)=>item.order))+1})),existing=list.items.find((item:Data)=>item.id===existingId),initial=isItem?existing?cleanItem(existing):newItem:metadata(list),key='reference-editor:'+list.id+':'+(isItem?existingId||'new:'+target.parentId:'meta'),d=useDraft(key,initial,loaded.versions[list.id]),v=d.value,index=useMemo(()=>referenceIndex(list.items),[list.items]),nameInput=useRef<HTMLTextAreaElement>(null);
 const isNew=isItem&&!list.items.some((item:Data)=>item.id===v.id),operation=useReferenceSubmission(key,(out,request)=>{const confirmed=isItem?out.data.items.find((item:Data)=>item.id===request.value.id):metadata(out.data);d.confirm(request.value,confirmed,out.versions[list.id]);if(isNew){a.clearDraftIf(key,request.value);a.updateUi({referenceEditing:{kind:'item',item:{id:confirmed.id}},referenceSelected:{...(a.ui.referenceSelected||{}),[list.id]:confirmed.id},['referenceCollapsed:'+list.id]:(a.ui['referenceCollapsed:'+list.id]||index.rows.filter(item=>item.hasChildren).map(item=>item.id)).filter((id:string)=>!(referenceIndex(out.data.items).ancestors.get(confirmed.id)||[]).includes(id))});a.setNotice('已添加参考条目');}});
 const previousConflicts=useRef(0);useEffect(()=>{if(previousConflicts.current&&!d.conflicts.length)operation.clearError();previousConflicts.current=d.conflicts.length;},[d.conflicts.length]);
 useEffect(()=>{if(isNew||target.requestId){nameInput.current?.focus();if(!isNew)nameInput.current?.select();}},[target.requestId]);
 async function save(){if(!v.name.trim()||d.conflicts.length||operation.blocked)return;
  const submitted=structuredClone(v),base=structuredClone(d.base);
  try{await operation.submit('referenceLists.update',{id:list.id},submitted,(fresh:Data)=>{
   const latest=isItem?fresh.data.items.find((item:Data)=>item.id===submitted.id):metadata(fresh.data);
   if(isNew&&!latest){const parent=submitted.parentId;if(parent&&!fresh.data.items.some((item:Data)=>item.id===parent))throw new AppError('CONFLICT','原分组已变化，请重新选择所属分组。');return {patch:{items:[...fresh.data.items,cleanItem({...submitted,name:submitted.name.trim()})]}};}
   if(!latest)throw new AppError('NOT_FOUND','条目已不存在，输入已保留。');
   const merged=mergeReferenceFields(base,submitted,isItem?cleanItem(latest):latest);
   if(merged.conflicts.length){d.rebase(isItem?cleanItem(latest):latest,fresh.versions[list.id]);throw new AppError('CONFLICT','同一字段在别处也有修改，请在下方选择保留的内容。');}
   return {patch:isItem?{items:fresh.data.items.map((item:Data)=>item.id===submitted.id?cleanItem({...merged.value,name:merged.value.name.trim()}):item)}:{...merged.value,name:merged.value.name.trim()}};
  });}catch{}
 }
 function move(delta:number){const siblings=(index.children.get(v.parentId||null)||[]).filter((item:Data)=>item.id!==v.id),at=siblings.findIndex((item:Data)=>item.order>v.order),position=at<0?siblings.length:at,other=delta<0?siblings[position-1]:siblings[position];if(!other)return;const before=delta<0?siblings[position-2]?.order:other.order,after=delta<0?other.order:siblings[position+1]?.order;d.set({...v,order:before==null?after-1:after==null?before+1:(before+after)/2});operation.clearError();}
 const siblings=index.children.get(v.parentId||null)||[],position=siblings.findIndex((item:Data)=>item.id===v.id);
 const menu:any[]=[...(isItem?[{id:'up',label:'上移',disabled:position<=0,onAction:()=>move(-1)},{id:'down',label:'下移',disabled:position<0||position>=siblings.length-1,onAction:()=>move(1)},{id:'child',label:'添加子条目…',disabled:isNew,onAction:()=>a.updateUi({referenceEditing:{kind:'item',parentId:v.id},inspectorOpen:true})},{id:'divider',type:'separator'}]:[]),{id:'archive',label:v.archived?'恢复'+(isItem?'条目':'清单'):'归档'+(isItem?'条目':'清单'),disabled:operation.saving,onAction:()=>d.set({...v,archived:!v.archived})}];
 return <div className="editor inspector-editor ref-inspector-editor" onKeyDown={e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();void save();}}}>
  <section className="inspector-section of-title-section"><TextArea ref={nameInput} aria-label={isItem?'参考条目标题':'清单名称'} className="inspector-title-input" variant="borderless" autoSize minRows={2} maxRows={6} placeholder={isNew?'输入提示或点子':'输入名称'} value={v.name} onValueChange={name=>{d.set({...v,name});operation.clearError();}}/></section>
  {isItem&&<section className="inspector-section"><div className="ref-section-title"><h3>所属分组</h3><DropdownMenu label="条目操作" trigger={<MoreHorizontal size={17}/>} triggerMode="click" variant="text" placement="bottom-end" items={menu}/></div><TreeSelect aria-label="所属分组" variant="filled" size="small" nodes={referenceParentNodes(index,v.id)} value={v.parentId||'__root'} searchable onValueChange={parentId=>{d.set({...v,parentId:parentId==='__root'?null:parentId});operation.clearError();}}/><p className="ref-inspector-path" title={list.name+' / '+referencePath(index,v.id,false)}>{list.name}</p></section>}
  <section className="inspector-section"><div className="ref-section-title"><h3>说明</h3>{!isItem&&<DropdownMenu label="清单操作" trigger={<MoreHorizontal size={17}/>} triggerMode="click" variant="text" placement="bottom-end" items={menu}/>}</div><TextArea aria-label="说明" placeholder="添加说明" variant="filled" autoSize minRows={5} maxRows={14} value={v.note} onValueChange={note=>{d.set({...v,note});operation.clearError();}}/></section>
  {(v.archived||isItem&&index.archived.has(v.id))&&<p className="ref-archive-note"><Archive size={14}/>{!v.archived?'所属分组已归档，该条目暂不显示在浏览与回想中。':'已归档，不出现在日常浏览和逐项回想中。'}</p>}
  <Conflicts draft={d} labels={{parentId:'所属分组',archived:'归档状态'}}/>
  <ReferenceStatus operation={operation} dirty={d.dirty}/>
  {(d.dirty||isNew)&&<div className="ref-editor-save"><Button size="small" disabled={operation.saving||!!operation.pending} onClick={()=>{d.clear();operation.clearError();if(isNew)a.updateUi({referenceEditing:null,inspectorOpen:false});}}>{isNew?'取消':'放弃修改'}</Button><Button size="small" variant="solid" tone="primary" loading={operation.saving} disabled={!v.name.trim()||operation.blocked||d.conflicts.length>0} onClick={()=>void save()}>{isNew?'添加条目':'保存修改'}</Button></div>}
  {!isNew&&isItem&&<section className="inspector-section"><Button size="small" variant="text" onClick={()=>a.updateUi({referenceCapture:{listId:list.id,itemId:v.id,returnInspector:inDrawer,at:Date.now()},...(inDrawer?{inspectorOpen:false}:{})})}><Plus size={14}/>生成任务</Button></section>}
  {!isItem&&<section className="inspector-section ref-list-facts"><h3>清单内容</h3><dl><dt>可用条目</dt><dd>{index.active.length}</dd><dt>归档条目</dt><dd>{index.rows.length-index.active.length}</dd></dl></section>}

 </div>;
}
export function ReferenceInspector({onOpen,onClose,embedded=false}:{onOpen:(id:string)=>void,onClose:()=>void,embedded?:boolean}){
 const a=useApp(),id=a.ui.referenceTarget?.listId,{result,error,retry}=useReferenceData(id),target=a.ui.referenceEditing,scroll=useRef<HTMLDivElement>(null),scrollKey='reference-inspector:'+id+':'+(target?.item?.id||target?.kind+':'+(target?.parentId||'root'));
 useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=a.sdk.session.get(scrollKey)||0;},[scrollKey,!!result]);
 const content=error?<ReferenceLoadError message={error} onRetry={retry}/>:result&&target?<ReferenceEditor key={id+':'+(target.item?.id||target.itemId||target.kind+':'+(target.parentId||'root'))} loaded={result} target={target} onOpen={onOpen} inDrawer={!embedded}/>:<p className="ref-loading">正在读取…</p>;
 return embedded?<aside className="inspector reference-inspector"><div ref={scroll} className="inspector-scroll" onScroll={e=>a.sdk.session.set(scrollKey,e.currentTarget.scrollTop)}>{content}</div></aside>:<InspectorDrawer title={target?.kind==='list'?'清单设置':'参考条目'} onClose={onClose}><div className="tm-app omni-app overlay-skin ref-inspector-drawer">{content}</div></InspectorDrawer>;
}
