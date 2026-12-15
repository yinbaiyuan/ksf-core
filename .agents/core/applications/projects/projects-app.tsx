import {Link} from '@ksf/sdk/link';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {useApplicationSDK} from '@ksf/sdk/react';
import {View} from '@ksf/sdk/view';
import {AppLayout} from '@ksf/sdk/app-layout';
import {ScrollArea} from '@ksf/sdk/scroll-area';
import {projectFlagKey,isProjectFlagged} from './project-flags.js';
import {mergeRecentProjects} from './project-catalog-model.js';
import {catalogProjectHierarchy,flattenCatalogHierarchy} from './project-catalog-hierarchy.js';
import {mergeProjectDiscovery,isNewProject} from './project-discovery.js';
import {ProjectCatalogCard} from './project-catalog-card';
import {ProjectCatalogToolbar} from './project-catalog-toolbar';
import {useWindowContext} from '@ksf/sdk/window-context';
import {Tabs} from '@ksf/sdk/tabs';
import {Button} from '@ksf/sdk/button';
import {TextArea} from '@ksf/sdk/text-area';
import {Dialog} from '@ksf/sdk/dialog';
import {InlineAlert} from '@ksf/sdk/inline-alert';
import {Toast,useFeedback} from '@ksf/sdk/toast';
import {EmptyState} from '@ksf/sdk/empty-state';
import {SaveStatus} from '@ksf/sdk/save-status';
import {Form} from '@ksf/sdk/form';
import {WindowToolbar} from '@ksf/sdk/window-toolbar';
import {SaveController,createSessionSaveAdapter} from '@ksf/sdk/controllers';
import {moveCatalogFocus} from './catalog-navigation';
import {ProjectDetailToolbar} from './project-tools';
import {ArrowLeft} from 'lucide-react';
import {createProjectLayout} from './project-layout.js';
import {createWorkspaceSession} from './workspace-session.js';
import {workspaceProjectKey,workspaceTarget,workspaceContext,projectContentContext} from './workspace-model.js';
import {createProjectLifecycle} from './lifecycle.js';
import {ProjectLifecycleView} from './project-lifecycle-view';
import {createProjectManagement as createLegacyManagement} from './management.js';
import {mergeProjectPlans} from './plan-merge.js';
import {ProjectView} from './project-view';
import {ProjectSwitcher} from './project-switcher';
import {WorkspaceFilesDialog} from './workspace-files-view';
import {FilesView} from './files-view';
import {ReferenceLink} from './references-view';
import {Drawer} from '@ksf/sdk/drawer';
import {Block,Fold,Fields,Markdown,Status,ProjectName} from './project-components';

export function ProjectsApp(){
 const sdk:any=useApplicationSDK();
 const windowContext=useWindowContext();
 const [discovery,setDiscovery]=useState<any>(undefined),[discoveryIssue,setDiscoveryIssue]=useState('');
 const discoveryRequest=useRef<Promise<void>|null>(null);
 const [detailNavigationHost,setDetailNavigationHost]=useState<HTMLDivElement|null>(null);
 const [switcherOpen,setSwitcherOpen]=useState(false);
 const [projects,setProjects]=useState<any[]>([]),[pins,setPins]=useState<string[]>([]),[pinBusy,setPinBusy]=useState(false),[error,setError]=useState(''),[warning,setWarning]=useState(''),[busy,setBusy]=useState(false),[detail,setDetail]=useState<any>(null),[location,setLocation]=useState<any>(workspaceContext()),[recoveryIssue,setRecoveryIssue]=useState(''),[loaded,setLoaded]=useState(false),[recent,setRecent]=useState(false),[closePrompt,setClosePrompt]=useState<((value:boolean)=>void)|null>(null);
 const [flags,setFlags]=useState<string[]>([]),[flagsReady,setFlagsReady]=useState(false),[flagBusy,setFlagBusy]=useState(false);
 const flagRevision=useRef(0),flagJob=useRef<Promise<void>|null>(null),flagRefs=useRef(new Map<string,HTMLButtonElement>());
 const [summaryRefresh,setSummaryRefresh]=useState(0);
 const {items:toastItems,show:showToast,dismiss:dismissToast}=useFeedback({limit:1});
 const [detailStale,setDetailStale]=useState(false),[visits,setVisits]=useState<Record<string,string>>({}),[visitIssue,setVisitIssue]=useState<any>(null);
 const visitJobs=useRef(new Set<Promise<void>>());
 const rememberVisit=useCallback((project:any,visitedAt=new Date().toISOString(),recordRecent=true)=>{let job:Promise<void>;job=sdk.call('preferences.visit',{...project,visitedAt,recordRecent}).then((value:any)=>{if(alive.current){setVisits(previous=>mergeRecentProjects(previous,value.recentProjects));setDiscovery((previous:any)=>mergeProjectDiscovery(previous,value.projectDiscovery));setVisitIssue((issue:any)=>issue?.visitedAt===visitedAt?null:issue);}}).catch((error:any)=>{if(alive.current)setVisitIssue({project,visitedAt,recordRecent,message:error.message});}).finally(()=>visitJobs.current.delete(job));visitJobs.current.add(job);return job;},[sdk]);
 const root=useRef<HTMLDivElement>(null),pinRevision=useRef(0),[pinsReady,setPinsReady]=useState(false),[loadingDetail,setLoadingDetail]=useState(false);
 const catalogSearch=useRef<HTMLInputElement>(null),focusCatalogSearch=useRef(false);
 const [historyHost,setHistoryHost]=useState<HTMLDivElement|null>(null);
 const models=useRef(new Set<any>()),alive=useRef(true),request=useRef(0),listRequest=useRef(0),latest=useRef<any>({}),listRef=useRef<HTMLDivElement>(null),pinRefs=useRef(new Map<string,HTMLButtonElement>());
 const syncDiscovery=useCallback(()=>{
  if(discoveryRequest.current)return discoveryRequest.current;
  const revision=listRequest.current;
  const job:Promise<void>=sdk.call('catalog.discovery').then((value:any)=>{if(!alive.current)return;if(revision===listRequest.current)setProjects(value.projects);setDiscovery((previous:any)=>mergeProjectDiscovery(previous,value.discovery));setDiscoveryIssue('');}).catch((error:any)=>{if(alive.current)setDiscoveryIssue(error.message);}).finally(()=>{if(discoveryRequest.current===job)discoveryRequest.current=null;});
  discoveryRequest.current=job;return job;
 },[sdk]);
 const recovery=useMemo(()=>createWorkspaceSession(sdk,{SaveController,createSessionSaveAdapter,onChange:()=>{if(alive.current)setRecoveryIssue(recovery.getIssue());}}),[sdk]);
 const layout=useMemo(()=>createProjectLayout(sdk),[sdk]);
 const layoutState:any=useSyncExternalStore(layout.subscribe,layout.getSnapshot);
 const register=useCallback((model:any)=>{models.current.add(model);return()=>{models.current.delete(model);};},[]);
 const updateLocation=useCallback((patch:any)=>setLocation((previous:any)=>({...previous,...patch})),[]);
 async function flushModels(){for(const model of models.current){if(model.flush)await model.flush();}return ![...models.current].some(m=>m.hasDrafts?.()||m.isSaving?.());}
 const lifecycle=useMemo(()=>createProjectLifecycle({sdk,hasDrafts:()=>[...models.current].some(m=>m.hasDrafts?.()||m.isSaving?.()),onChanged:async(result:any,name:string)=>{
  await reload(false);
  if(result.paused){
   const current=latest.current.location?.selected,target=workspaceTarget(current);if(target){setDetail(await sdk.call('detail',target));for(const m of models.current)await m.refresh?.();}return;
  }
  const next=result.targets?.find((t:any)=>t.name===name);if(!next){setError('操作已完成，请刷新项目列表核对位置。');return;}
  if(next.scope==='archived'){
   request.current++;setDetail(null);setLocation((v:any)=>({...v,selected:'',pane:'list',scope:'current',query:'',objectPath:null,objectScroll:0}));showToast({heading:`「${result.project?.title||name}」已归档`,tone:'success',duration:3});
  }else{
   const token=++request.current;setLocation((v:any)=>({...v,selected:workspaceProjectKey(next),pane:'detail',scope:'current',objectPath:null,objectScroll:0}));setDetail(null);
   try{const value=await sdk.call('detail',{name:next.name,scope:next.scope});if(alive.current&&token===request.current)setDetail(value);}catch(e:any){setError('项目已恢复，详情暂不可读：'+e.message);}
   showToast({heading:`「${result.project?.title||name}」已恢复`,tone:'success',duration:3});
  }
 }}),[sdk,showToast]);
 const life:any=useSyncExternalStore(lifecycle.subscribe,lifecycle.getSnapshot);
 const choose=useCallback(async(key:string,restore?:any,recordVisit=true)=>{
  if(latest.current.location.selected===key&&latest.current.detail&&latest.current.location.pane==='detail'){updateLocation({pane:restore?.pane??'detail'});return true;}
  if(!lifecycle.dismiss()){setError('归档或恢复回执尚待核对，请先处理原操作。');return false;}
  if(!await flushModels()){setError('当前项目仍有草稿或回执待核对，请在原窗口保存或合并后切换。');return false;}
  const project=workspaceTarget(key);if(!project)return false;
  const token=++request.current;setLoadingDetail(true);setDetailStale(false);setError('');setDetail(null);setLocation((v:any)=>({...v,...(restore??{}),selected:key,pane:restore?.pane??'detail',...(restore?{}:{objectPath:null,objectScroll:0,projectTab:undefined})}));
  try{const result=await sdk.call('detail',project);if(!alive.current||token!==request.current)return false;setDetail(result);if(result.governance?.valid!==false)void rememberVisit({...project,expectedId:result.metadata?.id??null},new Date().toISOString(),recordVisit);return true;}catch(e:any){if(alive.current&&token===request.current)setError('项目读取失败：'+e.message);return false;}finally{if(alive.current&&token===request.current)setLoadingDetail(false);}
 },[sdk,lifecycle,rememberVisit]);
 async function reload(refreshDetail=true){
  if(refreshDetail&&latest.current.location?.selected&&(!lifecycle.dismiss()||!await flushModels())){setError('请先核对保存、草稿或未决回执，再刷新项目。');return;}
  const token=++listRequest.current,pinVersion=pinRevision.current,flagVersion=flagRevision.current;setSummaryRefresh(value=>value+1);setBusy(true);setError('');
  const results=await Promise.allSettled([sdk.call('list'),sdk.call('preferences.read')]);if(!alive.current||token!==listRequest.current)return;
  if(results[0].status==='fulfilled'){setProjects(results[0].value.projects);setWarning((results[0].value.warnings??[]).join('；'));}else setError('项目目录读取失败：'+results[0].reason.message);
  if(pinVersion===pinRevision.current){if(results[1].status==='fulfilled'){const preferences=results[1].value;layout.adopt(preferences);setPins(preferences.pinnedProjects??[]);setVisits(previous=>mergeRecentProjects(previous,preferences.recentProjects));setDiscovery((previous:any)=>mergeProjectDiscovery(previous,preferences.projectDiscovery));setPinsReady(true);}else{setPinsReady(false);setWarning('项目固定设置尚不可读。');}}
  if(flagVersion===flagRevision.current){if(results[1].status==='fulfilled'){setFlags(results[1].value.flaggedProjects??[]);setFlagsReady(true);}else{setFlagsReady(false);setWarning('项目标旗设置尚不可读，请重试。');}}
  setBusy(false);
  void syncDiscovery();
  const target=workspaceTarget(latest.current.location?.selected);if(refreshDetail&&target){const current=++request.current;setLoadingDetail(true);try{const value=await sdk.call('detail',target);if(alive.current&&current===request.current){setDetailStale(false);setDetail(value);if(value.governance?.valid!==false)void rememberVisit({...target,expectedId:value.metadata?.id??null},new Date().toISOString(),false);for(const m of models.current)await m.refresh?.();}}catch(e:any){if(alive.current&&current===request.current){setDetailStale(true);setError('项目原件暂不可读取，暂按只读展示上次内容：'+e.message);}}finally{if(alive.current&&current===request.current)setLoadingDetail(false);}}
 }
 latest.current={location,detail,choose};
 useEffect(()=>{alive.current=true;void(async()=>{const [previous]=await Promise.all([recovery.load(),layout.load()]);const saved=previous?projectContentContext(previous):null;if(!alive.current)return;setLoaded(true);setRecent(!!recovery.getRecent());const search=new URLSearchParams(sdk.getSnapshot().search),name=search.get('project');const key=name?(search.get('scope')==='archived'?'archived:':'current:')+name:saved?.selected;
   if(saved){setLocation(saved);requestAnimationFrame(()=>{if(listRef.current)listRef.current.scrollTop=saved.listScroll;});}
   await reload(false);if(key)await choose(key,saved?.selected===key?saved:undefined,!!name&&saved?.selected!==key);
  })();
  const off=sdk.subscribe(()=>{const search=new URLSearchParams(sdk.getSnapshot().search),name=search.get('project');if(name)void latest.current.choose((search.get('scope')==='archived'?'archived:':'current:')+name);});
  return()=>{alive.current=false;request.current++;listRequest.current++;off();recovery.dispose();layout.dispose();lifecycle.dispose();};
 },[sdk]);
 useEffect(()=>{if(loaded&&windowContext.active)void syncDiscovery();},[loaded,windowContext.active,syncDiscovery]);
 useEffect(()=>{const focus=()=>{if(loaded&&windowContext.active)void syncDiscovery();};window.addEventListener('focus',focus);return()=>window.removeEventListener('focus',focus);},[loaded,windowContext.active,syncDiscovery]);
 useEffect(()=>{if(loaded)recovery.update(projectContentContext(location));},[recovery,loaded,location]);
 useEffect(()=>{
  const node=catalogSearch.current;if(location.pane!=='list'||switcherOpen||!windowContext.active||!focusCatalogSearch.current||!node)return;
  const observer=new MutationObserver(()=>focus());
  const focus=()=>{if(!node.isConnected||node.closest('[inert]'))return;node.focus({preventScroll:true});if(node.ownerDocument.activeElement===node){focusCatalogSearch.current=false;observer.disconnect();}};
  // The switcher keeps its background inert until its close animation ends.
  for(let ancestor:HTMLElement|null=node;ancestor;ancestor=ancestor.parentElement)observer.observe(ancestor,{attributes:true,attributeFilter:['inert']});
  focus();return()=>observer.disconnect();
 },[location.pane,switcherOpen,windowContext.active]);
 useEffect(()=>{
  const prepareClose=async(req:any)=>{
   await Promise.allSettled([...visitJobs.current,...(flagJob.current?[flagJob.current]:[])]);await flushModels();if([...models.current].some(m=>m.isSaving?.()))return {status:'failed',message:'项目仍有保存回执待核对，窗口已保留。'};
   if([...models.current].some(m=>m.hasDrafts?.())){
    if(req.reason!=='close')return {status:'failed',message:'仍有未保存草稿，请先保存或合并后更新界面。'};
    const discard=await new Promise<boolean>(resolve=>setClosePrompt(()=>resolve));setClosePrompt(null);if(!discard)return {status:'cancelled'};
    for(const model of models.current)model.discardDrafts?.();if([...models.current].some(m=>m.hasDrafts?.()))return {status:'failed',message:'草稿尚未处理完成，窗口已保留。'};
   }
   if(!lifecycle.dismiss())return {status:'failed',message:'归档或恢复回执待核对，窗口已保留。'};
   if(!await layout.flush())return {status:'failed',message:'布局设置尚未保存，请重试后关闭。'};
   recovery.update(projectContentContext(latest.current.location));
   if(!await recovery.flush({closed:req.reason==='close'}))return {status:'failed',message:'视图恢复入口未确认保存。'};
   const generation=recovery.getGeneration(),layoutGeneration=layout.getGeneration(),flagGeneration=flagRevision.current;return {status:'ready',validate:()=>alive.current&&!req.signal?.aborted&&!flagJob.current&&flagGeneration===flagRevision.current&&generation===recovery.getGeneration()&&layoutGeneration===layout.getGeneration()&&![...models.current].some(m=>m.hasDrafts?.()||m.isSaving?.())};
  };
  return sdk.onCloseRequest?sdk.onCloseRequest(prepareClose):sdk.onBeforeClose(async()=>{const r=await prepareClose({reason:'close'});return r.status==='ready'&&r.validate?.();});
 },[sdk,recovery,lifecycle,layout]);
 async function pin(project:any){if(pinBusy||!pinsReady)return;pinRevision.current++;setPinBusy(true);try{const key=workspaceProjectKey(project),value=await sdk.call('preferences.pin',{name:project.name,scope:project.scope,pinned:!pins.includes(key)});setPins(value.pinnedProjects);requestAnimationFrame(()=>pinRefs.current.get(key)?.focus({preventScroll:true}));}catch(e:any){setError(e.message);}finally{setPinBusy(false);}}
 async function flag(project:any){
  if(flagJob.current||!flagsReady)return;
  const key=workspaceProjectKey(project),expectedKey=projectFlagKey(project);flagRevision.current++;setFlagBusy(true);
  const job:Promise<void>=sdk.call('preferences.flag',{name:project.name,scope:project.scope,expectedKey,flagged:!isProjectFlagged(project,flags)}).then((value:any)=>{flagRevision.current++;if(alive.current){setFlags(value.flaggedProjects??[]);if(latest.current.location.pane==='list')requestAnimationFrame(()=>{(flagRefs.current.get(key)??catalogSearch.current)?.focus({preventScroll:true});});}}).catch((e:any)=>{if(alive.current)setError('标旗未保存：'+e.message);}).finally(()=>{if(flagJob.current===job)flagJob.current=null;if(alive.current)setFlagBusy(false);});
  flagJob.current=job;await job;
 }
 const target=useMemo(()=>workspaceTarget(location.selected),[location.selected]);
 const hierarchy=catalogProjectHierarchy(projects,{scope:location.scope,query:location.query,pins,flags,flagOnly:location.flagOnly,recent:visits,discovery}),groups=hierarchy.groups;
 const projectCard=(p:any,family?:any)=>{const key=workspaceProjectKey(p);return <ProjectCatalogCard key={key} family={family} refreshKey={summaryRefresh} summaryEnabled={location.pane==='list'&&windowContext.active} project={p} flagged={isProjectFlagged(p,flags)} flagBusy={flagBusy||!flagsReady} onFlag={()=>void flag(p)} flagRef={node=>{if(node)flagRefs.current.set(key,node);else flagRefs.current.delete(key);}} fresh={isNewProject(p,discovery)} pinned={pins.includes(key)} pinBusy={pinBusy||!pinsReady} visitedAt={visits[key]} onOpen={()=>void choose(key)} onPin={()=>void pin(p)} pinRef={node=>{if(node)pinRefs.current.set(key,node);else pinRefs.current.delete(key);}}/>;};
 useLayoutEffect(()=>{
  if(location.pane==='list'&&listRef.current)listRef.current.scrollTop=location.listScroll??0;
 },[location.pane,location.query,location.scope,location.flagOnly]);
 const showCatalog=async()=>{if(!lifecycle.dismiss()||!await flushModels()){setError('请先核对当前保存、草稿或未决回执，再返回项目列表。');return false;}setSummaryRefresh(value=>value+1);focusCatalogSearch.current=true;updateLocation({pane:'list'});void syncDiscovery();return true;};
 const catalog=<View className="project-catalog" role="region" aria-label="项目目录" tabIndex={0}>{recent&&<div className="project-catalog-recovery"><Button variant="text" size="small" onClick={()=>{const previous=recovery.takeRecent();const saved=previous?projectContentContext(previous):null;setRecent(false);if(saved){setLocation(saved);if(saved.selected)void choose(saved.selected,saved,false);}}}>恢复上次关闭的视图</Button></div>}<AppLayout className="project-catalog-body">
  <ScrollArea label="项目目录" style={{height:'100%'}} ref={listRef} onScroll={event=>updateLocation({listScroll:event.currentTarget.scrollTop})}><section role="region" aria-label="项目列表" onKeyDown={moveCatalogFocus}>{(['fresh','pinned','others'] as const).map(group=>groups[group].length>0&&<section key={group} className="project-catalog-group" aria-label={{fresh:'新项目',pinned:'已固定项目',others:'其他项目'}[group]}><header><h2>{{fresh:'新项目',pinned:'已固定项目',others:'其他项目'}[group]}</h2><span className="project-muted">{location.flagOnly?`${flattenCatalogHierarchy(groups[group]).filter(({project}:any)=>isProjectFlagged(project,flags)).length} 个标旗项目 · ${flattenCatalogHierarchy(groups[group]).filter(({project}:any)=>!isProjectFlagged(project,flags)).length} 个层级参照`:group==='fresh'?`${groups[group].reduce((n:number,node:any)=>n+node.freshCount,0)} 个新项目 · 含所属项目`:`${groups[group].reduce((n:number,node:any)=>n+node.count,0)} 个项目${group==='others'?' · 最近访问优先':' · 含子项目'}`}</span></header><div className="project-catalog-grid">{flattenCatalogHierarchy(groups[group]).map(({project,family}:any)=>projectCard(project,family))}</div></section>)}{!hierarchy.matchedCount&&<EmptyState heading={busy?'正在读取项目':location.flagOnly?(location.query.trim()?'暂无匹配的标旗项目':'暂无标旗项目'):'暂无匹配项目'} description={busy?'正在获取项目列表…':location.query.trim()?'试试其他项目名称，或清除当前筛选。':location.flagOnly?'在项目卡片上点亮旗标，就能在这里找到它。':'当前范围内没有项目。'}
  actions={!busy&&(location.query.trim()||location.flagOnly||location.scope!=='all')?<Button onClick={()=>{updateLocation({query:'',flagOnly:false,scope:'all',listScroll:0});catalogSearch.current?.focus();}}>查看全部项目</Button>:undefined}/>}</section></ScrollArea>
 </AppLayout></View>;
 const content=detail&&target?<div className="project-content"><div className="project-business">{detail.governance?<ProjectView layout={layout} key={location.selected} sdk={sdk} project={target} detail={detail} register={register} stale={detailStale} navigationHost={detailNavigationHost} historyHost={historyHost} onProject={(path:string)=>void choose((path.startsWith('档案/项目/')?'archived:':'current:')+path.split('/').at(-2))} location={location} onLocation={updateLocation}/>:<LegacyView layout={layout} key={location.selected} sdk={sdk} project={target} detail={detail} register={register} stale={detailStale}/>}</div></div>:<EmptyState heading={loadingDetail?'正在读取项目':'选择一个项目'} description={error||'查看方案、当前推进和资料与成果。'}/>;
 return <View ref={root} className="ksf-projects project-application"><WindowToolbar layout="stacked" label="项目窗口操作" object={location.pane==='detail'&&detail?{title:detail.title??detail.name??target?.name??'项目'}:undefined} actions={[]}
  navigation={location.pane==='list'?
   <ProjectCatalogToolbar count={hierarchy.count} matchedCount={hierarchy.matchedCount} searching={hierarchy.searching} flagOnly={!!location.flagOnly} onFlagOnly={()=>updateLocation({flagOnly:!location.flagOnly,listScroll:0})} scope={location.scope} query={location.query} onScope={scope=>updateLocation({scope,listScroll:0})} onQuery={query=>updateLocation({query,listScroll:0})} onResults={()=>listRef.current?.querySelector<HTMLButtonElement>('.project-catalog-open:enabled')?.focus()} searchRef={catalogSearch} busy={busy} onRefresh={()=>void reload(false)}/>:
   <ProjectDetailToolbar historyRef={setHistoryHost} navigation={<>
    <div ref={setDetailNavigationHost} className="project-title-navigation-slot" hidden={!detail?.governance||detail.governance.valid===false}/>
    {(!detail?.governance||detail.governance.valid===false)&&<span className="project-title-fallback" title={detail?.title??target?.name}><ProjectName toolbar name={detail?.title??target?.name} shortName={detail?.metadata?.short_name}/></span>}
   </>} tools={[
    {id:'catalog',label:'全部项目',onAction:()=>{setError('');setSwitcherOpen(true);void syncDiscovery();}},
    ...(target?[{id:'flag' as const,label:isProjectFlagged({...target,id:detail?.metadata?.id},flags)?'取消标旗':'标旗项目',
      pressed:isProjectFlagged({...target,id:detail?.metadata?.id},flags),disabled:!detail||!flagsReady||detailStale,busy:flagBusy,
      onAction:()=>void flag({...target,id:detail?.metadata?.id})}]:[]),
    {id:'refresh',label:'刷新',busy,onAction:()=>void reload(true)},
    ...(target?[{id:'lifecycle' as const,restore:target.scope==='archived',label:target.scope==='archived'?'恢复项目':'归档项目',onAction:()=>lifecycle.open({...target,title:detail?.title??target.name})}]:[])
   ]}/>}/>
  <Toast items={toastItems} onDismiss={dismissToast}/>
  {visitIssue&&<InlineAlert tone="warning" heading="项目访问标记尚未确认保存" actions={<Button onClick={()=>void rememberVisit(visitIssue.project,visitIssue.visitedAt,visitIssue.recordRecent)}>重试记录访问</Button>}>{visitIssue.message}</InlineAlert>}
  {discoveryIssue&&<InlineAlert tone="warning" heading="项目层级与新项目提示暂不可用" actions={<Button onClick={()=>void syncDiscovery()}>重新读取</Button>}>项目列表仍可使用。{discoveryIssue}</InlineAlert>}
  {layoutState.issue&&<InlineAlert tone="warning" actions={<Button onClick={()=>void (layoutState.ready?layout.flush():layout.load())}>重试保存布局</Button>}>{layoutState.issue}</InlineAlert>}
  {(error||warning||recoveryIssue)&&<InlineAlert tone={error?'error':'warning'} heading={error?'项目需要处理':'项目提示'} actions={<Button onClick={()=>void reload()}>重新核对</Button>}>{error||warning||recoveryIssue}</InlineAlert>}
  <div className="project-page" hidden={location.pane!=='list'}>{catalog}</div>
  <div className="project-page" hidden={location.pane!=='detail'}>{content}</div>
  <ProjectLifecycleView model={lifecycle} state={life}/>
  <ProjectSwitcher flags={flags} discovery={discovery} refreshKey={summaryRefresh} summaryEnabled={windowContext.active} open={switcherOpen} onClose={()=>setSwitcherOpen(false)} projects={projects} pins={pins} visits={visits} selected={location.selected} busy={loadingDetail} error={error} onSelect={key=>choose(key)} onCatalog={showCatalog}/>
  <Dialog open={!!closePrompt} title="保留或放弃未保存草稿" onClose={()=>{closePrompt?.(false);setClosePrompt(null);}} footer={<><Button onClick={()=>{closePrompt?.(false);setClosePrompt(null);}}>保留窗口和草稿</Button><Button tone="danger" onClick={()=>{closePrompt?.(true);setClosePrompt(null);}}>放弃可放弃的草稿并关闭</Button></>}>保存未通过的内容已保留在当前窗口。回执未知或正在保存的操作须先对账。</Dialog>
 </View>;
}


function LegacyView({layout,sdk,project,detail,register,stale=false}:{layout:any;sdk:any;project:any;detail:any;register:(m:any)=>()=>void;stale?:boolean}){
 const [edit,setEdit]=useState(false),[tab,setTab]=useState('plan'),[filesOpen,setFilesOpen]=useState(false),[fileReference,setFileReference]=useState<any>(null);
 const fileGuard=useRef<any>(null),registerFiles=useCallback((guard:any)=>{fileGuard.current=guard;const off=register(guard);return()=>{if(fileGuard.current===guard)fileGuard.current=null;off();};},[register]);
 const model=useMemo(()=>createLegacyManagement({sdk,headless:true,onPrepare:undefined,docLink:()=>document.createElement('a')}),[sdk]);
 const state:any=useSyncExternalStore(model.subscribe,model.getSnapshot);
 useEffect(()=>{void model.select(project);const off=register({hasDrafts:model.hasDrafts,discardDrafts:model.discardDrafts,flush:async()=>{if(model.getSnapshot().dirty)await model.save();return !model.hasDrafts();},isSaving:()=>model.getSnapshot().busy,refresh:model.reload});return()=>{off();model.dispose();};},[model,register]);
 if(!state.record)return <InlineAlert heading={state.error?'旧格式项目需要核对':'正在读取旧格式项目'} actions={state.error?<Button onClick={()=>void model.reload()}>重试读取</Button>:undefined}>{state.error}</InlineAlert>;
 const fileProject={path:detail.path,metadata:{...detail.metadata,kind:'project',name:detail.title??detail.name}},fileRecord={legacy:true,project:fileProject,documents:[],readOnly:state.readOnly||stale,valid:true};
 const merge=state.dialog?.kind==='compare'?mergeProjectPlans(state.record.plan,state.plan,state.dialog.latest.plan,state.dialog.choices):null;
 return <ScrollArea className="project-page-reader" label="旧格式项目"><header className="project-heading"><h2><ProjectName name={detail.title??detail.name??project.name} shortName={detail.metadata?.short_name}/></h2><SaveStatus status={state.error?'error':state.busy?'saving':state.dirty?'editing':'saved'} message={state.notice}/></header><p className="project-muted">此项目沿用旧格式，阅读时会保留原文件。</p>{state.error&&<InlineAlert tone="error" actions={<Button onClick={()=>void model.compare()}>核对并合并</Button>}>{state.error}</InlineAlert>}<div className="project-legacy-actions"><Button variant="solid" tone="primary" disabled={state.readOnly||stale} onClick={()=>setEdit(v=>!v)}>{edit?'返回阅读':'编辑项目安排'}</Button><Button onClick={()=>{setFileReference({path:detail.path});setFilesOpen(true);}}>查看原文与文件</Button></div>{edit?<Form onCommit={()=>model.save()}><Fields value={state.plan} disabled={state.readOnly||stale} onChange={next=>model.edit((plan:any)=>Object.assign(plan,next))}/><Button type="submit" loading={state.busy}>保存项目安排</Button></Form>:<Tabs label="旧项目内容" value={tab} onValueChange={setTab} items={[{id:'plan',label:'方案',content:<><Markdown text={state.plan.purpose||detail.description}/><Fields value={{scope:state.plan.scope,goals:state.plan.goals,risks:state.plan.risks,decisions:state.plan.decisions}} disabled onChange={()=>{}}/></>},{id:'progress',label:'推进',content:<><Markdown text={state.plan.summary}/>{state.plan.items.map((item:any)=><Block key={item.id} title={item.title}><Status value={item.state}/><p>{item.nextAction||item.description}</p><Fold title="完成条件与原记录"><Fields value={item} disabled onChange={()=>{}}/></Fold></Block>)}{!!detail.tasks?.length&&<Fold title="旧检查点与原记录">{detail.tasks.map((task:any)=><Block key={task.path} title={task.name}><Status value={task.state}/>{task.next?.map((s:any,i:number)=><Markdown key={i} text={s.body} path={task.path}/>)}<Button onClick={()=>{setFileReference({path:task.path});setFilesOpen(true);}}>查看检查点原文</Button></Block>)}</Fold>}</>},{id:'materials',label:'资料与成果',content:<><p>沿原资料与结果入口阅读，不推断正式版本或验收结论。</p><Fold title="原始说明"><Markdown text={detail.body??''}/></Fold>{state.plan.items.flatMap((item:any)=>(item.links??[]).map((path:string)=><p key={item.id+path}><ReferenceLink reference={/^https?:\/\//.test(path)?{url:path}:{path}} onOpen={r=>{setFileReference(r);setFilesOpen(true);}} label={path}/></p>))}</>} ]}/>}
 {merge&&<Dialog open title="核对并合并旧格式项目" onClose={()=>model.dismissDialog()} footer={<Button disabled={!!merge.conflicts.length} onClick={()=>model.applyMerge()}>应用合并草稿</Button>}>{merge.conflicts.map((c:any)=><Block key={c.key} title={c.path.join('.')}><TextArea label="我的修改" value={JSON.stringify(c.mine)??''} readOnly/><TextArea label="最新修改" value={JSON.stringify(c.theirs)??''} readOnly/><Button onClick={()=>model.resolve(c.key,'mine')}>保留我的修改</Button><Button onClick={()=>model.resolve(c.key,'theirs')}>采用最新修改</Button></Block>)}</Dialog>}
 <Drawer open={filesOpen} title="项目资料与原件" size="90%" onClose={async()=>{if(fileGuard.current&&(!await fileGuard.current.flush()||fileGuard.current.hasDrafts()))return false;setFilesOpen(false);}} keepMounted><FilesView layout={layout} sdk={sdk} project={project} record={fileRecord} subject={fileProject} reference={fileReference} register={registerFiles}/></Drawer>

 </ScrollArea>;
}
