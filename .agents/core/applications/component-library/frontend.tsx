import {MotionIcon} from '@ksf/sdk/motion-icon';
import {lazy,Suspense,useLayoutEffect,useState} from 'react';
import type {ApplicationSDK} from '@ksf/sdk/application-sdk';
import {mountReact} from '@ksf/sdk/react';
import {WindowToolbar} from '@ksf/sdk/window-toolbar';
import {Button} from '@ksf/sdk/button';
import {DropdownMenu} from '@ksf/sdk/dropdown-menu';
import {ToggleGroup} from '@ksf/sdk/toggle-group';
import {View} from '@ksf/sdk/view';
import {AppLayout} from '@ksf/sdk/app-layout';
import {ScrollArea} from '@ksf/sdk/scroll-area';
import {SplitView} from '@ksf/sdk/split-view';
import {Drawer} from '@ksf/sdk/drawer';
import {Skeleton} from '@ksf/sdk/skeleton';

import {CatalogPage} from './catalog-page';
import {CatalogNavigation} from './catalog-navigation';
import {useLibraryController} from './library-controller';
import './style.css';
import './detail.css';
import './preview.css';
import './workspace.css';
import './collections.css';
import './showcase.css';
import './book.css';
import {ManualTools,type LibraryPage} from './manual-tools';
const IconLibrary=lazy(()=>import('./icon-library'));
const DesignManual=lazy(()=>import('./design-manual'));
const ComponentDetail=lazy(()=>import('./component-detail').then(m=>({default:m.ComponentDetail})));
function ComponentLibrary({search,navigate}:{search:URLSearchParams;navigate:ApplicationSDK['navigate']}){
 const c=useLibraryController(search,navigate),item=c.route.item;
 const [page,setPage]=useState<LibraryPage>(()=>search.get('section')==='icons'?'icons':'catalog');
 const [iconsHidden,hideIcons]=useState(false);
 const [toolWidth,setToolWidth]=useState(0);
 const switchPage=(next:LibraryPage)=>{
   if(c.narrow)c.setDirectoryOpen(false);
   if(next===page&&!expanded)return;
   setPage(next);focusMode(false);
   c.content.current?.scrollTo({top:0});
 };
 const [directoryVisible,setDirectoryVisible]=useState(true);
 const [focusId,focusOn]=useState<string>();
 const expanded=!!item && focusId===item.id && c.route.tab==='preview';
 const focusMode=(enabled:boolean)=>focusOn(enabled?item?.id:undefined);
 useLayoutEffect(()=>{focusOn(undefined);},[item?.id,c.route.tab,c.narrow]);
 const directoryShown=c.narrow?c.directoryOpen:directoryVisible&&!expanded;
 const [toolbar,setToolbar]=useState<HTMLDivElement|null>(null),[toolbarMode,setToolbarMode]=useState<'full'|'compact'|'tight'>('full');
 useLayoutEffect(()=>{if(!toolbar)return;let frame=0,previous:string|undefined;
  const measure=()=>{setToolWidth(toolbar.clientWidth);const next=toolbar.clientWidth<495?'tight':toolbar.clientWidth<660?'compact':'full';if(next===previous)return;previous=next;const restore=toolbar.querySelector('.library-theme-controls')?.contains(toolbar.ownerDocument.activeElement);setToolbarMode(next);
   if(restore){cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>toolbar.querySelector<HTMLElement>('.library-theme-controls input:checked,.library-theme-controls button')?.focus({preventScroll:true}));}};
  measure();const observer=new ResizeObserver(measure);observer.observe(toolbar);return()=>{observer.disconnect();cancelAnimationFrame(frame);};
 },[toolbar]);
 const themes=[{value:'system',label:'跟随系统',icon:"monitor"},{value:'light',label:'浅色',icon:"sun"},{value:'dark',label:'深色',icon:"moon"}] as const,currentTheme=themes.find(theme=>theme.value===(c.theme??'system'))!;
 const selectTheme=(value:string)=>c.setTheme(value==='system'?undefined:value as 'light'|'dark');
 return <div ref={c.root} className="component-library-shell"><View theme={c.theme} className="component-library" style={{height:'100%'}} data-focused-preview={expanded||undefined}>
  <WindowToolbar layout="stacked" label="组件库工具栏" actions={[]} navigation={<div ref={setToolbar} className="library-window-controls ksf-theme" data-ksf-theme={c.theme} data-fit={toolbarMode}>
   {page==='icons'?<Button className="library-directory-command" variant="text" wave={false} icon={<MotionIcon name="directory" size={16}/>} aria-label={(c.narrow?c.directoryOpen:!iconsHidden)?'收起图标列表':'显示图标列表'} aria-pressed={c.narrow?c.directoryOpen:!iconsHidden} onClick={()=>c.narrow?c.setDirectoryOpen(v=>!v):hideIcons(v=>!v)}/>:<Button className="library-directory-command"  style={page==='catalog'?undefined:{visibility:'hidden'}} variant="text" wave={false} icon={<MotionIcon name="directory" size={16}/>} aria-label={directoryShown?'收起组件目录':'显示组件目录'} aria-pressed={directoryShown} onClick={()=>{if(expanded){focusMode(false);setDirectoryVisible(true);}else if(c.narrow)c.setDirectoryOpen(v=>!v);else setDirectoryVisible(v=>!v);}}/>}
   <ManualTools page={page} onPage={switchPage} width={toolWidth}/>
   <div className="library-theme-controls">
    {toolbarMode!=='full'?<DropdownMenu label={'外观：'+currentTheme.label} placement="bottom-end" triggerMode="click" trigger={<><MotionIcon name={currentTheme.icon} size={16}/>{toolbarMode!=='tight'&&<><span>外观：{currentTheme.label}</span><MotionIcon name="expand" size={14}/></>}</>} triggerProps={{className:'library-theme-command',variant:'text',wave:false}} items={themes.map(theme=>({id:theme.value,label:theme.label,icon:<MotionIcon name={theme.icon} size={16}/>,checked:currentTheme.value===theme.value,onAction:()=>selectTheme(theme.value)}))}/>
    :<ToggleGroup label="外观模式" value={c.theme??'system'} onValueChange={selectTheme} options={themes.map(theme=>({value:theme.value,label:theme.label,icon:<MotionIcon name={theme.icon} size={16}/>}))}/>}
   </div>
  </div>}/>
  <AppLayout className="library-layout" data-manual={page==='catalog'?undefined:page}>
   {page==='icons'?<Suspense fallback={<Skeleton active rows={5}/>}><IconLibrary narrow={c.narrow} hidden={iconsHidden} open={c.directoryOpen} onClose={()=>c.setDirectoryOpen(false)}/></Suspense>:page!=='catalog'?<ScrollArea ref={c.content} label="组件库正文" className="component-library-content library-scroll-area">
    <Suspense fallback={<Skeleton active rows={5}/>}>
      <DesignManual key={page} page={page} onPage={switchPage} selectedId={item?.id} onOpen={entry=>{setPage('catalog');c.selectItem(entry)}}/>
    </Suspense>
   </ScrollArea>:<SplitView className={`library-split${c.narrow?' is-narrow':''}`} sizes={[c.sidebarWidth,Math.max(1,c.width-c.sidebarWidth)]} defaultSizes={[222,Math.max(1,c.width-222)]} onSizesChange={c.resizeSidebar} collapsed={c.narrow||!directoryShown?['directory']:[]} collapseButtons="hidden" panels={[
    {id:'directory',label:'组件目录',minSize:198,maxSize:420,collapsible:true,content:<aside className="library-sidebar" aria-label="组件目录">{!c.narrow&&<CatalogNavigation browsing={page==='catalog'} onBrowse={()=>switchPage('catalog')} controller={c}/>}</aside>},
    {id:'content',label:'组件展示',minSize:360,content:<ScrollArea ref={c.content} label="组件库正文" className="component-library-content library-scroll-area">
    {item?<Suspense fallback={<div role="status" aria-label="加载组件详情"><Skeleton active rows={4}/></div>}><ComponentDetail key={item.id} item={item} tab={c.route.tab} onTab={c.setTab} exampleId={c.route.exampleId} onExample={c.setExample} onShowUsage={c.showUsage} theme={c.theme} expanded={expanded} onExpand={focusMode} onOverview={c.overview} onGroup={c.selectGroup}/></Suspense>:<CatalogPage controller={c} inlineSearch={c.narrow||!directoryVisible}/>}
   </ScrollArea>},
   ]}/>}
  </AppLayout>
  {page==='catalog'&&<Drawer className="library-directory-drawer" ref={c.drawer} open={c.narrow&&c.directoryOpen} title="组件目录" side="start" size={320} footer={false} onClose={()=>c.setDirectoryOpen(false)}><CatalogNavigation browsing={page==='catalog'} onBrowse={()=>switchPage('catalog')} controller={c} showHeading={false}/></Drawer>}
 </View></div>;
}
export function mount(container:HTMLElement,sdk:ApplicationSDK){container.classList.add('component-library-mount');
 const view=mountReact(ComponentLibrary,container,sdk);
 // The host restores the component, tab and example from the window route.
 // Playground values are local simulations, never pending application writes.
 const unregister=sdk.onCloseRequest?.(()=>{
  const search=sdk.getSnapshot().search;
  return {status:'ready',validate:()=>container.isConnected&&sdk.getSnapshot().search===search};
 });
 return {dispose(){unregister?.();view.dispose();container.classList.remove('component-library-mount');}};}
