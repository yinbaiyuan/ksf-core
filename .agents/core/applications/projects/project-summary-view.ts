import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useApplicationSDK} from '@ksf/sdk/react';
import {projectSummaryLoader} from './project-summary-loader.js';

// Both catalog cards and switcher rows share the same identity-aware cache.
export function useProjectSummary(project:any,{enabled=true,refreshKey=0,container='.project-catalog-card',rootMargin='120px 0px'}={}){
 const sdk=useApplicationSDK(),loader=useMemo(()=>projectSummaryLoader(sdk),[sdk]),element=useRef<HTMLElement|null>(null);
 const anchor=useCallback((node:HTMLElement|null)=>{element.current=node;},[]);
 const [progress,setProgress]=useState<any>(()=>loader.peek(project));
 useEffect(()=>{
  setProgress(loader.peek(project));if(!enabled)return;
  let unwatch:(()=>void)|null=null;
  const observe=(visible:boolean)=>{if(visible&&!unwatch)unwatch=loader.watch(project,refreshKey,setProgress);else if(!visible&&unwatch){unwatch();unwatch=null;}};
  const target=element.current?.closest(container);if(!target)return;
  if(typeof IntersectionObserver==='undefined'){observe(true);return()=>unwatch?.();}
  const observer=new IntersectionObserver(entries=>observe(entries.some(entry=>entry.isIntersecting)),{rootMargin});
  observer.observe(target);return()=>{observer.disconnect();unwatch?.();};
 },[loader,project,refreshKey,enabled,container,rootMargin]);
 return {anchor,progress,summary:project.id&&progress.value?.projectId!==project.id?null:progress.value,retry:()=>loader.retry(project)};
}
