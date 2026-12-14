import {dateTimeKind} from './date-entry-model.mjs';
import {DropdownMenu} from '@ksf/sdk/dropdown-menu';
import React,{useEffect,useState} from 'react';
import {CalendarDays,Clock,MoreHorizontal} from 'lucide-react';
import {useApp,useDraft} from './state';
import {Data} from './shared';
import {InstantField} from './instant-field';
import {Button,DatePicker,TimePicker,DateValue,Checkbox,Help} from './components';
import {appointmentSummary} from './appointment-form.mjs';
import {taskAppointments,appointmentSeed,appointmentEditorState,appointmentInput,switchTaskAppointmentMode,appointmentChanged} from './task-appointment-model.mjs';

export function TaskAppointments({task,version}:{task:Data,version:string}){
 const a=useApp(),linked=taskAppointments(a.w.timetable,task.id),dirty=(id:string)=>{const d=a.drafts['appointment:'+task.id+':'+id];return d&&JSON.stringify(d.base)!==JSON.stringify(d.value);};
 const shown=linked.filter((b:Data)=>b.state==='active'||dirty(b.id));
 const newSession=a.ui['appointment-open:'+task.id]==='new'||dirty('new'),adopted=newSession&&shown.length===1?shown[0]:null;
 return <section className="inspector-section task-appointments" data-field="appointment" aria-label="任务安排">

  {shown.filter((b:Data)=>b.id!==adopted?.id).map((block:Data)=><TaskAppointmentEditor key={block.id} task={task} block={block}/>)}
  {(!shown.length||newSession)&&<TaskAppointmentEditor key="new" draftId="new" task={task} block={adopted}/>}
  {!shown.length&&!newSession&&<InstantField row={task} version={version} field="plannedDate" label="计划">{(_v,_c,save)=><DateValue label="计划" value={_v} onChange={save} tz={a.w.timezone} timeKind={dateTimeKind(task)}/>}</InstantField>}
 </section>;
}
function TaskAppointmentEditor({task,block,draftId}:{task:Data,block:Data|null,draftId?:string}){
 const a=useApp(),tt=a.w.timetable,tz=tt.timezone,day=a.page==='forecast'&&/^\d{4}-\d{2}-\d{2}$/.test(a.ui.forecastBucket||'')?a.ui.forecastBucket:a.date;
 const seed=appointmentSeed(task,day,tz),key=draftId||block?.id||'new',d=useDraft('appointment:'+task.id+':'+key,appointmentEditorState(block,tz,seed,task),tt._version),[error,setError]=useState('');
 useEffect(()=>{if(!a.unknown)setError('');},[a.unknown,tt._version]);
 const f=d.value.timing,opened=a.ui['appointment-open:'+task.id]===key||d.dirty,busy=a.activity[d.key]?.state==='saving',hasSaved=d.base.present&&d.base.state==='active';
 const open=(value:boolean)=>a.updateUi({['appointment-open:'+task.id]:value?key:null});
 function set(field:string,value:any){setError('');const next={...f,[field]:value};if(field==='startDate'&&f.endDate===f.startDate)next.endDate=value;d.set({...d.value,timing:next});}
 function stateFrom(fresh:Data){const linked=taskAppointments(fresh.data,task.id),target=d.base.appointmentId?linked.find((b:Data)=>b.id===d.base.appointmentId):linked.find((b:Data)=>b.state==='active');return appointmentEditorState(target,fresh.data.timezone,seed,fresh.task||task);}

 function checkFresh(fresh:Data){const latest=stateFrom(fresh);if(appointmentChanged(d.base,latest)){d.rebase(latest,fresh.versions.personal);throw Error('日程已在别处修改，输入已保留；请核对整组时间后再保存。');}}
 async function save(){const submitted=structuredClone(d.value);try{
  setError('');const data=appointmentInput(submitted.timing,submitted.timezone);
  const result=await a.appointmentWrite('tasks.setAppointment',{id:task.id,...(d.base.appointmentId?{appointmentId:d.base.appointmentId}:{}),data},{draftKey:d.key,draftValue:submitted,checkFresh,message:'安排已保存，计划开始与日程一致'});
  const confirmed=appointmentEditorState(result.data.appointment,submitted.timezone,seed,result.data.task);d.confirm(submitted,confirmed,result.versions.personal);open(false);
 }catch(e){setError((e as Error).message);}}
 async function cancel(convert=false){const submitted=structuredClone(d.value);try{setError('');const result=await a.appointmentWrite(convert?'tasks.convertToPlan':'tasks.cancelAppointment',{id:task.id,appointmentId:d.base.appointmentId},{checkFresh,draftKey:d.key,draftValue:submitted,message:convert?'已改为普通计划，保留当前开始时间':'已取消日程并清除安排，任务保留'});d.confirm(submitted,appointmentEditorState(result.data.appointment,tz,seed,result.data.task),result.versions.personal);open(false);}catch(e){setError((e as Error).message);}}
 const summary=block?appointmentSummary(block,tz):d.base.present?appointmentSummary(appointmentInput(d.base.timing,d.base.timezone),d.base.timezone):null;
 return <div className="task-appointment-editor">
  <div className="task-arrangement-heading"><h3>安排</h3>{!opened&&<div className="task-arrangement-commands"><Button size="small" variant="text" onClick={()=>open(true)}>{summary?'修改日程':'设为日程'}</Button>{hasSaved&&<DropdownMenu label="日程选项" variant="text" triggerMode="click" trigger={<MoreHorizontal size={15}/>} triggerProps={{size:'small'}} items={[{id:'plain',label:'改为普通计划',disabled:busy||!!a.unknown,onAction:()=>void cancel(true)},{id:'clear',label:'取消日程并清除安排',disabled:busy||!!a.unknown,onAction:()=>void cancel()}]}/>}</div>}</div>
  {summary&&<div className="task-appointment-summary"><span className="task-appointment-kind">{d.base.timing.allDay?<CalendarDays size={13}/>:<Clock size={13}/>} {d.base.state==='cancelled'?'已取消':d.base.timing.allDay?'全天日程':'定时日程'}</span><span>{summary}</span></div>}
  {opened&&<div className="task-appointment-fields">
   <Checkbox label="全天" checked={f.allDay} onCheckedChange={value=>{setError('');d.set({...d.value,timing:switchTaskAppointmentMode(f,value===true,d.value.timezone)});}}/>
   <div className={'task-appointment-endpoint '+(f.allDay?'all-day':'')}><DatePicker size="small" variant="filled" label="开始日期" value={f.startDate} onValueChange={value=>set('startDate',value)}/>{!f.allDay&&<TimePicker size="small" variant="filled" label="开始时刻" value={f.startTime} onValueChange={value=>set('startTime',value)}/>}</div>
   <div className={'task-appointment-endpoint '+(f.allDay?'all-day':'')}><DatePicker size="small" variant="filled" label={f.allDay?'结束日期（含当天）':'结束日期'} value={f.endDate} onValueChange={value=>set('endDate',value)}/>{!f.allDay&&<TimePicker size="small" variant="filled" label="结束时刻" value={f.endTime} onValueChange={value=>set('endTime',value)}/>}</div>
   <Help>{f.allDay?'包含开始和结束当天。':'完整填写起止时刻，支持跨日。'} · {d.value.timezone}</Help>
   {d.base.state==='cancelled'&&<Help>这项日程已取消；保存将恢复日程，任务仍保留。</Help>}
   {d.conflicts.length>0&&<div className="task-appointment-conflict" role="alert"><strong>日程在别处也有变化</strong><span>最新：{d.base.present?appointmentSummary(appointmentInput(d.base.timing,d.base.timezone),d.base.timezone):'已移除'}</span><div className="task-appointment-actions"><Button size="small" onClick={()=>d.conflicts.forEach((k:string)=>d.resolve(k,false))}>保留我的时间</Button><Button size="small" onClick={()=>{d.clear();void a.refresh();}}>采用最新日程</Button></div></div>}
   {error&&<p className="field-error" role="alert">{error}</p>}
   <div className="task-appointment-actions"><Button size="small" variant="solid" tone="primary" loading={busy} disabled={!!a.unknown||d.conflicts.length>0||(!d.dirty&&d.base.present)} onClick={()=>void save()}>{d.base.state==='cancelled'?'恢复日程':'保存日程'}</Button>{d.dirty&&<Button size="small" variant="text" disabled={busy} onClick={()=>{d.clear();setError('');}}>放弃草稿</Button>}<Button size="small" variant="text" onClick={()=>{d.clear();setError('');open(false);}} disabled={busy||!!a.unknown}>取消</Button></div>
   <span className="task-appointment-save" role="status">{busy?'正在保存…':d.dirty?'草稿已保留，尚未生效':a.activity[d.key]?.state==='saved'?'已保存到本地':''}</span>
  </div>}

  {!opened&&error&&<p className="field-error" role="alert">{error}</p>}
 </div>;
}
