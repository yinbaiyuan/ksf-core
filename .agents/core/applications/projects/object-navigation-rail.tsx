import {useId,type KeyboardEvent,type ReactNode} from 'react';
import {Button} from '@ksf/sdk/button';
import {Tag} from '@ksf/sdk/tag';
import {ScrollArea} from '@ksf/sdk/scroll-area';
import {useWindowContext} from '@ksf/sdk/window-context';
import {Play,Check,Clock,Pause,Circle,X,OctagonAlert,CircleHelp} from 'lucide-react';
import {milestoneCode,taskLabel} from './hierarchy-model.js';
import {labels,objectStatusTones} from './project-components';

/** Same registered hierarchy and save-guarded navigation as the expanded tree. */
export function ObjectNavigationRail({hierarchy,selectedPath,activeMilestonePath,onSelect,toggle}:{toggle:ReactNode;hierarchy:any;selectedPath:string;activeMilestonePath?:string;onSelect:(path:string)=>Promise<boolean>}){
 const id=useId(),windowContext=useWindowContext();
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
  const tone=objectStatusTones[status]??'neutral',outlined=tone==='neutral'||status==='paused';
  const inProgress=status==='active'||status==='in_progress';
  const StatusIcon=inProgress?Play:status==='completed'?Check:status==='review'?Clock:status==='paused'?Pause:status==='planned'?Circle:status==='cancelled'?X:status==='blocked'?OctagonAlert:CircleHelp;
  return <Button className="project-rail-object" variant="text" tone="neutral" wave={false} size="small" aria-label={label} title={label} aria-current={selected?'page':undefined} data-kind={kind} data-status={status} data-branch-current={activeBranch||undefined} {...extra} onClick={()=>void onSelect(doc.path)}><span className="project-rail-code" aria-hidden="true"><Tag className="project-rail-marker" tone={tone} appearance={outlined?'outlined':'filled'}>{code}</Tag><span className="project-rail-state" data-running={inProgress||undefined}><StatusIcon size={10} strokeWidth={status==='completed'?2.8:2} fill={inProgress?'currentColor':'none'}/></span></span></Button>;
 };
 return <nav className="project-object-rail" aria-label="紧凑项目结构" data-window-active={windowContext.active} onKeyDown={moveFocus}>
  <div className="project-rail-heading">{toggle}</div>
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
