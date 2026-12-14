import React,{useEffect,useRef,useState} from 'react';
import {useWindowContext} from '@ksf/sdk/window-context';
import {CalendarDays} from 'lucide-react';
import {Dialog} from '@ksf/sdk/dialog';
import {useApp} from './state';
import {Data,dateSummary,shiftDay} from './shared';
import {Button,Help} from './components';
import {busyRangeText} from './forecast-day-model.mjs';
import {TaskOutline} from './outline';
import {calendarDayView,forecastDaySections} from './forecast-calendar-model.mjs';

// Use actual instants on the shared axis (including compressed and DST days).
// Nothing ticks on other days or while the application is hidden.
function CurrentMinute({lo,hi}:{lo:number;hi:number}){
 const {enabled}=useWindowContext();
 const [now,read]=useState(Date.now);
 useEffect(()=>{
  if(!enabled)return;
  let timer:number|undefined;
  const wake=()=>{
   clearTimeout(timer);
   if(document.hidden)return;
   const time=Date.now();read(time);
   if(time>=hi||lo-time>86400000)return;
   timer=window.setTimeout(wake,time<lo?lo-time:60000-time%60000);
  };
  wake();document.addEventListener('visibilitychange',wake);
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',wake);};
 },[lo,hi,enabled]);
 if(now<lo||now>=hi)return null;
 return <i className="forecast-now" aria-hidden="true" style={{left:((now-lo)/(hi-lo))*100+'%'}}/>;
}

export function ForecastTimeline({model,onOpen}:{model:Data,onOpen:(id:string)=>void}){
 const a=useApp(),tz=a.w.timezone,canvas=useRef<HTMLDivElement>(null);
 const [width,setWidth]=useState(800),[detail,setDetail]=useState<Data|null>(null);
 const axis=calendarDayView(model,tz),schedule=forecastDaySections(model,tz);

 const rangeText=(entry:Data)=>{if(entry.allDay)return '全天';const range=busyRangeText(entry,tz);return range.start+'–'+range.end;};
 const selected=(entry:Data)=>Boolean(entry.task&&entry.task.id===a.ui.selectedTask)||detail?.key===entry.key;
 useEffect(()=>{const element=canvas.current;if(!element)return;const observer=new ResizeObserver(()=>setWidth(element.clientWidth));setWidth(element.clientWidth);observer.observe(element);return()=>observer.disconnect();},[]);

 function settings(){const id=detail?.id;setDetail(null);a.updateUi({independentAppointmentRequest:{id,at:Date.now()}});}
 function editAppointment(){if(!detail?.taskId)return;const id=detail.taskId;setDetail(null);onOpen(id);a.updateUi({inspectorOpen:true,inspectorKind:'task',selectedTask:id,['appointment-open:'+id]:detail.id,inspectorReveal:{id,field:'appointment',at:Date.now()}});}
 return <section className="forecast-timeline-section forecast-calendar-section" aria-label="当前安排">
  <header className="forecast-timeline-heading"><h2>当前安排</h2><span>{axis.intervals.length} 项固定日程{axis.reservations.length>0&&<><i className="forecast-reserved-key" aria-hidden/>保留时段</>}</span></header>
  <div className="forecast-day-overview forecast-calendar" aria-label="全天日程概览">
   <div className="forecast-axis-hours" aria-label={'时间刻度 '+axis.ticks[0].label+'至'+axis.ticks.at(-1)?.label}>{axis.ticks.map(t=><time key={t.hour} className={'forecast-axis-tick '+(t.hour%6?'minor':'')} style={{left:t.left+'%'}}>{t.label}</time>)}</div>
   <div ref={canvas} className="forecast-shared-axis forecast-calendar-canvas" style={{height:axis.height}} aria-label="共享全天时间轴">
    {axis.reservations.map((entry:Data)=><span key={entry.key} className="forecast-axis-reserved" style={{left:entry.left+'%',width:entry.width+'%'}} title={rangeText(entry)+' · '+entry.title} aria-label={rangeText(entry)+' '+entry.title}/>)}
    {axis.hourLines.map((tick:Data,i:number)=><span key={i} className="forecast-track-tick" style={{left:tick.left+'%'}} aria-hidden/>)}
    <CurrentMinute lo={axis.lo} hi={axis.hi}/>
    {axis.intervals.map((entry:Data)=>{const compact=entry.width*width/100<44;return <button key={entry.key} className={'forecast-calendar-event '+(compact?'compact-event ':'')+(selected(entry)?'is-selected':'')} style={{left:entry.left+'%',width:entry.width+'%',top:axis.padding+entry.lane*axis.laneHeight,height:axis.eventHeight}} onClick={()=>setDetail(entry)} title={rangeText(entry)+' · '+(entry.title||entry.name)} aria-label={'查看固定占用 '+rangeText(entry)+' '+(entry.title||entry.name)}>{compact?<CalendarDays size={14} aria-hidden/>:<><time>{rangeText(entry)}</time><strong>{entry.title||entry.name}</strong>{(entry.continuesBefore||entry.continuesAfter)&&<small>{entry.continuesBefore?'前一天开始':''}{entry.continuesAfter?' · 次日继续':''}</small>}</>}</button>;})}
    {!axis.intervals.length&&<p className="forecast-calendar-empty"><span>当天没有固定日程</span></p>}
   </div>
  </div>

  <div className="forecast-schedule-list" aria-label="日程列表">{schedule.segments.map((segment:Data)=>segment.kind==='tasks'?<TaskOutline key={segment.key} items={segment.tasks} onOpen={onOpen} group={false} preserveInput flat label="日程任务列表"/>:<button key={segment.key} className="forecast-schedule-independent" onClick={()=>setDetail(segment.entry)}><CalendarDays size={17}/><span>{segment.entry.title||segment.entry.name||'未命名日程'}</span></button>)}</div>

  {detail&&<Dialog open title={detail.allDay?'全天日程':'定时日程'} onClose={()=>setDetail(null)} footer={false}><div className="tm-app overlay-skin omni-app forecast-appointment-detail"><h3>{detail.title||detail.name||'未命名占用'}</h3><dl>{detail.allDay?<><dt>日期</dt><dd>{detail.startDate===shiftDay(detail.endDate,-1)?detail.startDate:detail.startDate+' — '+shiftDay(detail.endDate,-1)}（全天）</dd></>:<><dt>开始</dt><dd>{dateSummary({kind:'datetime',value:new Date(detail.originalStart).toISOString()},tz)}</dd><dt>结束</dt><dd>{dateSummary({kind:'datetime',value:new Date(detail.originalEnd).toISOString()},tz)}</dd></>}<dt>时区</dt><dd>{tz}</dd></dl>{detail.note&&<p>{detail.note}</p>}{detail.overlaps.length>0&&<p>与以下占用重叠：{detail.overlaps.join('、')}</p>}<Help>{detail.taskId?'这就是任务的当前安排，可在检查器中修改；截止日期独立保留。':'这项日程未关联任务，可直接修改或取消。'}</Help><div className="inline">{detail.taskId?<><Button variant="solid" tone="primary" onClick={editAppointment}>编辑日程</Button><Button onClick={()=>{setDetail(null);onOpen(detail.taskId);}}>查看关联任务</Button></>:<Button onClick={settings}>编辑日程</Button>}<Button variant="text" onClick={()=>setDetail(null)}>关闭</Button></div></div></Dialog>}
 </section>;
}
