import {useEffect,useRef,useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {Dialog} from '@ksf/sdk/dialog';
import {Button} from '@ksf/sdk/button';
import {SearchField} from '@ksf/sdk/search-field';
import {ScrollArea} from '@ksf/sdk/scroll-area';
import {InlineAlert} from '@ksf/sdk/inline-alert';
import {projectSwitchGroups} from './project-switcher-model.js';
import {workspaceProjectKey} from './workspace-model.js';
import {isProjectFlagged} from './project-flags.js';
import {isNewProject} from './project-discovery.js';
import {ProjectCatalogCard} from './project-catalog-card';

export function ProjectSwitcher({open,onClose,projects,pins,flags=[],visits,selected,busy,error,onSelect,onCatalog,discovery,refreshKey=0,summaryEnabled=true}:{open:boolean;onClose:()=>void;projects:any[];pins:string[];flags?:string[];visits:any;selected:string;busy:boolean;error:string;onSelect:(key:string)=>Promise<boolean>;onCatalog:()=>Promise<boolean>;discovery?:any;refreshKey?:number;summaryEnabled?:boolean}){
 const [query,setQuery]=useState(''),list=useRef<HTMLDivElement>(null),scroll=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(open)setQuery('');},[open]);
 useEffect(()=>{if(scroll.current)scroll.current.scrollTop=0;},[query,open]);
 const groups=projectSwitchGroups(projects,{pins,visits,selected,query,combineCurrent:true});
 const count=projects.filter(p=>p.scope==='current').length;
 return <Dialog className="project-switcher-dialog" open={open} title={<span className="project-switcher-heading">切换项目<span>{count} 个项目</span></span>} width={620} centered onClose={()=>{if(busy)return false;onClose();}} footer={<>
  <Button className="project-switcher-catalog" variant="text" icon={<ArrowLeft size={16}/>} disabled={busy} onClick={async()=>{if(await onCatalog())onClose();}}>返回全部项目</Button>
  <span className="project-switcher-keys" aria-hidden="true">↑ ↓ 选择 · Enter 打开</span>
 </>}>
  <div className="project-switcher">
   <div className="project-switcher-search"><SearchField aria-label="查找项目" placeholder="搜索项目…" size="small" value={query} onValueChange={setQuery} autoFocus onKeyDown={event=>{if(event.key==='ArrowDown'&&!event.nativeEvent.isComposing){event.preventDefault();list.current?.querySelector<HTMLButtonElement>('[data-project-switch-target]:not(:disabled)')?.focus();}}}/></div>
   {error&&<div className="project-switcher-error"><InlineAlert tone="error">{error}</InlineAlert></div>}
   <ScrollArea ref={scroll} className="project-switcher-scroll" label="可切换项目">
    <div ref={list} onKeyDown={event=>{
     if(event.nativeEvent.isComposing||!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
     const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-project-switch-target]:not(:disabled)')],index=buttons.indexOf(event.target as HTMLButtonElement);if(index<0)return;
     event.preventDefault();buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowDown'?1:-1)))]?.focus();
    }}>{groups.map(group=><section className="project-switcher-group" key={group.id}>
     <h3>{group.label}<span>{group.items.length}</span></h3>
     <ul aria-label={group.label}>{group.items.map(project=>{const key=workspaceProjectKey(project);return <ProjectSwitchRow key={key} project={project} flagged={isProjectFlagged(project,flags)} current={key===selected} fresh={isNewProject(project,discovery)} busy={busy} visitedAt={visits[key]} refreshKey={refreshKey} enabled={open&&summaryEnabled} onSelect={async()=>{if(await onSelect(key))onClose();}}/>;})}</ul>
    </section>)}</div>
    {!groups.length&&<div className="project-switcher-empty"><p>{query.trim()?'没有匹配的项目':'暂无可切换项目'}</p><span>{query.trim()?'试试项目名称或简介中的其他关键词':'归档项目可在全部项目页面查看'}</span></div>}
   </ScrollArea>
  </div>
 </Dialog>;
}

function ProjectSwitchRow({project,flagged,current,fresh,busy,enabled,refreshKey,visitedAt,onSelect}:{project:any;flagged:boolean;current:boolean;fresh:boolean;busy:boolean;enabled:boolean;refreshKey:number;visitedAt?:string;onSelect:()=>Promise<void>}){
 return <li className="project-switcher-item"><ProjectCatalogCard project={project} flagged={flagged} flagBusy={false} onFlag={()=>{}} flagRef={()=>{}} fresh={fresh} pinned={false} pinBusy={false} onPin={()=>{}} pinRef={()=>{}} switchMode={{current,busy}} visitedAt={visitedAt} refreshKey={refreshKey} summaryEnabled={enabled} onOpen={()=>void onSelect()}/></li>;
}
