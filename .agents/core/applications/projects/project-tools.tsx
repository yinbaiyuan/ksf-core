import {MotionIcon} from '@ksf/sdk/motion-icon';
import {useLayoutEffect,useRef,useState,type ReactNode,type Ref} from 'react';
import {useApplicationSDK} from '@ksf/sdk/react';
import {bindTheme} from '@ksf/sdk/theme';
import {StackedTool} from '@ksf/sdk/window-toolbar';
import './toolbar.css';

type Tool = {
 id:'catalog'|'flag'|'refresh'|'lifecycle'; restore?:boolean; label:string; ariaLabel?:string;
 disabled?:boolean; busy?:boolean; pressed?:boolean; onAction:()=>void;
};
export function ProjectTool({tool,compact=false}:{tool:Tool;compact?:boolean}){
 const shortLabel=tool.id==='catalog'?'目录':tool.id==='flag'&&tool.pressed?'撤旗':tool.label.slice(0,2);
 return <StackedTool data-window-action={tool.id} label={compact?shortLabel:tool.label}
  aria-label={tool.ariaLabel??tool.label} title={tool.ariaLabel??tool.label}
  aria-pressed={tool.pressed} aria-busy={tool.busy||undefined}
  disabled={tool.disabled||tool.busy} onClick={tool.onAction}
  artwork={<MotionIcon name={tool.id==='catalog'?'projects':tool.id==='lifecycle'?(tool.restore?'restore':'archive'):tool.id}/>}/>;
}

// Navigation lives outside the application root in the draggable host title bar.
export function ProjectToolRow({children,mode}:{children:ReactNode;mode:'catalog'|'detail'}){
 const sdk=useApplicationSDK(),root=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>root.current?bindTheme(root.current,sdk):undefined,[sdk]);
 return <div ref={root} className="project-tool-row" data-mode={mode}>{children}</div>;
}

export function ProjectDetailToolbar({tools,navigation,historyRef}:{
 tools:Tool[];navigation:ReactNode;historyRef:Ref<HTMLDivElement>;
}){
 const group=useRef<HTMLDivElement>(null);
 const [compact,setCompact]=useState(false);
 useLayoutEffect(()=>{
  const row=group.current!.parentElement!;
  const resize=()=>setCompact(row.clientWidth<=472);
  const observer=new ResizeObserver(resize);
  resize();observer.observe(row);return ()=>observer.disconnect();
 },[]);
 return <ProjectToolRow mode="detail">
  <div className="project-nav-slot" ref={historyRef}/>
  <div className="project-location">{navigation}</div>
  <div className="project-main-tools" ref={group}>
   {tools.map(tool=><ProjectTool key={tool.id} tool={tool} compact={compact}/>)}
  </div>
 </ProjectToolRow>;
}
