import {useId} from 'react';
import {Card} from '@ksf/sdk/card';
import {Button} from '@ksf/sdk/button';
import {Pin,Flag,Layers,GitBranch,Check} from 'lucide-react';
import {projectCoverTone,PROJECT_CATALOG_STATES} from './project-catalog-summary.js';
import {labels,ProjectName} from './project-components';
import {projectVisitLabel} from './project-catalog-model.js';
import {useProjectSummary} from './project-summary-view';

export function ProjectCatalogCard({project,flagged,flagBusy,onFlag,flagRef,fresh,pinned,pinBusy,visitedAt,onOpen,onPin,pinRef,refreshKey=0,summaryEnabled=true,family,switchMode}:{project:any;flagged:boolean;flagBusy:boolean;onFlag:()=>void;flagRef:(node:HTMLButtonElement|null)=>void;refreshKey?:number;summaryEnabled?:boolean;fresh:boolean;pinned:boolean;pinBusy:boolean;visitedAt?:string;onOpen:()=>void;onPin:()=>void;pinRef:(node:HTMLButtonElement|null)=>void;family?:{parent:any;root:any;childCount:number};switchMode?:{current:boolean;busy:boolean}}){
 const summaryId=useId(),open=()=>{if(!switchMode?.busy)onOpen();};
 const {anchor,progress,summary,retry}=useProjectSummary(project,{enabled:summaryEnabled,refreshKey,rootMargin:switchMode?'0px':'120px 0px'}),issue=progress.issue;
 const title=project.title||project.name,status=project.scope==='archived'?'archived':project.status??'unknown';
 const child=Boolean(family?.parent||project.parentProject);
 const totals=summary&&<span className="project-catalog-totals">
  {summary.basis==='legacy'&&<span title="旧格式按已登记阶段、工作事项及检查点汇总，已去除导入的重复任务">旧格式</span>}
  <span>{summary.milestones} {summary.basis==='legacy'?'个阶段':'个里程碑'}</span>
  {summary.total>0&&<span>{summary.total} 个任务</span>}
  {progress.loading&&<span role="status">更新中</span>}
 </span>;
 return <Card hoverable bordered={false} size="small" className="project-catalog-card" data-tone={projectCoverTone(project)} data-status={status} data-new={fresh||undefined} data-family={child?'child':family?'parent':undefined} data-switcher={switchMode?true:undefined} data-current={switchMode?.current||undefined} onClick={open}
  title={<>
   <span className="project-catalog-mark" aria-hidden={!child} role={child?'img':undefined} title={child?'子项目':undefined} aria-label={child?'子项目':undefined}>
    {child?<GitBranch size={17}/>:<Layers size={17}/>}
   </span>
   <span className="project-catalog-heading">
    <span className="project-catalog-title-line">{fresh&&<span className="project-catalog-new">新</span>}
     <Button variant="text" className="project-catalog-open" title={title} aria-label={title} data-project-switch-target={switchMode?true:undefined} aria-current={switchMode?.current?'page':undefined} aria-describedby={switchMode?summaryId:undefined} disabled={switchMode?.busy} onClick={event=>{event.stopPropagation();open();}}><ProjectName name={title} shortName={project.shortName}/></Button>
    </span>
    {!switchMode&&totals}
   </span>
  </>}
  extra={switchMode||child?undefined:<span className="project-catalog-pin-region" onClick={event=>event.stopPropagation()}><Button ref={pinRef} className="project-catalog-pin" variant="text" size="small" icon={<Pin size={15} fill={pinned?"currentColor":"none"}/>} aria-label={(pinned?'取消固定项目：':'固定项目：')+title} aria-pressed={pinned} disabled={pinBusy} onClick={event=>{event.stopPropagation();onPin();}}/></span>}
  footer={<><span className="project-catalog-focus-status" onClick={event=>{if(!switchMode)event.stopPropagation();}}>{switchMode?(flagged&&<Flag className="project-switcher-flag" style={{color:'var(--project-focus-color)'}} size={14} fill="currentColor" aria-label="标旗项目"/>):<Button ref={flagRef} variant="text" size="small" className="project-catalog-flag" icon={<Flag size={14} fill={flagged?'currentColor':'none'}/>} aria-pressed={flagged} aria-label={(flagged?'取消标旗：':'标旗项目：')+title} title={flagged?'当前重点 · 点击取消标旗':'标旗为当前重点'} disabled={flagBusy} onClick={event=>{event.stopPropagation();onFlag();}}/>}<span className="project-catalog-status" data-status={status}>{labels[status]??(status==='unknown'?'未标注状态':status)}</span></span>{switchMode?.current?<span className="project-switcher-current"><Check size={13}/>当前项目</span>:visitedAt?<time dateTime={visitedAt} title={projectVisitLabel(visitedAt)}>{projectVisitLabel(visitedAt).replace('最近访问：','')}</time>:<span className="project-catalog-visit-empty">{fresh?'尚未打开':'尚无访问记录'}</span>}</>}
 ><div ref={anchor} id={summaryId} className="project-catalog-summary-content">
  {summary?<div className="project-catalog-summary" aria-label="项目进度概览">
   {switchMode&&totals}
   {summary.total===0?<div className="project-catalog-empty">暂无任务</div>:<>
   <div className="project-catalog-counts">
    {([['completed','已完成'],['inProgress','进行中'],['blocked','受阻'],['other','其他']] as const).map(([state,label])=>
     <span key={state} data-state={state} data-empty={summary[state]===0||undefined}
      title={state==='other'?'待开始、待审阅等其余任务':undefined}>
      <b>{summary[state]}</b>{label}
     </span>)}
   </div>
   <div className="project-catalog-progress" role="img" aria-label={`共${summary.total}个任务：已完成${summary.completed}，进行中${summary.inProgress}，受阻${summary.blocked}，其他${summary.other}`}>
    {(['completed','inProgress','blocked'] as const).map(state=><span key={state} data-state={state} style={{width:`${summary[state]/summary.total*100}%`}}/>)}</div>
   </>}
   {issue&&<div className="project-catalog-summary-retry" onClick={event=>event.stopPropagation()}><span title={issue}>进度更新失败</span><Button variant="text" size="small" onClick={retry}>重试</Button></div>}
  </div>:<div className="project-catalog-summary-placeholder" onClick={event=>event.stopPropagation()}>{issue?<><span title={issue}>{issue}</span><Button variant="text" size="small" onClick={retry}>重试</Button></>:<span role={progress.loading?'status':undefined}>{progress.loading?'正在后台读取进度…':'进度按需加载'}</span>}</div>}</div>
 </Card>;
}

export function ProjectCatalogLegend(){return <div className="project-catalog-legend" role="group" aria-label="项目颜色图例">
 <div className="project-catalog-legend-items">{PROJECT_CATALOG_STATES.map(({tone,label})=><span key={tone} title={tone==='neutral'?'未开始、已取消、已归档或未标注状态；具体以卡片文字为准':undefined}><i data-tone={tone} aria-hidden="true"/>{label}</span>)}</div>
 <p>织带颜色表示项目状态，分支图案代表子项目。进度条中浅灰部分为待开始、待审阅等其他任务。</p><p className="project-catalog-flag-legend"><Flag size={14} fill="currentColor"/>橙色标旗表示当前重点；固定表示常用入口。子项目可独立标旗。</p>
 </div>;}
