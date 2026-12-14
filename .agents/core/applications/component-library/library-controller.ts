import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {ApplicationSDK} from '@ksf/sdk/application-sdk';
import type {ViewTheme} from '@ksf/sdk/view';
import {useWindowContext} from '@ksf/sdk/window-context';
import {searchComponentRecords,componentContracts} from '@ksf/sdk/component-catalog';
import {catalogItems,componentGroups,type CatalogItem} from './catalog';
import {emptyFilters,hasLibraryFilters,readLibraryRoute,type DetailTab,type LibraryFilters} from './library-model';
import {observeLibraryScrollbars} from './library-scrollbar';
export function useLibraryController(search:URLSearchParams,navigate:ApplicationSDK['navigate']){
 const route=readLibraryRoute(search,catalogItems,componentGroups),context=useWindowContext();
 const root=useRef<HTMLDivElement>(null),content=useRef<HTMLDivElement>(null),drawer=useRef<HTMLDivElement>(null);
 const [theme,setTheme]=useState<ViewTheme|undefined>(),[filters,setFilters]=useState<LibraryFilters>(emptyFilters),[narrow,setNarrow]=useState(false),[directoryOpen,setDirectoryOpen]=useState(false),[focusContent,setFocusContent]=useState(false);
 const [expanded,setExpanded]=useState<readonly string[]>(route.group?[route.group.id]:[]),[filteredExpanded,setFilteredExpanded]=useState<readonly string[]|null>(null);
 const [width,setWidth]=useState(1080),[height,setHeight]=useState(720),[sidebarWidth,setSidebarWidth]=useState(222);
 const filtering=hasLibraryFilters(filters);
 useEffect(()=>{const host=context.root?.current;if(host&&context.active&&context.enabled)return observeLibraryScrollbars(host);},[context.root,context.active,context.enabled]);
 const matching=useMemo(()=>!filtering?catalogItems:searchComponentRecords(filters.query,{includePlanned:true,limit:catalogItems.length,library:filters.library||undefined,kind:filters.kind||undefined}).filter(i=>filters.availability==='all'||Boolean(i.available)===(filters.availability==='available')),[filters,filtering]);
 const matchingIds=useMemo(()=>new Set(matching.map(i=>i.id)),[matching]);
 const groups=useMemo(()=>componentGroups.map(g=>({...g,items:g.items.filter(i=>matchingIds.has(i.id))})).filter(g=>g.items.length),[matchingIds]);
 useLayoutEffect(()=>{const element=root.current;if(!element)return;let prior:boolean|undefined;const measure=()=>{setWidth(element.clientWidth);setHeight(element.clientHeight);
 element.style.setProperty('--library-height',element.clientHeight+'px');const next=element.clientWidth<=660;if(next===prior)return;prior=next;setNarrow(next);setDirectoryOpen(false);};measure();const observer=new ResizeObserver(measure);observer.observe(element);return()=>observer.disconnect();},[]);
 // Reconcile the auto-opened branch before rendering either pane. An effect
 // would mount the new gallery with the old directory and render it twice.
 const groupId=route.group?.id;
 const [automatic,setAutomatic]=useState(groupId);
 if(groupId!==automatic){
   setAutomatic(groupId);
   const next=expanded.filter(value=>value!==automatic);
   if(groupId&&!next.includes(groupId))next.push(groupId);
   setExpanded(next);
 }
 // Keep return positions inside the current window. Lazy previews can resize above the opener.
 const back=useRef<{group?:string;filters:LibraryFilters;top:number;label:string|null;offset:number}|null>(null);
 useLayoutEffect(()=>{
   const host=content.current,view=host?.ownerDocument.defaultView;
   if(!host||!view)return;
   const saved=back.current;
   if(route.item||!saved||saved.group!==route.group?.id||saved.filters!==filters){
     host.scrollTop=0;
     return;
   }
   back.current=null;
   let frame=0,focused=false;
   const restore=()=>{
     const target=saved.label?Array.from(host.querySelectorAll<HTMLElement>('button[aria-label]')).find(n=>n.getAttribute('aria-label')===saved.label):null;
     if(target&&!focused){target.focus({preventScroll:true});focused=true;}
     const offset=target?target.getBoundingClientRect().top-host.getBoundingClientRect().top:0;
     host.scrollTop=target?host.scrollTop+offset-saved.offset:saved.top;
   };
   const schedule=()=>{if(!frame)frame=view.requestAnimationFrame(()=>{frame=0;restore();});};
   const resize=new view.ResizeObserver(schedule);
   const watch=()=>{const gallery=host.querySelector('.component-gallery');if(gallery)resize.observe(gallery);schedule();};
   const observer=new view.MutationObserver(watch);
   observer.observe(host,{childList:true,subtree:true});watch();restore();
   const events=['pointerdown','wheel','keydown','touchstart'];
   const stop=()=>{observer.disconnect();resize.disconnect();view.cancelAnimationFrame(frame);view.clearTimeout(timer);
     for(const event of events)host.removeEventListener(event,stop,true);};
   const timer=view.setTimeout(stop,2200);
   for(const event of events)host.addEventListener(event,stop,{capture:true,passive:true});
   return stop;
 },[route.section,route.item?.id,route.group?.id,route.tab,filters]);
 useLayoutEffect(()=>{if(!focusContent)return;const panel=drawer.current;const finish=()=>{if(panel?.getClientRects().length)return;if(context.active&&context.enabled)content.current?.focus({preventScroll:true});setFocusContent(false);};const observer=new ResizeObserver(finish);if(panel)observer.observe(panel);finish();return()=>observer.disconnect();},[focusContent,context.active,context.enabled]);
 useEffect(()=>{if(route.legacy)navigate({section:'catalog',study:null,group:null,item:null,tab:null,example:null},true);},[route.legacy,navigate]);
 const updateFilter=useCallback(<K extends keyof LibraryFilters>(key:K,value:LibraryFilters[K])=>{setFilters(old=>({...old,[key]:value}));setFilteredExpanded(null);},[]);
 const resetFilters=useCallback(()=>{setFilters({...emptyFilters});setFilteredExpanded(null);},[]);
 const resetFacetFilters=useCallback(()=>{setFilters(old=>({...old,availability:'all',library:'',kind:''}));setFilteredExpanded(null);},[]);
 const go=useCallback((parameters:Parameters<ApplicationSDK['navigate']>[0])=>{if(narrow&&directoryOpen){setFocusContent(true);setDirectoryOpen(false);}navigate(parameters);},[navigate,narrow,directoryOpen]);
 const overview=useCallback(()=>go({section:'catalog',group:null,item:null,tab:null,example:null,study:null}),[go]);
 const selectItem=useCallback((item:CatalogItem,example?:string)=>{
   const host=content.current,focused=host?.ownerDocument.activeElement;
   if(host&&!route.item)back.current={group:route.group?.id,filters,top:host.scrollTop,
     label:focused&&host.contains(focused)?focused.getAttribute('aria-label'):null,
     offset:focused?focused.getBoundingClientRect().top-host.getBoundingClientRect().top:0};
   go({section:item.available?.section??'catalog',group:null,item:item.available?null:item.id,tab:null,example:example??null,study:null});
 },[go,filters,route.item,route.group?.id]);
 const selectGroup=useCallback((id:string|null)=>go({section:'catalog',group:id,item:null,tab:null,example:null,study:null}),[go]);
 return {inventory:{groups:componentGroups.length,items:catalogItems.length,available:catalogItems.filter(i=>i.available).length,examples:componentContracts.reduce((n,c)=>n+c.examples.length,0)},route,root,content,drawer,theme,setTheme,filters,updateFilter,resetFilters,resetFacetFilters,filtering,matching,matchingIds,groups,narrow,directoryOpen,setDirectoryOpen,width,height,sidebarWidth,resizeSidebar:(sizes:number[])=>setSidebarWidth(Math.max(198,Math.min(420,Math.round(width*sizes[0]/100)))),
  expandedIds:filtering?(filteredExpanded??groups.map(g=>g.id)):expanded,
  setExpandedIds:(ids:string[])=>filtering?setFilteredExpanded(ids):setExpanded(ids),overview,selectItem,selectGroup,
  setTab:(tab:DetailTab)=>navigate({tab}),setExample:(example:string)=>navigate({example}),showUsage:(example:string)=>navigate({tab:'usage',example}),
 };
}
export type LibraryController=ReturnType<typeof useLibraryController>;
