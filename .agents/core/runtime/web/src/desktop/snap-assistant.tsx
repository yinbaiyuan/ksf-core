import {useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Plus,Search,X} from 'lucide-react';
import {ApplicationIcon} from '../apps/application-icon';
import {apps} from './registry';
import type {AppWindow} from './desktop';
import {cellBounds,nextVacancy,type SnapTarget} from './snap-layout';

export type SnapChoice={appId:string;windowId?:string};
export type Arrangement={groupId:string;windowId:string;target:SnapTarget};
type Props={
  arrangement:Arrangement;
  windows:AppWindow[];
  host:HTMLElement;
  fill:(choice:SnapChoice,target:SnapTarget)=>string|undefined;
  close:()=>void;
};

export function SnapAssistant({arrangement,windows,host,fill,close}:Props){
  const {windowId,groupId,target:{layout,index}}=arrangement;
  const [ids,assign]=useState(() => layout.slots.map((_,i)=>i===index?windowId:null));
  const [selected,select]=useState(()=>ids.indexOf(null));
  const [query,search]=useState(''),[error,report]=useState('');
  const ref=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const gallery=useRef<HTMLDivElement>(null);
  const area=host.getBoundingClientRect();
  useLayoutEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useLayoutEffect(()=>{
    input.current?.focus({preventScroll:true});
    gallery.current?.scrollTo(0,0);
  },[selected]);
  const choose=(choice:SnapChoice)=>{
    const id=fill(choice,{layout,index:selected});
    if(!id){report('暂时无法打开，请选择其他应用');return;}
    const updated=ids.slice();
    updated[selected]=id;
    const next=nextVacancy(updated,selected);
    if(next<0){close();return;}
    assign(updated);select(next);search('');report('');
  };
  const match=query.trim().toLocaleLowerCase();
  const candidates=windows.filter(w=>w.groupId===groupId&&!ids.includes(w.id))
    .sort((a,b)=>Number(a.minimized)-Number(b.minimized)||b.z-a.z);
  const occupied=new Set(ids.map(id=>windows.find(w=>w.id===id)?.appId));
  const choices=apps.flatMap(app=>{
    if(!app.multiInstance&&occupied.has(app.id))return [];
    const local=candidates.filter(w=>w.appId===app.id);
    const available=local.map((w,i)=>({
      app,windowId:w.id,name:w.object?.title||app.name,
      note:(w.minimized?'已最小化':'已打开')+(local.length>1?' · '+(i+1):'')
    }));
    if(!local.length||app.multiInstance){
      const opened=occupied.has(app.id)||local.length>0;
      return [...available,{app,windowId:undefined,name:app.name,note:opened?'新建窗口':''}];
    }
    return available;
  }).filter(c=>(c.name+' '+c.app.name).toLocaleLowerCase().includes(match))
    .sort((a,b)=>Number(!!b.windowId)-Number(!!a.windowId));
  return createPortal(<dialog ref={ref} aria-label="选择应用补位" className="snap-assist"
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    {ids.map((id,i)=>{
      if(id)return null;
      const b=cellBounds({layout,index:i},area);
      const style={top:area.top+b.y,left:area.left+b.x,width:b.width,height:b.height};
      if(i!==selected)return <button key={i} className="snap-empty" style={style}
        aria-label={'为第 '+(i+1)+' 格选择应用'} onClick={()=>{select(i);search('');report('');}}>
        <Plus size={26}/><span>选择应用</span>
      </button>;
      return <section key={i} className="snap-choices" style={style} aria-label={'第 '+(i+1)+' 格'}>
        <header><h2>选择应用</h2><small>{layout.name} · 第 {i+1} 格</small>
          <button aria-label="结束补位" title="结束补位 (Esc)" onClick={close}><X size={18}/></button>
        </header>
        <label className="snap-search"><Search size={16}/><input ref={input} type="search" aria-label="搜索应用或窗口"
          placeholder="搜索应用或窗口" value={query} onChange={e=>{search(e.target.value);report('');}}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&choices.length===1)choose({appId:choices[0].app.id,windowId:choices[0].windowId});}}/></label>
        {error&&<span role="alert">{error}</span>}
        <div ref={gallery} className="snap-apps">
          {choices.map(({app,windowId,name,note})=><button key={windowId??app.id} type="button" title={name+(note?' · '+note:'')}
            onClick={()=>choose({appId:app.id,windowId})}>
            <ApplicationIcon variant="desktop" appId={app.id} manifest={app.release?.manifest}/>
            <span>{name}</span>{note&&<small>{note}</small>}
          </button>)}
          {!choices.length&&<p>没有匹配的应用或窗口</p>}
        </div>
      </section>;
    })}
  </dialog>,document.body);
}
