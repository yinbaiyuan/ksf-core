import {useEffect,useRef,useState} from 'react';
import './plantuml-preview.css';
export type PlantUMLRender=(code:string)=>Promise<{svg:string;sourceHash:string;layout?:string}>;
export function PlantUMLPreview({code,render,onEditSource}:{code:string;render?:PlantUMLRender;onEditSource?:()=>void}){
 const [picture,setPicture]=useState<{code:string;url:string;hash:string;width:number}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0),[scale,setScale]=useState(1);
 const latestURL=useRef<string|null>(null);
 useEffect(()=>()=>{if(latestURL.current)URL.revokeObjectURL(latestURL.current);},[]);
 useEffect(()=>{
  let live=true;setBusy(true);setError('');
  const timer=setTimeout(()=>{void(async()=>{try{
   if(!render)throw Error('当前窗口尚未连接本机 PlantUML 渲染器。');
   const result=await render(code);if(!live)return;
   const {default:purify}=await import('dompurify');if(!live)return;
   const clean=purify.sanitize(result.svg,{USE_PROFILES:{svg:true,svgFilters:true},FORBID_TAGS:['script','foreignObject','a','image','feImage'],FORBID_ATTR:['onload','onclick']});
   if(!clean.includes('<svg'))throw Error('图形结果无效，原图源保留。');
   const url=URL.createObjectURL(new Blob([clean],{type:'image/svg+xml'}));
   try{
    await new Promise<void>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve();image.onerror=()=>reject(Error('图形图片加载失败，请重试预览。'));image.src=url;});
   }catch(e){URL.revokeObjectURL(url);throw e;}
   if(!live){URL.revokeObjectURL(url);return;}
   if(latestURL.current)URL.revokeObjectURL(latestURL.current);latestURL.current=url;
   const parsed=new DOMParser().parseFromString(clean,'image/svg+xml').documentElement;
   const width=Number.parseFloat(parsed.getAttribute('width')??'')||Number.parseFloat(parsed.getAttribute('viewBox')?.split(/\s+/)[2]??'')||600;
   setPicture({code,url,hash:result.sourceHash,width:Math.max(1,Math.min(4096,width))});setError('');setBusy(false);
  }catch(e){if(live){setError(e instanceof Error?e.message:String(e));setBusy(false);}}})();},300);
  return()=>{live=false;clearTimeout(timer);};
 },[code,render,retry]);
 const stale=!!picture&&picture.code!==code;
 return <section className="plantuml-preview" aria-label="PlantUML 图形预览" data-current={!!picture&&!stale&&!busy&&!error} data-source-hash={picture?.hash}>
  <header className="plantuml-preview-bar"><strong>PlantUML</strong><span className="plantuml-preview-status" role="status">{busy?(stale?'正在更新 · 上次成功图已过期':'正在更新…'):error?(picture?'预览未更新':'预览生成失败'):stale?'上次成功 · 已过期':picture?'预览已更新':'尚无预览'}</span>{onEditSource&&<button type="button" onClick={onEditSource}>编辑图源</button>}{picture&&<div role="group" aria-label="图形缩放">
   <button type="button" aria-label="缩小图形" onClick={()=>setScale(v=>Math.max(.25,(v||1)-.25))}>−</button>
   <button type="button" aria-label="重置图形缩放" onClick={()=>setScale(1)}>{scale?Math.round(scale*100)+'%':'适应'}</button>
   <button type="button" aria-label="放大图形" onClick={()=>setScale(v=>Math.min(4,(v||1)+.25))}>＋</button>
   <button type="button" onClick={()=>setScale(0)}>适应视图</button>
  </div>}</header>
  {error&&<div className="plantuml-preview-error" role="alert"><span>{error} 图源与保存不受影响。{picture?' 下方为上次成功图，已过期。':''}</span><button type="button" onClick={()=>setRetry(v=>v+1)}>重试预览</button></div>}
  {picture?<div className="plantuml-preview-canvas" tabIndex={0} aria-label={stale?'上次成功图，已过期':'图形，可横向滚动'}><img src={picture.url} alt={stale?'上次成功的 PlantUML 图，已过期':'PlantUML 图'} style={scale?{maxWidth:'none',width:`${picture.width*scale}px`}:{maxWidth:'100%',width:'auto'}}/></div>:error?null:<div className="plantuml-preview-empty">{busy?'正在本机生成图形':'编辑图源后可在此查看图形'}</div>}
 </section>;
}
