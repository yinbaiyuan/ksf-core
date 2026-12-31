import {createDOMRenderer,RendererProvider} from '@griffel/react';
import {useHostTheme} from '../components/host-theme';
import {DesktopMigration,AppearanceMigration} from './configuration-settings';
import {useInstanceName} from '../instance-preferences';
import {StorageSettings} from './storage-settings';
import {RuntimeSettingsContent} from './runtime-settings';
import {useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type ReactNode,type RefObject} from 'react';
import {SettingsCategoryIcon,SettingsChevron} from './settings-icons';
import {TextField} from '@ksf/sdk/text-field';
import {Dialog} from '@ksf/sdk/dialog';
import {Button} from '@ksf/sdk/button';
import {InlineAlert} from '@ksf/sdk/inline-alert';
import {View} from '@ksf/sdk/view';
import {AppLayout} from '@ksf/sdk/app-layout';
import {NavigationList} from '@ksf/sdk/navigation-list';
import {ScrollArea} from '@ksf/sdk/scroll-area';
import {Heading,Text} from '@ksf/sdk/typography';
import {WindowContext,useWindowContext} from '@ksf/sdk/window-context';
import {overlays} from '../overlay-coordinator';
import {globalOverlayRoot} from '../overlay-runtime';
import {AppearanceEditor} from './appearance-editor';
import {afterOverlayCommit} from '@ksf/sdk/controllers';
import {reloadParticipants} from '../ui-runtime/reload-participants';
import {createSettingsReloadParticipant} from './settings-reload';
import {PreferenceSwitch,TextPreference} from './settings-preferences';
import {AISettingsContent} from './ai-settings';
import {CommunicationSettingsContent} from './communication-settings';

import {SettingsContext,SettingsGroup,SettingsLink,useSettingsDetail,useSettingsNavigation,type SettingsDetail,type SettingsDraft} from './settings-controls';
import './settings-window.css';

import {Search} from 'lucide-react';
import {Breadcrumb} from '@ksf/sdk/breadcrumb';
import {WindowCloseControl} from '../../../../applications/sdk/src/desktop/window-controls';
import {useUI} from '../internal-ui/provider';
import {categories,supportPages,matchingCategories,type SettingsTab} from './settings-categories';
export type {SettingsTab} from './settings-categories';

const groups=[...new Set(categories.map(item=>item.group))];

function SettingsNavigation({tab,choose,help}:{tab:SettingsTab;help?:()=>void;choose:(next:SettingsTab)=>void}){
 const [query,setQuery]=useState('');
 const matches=matchingCategories(query);
 const searching=!!query.trim();
 const results=useRef<HTMLDivElement>(null);
 return <div className="settings-navigation">
   <TextField type="search" aria-label="查找设置" placeholder="查找设置" prefix={<Search size={16}/>} clearable
     value={query} onValueChange={value=>{setQuery(value);if(results.current)results.current.scrollTop=0;}}
     onKeyDown={e=>{
       if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
       if(e.key==='Enter'&&searching&&matches.length===1){e.preventDefault();choose(matches[0].id);}
       if(e.key==='ArrowDown'){e.preventDefault();results.current?.querySelector('button')?.focus();}
     }}/>
   <ScrollArea ref={results} label="设置分类" className="settings-navigation-scroll">
     {groups.map(group=>{
       const items=matches.filter(item=>item.group===group);
       return items.length?<section key={group} className="settings-navigation-section">
         <Text as="p" size="small" tone="muted">{group}</Text>
         <NavigationList label={group} style={{background:'transparent'}}
           items={items.map(item=>({id:item.id,label:item.name,icon:<SettingsCategoryIcon category={item.id} size={21}/>}))}
           selectedId={tab} onSelect={value=>{const match=items.find(item=>item.id===value);if(match)choose(match.id);}}/>
       </section>:null;
     })}
     {!matches.length&&<div className="settings-no-results" role="status">
       <strong>没有匹配的设置</strong><p>试试「壁纸」「Dock」或「模型」</p>
       <Button onClick={()=>setQuery('')}>显示全部设置</Button>
     </div>}
   </ScrollArea>
   {!searching&&help&&<div className="settings-navigation-footer">
     <Button variant="text" onClick={help}><SettingsCategoryIcon category="quickstart" size={21}/>KSF 手册</Button>
   </div>}
 </div>;
}

function GeneralSettings(){
 const [selected,setSelected]=useState<'user'|'bot'|'storage'|null>(null),navigate=useSettingsNavigation();
 useSettingsDetail(selected,selected==='storage'?'存储管理':selected==='user'?'用户协作设定':'Agent 协作设定',()=>setSelected(null));
 if(selected==='storage')return <StorageSettings/>;
 if(selected)return <TextPreference domain={selected==='user'?'collaboration.user':'collaboration.bot'}/>;
 return <>
  <SettingsGroup title="工作台">
   <TextPreference domain="instance"/>
   <PreferenceSwitch domain="service" label="登录后自动启动 KSF"/>
   <SettingsLink title="存储管理" description="查看整个 KSF 的占用，管理文件、构建和备份" onClick={()=>navigate(()=>setSelected('storage'))}/>
  </SettingsGroup>
  <SettingsGroup title="协作偏好">
   <SettingsLink title="用户协作设定" description="称呼、个人背景和协作偏好" onClick={()=>navigate(()=>setSelected('user'))}/>
   <SettingsLink title="Agent 协作设定" description="助手的角色和工作方式" onClick={()=>navigate(()=>setSelected('bot'))}/>
  </SettingsGroup>
 </>;
}

function PrivacySettings(){
 return <>
  <SettingsGroup title="对话正文" description="关闭后保留历史记录。重新开启时，不会补录关闭期间的对话。">
   <PreferenceSwitch domain="capture" label="归档对话正文"/>
  </SettingsGroup>
  <SettingsGroup title="Agent 路由记录" description="保留任务的分配记录，方便回顾分工。">
   <PreferenceSwitch domain="program" label="记录 Agent 路由安排"/>
  </SettingsGroup>
 </>;
}
export function SettingsWindow({open,onOpenChange,tab,select,dock,desktop,diagnostics,anchor,navigationGuard,onDocumentation}:{open:boolean;onOpenChange:(open:boolean)=>void;tab:SettingsTab;select:(tab:SettingsTab)=>void;dock:ReactNode;desktop:ReactNode;diagnostics:ReactNode;anchor:RefObject<HTMLButtonElement|null>;navigationGuard:RefObject<(action:()=>void)=>void>;onDocumentation?:()=>void}){
 const {resolved}=useUI();
 const theme=useHostTheme(),windowContext=useWindowContext(),root=useRef<HTMLDivElement>(document.body as unknown as HTMLDivElement),panel=useRef<HTMLDivElement>(null),initialFocus=useRef<HTMLElement>(null);
 const sdkWindow=useMemo(()=>({...windowContext,id:'workbench',styleNonce:windowContext.styleNonce??document.querySelector<HTMLMetaElement>('meta[name="ksf-style-nonce"]')?.content,root,overlayHost:globalOverlayRoot(),overlays}),[windowContext]);
 const [narrow,setNarrow]=useState(false),[panelNode,setPanelNode]=useState<HTMLDivElement|null>(null);
 const panelRef=useCallback((node:HTMLDivElement|null)=>{panel.current=node;initialFocus.current=node?.querySelector<HTMLElement>('[aria-current="page"]')??node;setPanelNode(node);},[]);
 useLayoutEffect(()=>{if(!open||!panelNode)return;const node=panelNode,measure=()=>{const next=node.clientWidth<720;if(next&&node.querySelector('aside')?.contains(node.ownerDocument.activeElement))setShowCategories(true);setNarrow(next);},observer=new ResizeObserver(measure);measure();observer.observe(node);return()=>observer.disconnect();},[open,panelNode]);
 const id=useId(),scroll=useRef<HTMLDivElement>(null),focusTargets=useRef(new Map<string,string>()),positions=useRef(new Map<string,number>()),drafts=useRef(new Map<string,SettingsDraft>());
 const instanceName=useInstanceName(),[detail,setDetail]=useState<SettingsDetail|null>(null),[pending,setPending]=useState<(()=>void)|null>(null),[saving,setSaving]=useState(false),[showCategories,setShowCategories]=useState(false),[categoryEpoch,setCategoryEpoch]=useState(0),[savingDrafts,setSavingDrafts]=useState(false),[discarding,setDiscarding]=useState(false),[discardError,setDiscardError]=useState('');
 const confirmationPanel=useRef<HTMLDivElement|null>(null),continuation=useRef<(()=>void)|null>(null);
 const confirmationRef=useCallback((node:HTMLDivElement|null)=>{confirmationPanel.current=node;if(!node&&continuation.current){const action=continuation.current;continuation.current=null;queueMicrotask(action);}},[]);
 const finishNavigation=useCallback((action:(()=>void)|null)=>{continuation.current=action;setPending(null);if(!confirmationPanel.current&&action){continuation.current=null;queueMicrotask(action);}},[]);
 const location=tab+':'+(detail?.key??'root'),locationRef=useRef(location),previousLocation=useRef(location);locationRef.current=location;
 const [,refreshDrafts]=useState(0),draftEpoch=useRef(0),openRef=useRef(open);openRef.current=open;
 useEffect(()=>{if(!open)return;return reloadParticipants.register(createSettingsReloadParticipant('system-settings:'+id,()=>{
  const current=[...drafts.current.values()];return {open:openRef.current,location:locationRef.current,epoch:draftEpoch.current,dirty:current.some(entry=>entry.dirty),busy:current.some(entry=>entry.busy),unresolved:current.some(entry=>!!entry.unresolved)};
 }));},[open,id]);
 const savePosition=useCallback(()=>{if(scroll.current&&scroll.current.clientHeight>0){positions.current.set(locationRef.current,scroll.current.scrollTop);const element=document.activeElement?.closest<HTMLElement>('[data-settings-link]');if(element&&scroll.current.contains(element))focusTargets.current.set(locationRef.current,element.dataset.settingsLink!);}},[]);
 const navigate=useCallback((action:()=>void)=>{savePosition();if([...drafts.current.values()].some(value=>value.dirty||value.busy||value.unresolved))setPending(()=>action);else action();},[savePosition]);
 useEffect(()=>{if(pending&&!saving&&!discarding&&!savingDrafts&&![...drafts.current.values()].some(value=>value.dirty||value.busy||value.unresolved)){finishNavigation(pending);}},[pending,saving,discarding,savingDrafts]);
 useLayoutEffect(()=>{navigationGuard.current=navigate;return()=>{navigationGuard.current=action=>action();};},[navigate,navigationGuard]);
 useLayoutEffect(()=>{if(!open||!narrow||pending)return;const node=panel.current,active=node?.ownerDocument.activeElement??null;if(showCategories){if(node?.querySelector('main')?.contains(active))node.querySelector<HTMLElement>('[aria-current="page"]')?.focus({preventScroll:true});}else if(node?.querySelector('aside')?.contains(active))node.querySelector<HTMLButtonElement>('.settings-detail-path button')?.focus({preventScroll:true});},[open,narrow,showCategories,location,pending]);
 const draft=useCallback((key:string,value:SettingsDraft|null)=>{draftEpoch.current++;if(value)drafts.current.set(key,value);else drafts.current.delete(key);setSaving([...drafts.current.values()].some(item=>item.busy));refreshDrafts(value=>value+1);},[]);
 const context=useMemo(()=>({navigate,detail:setDetail,draft}),[navigate,draft]);
 useLayoutEffect(()=>{if(open&&scroll.current&&scroll.current.clientHeight>0){scroll.current.scrollTop=positions.current.get(location)??0;if(previousLocation.current.startsWith(tab+':')&&previousLocation.current!==location){if(!detail){const key=focusTargets.current.get(location);[...scroll.current.querySelectorAll<HTMLElement>('[data-settings-link]')].find(element=>element.dataset.settingsLink===key)?.focus({preventScroll:true});}else if(!scroll.current.contains(document.activeElement))document.getElementById(id+'-settings-page')?.querySelector<HTMLButtonElement>('.settings-detail-path li:nth-last-child(2) button')?.focus({preventScroll:true});}}previousLocation.current=location;},[open,location,showCategories,tab]);
 useEffect(()=>{if(!open){setDetail(null);setPending(null);setShowCategories(false);drafts.current.clear();}},[open]);
 function choose(next:SettingsTab){if(next===tab&&!detail&&!showCategories)return;navigate(()=>{if(next===tab&&detail)setCategoryEpoch(value=>value+1);setShowCategories(false);select(next);});}
 async function discardChanges(){
  if(discarding||saving||savingDrafts)return;const action=pending;setDiscarding(true);setDiscardError('');
  try{for(const entry of [...drafts.current.values()])if(entry.dirty&&await entry.discard?.()===false){setDiscardError('尚未读回已保存值或仍有未决提交；当前页面已保留。');return;}await afterOverlayCommit();if([...drafts.current.values()].some(entry=>entry.dirty||entry.busy||entry.unresolved)){setDiscardError('仍有未放弃的修改或未决操作，当前页面已保留。');return;}finishNavigation(action);}
  catch(error){setDiscardError(error instanceof Error?error.message:String(error));}
  finally{setDiscarding(false);}
 }
 const close=()=>navigate(()=>onOpenChange(false));
 // The dialog stack captures Escape before it can reach the editor.
 function closeSettings(reason:string){
  if(reason==='escape'){
   const editor=panel.current?.querySelector('.collaboration-document');
   const tool=editor?.querySelector<HTMLButtonElement>('[data-md-view-tool="search"][aria-pressed=true]')
    ??editor?.querySelector<HTMLButtonElement>('[data-md-view-tool="focus"][aria-pressed=true]');
   if(tool&&!tool.disabled){tool.click();tool.focus({preventScroll:true});return false;}
  }
  close();return false;
 }
 const unresolved=[...drafts.current.values()].some(entry=>entry.unresolved);
 const canSave=[...drafts.current.values()].filter(entry=>entry.dirty).every(entry=>!!entry.save);
 async function saveChanges(){
  if(saving||discarding||savingDrafts)return;const action=pending;setSavingDrafts(true);setDiscardError('');
  try{for(const entry of [...drafts.current.values()])if(entry.dirty&&(!entry.save||!await entry.save())){setDiscardError('部分修改尚未保存，请核对当前页面及原提交结果。');return;}await afterOverlayCommit();if([...drafts.current.values()].some(entry=>entry.dirty||entry.busy||entry.unresolved)){setDiscardError('仍有新修改或未决操作，当前页面已保留。');return;}finishNavigation(action);}
  catch(error){setDiscardError(error instanceof Error?error.message:String(error));}finally{setSavingDrafts(false);}
 }
 const category=categories.find(item=>item.id===tab)??supportPages.find(item=>item.id===tab)!;
 const pageTitle=detail?.title??category.name;
 const trail=detail
  ? [...(detail.parent&&!narrow?[{label:category.name,onClick:()=>choose(tab)}]:[]),
     {label:detail.parent??category.name,onClick:()=>navigate(detail.back)}]
  : [{label:'设置',onClick:()=>navigate(()=>setShowCategories(true))}];
 const writing=tab==='instance'&&(detail?.key==='user'||detail?.key==='bot');
 // Fluent icons inject styles when diagnostics first opens. Use the document's
 // original nonce even if Runtime has restarted since the page was loaded.
 const [renderer]=useState(()=>{
   const nonce=typeof document==='undefined'?undefined:document.querySelector<HTMLMetaElement>('meta[name="ksf-style-nonce"]')?.content;
   return createDOMRenderer(undefined,nonce?{styleElementAttributes:{nonce}}:{});
 });
 const navigation=<SettingsNavigation tab={tab} choose={choose} help={onDocumentation?()=>navigate(onDocumentation):undefined}/>;
 const title=<span className="settings-identity">
   <span>系统设置<small title={instanceName}>{instanceName}</small></span>
 </span>;
 return <RendererProvider renderer={renderer}><WindowContext.Provider value={sdkWindow}><View theme={theme==='host-theme-dark'?'dark':'light'} style={{display:'contents'}}><SettingsContext.Provider value={context}>
  <Dialog ref={panelRef} open={open} title={title} showClose={false} onClose={closeSettings} footer={false} centered width={writing?1220:1040} closeOnOutside={false} initialFocus={initialFocus} className="settings-window" data-ksf-theme={theme==='host-theme-dark'?'dark':'light'} data-category={tab} data-settings-theme={theme==='host-theme-dark'?'dark':'light'} data-layout={narrow?'narrow':'wide'} data-navigation={showCategories?'list':'detail'}>
   <View id={id+'-settings-page'} className="settings-frame" data-theme={theme==='host-theme-dark'?'dark':'light'}>
    <div className="ksf-window-heading settings-window-key">
     <WindowCloseControl animate={resolved.animate} label="关闭系统设置" onCloseIntent={close}/>
    </div>
    <AppLayout className="settings-layout" sidebarWidth={236} sidebarLabel="设置分类" sidebar={navigation}>
    <div className="settings-content"><header className="settings-page-heading" data-detail={!!detail}>
     {detail||narrow?<Breadcrumb className="settings-detail-path" label="设置路径"
       separator={<SettingsChevron width={16} height={16} aria-hidden="true"/>}
       items={[...trail,{label:<span role="heading" aria-level={2} title={pageTitle}>{pageTitle}</span>}]}
     />:<>
      <SettingsCategoryIcon category={tab} size={36}/>
      <div><Heading level={2}>{category.name}</Heading><Text as="p" tone="muted">{category.description}</Text></div>
     </>}
    </header><ScrollArea ref={scroll} label={detail?.title??category.name} className="settings-page-scroll" data-writing={writing} tabIndex={writing?-1:0} onScroll={savePosition}>
     {open&&<div key={tab+':'+categoryEpoch} className="settings-page-content">
      {tab==='instance'&&<GeneralSettings/>}
      {tab==='desktop'&&<>{!detail&&<><DesktopMigration/>{dock}</>}{desktop}</>}
      {tab==='appearance'&&<><AppearanceMigration/><AppearanceEditor/></>}
      {tab==='ai'&&<AISettingsContent/>}
      {tab==='communication'&&<CommunicationSettingsContent/>}
      {tab==='privacy'&&<PrivacySettings/>}
      {tab==='runtime'&&<RuntimeSettingsContent/>}
      {tab==='diagnostics'&&<div className="settings-diagnostics"><SettingsGroup title="AI 服务维护"><SettingsLink icon="connection" title="检查连接和默认模型" description="核对 CLI 版本、登录状态及并发上限" onClick={()=>choose('ai')}/><SettingsLink icon="data" title="通用 · 存储管理" description="在存储管理中预估 AI 服务可清理空间" onClick={()=>choose('instance')}/></SettingsGroup>{diagnostics}</div>}
     </div>}
    </ScrollArea></div>
   </AppLayout></View>
  </Dialog>
  <Dialog ref={confirmationRef} open={!!pending} title="保留当前修改？" onClose={()=>{if(discarding||savingDrafts)return false;setPending(null);setDiscardError('');}} closeOnOutside={false} centered description={unresolved?'有提交结果仍待核实。请核对原请求，再处理当前修改。':saving?'正在保存，请等待当前操作结束。':'此页面有尚未保存的修改。放弃后将读取最新已保存设置。'} footer={<>
   <Button disabled={discarding||savingDrafts} onClick={()=>{setPending(null);setDiscardError('');}}>继续编辑</Button>
   <Button tone="danger" disabled={saving||discarding||savingDrafts||unresolved} loading={discarding} onClick={()=>void discardChanges()}>放弃修改</Button>
   {canSave&&<Button variant="solid" tone="primary" loading={savingDrafts} disabled={saving||discarding||unresolved} onClick={()=>void saveChanges()}>保存后继续</Button>}
  </>}>{!canSave&&!unresolved&&<Text as="p">请先在当前设置页保存此修改，再继续。</Text>}{discardError&&<InlineAlert tone="error" heading="当前页面已保留">{discardError}</InlineAlert>}</Dialog>
 </SettingsContext.Provider></View></WindowContext.Provider></RendererProvider>;
}
