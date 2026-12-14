import React,{useEffect,useMemo,useRef,useState} from 'react';
import {TreeView} from '@ksf/sdk/tree-view';
import {ContextMenu} from '@ksf/sdk/context-menu';
import {DropdownMenu} from '@ksf/sdk/dropdown-menu';
import {BookOpen,Plus,ChevronRight,ChevronDown,Lightbulb,MoreHorizontal,Settings2,List,Archive,ArrowUpRight} from 'lucide-react';
import {useApp} from './state';
import {Button,Empty} from './components';
import {Data,AppError} from './shared';
import {VisibleRows} from './visible-rows';
import {outlineStep} from './outline-navigation.mjs';
import {SidebarMenu} from './sidebar-context';
import {referenceIndex,referenceRows} from '../domain/reference-structure.mjs';
import {useReferenceData,useReferenceSubmission,ReferenceStatus,ReferenceLoadError} from './reference-state';
import {ReferenceListForm,CaptureReference} from './reference-dialogs';
import {ReferenceRecall} from './reference-recall';
export {ReferenceInspector} from './reference-inspector';

export function ReferenceLists({onOpen,searchText=''}:{onOpen:(id:string)=>void,searchText?:string}){
 const a=useApp(),id=a.ui.referenceTarget?.listId||null,{result,error,retry}=useReferenceData(id),[create,setCreate]=useState(false),[capture,setCapture]=useState<Data|null>(null),[menuTarget,setMenuTarget]=useState<string|null>(null),visible=useRef<any>(null),root=useRef<HTMLDivElement>(null),revealed=useRef('');
 const list=id?result?.data:null,lists=id?[]:result?.data.items||[],index=useMemo(()=>referenceIndex(list?.items||[]),[list?.items]),collapsed:string[]=a.ui['referenceCollapsed:'+id]||index.rows.filter((item:Data)=>item.hasChildren).map((item:Data)=>item.id),showArchived=!!a.ui['referenceShowArchived:'+id],mode=a.ui['referenceMode:'+id]||'browse',selected=a.ui.referenceSelected?.[id],rows=useMemo(()=>referenceRows(index,{query:searchText,collapsed,showArchived}),[index,searchText,collapsed,showArchived]),target=index.byId.get(menuTarget||selected),operation=useReferenceSubmission('reference-command:'+id,()=>{});
 useEffect(()=>{const request=a.ui.referenceCapture;if(!list||request?.listId!==list.id)return;const item=list.items.find((item:Data)=>item.id===request.itemId);if(item)setCapture({...item,_returnInspector:request.returnInspector});a.updateUi({referenceCapture:null});},[list,a.ui.referenceCapture?.at]);
 useEffect(()=>{setMenuTarget(null);},[id]);
 useEffect(()=>{if(searchText.trim()&&id)a.updateUi({['referenceMode:'+id]:'browse'});},[searchText]);
 const setCollapsed=(ids:string[])=>a.updateUi({['referenceCollapsed:'+id]:ids});
 const setMode=(mode:string)=>a.updateUi({['referenceMode:'+id]:mode,...(mode==='recall'?{inspectorOpen:false}:{})});
 function select(itemId:string,open=true){setMenuTarget(itemId);a.updateUi({referenceSelected:{...(a.ui.referenceSelected||{}),[id]:itemId},selectedTask:null,referenceEditing:{kind:'item',item:{id:itemId}},inspectorKind:'reference',...(open?{inspectorOpen:true}:{})});}
 function editList(){a.updateUi({selectedTask:null,referenceEditing:{kind:'list'},inspectorKind:'reference',inspectorOpen:true});}
 function add(parentId:string|null=null){a.updateUi({selectedTask:null,referenceEditing:{kind:'item',parentId,requestId:Date.now()},inspectorKind:'reference',inspectorOpen:true});}
 function toggle(itemId:string){setCollapsed(collapsed.includes(itemId)?collapsed.filter((item:string)=>item!==itemId):[...collapsed,itemId]);}
 function focus(itemId:string){const at=rows.findIndex((item:Data)=>item.id===itemId);if(at>=0){select(itemId,false);visible.current?.reveal(at,'[data-reference-id="'+CSS.escape(itemId)+'"]');}}
 useEffect(()=>{const itemId=a.ui.referenceTarget?.itemId,key=id+':'+itemId+':'+(a.ui.referenceRevealRequest||0);if(!list||!itemId||revealed.current===key||!index.byId.has(itemId))return;
  if(mode!=='browse'){setMode('browse');return;}const parents=index.ancestors.get(itemId)||[];
  if(parents.some((parent:string)=>collapsed.includes(parent))){setCollapsed(collapsed.filter(parent=>!parents.includes(parent)));return;}
  if(index.archived.has(itemId)&&!showArchived){a.updateUi({['referenceShowArchived:'+id]:true});return;}
  if(searchText)return;const at=rows.findIndex((item:Data)=>item.id===itemId);if(at<0)return;revealed.current=key;select(itemId,false);visible.current?.reveal(at,'[data-reference-id="'+CSS.escape(itemId)+'"]');
 },[id,list,a.ui.referenceTarget?.itemId,a.ui.referenceRevealRequest,mode,collapsed,showArchived,searchText]);
 async function command(action:string,item=target){if(!list||!item)return;const intent=action==='archive'?!item.archived:null;
  try{await operation.submit('referenceLists.update',{id:list.id},{action,itemId:item.id},(fresh:Data)=>{const current=fresh.data.items.find((value:Data)=>value.id===item.id);if(!current)throw new AppError('NOT_FOUND','条目已不存在，请刷新清单。');let patch:Data={};if(action==='archive')patch={archived:intent};else {const siblings=referenceIndex(fresh.data.items).children.get(current.parentId||null)||[],at=siblings.findIndex((value:Data)=>value.id===current.id),direction=action==='up'?-1:1,other=siblings[at+direction];if(!other)throw new AppError('CONFLICT','条目的相邻顺序已变化，请重新选择。');const before=direction<0?siblings[at-2]?.order:other.order,after=direction<0?other.order:siblings[at+2]?.order;patch={order:before==null?after-1:after==null?before+1:(before+after)/2};}return {patch:{items:fresh.data.items.map((value:Data)=>value.id===current.id?{...value,...patch}:value)}};});a.setNotice(action==='archive'?(intent?'已归档条目':'已恢复条目'):'已调整顺序');}catch{}
 }
 const siblings=target?index.children.get(target.parentId||null)||[]:[],targetAt=siblings.findIndex((item:Data)=>item.id===target?.id);
 const rowMenu:any[]=target?[{id:'inspect',label:'查看与编辑',onAction:()=>select(target.id)},{id:'capture',label:'生成任务…',onAction:()=>setCapture(target)},{id:'child',label:'添加子条目…',onAction:()=>add(target.id)},{id:'sep',type:'separator'},{id:'up',label:'上移',disabled:targetAt<=0||operation.saving,onAction:()=>command('up')},{id:'down',label:'下移',disabled:targetAt>=siblings.length-1||operation.saving,onAction:()=>command('down')},{id:'archive',label:target.archived?'恢复条目':'归档条目',disabled:operation.saving||operation.blocked,onAction:()=>command('archive')}]:[{id:'add',label:'添加条目…',onAction:()=>add()}];
 const options:any[]=[{id:'edit',label:'清单设置…',onAction:editList},{id:'expand',label:'展开全部',onAction:()=>setCollapsed([])},{id:'collapse',label:'折叠全部',onAction:()=>setCollapsed(index.rows.filter((item:Data)=>item.hasChildren).map((item:Data)=>item.id))},{id:'sep',type:'separator'},{id:'archived',label:'显示归档条目',checked:showArchived,onAction:()=>a.updateUi({['referenceShowArchived:'+id]:!showArchived})}];
 return <div className="ref-workspace" ref={root}>
  {!(list&&mode==='recall')&&<header className="of-page-heading ref-page-header"><div><h1>{list?.name||'参考清单'}</h1><p className="of-count-caption">{id?index.active.length+' 条参考':lists.filter((value:Data)=>!value.archived).length+' 份清单'}{list?.archived?' · 已归档':''}</p></div><div className="ref-page-actions">{id?<><Button size="small" aria-label="添加条目" title="添加条目" onClick={()=>add()}><Plus size={14}/><span>添加条目</span></Button><DropdownMenu label="清单选项" trigger={<MoreHorizontal size={18}/>} triggerMode="click" variant="text" placement="bottom-end" items={options}/></>:<Button size="small" onClick={()=>setCreate(true)}><Plus size={14}/>新建清单</Button>}</div></header>}
  {error?<><ReferenceLoadError message={error} onRetry={retry}/>{mode==='recall'&&a.unknown&&<Button size="small" onClick={()=>void a.reconcile()}>核对原操作</Button>}</>:!result?<p className="ref-loading">正在读取清单…</p>:!id?<>
   <p className="ref-index-description">用于回忆的提示、可反复选择的点子。决定要做时，再生成任务。</p>
   <div className="ref-list-index" aria-label="参考清单">{lists.filter((value:Data)=>!searchText||(value.name+' '+value.note).toLowerCase().includes(searchText.toLowerCase())).map((value:Data)=><button key={value.id} className={'ref-list-index-row '+(value.archived?'is-archived':'')} onClick={()=>{a.openReference({listId:value.id});a.updateUi({selectedTask:null,referenceEditing:null});}}><BookOpen size={19}/><span><strong>{value.name}</strong><small>{value.note||'暂无说明'}</small></span><span className="ref-list-index-count">{value.activeCount} 条{value.archived?' · 已归档':''}</span><ChevronRight size={16}/></button>)}</div>
   {!lists.length&&<Empty title="还没有参考清单" action={<Button onClick={()=>setCreate(true)}>创建第一份清单</Button>}>把回顾引子、选题或活动点子放在这里。</Empty>}{lists.length>0&&searchText&&!lists.some((value:Data)=>(value.name+' '+value.note).toLowerCase().includes(searchText.toLowerCase()))&&<Empty title="没有找到匹配的清单"/>}
  </>:<>
   {mode==='recall'?<ReferenceRecall loaded={result} onOpen={onOpen} onBrowse={()=>setMode('browse')}/>:<>
    {list.note&&<p className="ref-list-description">{list.note}</p>}
    <div className="ref-modebar"><div role="tablist" aria-label="清单使用方式"><button role="tab" aria-selected onClick={()=>setMode('browse')}>浏览挑选</button><button role="tab" aria-selected={false} onClick={()=>setMode('recall')}>逐项回想</button></div><span>{searchText?'搜索结果':showArchived?'包含归档条目':''}</span></div>
    <ReferenceStatus operation={operation}/>
    <ContextMenu label="参考条目操作" items={rowMenu} onContextMenu={e=>{const itemId=(e.target as HTMLElement).closest<HTMLElement>('[data-reference-id]')?.dataset.referenceId;setMenuTarget(itemId||null);if(itemId)select(itemId,false);}}>
     <div className="ref-outline" role="tree" aria-label="参考条目" onKeyDown={e=>{const row=(e.target as HTMLElement).closest<HTMLElement>('[data-reference-id]');if(!row||e.target!==row)return;const itemId=row.dataset.referenceId!;if(e.key==='F2'||e.key==='Enter'){e.preventDefault();select(itemId);a.updateUi({referenceEditing:{kind:'item',item:{id:itemId},requestId:Date.now()}});return;}const step=outlineStep(rows,itemId,e.key);if(step){e.preventDefault();if(step.toggle)toggle(step.toggle);else if(step.focus)focus(step.focus);}if(e.key==='ArrowRight'&&rows.find((item:Data)=>item.id===itemId)?.expanded){const child=index.children.get(itemId)?.find((item:Data)=>showArchived||!index.archived.has(item.id));if(child){e.preventDefault();focus(child.id);}}}}>
      <VisibleRows ref={visible} rows={rows} estimate={48} render={(item:Data)=>{const childCount=(index.children.get(item.id)||[]).filter((child:Data)=>showArchived||!index.archived.has(child.id)).length,linked=(list.linkedTasks||[]).filter((task:Data)=>task.itemId===item.id&&task.status==='active');return <div id={'reference-'+item.id} data-reference-id={item.id} role="treeitem" aria-level={item.depth+1} aria-selected={selected===item.id} aria-expanded={item.hasChildren?item.expanded:undefined} tabIndex={item.id===(rows.some((value:Data)=>value.id===selected)?selected:rows[0]?.id)?0:-1} className={'ref-outline-row '+(selected===item.id?'is-selected ':'')+(index.archived.has(item.id)?'is-archived ':'')+(item.hasChildren?'is-group':'')} style={{'--depth':item.depth} as React.CSSProperties} onClick={()=>select(item.id)} onFocus={e=>{if(e.target===e.currentTarget&&selected!==item.id)select(item.id,false);}} onDoubleClick={()=>{select(item.id);a.updateUi({referenceEditing:{kind:'item',item:{id:item.id},requestId:Date.now()}});}}>
       {item.hasChildren?<button className="ref-disclosure" aria-label={(item.expanded?'折叠 ':'展开 ')+item.name} aria-expanded={item.expanded} onClick={e=>{e.stopPropagation();toggle(item.id);}}>{item.expanded?<ChevronDown size={14}/>:<ChevronRight size={14}/>}</button>:<span className="ref-leaf-icon"><Lightbulb size={14}/></span>}
       <div className="ref-outline-copy"><strong>{item.name}</strong>{item.note&&<span>{item.note}</span>}</div>
       <span className="ref-outline-meta">{index.archived.has(item.id)?<Archive size={13}/>:childCount>0?childCount+' 项':linked.length>0?linked.length+' 项行动':null}</span>
       <button className="ref-row-capture" aria-label={'生成任务 '+item.name} title="生成任务" onClick={e=>{e.stopPropagation();setCapture(item);}}><Plus size={15}/><span>生成任务</span></button>
      </div>;}}/>
     </div>
    </ContextMenu>
    {!rows.length&&<Empty title={searchText?'没有匹配的条目':index.rows.length?'当前没有可用条目':'还没有参考条目'} action={!searchText?<Button onClick={()=>add()}>添加条目</Button>:undefined}>{searchText?'可在顶部修改搜索条件。':index.rows.length?'可在清单选项中查看归档内容。':'写下一些可以反复参考的提示或点子。'}</Empty>}
   </>}
  </>}
  {create&&<ReferenceListForm onClose={()=>setCreate(false)} onCreated={listId=>{setCreate(false);a.openReference({listId});a.updateUi({referenceEditing:null,selectedTask:null});}}/>}
  {capture&&list&&<CaptureReference list={list} version={result!.versions[list.id]} item={capture} onClose={()=>{setCapture(null);if(capture._returnInspector)a.updateUi({inspectorOpen:true});}} onOpen={onOpen}/>}
 </div>;
}

export function ReferenceDirectory(){
 const a=useApp(),{result,error,retry}=useReferenceData(),lists:Data[]=result?.data.items||[],[create,setCreate]=useState(false),[contextId,setContextId]=useState<string|null>(null),showArchived=!!a.ui.referenceDirectoryArchived,current=a.ui.referenceTarget?.listId,row=lists.find((item:Data)=>item.id===(contextId||current));
 const operation=useReferenceSubmission('reference-directory',()=>{});
 function select(listId:string){setContextId(listId==='__all'?null:listId);a.openReference(listId==='__all'?null:{listId});a.updateUi({selectedTask:null,inspectorKind:'reference',referenceEditing:null});}
 function edit(){if(!row)return;select(row.id);a.updateUi({referenceEditing:{kind:'list',requestId:Date.now()},inspectorOpen:true});}
 async function archive(){if(!row)return;try{await operation.submit('referenceLists.update',{id:row.id},{archived:!row.archived},()=>({patch:{archived:!row.archived}}));a.setNotice(row.archived?'已恢复清单':'已归档清单');}catch{}}
 const items:any[]=[{id:'new',label:'新建参考清单…',onAction:()=>setCreate(true)},...(row?[{id:'open',label:'打开清单',onAction:()=>select(row.id)},{id:'edit',label:'清单设置…',onAction:edit},{id:'add',label:'添加条目…',onAction:()=>{select(row.id);a.updateUi({referenceEditing:{kind:'item',parentId:null},inspectorOpen:true});}},{id:'copy',label:'拷贝名称',onAction:async()=>{await navigator.clipboard.writeText(row.name);a.setNotice('已拷贝名称');}},{id:'copyId',label:'拷贝对象 ID',onAction:async()=>{await navigator.clipboard.writeText(row.id);a.setNotice('已拷贝对象 ID');}},{id:'sep',type:'separator'},{id:'archive',label:row.archived?'恢复清单':'归档清单',disabled:operation.saving||operation.blocked,onAction:archive}]:[])];
 return <div className="of-simple-directory ref-directory">
  <nav className="of-directory-list of-grouped-directory ref-directory-list" aria-label="参考清单目录">
   <button className={'of-directory-all'+(!current?' selected':'')} aria-current={!current?'page':undefined} onClick={()=>select('__all')}><List size={16}/><span className="of-directory-name">所有清单</span><small>{lists.filter(item=>!item.archived).length}</small></button>
   <div className="of-directory-group">
    {error?<ReferenceLoadError message={error} onRetry={retry}/>:<SidebarMenu label="参考清单边栏菜单" items={items} onTarget={node=>{const itemId=node?.dataset.sidebarId||node?.querySelector<HTMLElement>('[data-sidebar-id]')?.dataset.sidebarId;setContextId(itemId||null);}}>
     <div onKeyDown={e=>{if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-sidebar-id]')),at=buttons.indexOf(e.target as HTMLButtonElement),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:Math.min(buttons.length-1,Math.max(0,at+(e.key==='ArrowDown'?1:-1)));e.preventDefault();buttons[next]?.focus();buttons[next]?.click();}}}>
      {lists.filter(item=>showArchived||!item.archived||item.id===current).map(list=><button key={list.id} data-sidebar-id={list.id} aria-label={list.name} aria-current={current===list.id?'page':undefined} className={'of-directory-item'+(current===list.id?' selected':'')+(list.archived?' is-archived':'')} onClick={()=>select(list.id)}><BookOpen size={15}/><span className="of-directory-name">{list.name}</span><small>{list.archived?<Archive size={12}/>:list.activeCount}</small></button>)}
     </div>
    </SidebarMenu>}
   </div>
   <ReferenceStatus operation={operation}/>
  </nav>
  <div className="of-directory-footer"><button aria-label="新建参考清单" title="新建参考清单" onClick={()=>setCreate(true)}><Plus size={17}/></button><DropdownMenu label="参考清单显示设置" trigger={<Settings2 size={16}/>} triggerMode="click" variant="text" placement="top-start" items={[{id:'archives',label:'显示已归档清单',checked:showArchived,onAction:()=>a.updateUi({referenceDirectoryArchived:!showArchived})}]}/></div>
  {create&&<ReferenceListForm onClose={()=>setCreate(false)} onCreated={id=>{setCreate(false);select(id);}}/>}
 </div>;
}
