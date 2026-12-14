import {useId,type KeyboardEvent,type ReactNode} from 'react';
import {Button} from '@ksf/sdk/button';
import {ScrollArea} from '@ksf/sdk/scroll-area';
import {ProjectStatusMark} from './project-status-mark';
import {milestoneCode,taskLabel} from './hierarchy-model.js';
import {labels} from './project-components';

/** Same registered hierarchy and save-guarded navigation as the expanded tree. */
export function ObjectNavigationRail({hierarchy,selectedPath,activeMilestonePath,onSelect,toggle}:{toggle:ReactNode;hierarchy:any;selectedPath:string;activeMilestonePath?:string;onSelect:(path:string)=>Promise<boolean>}){
 const id=useId();
 function moveFocus(event:KeyboardEvent<HTMLElement>){
  if(event.nativeEvent.isComposing||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.project-rail-object')],index=buttons.indexOf(event.target as HTMLButtonElement);
  if(index<0)return;
  event.preventDefault();
  buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowDown'?1:-1)))]?.focus();
 }
 const item=(doc:any,code:string,kind:'project'|'milestone'|'task',extra:any={})=>{
  const status=doc.metadata.status,statusLabel=labels[status]??status??'未标注';
  const label=(kind==='project'?'项目':kind==='milestone'?'里程碑':'任务')+'：'+(kind==='task'?taskLabel(doc):[kind==='milestone'?code:'',doc.metadata.name].filter(Boolean).join(' · '))+' · '+statusLabel;
  const selected=selectedPath===doc.path,activeBranch=kind==='milestone'&&activeMilestonePath===doc.path;
  return <Button className="project-rail-object" variant="text" tone="neutral" wave={false} size="small" aria-label={label} title={label} aria-current={selected?'page':undefined} data-kind={kind} data-status={status} data-branch-current={activeBranch||undefined} {...extra} onClick={()=>void onSelect(doc.path)}><span className="project-rail-code" aria-hidden="true"><span className="project-rail-marker" data-long={code.length>3||undefined}>{code}</span><ProjectStatusMark key={status} status={status}/></span></Button>;
 };
 return <nav className="project-object-rail" aria-label="紧凑项目结构" onKeyDown={moveFocus}>
  {toggle&&<div className="project-rail-heading">{toggle}</div>}
  <ScrollArea label="紧凑项目层级">
   <ul className="project-rail-root"><li>{item(hierarchy.project,'项目','project')}
    <ul className="project-rail-milestones">{hierarchy.branches.map((branch:any,index:number)=>{
     const active=branch.milestone.path===activeMilestonePath,tasksId=id+'-tasks-'+index;
     return <li key={branch.milestone.path}>
      {item(branch.milestone,milestoneCode(branch.milestone)??'里程碑','milestone',{'aria-expanded':active,'aria-controls':active?tasksId:undefined})}
      {active&&<ul id={tasksId} className="project-rail-tasks" aria-label={branch.milestone.metadata.name+'的任务'}>{branch.tasks.map((task:any)=><li key={task.path}>{item(task,task.metadata.task_code??'任务','task')}</li>)}</ul>}
     </li>;
    })}</ul>
   </li></ul>
  </ScrollArea>
 </nav>;
}
