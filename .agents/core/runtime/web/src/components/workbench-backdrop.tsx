import {useLayoutEffect} from 'react';
import {useWallpaper} from './wallpaper';
import './workbench-backdrop.css';

export function WorkbenchBackdrop(){
 const {current,ready}=useWallpaper();
 useLayoutEffect(()=>{
  if(!ready)return;
  const root=document.documentElement.style;
  root.setProperty('--workbench-wallpaper','url("'+current.url+'")');
  return ()=>{root.removeProperty('--workbench-wallpaper');};
 },[current,ready]);
 return <div className="workbench-backdrop" data-background={ready?current.id:undefined} aria-hidden="true"/>;
}
