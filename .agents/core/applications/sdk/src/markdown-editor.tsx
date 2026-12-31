import {forwardRef,lazy,Suspense,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Bold,Italic,Strikethrough,Code2,List,ListOrdered,ListTodo,Quote,Undo2,Redo2,Link2,Table2,ImagePlus,Search,PanelRight,Maximize2,Minimize2,ChevronDown,Minus,Braces,Ellipsis,Heading,X} from 'lucide-react';
import {Button} from './button';
import {markdownToolbar} from './markdown/toolbar';
import type {ToolbarAction} from './toolbar';
import {ToggleGroup} from './toggle-group';
import {DropdownMenu,type MenuItem} from './dropdown-menu';
import {InlineAlert} from './inline-alert';
import {useWindowContext} from './window-context';
import {createMarkdownEngine,type MarkdownEngine,type EditorResources} from './markdown/engine';
import {formatState,runCommand,type MarkdownCommand} from './markdown/commands';
import {imageMarkup,outline} from './markdown/model';
import './markdown/editor.css';
const Preview=lazy(()=>import('./markdown/preview').then(m=>({default:m.MarkdownPreview})));
export type MarkdownEditorMode='live'|'source'|'split'|'preview';
export type MarkdownEditorResources=EditorResources;
export type MarkdownEditorAction=ToolbarAction;
export interface MarkdownEditorHandle{
 focus():void;
 getSelection():{from:number;to:number;text:string}|null;
 insertText(text:string):boolean;
 scrollToHeading(key:string):void;
}
export interface MarkdownEditorProps{
 documentId:string;
 value:string;
 onChange:(value:string)=>void;
 mode?:MarkdownEditorMode;
 defaultMode?:MarkdownEditorMode;
 onModeChange?:(mode:MarkdownEditorMode)=>void;
 readOnly?:boolean;
 layout?:'flow'|'pane';
 label?:string;
 placeholder?:string;
 resources?:MarkdownEditorResources;
 onSaveRequest?:()=>void;
 onCompositionChange?:(active:boolean)=>void;
 onPendingResourcesChange?:(pending:boolean)=>void;
 /** Optional document actions displayed below the editor, never in the editing toolbar. */
 actions?:readonly MarkdownEditorAction[];
 /** Legacy document-action slot displayed below the editor. */
 toolbarExtra?:ReactNode;
 /** Collapse lower priority actions into one menu when the editor is narrow. */
 toolbarOverflow?:'wrap'|'menu';
 heading?:ReactNode;
 styleNonce?:string;
 className?:string;
}
type Upload={id:string;file:File;alt:string;state:'queued'|'uploading'|'error';error?:string;controller:AbortController;generation:number};
const modes:[MarkdownEditorMode,string][]=[['live','即时'],['source','源码'],['split','分栏'],['preview','阅读']];
const formats:[MarkdownCommand,string,typeof Bold][]=[['bold','加粗',Bold],['italic','斜体',Italic],['strike','删除线',Strikethrough],['code','行内代码',Code2],['bullet','无序列表',List],['ordered','有序列表',ListOrdered],['task','待办项',ListTodo],['quote','引用',Quote],['codeblock','代码块',Braces],['rule','分隔线',Minus],['link','插入链接',Link2],['table','插入表格',Table2]];
const collapseFormats=markdownToolbar(formats.map(([id])=>id));
const selectedMark:Partial<Record<MarkdownCommand,string>>={bold:'StrongEmphasis',italic:'Emphasis',strike:'Strikethrough',code:'InlineCode'};

export const MarkdownEditor=forwardRef<MarkdownEditorHandle,MarkdownEditorProps>(function MarkdownEditor(props,ref){
 const windowContext=useWindowContext();
 const {documentId,value,onChange,readOnly=false,layout='flow',label='Markdown正文',placeholder='开始写作，或粘贴 Markdown 内容……',resources,toolbarExtra,styleNonce,className=''}=props;
 const nonce=styleNonce??windowContext.styleNonce;
 const [ownMode,setOwnMode]=useState<MarkdownEditorMode>(props.defaultMode??'live'),mode=props.mode??ownMode;
 const [outlineOpen,setOutlineOpen]=useState(false),[focus,setFocus]=useState(false),[width,setWidth]=useState(1000),[revision,setRevision]=useState(0),[error,setError]=useState(''),[uploads,setUploads]=useState<Upload[]>([]),[paste,setPaste]=useState<{markdown:string;anchor:string;generation:number}|null>(null),[mobilePane,setMobilePane]=useState<'edit'|'preview'>('edit');
 const [incoming,setIncoming]=useState<string|null>(null),[pendingAction,setPendingAction]=useState<string|null>(null);
 // Resource generation changes when a save toggles readOnly or replaces text.
 // Only the action token (cleared on document changes) owns the pending UI.
 const actionLock=useRef<symbol|null>(null),formatFocused=useRef(false),[activeViewTool,setActiveViewTool]=useState('search');
 const queue=useRef(Promise.resolve()),focusHeight=useRef(0),converting=useRef(new Set<string>()),[convertingCount,setConvertingCount]=useState(0);
 const frame=useRef<HTMLDivElement>(null),root=useRef<HTMLDivElement>(null),host=useRef<HTMLDivElement>(null),searchHost=useRef<HTMLDivElement>(null),preview=useRef<HTMLDivElement>(null),fileInput=useRef<HTMLInputElement>(null),engine=useRef<MarkdownEngine|null>(null),latest=useRef(props),generation=useRef(0),mounted=useRef(true),jobs=useRef(new Map<string,Upload>()),previewScroll=useRef(0),toolbarActive=useRef<string|null>(null),[activeTool,setActiveTool]=useState('undo');latest.current=props;
 const {toolbarOverflow='menu'}=props;
 const singleRow=toolbarOverflow==='menu';
 const compactViews=singleRow&&width<390, compactModes=singleRow&&width<295;
 const controls=useRef<HTMLDivElement>(null);
 const [controlWidth,setControlWidth]=useState(264);
 useLayoutEffect(()=>{
  const node=controls.current;
  if(!singleRow||!node)return;
  const measure=()=>setControlWidth(node.offsetWidth);
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(node);
  return ()=>observer.disconnect();
 },[singleRow,compactViews,compactModes]);
 const collapsed=useMemo(()=>singleRow?collapseFormats(width,controlWidth):new Set<string>(),
  [singleRow,width,controlWidth]);
 const headings=useMemo(()=>outlineOpen?outline(value):[],[value,outlineOpen]);
 const hasEdit=mode!=='preview'&&(mode!=='split'||width>=900||mobilePane==='edit'),hasPreview=mode==='preview'||mode==='split'&&(width>=900||mobilePane==='preview');
 const composing=!!engine.current?.composing;
 const documentActions=useMemo(()=>props.actions?.map(action=>({
  ...action,disabled:action.disabled||pendingAction!==null,
  onAction:async()=>{
   if(actionLock.current)return;
   const lock=Symbol(action.id);
   actionLock.current=lock;setPendingAction(action.id);
   try{return await action.onAction();}
   finally{
    if(actionLock.current===lock){
     actionLock.current=null;
     if(mounted.current)setPendingAction(null);
    }
   }
  },
 })),[props.actions,pendingAction]);
 const disabled=readOnly||mode==='preview'||!!engine.current?.composing;
 const format=engine.current?formatState(engine.current.view):{heading:0,selected:new Set<string>(),undo:false,redo:false};
 function changeMode(next:MarkdownEditorMode){if(engine.current?.composing)return;if(preview.current)previewScroll.current=preview.current.scrollTop;if(props.mode===undefined)setOwnMode(next);props.onModeChange?.(next);}
 function cancelUpload(id:string){const job=jobs.current.get(id);job?.controller.abort();jobs.current.delete(id);engine.current?.anchors.delete(id);if(mounted.current)setUploads([...jobs.current.values()]);}
 function cancelAll(){queue.current=Promise.resolve();for(const job of jobs.current.values())job.controller.abort();jobs.current.clear();engine.current?.anchors.clear();if(mounted.current)setUploads([]);}
 function command(id:MarkdownCommand){const e=engine.current;if(!e||disabled&&id!=='search')return;setError('');runCommand(e.view,id);if(id!=='search')e.view.focus();}
 function insert(text:string,anchor?:string){const e=engine.current;if(!e||e.composing||latest.current.readOnly)return false;const pos=anchor?e.anchors.get(anchor):null;if(anchor&&!pos?.valid)return false;
  const range=e.view.state.selection.main;e.view.dispatch({changes:{from:pos?.pos??range.from,to:pos?.pos??range.to,insert:text},scrollIntoView:true,userEvent:'input.insert'});return true;
 }
 async function runUpload(job:Upload){
  const e=engine.current,handler=latest.current.resources?.uploadImage;if(!e||!handler||jobs.current.get(job.id)!==job||job.generation!==generation.current||latest.current.readOnly)return;
  if(!e.anchors.get(job.id)?.valid)e.anchors.set(job.id,{pos:e.view.state.selection.main.head,valid:true});
  job.controller=new AbortController();job.state='uploading';job.error='';setUploads([...jobs.current.values()]);
  try{const signal=job.controller.signal;let onAbort:()=>void=()=>{};const aborted=new Promise<never>((_,reject)=>{onAbort=()=>reject(new DOMException('已取消','AbortError'));signal.addEventListener('abort',onAbort,{once:true});});const result=await Promise.race([handler(job.file,{signal}),aborted]).finally(()=>signal.removeEventListener('abort',onAbort));
   if(!mounted.current||job.controller.signal.aborted||job.generation!==generation.current||latest.current.readOnly||jobs.current.get(job.id)!==job)return;
   const markup='\n\n'+imageMarkup(result.href,job.alt||result.alt||job.file.name)+'\n\n';
   if(!insert(markup,job.id))throw Error('原插入位置已不可用，请重新选择位置后重试。');cancelUpload(job.id);
  }catch(issue){if(job.controller.signal.aborted||!mounted.current||job.generation!==generation.current)return;job.state='error';job.error=issue instanceof Error?issue.message:String(issue);setUploads([...jobs.current.values()]);}
 }
 function enqueue(job:Upload){queue.current=queue.current.then(()=>runUpload(job));}
 function addFiles(files:File[],position?:number){
  const e=engine.current;if(!e||latest.current.readOnly||e.composing)return;
  if(!latest.current.resources?.uploadImage){setError('当前应用未提供图片导入，请先配置素材目录或使用图片链接。');return;}
  for(const file of files){if(!['image/png','image/jpeg','image/gif','image/webp'].includes(file.type)||file.size>20*1024*1024){setError('支持 PNG、JPEG、GIF、WebP 图片，每张不超过20 MiB。');continue;}
   const id=crypto.randomUUID(),job:Upload={id,file,alt:file.name.replace(/\.[^.]+$/,''),state:'queued',controller:new AbortController(),generation:generation.current};jobs.current.set(id,job);latest.current.onPendingResourcesChange?.(true);e.anchors.set(id,{pos:position??e.view.state.selection.main.head,valid:true});setUploads([...jobs.current.values()]);enqueue(job);
  }
 }
 function pasteEvent(event:ClipboardEvent){
  const files=Array.from(event.clipboardData?.files??[]).filter(f=>f.type.startsWith('image/'));if(files.length){event.preventDefault();addFiles(files);return true;}
  const text=event.clipboardData?.getData('text/plain')??'',html=event.clipboardData?.getData('text/html')??'';
  if(!text.includes('\t')&&!/<table[\s>]/i.test(html))return false;
  event.preventDefault();const e=engine.current;if(!e)return true;const id=crypto.randomUUID(),g=generation.current;e.anchors.set(id,{pos:e.view.state.selection.main.head,valid:true});converting.current.add(id);setConvertingCount(converting.current.size);latest.current.onPendingResourcesChange?.(true);
  void import('./markdown/clipboard').then(m=>m.clipboardTable(html,text)).then(result=>{
   if(!mounted.current||g!==generation.current||latest.current.readOnly)return;
   if(result?.lossy){latest.current.onPendingResourcesChange?.(true);setPaste({markdown:result.markdown,anchor:id,generation:g});return;}
   insert(result?'\n\n'+result.markdown+'\n':text,id);e.anchors.delete(id);
  }).catch(issue=>{if(mounted.current&&g===generation.current){setError((issue as Error).message+' 原粘贴内容未写入，请重新粘贴纯文本。');e.anchors.delete(id);}}).finally(()=>{converting.current.delete(id);if(mounted.current&&g===generation.current)setConvertingCount(converting.current.size);});return true;
 }
 function engineOptions(){return {text:latest.current.value,documentId,nonce:latest.current.styleNonce??windowContext.styleNonce,readOnly:!!latest.current.readOnly,live:(latest.current.mode??mode)==='live',resources:latest.current.resources,searchHost:searchHost.current??undefined,onEdit:(text:string)=>{latest.current.onChange(text);},onUpdate:()=>{if(mounted.current)setRevision(r=>r+1);},onSave:()=>latest.current.onSaveRequest?.(),onComposition:(active:boolean)=>{latest.current.onCompositionChange?.(active);if(mounted.current)setRevision(r=>r+1);},onExternalConflict:(text:string)=>{if(mounted.current)setIncoming(text);},onPaste:pasteEvent,onDrop:(event:DragEvent)=>{const files=Array.from(event.dataTransfer?.files??[]).filter(f=>f.type.startsWith('image/'));if(!files.length)return false;event.preventDefault();const view=engine.current?.view,at=view?.posAtCoords({x:event.clientX,y:event.clientY});addFiles(files,at??undefined);return true;}};}
 useEffect(()=>{mounted.current=true;generation.current++;actionLock.current=null;setPendingAction(null);setUploads([]);queue.current=Promise.resolve();setIncoming(null);setPaste(null);converting.current.clear();setConvertingCount(0);if(!host.current)return;engine.current=createMarkdownEngine(host.current,engineOptions());engine.current.view.contentDOM.setAttribute('aria-label',label);engine.current.view.contentDOM.setAttribute('data-placeholder',placeholder);setRevision(r=>r+1);const notify=props.onPendingResourcesChange;
  return()=>{generation.current++;mounted.current=false;cancelAll();notify?.(false);latest.current.onCompositionChange?.(false);engine.current?.destroy();engine.current=null;};
 },[documentId]);
 useEffect(()=>{const e=engine.current;if(!e)return;if(value!==e.text){generation.current++;cancelAll();setPaste(null);converting.current.clear();setConvertingCount(0);e.setText(value);}},[value]);
 useEffect(()=>{engine.current?.configure({...engineOptions(),live:mode==='live'});if(readOnly){generation.current++;cancelAll();setPaste(null);converting.current.clear();setConvertingCount(0);}},[mode,readOnly,resources,nonce]);
 useEffect(()=>{props.onPendingResourcesChange?.(uploads.length>0||!!paste||convertingCount>0||incoming!==null);},[uploads.length,!!paste,convertingCount,incoming,props.onPendingResourcesChange]);
 useLayoutEffect(()=>{if(!root.current)return;const observer=new ResizeObserver(entries=>setWidth(entries[0].contentRect.width));observer.observe(root.current);return()=>observer.disconnect();},[]);
 useLayoutEffect(()=>{const node=root.current,chrome=node?.querySelector<HTMLElement>('.ksf-md-chrome');if(!node||!chrome)return;const fit=()=>{const rect=chrome.getBoundingClientRect(),button=chrome.querySelector<HTMLElement>('[data-md-view-tool=search]')?.getBoundingClientRect();node.style.setProperty('--ksf-md-chrome-height',rect.height+'px');node.style.setProperty('--ksf-md-search-right',Math.max(0,Math.min(button?rect.right-button.right:0,rect.width-Math.min(400,rect.width)))+'px');};fit();const observer=new ResizeObserver(fit);observer.observe(chrome);return()=>observer.disconnect();},[]);
 useLayoutEffect(()=>{const toolbar=root.current?.querySelector('.ksf-md-toolbar');if(!toolbar)return;const buttons=Array.from(toolbar.querySelectorAll<HTMLButtonElement>('[data-md-tool]:not(:disabled)'));if(!buttons.some(b=>b.dataset.mdTool===activeTool)&&buttons[0]){const next=buttons.find(b=>b.dataset.mdTool==='more')??buttons[0];setActiveTool(next.dataset.mdTool!);if(formatFocused.current)next.focus();}},[mode,readOnly,revision,collapsed]);
 useLayoutEffect(()=>{const node=root.current,holder=frame.current;if(!focus||!node||!holder)return;const scope=windowContext.contentHost??windowContext.root?.current??holder.parentElement;if(!scope)return;holder.style.height=(focusHeight.current||node.getBoundingClientRect().height)+'px';let containing:HTMLElement|null=node.parentElement;
  while(containing){const s=getComputedStyle(containing);if(s.transform!=='none'||s.perspective!=='none'||s.filter!=='none'||/(?:layout|paint|strict|content)/.test(s.contain))break;containing=containing.parentElement;}
  const fit=()=>{const r=scope.getBoundingClientRect(),base=containing?.getBoundingClientRect();Object.assign(node.style,{position:'fixed',left:(r.left-(base?.left??0))+'px',top:(r.top-(base?.top??0))+'px',width:r.width+'px',height:r.height+'px',right:'auto',bottom:'auto'});};fit();const observer=new ResizeObserver(fit);observer.observe(scope);window.addEventListener('resize',fit);return()=>{observer.disconnect();window.removeEventListener('resize',fit);holder.style.removeProperty('height');for(const key of ['position','left','top','width','height','right','bottom'])node.style.removeProperty(key);};},[focus,windowContext.contentHost]);
 useLayoutEffect(()=>{if(hasPreview&&preview.current)preview.current.scrollTop=previewScroll.current;},[hasPreview,documentId]);
 function jump(key:string){const h=(outlineOpen?headings:outline(engine.current?.text??value)).find(h=>h.key===key),e=engine.current;if(!h)return;if(hasEdit&&e){e.view.dispatch({selection:{anchor:h.from},scrollIntoView:true});e.view.focus();}preview.current?.querySelector('[data-md-heading="'+CSS.escape(key)+'"]')?.scrollIntoView({block:'start'});}
 useImperativeHandle(ref,()=>({focus(){engine.current?.view.focus();},getSelection(){const v=engine.current?.view;if(!v)return null;const r=v.state.selection.main;return {from:r.from,to:r.to,text:v.state.sliceDoc(r.from,r.to)};},insertText:insert,scrollToHeading:jump}));
 const headingItems:MenuItem[]=Array.from({length:7},(_,i)=>({id:'h'+i,label:i?`${i}级标题`:'正文',checked:format.heading===i,disabled,onAction:()=>command(`heading-${i}`)}));

 const tool=(id:string,label:string,Icon:typeof Bold,onAction:()=>void,off=false,pressed?:boolean)=><Button key={id} title={label} data-md-tool={id} aria-label={label} aria-pressed={pressed} tabIndex={activeTool===id?0:-1} disabled={off} size="medium" variant={pressed?'soft':'text'} wave={false} icon={<Icon size={16} aria-hidden="true"/>} onMouseDown={e=>e.preventDefault()} onClick={onAction}/>;
 const viewTools=[{id:'search',label:'查找与替换',Icon:Search,pressed:engine.current?.searchOpen??false,action:()=>{if(engine.current?.searchOpen){engine.current.closeSearch();return;}if(mode==='preview')changeMode('source');command('search');}},{id:'outline',label:outlineOpen?'收起大纲':'打开大纲',Icon:PanelRight,pressed:outlineOpen,action:()=>setOutlineOpen(v=>!v)},{id:'focus',label:focus?'退出专注编辑':'专注编辑',Icon:focus?Minimize2:Maximize2,pressed:focus,action:()=>{if(!focus)focusHeight.current=root.current?.getBoundingClientRect().height??0;setFocus(v=>!v);}}];
 const viewControls=<div ref={controls} className="ksf-md-view-controls">{!compactModes&&<ToggleGroup label="Markdown显示模式" value={mode} options={modes.map(([value,label])=>({value,label}))} size="small" disabled={composing} onValueChange={value=>changeMode(value as MarkdownEditorMode)}/>}{!compactViews&&<div className="ksf-md-view-tools" role="toolbar" aria-label="Markdown视图工具" onFocusCapture={event=>{const id=(event.target as HTMLElement).closest<HTMLElement>('[data-md-view-tool]')?.dataset.mdViewTool;if(id)setActiveViewTool(id);}} onKeyDown={event=>{if(event.nativeEvent.isComposing)return;if(event.key==='Escape'){event.preventDefault();engine.current?.view.focus();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));if(!buttons.length)return;event.preventDefault();const index=buttons.indexOf(event.target as HTMLButtonElement),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;buttons[next]?.focus();}}>{viewTools.map(({id,label,Icon,pressed,action})=><Button key={id} title={label} data-md-view-tool={id} aria-label={label} aria-pressed={pressed} tabIndex={activeViewTool===id?0:-1} disabled={composing} size="small" variant={pressed?'soft':'text'} wave={false} icon={<Icon size={15} aria-hidden="true"/>} onMouseDown={event=>event.preventDefault()} onClick={action}/>)}</div>}</div>;
 const history:[MarkdownCommand,string,typeof Bold,boolean][]=[
  ['undo','撤销',Undo2,disabled||!format.undo],['redo','重做',Redo2,disabled||!format.redo]
 ];
 const insertImage=()=>fileInput.current?.click();
 const imageDisabled=disabled||!resources?.uploadImage;
 const more:MenuItem[]=[];
 if(collapsed.has('heading'))more.push({id:'heading',label:'段落样式',icon:<Heading size={15}/>,items:headingItems,disabled});
 for(const [id,label,Icon] of formats)if(collapsed.has(id))
  more.push({id,label,icon:<Icon size={15}/>,disabled,selected:format.selected.has(selectedMark[id]??''),onAction:()=>command(id)});
 if(collapsed.has('image'))more.push({id:'image',label:'插入图片',icon:<ImagePlus size={15}/>,disabled:imageDisabled,onAction:insertImage});
 if(compactViews){
  more.push({id:'views',type:'separator'});
  if(compactModes)more.push({id:'mode',label:'显示模式',items:modes.map(([id,label])=>({id,label,checked:mode===id,disabled:composing,onAction:()=>changeMode(id)}))});
  for(const {id,label,Icon,action,pressed} of viewTools)
   more.push({id,label,icon:<Icon size={15}/>,selected:pressed,onAction:action});
 }
 const formatToolbar=<div key="format" className="ksf-md-toolbar" role="toolbar" aria-label="Markdown格式" onFocusCapture={event=>{formatFocused.current=true;const id=(event.target as HTMLElement).closest<HTMLElement>('[data-md-tool]')?.dataset.mdTool;if(id){toolbarActive.current=id;setActiveTool(id);}}} onBlurCapture={event=>{if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget as Node))formatFocused.current=false;}} onKeyDown={event=>{
   if(event.nativeEvent.isComposing||(event.target as Element).closest('[role="menu"]'))return;const list=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-md-tool]:not(:disabled)'));
   if(event.key==='Escape'){event.preventDefault();engine.current?.view.focus();return;}
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const at=list.indexOf(event.target as HTMLButtonElement),next=event.key==='Home'?0:event.key==='End'?list.length-1:(at+(event.key==='ArrowRight'?1:-1)+list.length)%list.length;list[next]?.focus();
  }}>
   {history.map(([id,label,Icon,off])=>tool(id,label,Icon,()=>command(id),off))}
   <span className="ksf-md-tool-separator"/>
   {!collapsed.has('heading')&&<>
    <DropdownMenu label="段落样式" variant="text" trigger={<>{format.heading?'H'+format.heading:'正文'}<ChevronDown size={12}/></>} triggerProps={{'data-md-tool':'heading',tabIndex:activeTool==='heading'?0:-1} as any} items={headingItems} disabled={disabled}/>
    <span className="ksf-md-tool-separator"/>
   </>}
   {formats.map(([id,title,Icon])=>!collapsed.has(id)&&tool(id,title,Icon,()=>command(id),disabled,selectedMark[id]?format.selected.has(selectedMark[id]!):undefined))}
   {!collapsed.has('image')&&tool('image','插入图片',ImagePlus,insertImage,imageDisabled)}
   {more.length>0&&<DropdownMenu label="更多" triggerMode="click" variant="text"
    trigger={<Ellipsis size={16} aria-hidden="true"/>} items={more} disabled={disabled&&!compactViews}
    triggerProps={{title:'更多','data-md-tool':'more',tabIndex:activeTool==='more'?0:-1} as any}/>}
  </div>;
 return <div ref={frame} className="ksf-md-editor-host" data-layout={layout}><div ref={root} className={`ksf-md-editor ${className}`} data-layout={layout} data-focused={focus||undefined} aria-label={label+'工作区'} onKeyDown={event=>{if(event.key==='Escape'&&focus&&!event.defaultPrevented&&!event.nativeEvent.isComposing&&!(event.target as Element).closest('[role="menu"]'))setFocus(false);}}>
  {props.heading&&<h2 className="ksf-md-title">{props.heading}</h2>}
  <div className="ksf-md-chrome" data-overflow={toolbarOverflow}>{formatToolbar}{viewControls}<div ref={searchHost} className="ksf-md-search-host"/></div>
  <input ref={fileInput} hidden type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp" aria-label="选择插入图片" onChange={event=>{addFiles(Array.from(event.target.files??[]));event.target.value='';}}/>
  {error&&<InlineAlert tone="error" heading="编辑操作未完成">{error}<Button variant="text" size="small" onClick={()=>setError('')}>收起</Button></InlineAlert>}
  {incoming!==null&&<InlineAlert tone="warning" heading="组合输入期间收到其他正文">当前输入已保留，请核对后选择。<details><summary>查看外部正文</summary><pre>{incoming}</pre></details><Button size="small" onClick={()=>{latest.current.onChange(engine.current?.text??value);setIncoming(null);}}>保留当前输入</Button><Button size="small" onClick={()=>{if(engine.current?.composing||readOnly)return;engine.current?.setText(incoming);latest.current.onChange(incoming);setIncoming(null);}}>采用外部正文</Button></InlineAlert>}
  {uploads.length>0&&<div className="ksf-md-uploads" aria-label="图片导入">{uploads.map(job=><div key={job.id}><span>{job.file.name}</span><label>替代文字<input aria-label={'图片替代文字：'+job.file.name} value={job.alt} onChange={event=>{job.alt=event.target.value;setUploads([...jobs.current.values()]);}}/></label><span role="status">{job.state==='error'?job.error:job.state==='queued'?'等待导入…':'正在导入…'}</span>{job.state==='error'&&<Button size="small" onClick={()=>enqueue(job)}>重试</Button>}<Button size="small" variant="text" onClick={()=>cancelUpload(job.id)}>取消</Button></div>)}</div>}
  {paste&&<div className="ksf-md-paste"><strong>此表格含合并单元格或换行，转换后需要核对</strong><pre>{paste.markdown}</pre><Button size="small" onClick={()=>{if(paste.generation===generation.current&&insert('\n\n'+paste.markdown+'\n',paste.anchor)){engine.current?.anchors.delete(paste.anchor);setPaste(null);}}}>采用转换结果</Button><Button size="small" variant="text" onClick={()=>{engine.current?.anchors.delete(paste.anchor);setPaste(null);}}>取消粘贴</Button></div>}
  {mode==='split'&&width<900&&<div className="ksf-md-mobile-switch" role="group" aria-label="窄窗分栏切换"><Button size="small" aria-pressed={mobilePane==='edit'} onClick={()=>setMobilePane('edit')}>编辑</Button><Button size="small" aria-pressed={mobilePane==='preview'} onClick={()=>setMobilePane('preview')}>预览</Button></div>}
  <div className="ksf-md-body" data-split={mode==='split'&&width>=900||undefined}>
   <div ref={host} className="ksf-md-source" hidden={!hasEdit} onKeyDown={event=>{if(event.key==='F10'&&event.altKey){event.preventDefault();root.current?.querySelector<HTMLButtonElement>('[data-md-tool]:not(:disabled)')?.focus();}if(event.key==='Escape'&&focus&&!event.defaultPrevented&&!event.nativeEvent.isComposing){setFocus(false);}}}/>
   {hasPreview&&<div ref={preview} className="ksf-md-reading" tabIndex={0} aria-label="Markdown阅读" onScroll={event=>{previewScroll.current=event.currentTarget.scrollTop;}}><Suspense fallback={<p role="status">正在准备阅读…</p>}><Preview value={value} resources={resources} nonce={nonce}/></Suspense></div>}
   {outlineOpen&&<aside className="ksf-md-outline" aria-label="文档大纲"><header><strong>大纲</strong><Button size="small" variant="text" aria-label="收起文档大纲" icon={<X size={14}/>} onClick={()=>setOutlineOpen(false)}/></header>{headings.length?headings.map(h=><button key={h.key} type="button" style={{paddingInlineStart:8+(h.level-1)*10}} onClick={()=>jump(h.key)}>{h.text}</button>):<p>添加标题后在这里跳转。</p>}</aside>}
  </div>
  {(!!documentActions?.length||toolbarExtra)&&<div className="ksf-md-document-actions" role="group" aria-label="文档操作" aria-busy={pendingAction!==null}>{documentActions?.map(action=><Button key={action.id} size="small" variant="text" disabled={action.disabled} onClick={()=>{void Promise.resolve(action.onAction()).catch(issue=>setError(issue instanceof Error?issue.message:String(issue)));}}>{action.label}</Button>)}{toolbarExtra}</div>}
 </div></div>;
});
