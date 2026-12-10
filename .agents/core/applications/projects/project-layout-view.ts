import {useCallback,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
const empty={value:{}};
const noop=()=>()=>{};
const snapshot=()=>empty;

/** Keep the requested pixel width while SplitView applies current window constraints. */
export function useProjectPanelWidth(layout:any,key:'objectsWidth'|'filesWidth'){
 const root=useRef<HTMLDivElement>(null),[element,setElement]=useState<HTMLDivElement|null>(null),[extent,setExtent]=useState(0);
 const ref=useCallback((node:HTMLDivElement|null)=>{root.current=node;setElement(node);},[]);
 const state:any=useSyncExternalStore(layout?.subscribe??noop,layout?.getSnapshot??snapshot);
 useLayoutEffect(()=>{if(!element)return;const measure=()=>setExtent(element.clientWidth);measure();const observer=new ResizeObserver(measure);observer.observe(element);return()=>observer.disconnect();},[element]);
 const width=state.value[key];
 return {ref,sizes:width&&extent>0?[width,Math.max(0,extent-width)]:undefined,onSizesChange:(sizes:number[])=>{const total=sizes.reduce((a,b)=>a+b,0),size=root.current?.clientWidth??0;if(total>0&&size>0)layout?.update({[key]:Math.round(size*sizes[0]/total)});}};
}
