import {useId} from 'react';
import {Card} from '@ksf/sdk/card';
import {Button} from '@ksf/sdk/button';
import {Pin,Flag,Milestone,ListChecks,GitBranch,Check} from 'lucide-react';
import {projectCoverTone,PROJECT_CATALOG_STATES} from './project-catalog-summary.js';
import {labels} from './project-components';
import {projectVisitLabel} from './project-catalog-model.js';
import {useProjectSummary} from './project-summary-view';

export function ProjectCatalogCard({project,flagged,flagBusy,onFlag,flagRef,fresh,pinned,pinBusy,visitedAt,onOpen,onPin,pinRef,refreshKey=0,summaryEnabled=true,family,switchMode}:{project:any;flagged:boolean;flagBusy:boolean;onFlag:()=>void;flagRef:(node:HTMLButtonElement|null)=>void;refreshKey?:number;summaryEnabled?:boolean;fresh:boolean;pinned:boolean;pinBusy:boolean;visitedAt?:string;onOpen:()=>void;onPin:()=>void;pinRef:(node:HTMLButtonElement|null)=>void;family?:{parent:any;root:any;childCount:number};switchMode?:{current:boolean;busy:boolean}}){
 const summaryId=useId(),open=()=>{if(!switchMode?.busy)onOpen();};
 const {anchor,progress,summary,retry}=useProjectSummary(project,{enabled:summaryEnabled,refreshKey,rootMargin:switchMode?'0px':'120px 0px'}),issue=progress.issue;
 const title=project.title||project.name,status=project.scope==='archived'?'archived':project.status??'unknown';
 const mark=/^[a-z]/i.test(title)?title.split(/\s/)[0].slice(0,3).toUpperCase():Array.from(title)[0];
 const child=Boolean(family?.parent||project.parentProject);
 return <Card hoverable bordered={false} size="small" className="project-catalog-card" data-tone={projectCoverTone(project)} data-status={status} data-new={fresh||undefined} data-family={child?'child':family?'parent':undefined} data-switcher={switchMode?true:undefined} data-current={switchMode?.current||undefined} onClick={open}
  title={<><span className="project-catalog-title-line">{fresh&&<span className="project-catalog-new">新</span>}<Button variant="text" className="project-catalog-open" title={title} aria-label={title} data-project-switch-target={switchMode?true:undefined} aria-current={switchMode?.current?'page':undefined} aria-describedby={switchMode?summaryId:undefined} disabled={switchMode?.busy} onClick={event=>{event.stopPropagation();open();}}>{title}</Button></span>{child&&<span className="project-catalog-child-badge" role="img" title="子项目" aria-label="子项目"><GitBranch size={13} strokeWidth={1.8} aria-hidden="true"/></span>}<span className="project-catalog-mark" aria-hidden="true">{mark}</span></>}
  extra={switchMode||child?undefined:<span className="project-catalog-pin-region" onClick={event=>event.stopPropagation()}><Button ref={pinRef} className="project-catalog-pin" variant="text" size="small" icon={<Pin size={15}/>} aria-label={(pinned?'取消固定项目：':'固定项目：')+title} aria-pressed={pinned} disabled={pinBusy} onClick={event=>{event.stopPropagation();onPin();}}/></span>}
  footer={<><span className="project-catalog-focus-status" onClick={event=>{if(!switchMode)event.stopPropagation();}}>{switchMode?(flagged&&<Flag className="project-switcher-flag" style={{color:'var(--project-focus-color)'}} size={14} fill="currentColor" aria-label="标旗项目"/>):<Button ref={flagRef} variant="text" size="small" className="project-catalog-flag" icon={<Flag size={14} fill={flagged?'currentColor':'none'}/>} aria-pressed={flagged} aria-label={(flagged?'取消标旗：':'标旗项目：')+title} title={flagged?'当前重点 · 点击取消标旗':'标旗为当前重点'} disabled={flagBusy} onClick={event=>{event.stopPropagation();onFlag();}}/>}<span className="project-catalog-status" data-status={status}>{labels[status]??(status==='unknown'?'未标注状态':status)}</span></span>{switchMode?.current?<span className="project-switcher-current"><Check size={13}/>当前项目</span>:visitedAt?<time dateTime={visitedAt} title={projectVisitLabel(visitedAt)}>{projectVisitLabel(visitedAt).replace('最近访问：','')}</time>:<span className="project-catalog-visit-empty">{fresh?'尚未打开':'尚无访问记录'}</span>}</>}
 ><div ref={anchor} id={summaryId} className="project-catalog-summary-content">
  {summary?<div className="project-catalog-summary" aria-label="项目进度概览">
   <div className="project-catalog-totals"><span><Milestone size={13}/><b>{summary.milestones}</b> {summary.basis==='legacy'?'阶段':'里程碑'}</span><span><ListChecks size={14}/><b>{summary.total}</b> 任务</span></div>
   <div className="project-catalog-counts"><span data-state="completed"><b>{summary.completed}</b>已完成</span><span data-state="active"><b>{summary.inProgress}</b>进行中</span><span data-state="blocked"><b>{summary.blocked}</b>受阻</span></div>
   <div className="project-catalog-progress" role="img" aria-label={`共${summary.total}个任务：已完成${summary.completed}，进行中${summary.inProgress}，受阻${summary.blocked}，其他${summary.other}`}>
    {(['completed','inProgress','blocked'] as const).map(state=><span key={state} data-state={state} style={{width:summary.total?`${summary[state]/summary.total*100}%`:'0%'}}/>)}</div>
   <span className="project-catalog-other" title={summary.basis==='legacy'?'旧格式：按已登记阶段、工作事项及检查点汇总，已去除导入的重复任务':undefined}>{summary.basis==='legacy'?'旧格式 · ':''}{summary.other?`其余 ${summary.other} 项 · 待开始、待审阅等`:summary.total?'任务状态已全部列出':'还没有任务'}{progress.loading?' · 更新中':''}</span>{issue&&<div className="project-catalog-summary-retry" onClick={event=>event.stopPropagation()}><span title={issue}>进度更新失败</span><Button variant="text" size="small" onClick={retry}>重试</Button></div>}
  </div>:<div className="project-catalog-summary-placeholder" onClick={event=>event.stopPropagation()}>{issue?<><span title={issue}>{issue}</span><Button variant="text" size="small" onClick={retry}>重试</Button></>:<span role={progress.loading?'status':undefined}>{progress.loading?'正在后台读取进度…':'进度按需加载'}</span>}</div>}</div>
 </Card>;
}

export function ProjectCatalogLegend(){return <div className="project-catalog-legend" role="group" aria-label="项目颜色图例">
 <div className="project-catalog-legend-items">{PROJECT_CATALOG_STATES.map(({tone,label})=><span key={tone} title={tone==='neutral'?'未开始、已取消、已归档或未标注状态；具体以卡片文字为准':undefined}><i data-tone={tone} aria-hidden="true"/>{label}</span>)}</div>
 <p>封面表示项目状态；进度条表示任务状态，浅灰为其余任务。</p><p className="project-catalog-flag-legend"><Flag size={14} fill="currentColor"/>橙色标旗表示当前重点；固定表示常用入口。子项目可独立标旗。</p>
 </div>;}
