import {useEffect,useState} from 'react';
import {remoteCache} from '../api';
import type {TaskTargets} from '../types';

// Building this catalog reads the task archive. Share the SDK's in-flight
// request and short cache but do not start a desktop-wide polling timer.
export function useTaskCatalog(enabled=true) {
  const url=new URL('/api/task-targets',location.origin).href;
  const [attempt,retry]=useState(0);
  const [result,setResult]=useState<{data:TaskTargets|null;error:string|null;loading:boolean}>(
    {data:null,error:null,loading:enabled});
  useEffect(()=>{
    if(!enabled)return;
    let alive=true;
    setResult(previous=>({...previous,loading:true}));
    void remoteCache.refresh(url,attempt>0).then(()=>{
      if(!alive)return;
      const {data,error}=remoteCache.read(url);
      setResult({data,error,loading:false});
    });
    return ()=>{alive=false;};
  },[enabled,url,attempt]);
  return {...result,refresh:()=>retry(n=>n+1)};
}

// Mounted only for the visible page of the Dock's window submenu.
export function WindowDetail({detail,search,fallback}:{detail?:string;search:string;fallback:string}) {
  const params=new URLSearchParams(search);
  const value=detail??params.get('path'), target=params.get('target');
  const catalog=useTaskCatalog(value==null&&!!target);
  return <small>{value??catalog.data?.targets.find(t=>t.key===target)?.label??fallback}</small>;
}
