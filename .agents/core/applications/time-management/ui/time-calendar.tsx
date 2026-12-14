import {ToggleGroup} from '@ksf/sdk/toggle-group';
import {isCalendarReadOnly,dateCalendarColumn,gridColumnSlots,periodGridScope,shiftPeriodScope,resizePeriodScope} from './time-calendar-layout.mjs';
import {calendarPeriods,standardDay,putCalendarPeriod,removeCalendarPeriod,dateScope} from '../domain/calendar-periods.mjs';
import './time-calendar.css';
import {CalendarConflicts} from './calendar-conflicts';
import React,{useEffect,useRef,useState} from 'react';
import {Drawer} from '@ksf/sdk/drawer';
import {TimeCalendarMonth} from './time-calendar-month';
import {Trash2} from 'lucide-react';
import {useApp,useDraft} from './state';import {Data,shiftDay,today} from './shared';
import {Button,TextField,Select,DatePicker,TimePicker,Checkbox,Help,Conflicts,DraftBar} from './components';
import {HolidaySettings} from './holiday-settings';
import {resolveDay} from '../domain/projections.mjs';
import {changedFields} from './edit-queue.mjs';
import {periodCategories,RULE_FIELDS,weekStart,weekdayOf,applyDateTemplate,timetableSubmission,legacyBusyChanges,calendarValue,standardProfileOptions,moveSlot} from './time-calendar-model.mjs';
import {TimeCalendarGrid} from './time-calendar-grid';

const clean=(row:Data)=>{const v={...row};delete v._version;return calendarValue(v);};
const weekdays=['周一','周二','周三','周四','周五','周六','周日'];
const uid=()=>crypto.randomUUID();
export function TimeSettings(){
 const a=useApp(),tt=a.w.timetable,root=useRef<HTMLDivElement>(null);
 const [width,setWidth]=useState(1000),[selected,setSelected]=useState<Data>({column:String(weekdayOf(a.date)),slot:null}),[editing,setEditing]=useState(false),[error,setError]=useState(''),[holiday,setHoliday]=useState<Data|null>(null);
 const mode=a.ui.timeCalendarMode||'weekly',day=a.ui.timeCalendarDate||a.date,narrow=width<720,drawerEditor=width<900||mode==='exceptions'&&width<1200;
 const d=useDraft('timetable',clean(tt),tt._version,{active:mode!=='holidays',exclusive:editing&&drawerEditor}),v=d.value;
 useEffect(()=>{if(d.dirty&&d.version!==tt._version)d.rebase(clean(tt),tt._version);},[tt._version]);
 useEffect(()=>{const node=root.current;if(!node)return;const observer=new ResizeObserver(()=>setWidth(node.clientWidth));setWidth(node.clientWidth);observer.observe(node);return()=>observer.disconnect();},[]);
 useEffect(()=>{let active=true;a.read('holidays.status').then((r:Data)=>{if(active)setHoliday(r.data);}).catch((e:Error)=>{if(active)setError(e.message);});return()=>{active=false;};},[a.collectionRevision.timetable,a.revision]);
 useEffect(()=>{setEditing(false);setSelected({column:mode==='weekly'?String(weekdayOf(day)):day,slot:null});},[mode]);
 const week=weekStart(day),weekly=mode==='weekly';
 const fullColumns:Data[]=weekly?weekdays.map((label,i)=>({...standardDay(v,i+1),id:String(i+1),label,source:'标准作息'})):Array.from({length:7},(_,i)=>{const date=shiftDay(week,i),resolved=resolveDay(v,date,holiday?.cache);return {...dateCalendarColumn(v,date,resolved),id:date,label:date.slice(5)+' '+weekdays[i],source:resolved.override||resolved.periodOverride?'本人调整':resolved.holiday?(resolved.holiday.isOffDay?'订阅 · 放假':'订阅 · 补班'):'标准作息',inherited:!resolved.override&&!resolved.holiday};});
 const column=fullColumns.find(c=>c.id===selected.column)||fullColumns[weekly?weekdayOf(day)-1:Math.max(0,fullColumns.findIndex(c=>c.id===day))]||fullColumns[0],columns=narrow?[column]:fullColumns,candidateSlot=column?gridColumnSlots(column).find((s:Data)=>s.id===selected.slot):undefined,slot=candidateSlot&&!isCalendarReadOnly(candidateSlot,columns)?candidateSlot:undefined;
 const dirty=RULE_FIELDS.some(key=>JSON.stringify(v[key])!==JSON.stringify(d.base[key])),busyDraft=legacyBusyChanges(a.drafts.timetable);
 function setValue(next:Data){d.set(calendarValue(next));setError('');}
 function select(columnId:string,id:string|null){const target=fullColumns.find(c=>c.id===columnId);if(id&&target&&isCalendarReadOnly(gridColumnSlots(target).find((s:Data)=>s.id===id),fullColumns))return;setSelected({column:columnId,slot:id});if(!id)setEditing(false);if(!weekly)a.updateUi({timeCalendarDate:columnId});}
 function switchMode(next:string){a.updateUi({timeCalendarMode:next});}
 function setDate(date:string){if(!date)return;a.updateUi({timeCalendarDate:date});setSelected({column:weekly?String(weekdayOf(date)):date,slot:null});}
 const period:Data|undefined=slot?._period,periodScope=period?(!weekly&&period.scope.kind==='weekly'?periodGridScope(slot,columns):{...period.scope,days:[...period.scope.days].sort((a:any,b:any)=>a<b?-1:a>b?1:0)}):null;
 const labelFor=(scope:Data)=>{const days=[...scope.days].sort((a:any,b:any)=>a<b?-1:a>b?1:0),labels=days.map((x:any)=>scope.kind==='weekly'?weekdays[x-1]:x),continuous=days.every((x:any,i:number)=>!i||(scope.kind==='weekly'?x===days[i-1]+1:x===shiftDay(days[i-1],1)));return labels.length>1&&continuous?labels[0]+'至'+labels.at(-1):labels.join('、');};
 const rangeLabel=periodScope?labelFor(periodScope):'',targets=period?fullColumns.filter(c=>c.slots.some((s:Data)=>s.id===period.id)).map(c=>({column:c.id,slot:period.id})):[];
 function editPeriod(current:Data,patch:Data={},scope:Data=current.scope,remove=false){if(!weekly&&current.scope.kind==='weekly')return;const next:Data={...current,...patch,scope};setValue(remove?removeCalendarPeriod(v,next):putCalendarPeriod(v,next));const first=String(scope.days[0]);setSelected({column:first,slot:remove?null:next.id});if(!weekly&&!fullColumns.some(c=>c.id===first))a.updateUi({timeCalendarDate:first});if(remove)setEditing(false);}
 function updateSlots(columnId:string,slots:Data[]){const c=fullColumns.find(c=>c.id===columnId)!;const removed=c.slots.find((s:Data)=>!slots.some(x=>x.id===s.id));if(removed?._period){editPeriod(removed._period,{},removed._period.scope,true);return;}const changed=slots.find(s=>{const old=c.slots.find((x:Data)=>x.id===s.id);return old&&['start','end','endDayOffset','purpose'].some(k=>old[k]!==s[k]);});if(changed?._period)editPeriod(changed._period,{start:changed.start,end:changed.end,endDayOffset:changed.endDayOffset||0,purpose:changed.purpose||''});}
 function createSlots(ids:string[],value:Data){const scope={kind:weekly?'weekly':'dates',days:weekly?ids.map(Number):ids},id=uid();setValue(putCalendarPeriod(v,{...value,id,scope,state:'active'}));setSelected({column:ids[0],slot:id});setEditing(true);}
 function reshapeSlot(id:string,ids:string[],value:Data){const current=fullColumns.flatMap(gridColumnSlots).find((s:Data)=>s.id===id)?._period||calendarPeriods(v).find((p:Data)=>p.id===id);if(current)editPeriod(current,value,{kind:weekly?'weekly':'dates',days:weekly?ids.map(Number):ids});setEditing(true);}
 function moveWholePeriod(id:string,start:number,end:number,days:number){const currentSlot=fullColumns.flatMap(gridColumnSlots).find((s:Data)=>s.id===id);if(!currentSlot?._period)return;const value=moveSlot({},start,end);editPeriod(currentSlot._period,value,shiftPeriodScope(periodGridScope(currentSlot,columns),days));}
 function resizeWholePeriod(id:string,edge:'first'|'last',days:number){const currentSlot=fullColumns.flatMap(gridColumnSlots).find((s:Data)=>s.id===id);if(currentSlot?._period)editPeriod(currentSlot._period,{},resizePeriodScope(periodGridScope(currentSlot,columns),edge,days));}
 function patchSlot(patch:Data){if(period)editPeriod(period,patch,periodScope||period.scope);}
 function editSelected(){if(period)editPeriod(period,{},period.scope,true);}
 async function save(){const submitted=timetableSubmission(d,RULE_FIELDS);try{setError('');const fresh=await a.read('timetable.get'),patch=Object.fromEntries(RULE_FIELDS.filter(key=>JSON.stringify(v[key])!==JSON.stringify(d.base[key])).map(key=>[key,v[key]]));if(changedFields(d.base,patch,fresh.data).length){d.rebase(fresh.data,fresh.versions.personal);throw Error('时间规则在别处也有变化，请核对后再保存。');}const out=await a.write('timetable.update',{data:{...fresh.data,...patch},ifMatch:fresh.versions.personal},{draftKey:d.key,draftValue:submitted,local:true,message:'时间规则已保存，已有安排保持不变'});d.confirm(submitted,{...clean(out.data),...(busyDraft?{busyBlocks:d.base.busyBlocks}:{})},out.versions.personal);}catch(e){setError((e as Error).message);}}
 const calendarDraft={...d,dirty,conflicts:d.conflicts.filter((key:string)=>RULE_FIELDS.includes(key)),clear:()=>{const value={...v};for(const key of RULE_FIELDS)value[key]=d.base[key];d.set(value,{resetHistory:true});}};
 const inspector=<div className="time-slot-editor">
  <div className="time-editor-heading"><h2>{slot?'编辑推荐时段':column.label}</h2>{!narrow&&<Button size="small" variant="text" onClick={()=>setEditing(false)}>收起</Button>}</div>
  <Help>{periodScope?rangeLabel+'共用同一个推荐时段，时间和活动会一起修改。':'在网格中选择推荐时段。'}任务可按实际情况安排。</Help>
  {periodScope?.kind==='weekly'&&<div className="time-period-days" role="group" aria-label="适用星期">{weekdays.map((label,i)=><Checkbox key={i} label={label} checked={periodScope.days.includes(i+1)} onCheckedChange={checked=>{const days=checked?[...periodScope.days,i+1].sort((a,b)=>a-b):periodScope.days.filter((x:number)=>x!==i+1);if(days.length&&period)editPeriod(period,{}, {kind:'weekly',days});}}/>)}</div>}
  {periodScope?.kind==='dates'&&<div className="time-endpoints"><DatePicker label="开始日期" value={periodScope.days[0]} onValueChange={from=>{if(from&&period)try{editPeriod(period,{},dateScope(from,from>periodScope.days.at(-1)?from:periodScope.days.at(-1)));}catch(e){setError((e as Error).message);}}}/><DatePicker label="结束日期" value={periodScope.days.at(-1)} onValueChange={to=>{if(to&&period)try{editPeriod(period,{},dateScope(to<periodScope.days[0]?to:periodScope.days[0],to));}catch(e){setError((e as Error).message);}}}/></div>}
  {slot?<><Select label="参考分类" value={slot.category||''} options={[{value:'',label:'未分类'},...periodCategories]} onValueChange={category=>patchSlot({category:category||null})}/><Help>工作、学习、生活仅供参考，不限制任务安排。</Help><TextField label="推荐活动" value={slot.purpose||''} onValueChange={purpose=>patchSlot({purpose})}/><div className="time-endpoints"><TimePicker label="开始" value={slot.start} onValueChange={start=>patchSlot({start})}/><TimePicker label="结束" value={slot.end==='24:00'?'00:00':slot.end} onValueChange={end=>patchSlot({end,...(slot.end==='24:00'?{endDayOffset:1}:{})})}/></div><Checkbox label="结束于次日" checked={slot.endDayOffset===1||slot.end==='24:00'} onCheckedChange={x=>patchSlot({endDayOffset:x===true?1:0,...(slot.end==='24:00'?{end:'00:00'}:{})})}/>{!slot._calendarReference&&<Button size="small" tone="danger" variant="text" onClick={editSelected}><Trash2 size={14}/>移除时段</Button>}</>:<Help>在网格中拖动，标注推荐活动的时间。</Help>}
  {!weekly&&!slot&&<><Select label="日期性质" value={column.dayType||''} options={[{value:'',label:'未指定'},{value:'work',label:'工作日'},{value:'rest',label:'休息日'},{value:'leave',label:'请假'},{value:'holiday',label:'放假日'},{value:'makeup',label:'调休工作日'}]} onValueChange={dayType=>{const old=v.overrides.find((x:Data)=>x.date===column.id);setValue({...v,overrides:[...v.overrides.filter((x:Data)=>x.date!==column.id),{...old,id:old?.id||uid(),date:column.id,slots:structuredClone(column.slots),profileId:undefined,dayType:dayType||null}]});}}/><TextField label="当天说明" value={v.overrides.find((x:Data)=>x.date===column.id)?.note||''} onValueChange={note=>{const old=v.overrides.find((x:Data)=>x.date===column.id);setValue({...v,overrides:[...v.overrides.filter((x:Data)=>x.date!==column.id),{...old,id:old?.id||uid(),date:column.id,slots:structuredClone(column.slots),profileId:undefined,note}]});}}/>{(column.override||v.periods?.some((p:Data)=>p.scope.kind==='dates'&&p.scope.days.includes(column.id)))&&<Button size="small" variant="text" onClick={()=>{setValue({...v,overrides:v.overrides.filter((x:Data)=>x.date!==column.id),...(v.periods?{periods:v.periods.flatMap((p:Data)=>{if(p.scope.kind!=='dates'||!p.scope.days.includes(column.id))return [p];const days=p.scope.days.filter((day:string)=>day!==column.id);return days.length?[{...p,scope:{...p.scope,days}}]:[];})}:{})});setEditing(false);}}>恢复继承作息</Button>}</>}
 </div>;
 return <div ref={root} className="time-calendar-settings"><header className="of-page-heading"><div><h1>时间与日历</h1><p>作息只推荐适合做什么，任务可按实际情况安排。</p></div></header>
  <div className="journal-modes"><ToggleGroup label="时间日历模式" value={mode} onValueChange={switchMode} options={[{value:'weekly',label:'标准作息'},{value:'exceptions',label:'日期例外'},{value:'holidays',label:'节假日订阅'}]}/></div>
  {busyDraft&&<div className="time-calendar-notice"><span>有未保存的日程更改，已为你保留。</span><Button size="small" variant="text" onClick={()=>{a.setPage('forecast');a.updateUi({forecastBucket:day,legacyBusyDraftOpen:true});}}>到预测中处理</Button></div>}
  {mode==='holidays'?<HolidaySettings onEditStandard={()=>switchMode('weekly')} onViewDate={date=>{setDate(date);switchMode('exceptions');}}/>:<>
   <CalendarConflicts conflicts={holiday?.conflicts}/><Conflicts draft={calendarDraft} labels={{base:'标准作息兼容数据',periods:'跨日期推荐时段',overrides:'日期例外',timezone:'时区'}}/>
   <div className={'time-calendar-toolbar '+(weekly?'is-weekly':'')}><div className="inline time-calendar-navigation">{weekly?<strong>默认的一周</strong>:<Button size="small" variant="text" onClick={()=>setDate(today(v.timezone))}>回到今天</Button>}</div>{!weekly&&<Button size="small" variant="text" onClick={()=>{setSelected({column:column.id,slot:null});setEditing(true);}}>当天设置</Button>}</div>
   {narrow&&<div className="time-single-day-picker">{fullColumns.map(c=><button key={c.id} aria-pressed={column.id===c.id} className={column.id===c.id?'selected':''} onClick={()=>select(c.id,null)}>{weekly?c.label:c.label.slice(0,5)}</button>)}</div>}
   <div className={'time-calendar-layout '+(!weekly?'with-dates ':'')+(editing&&!drawerEditor?'with-editor ':'')+(width<640?'stacked-calendar':'')}>
    {!weekly&&<div className="time-calendar-dates">{narrow?<details className="time-mini-month-disclosure"><summary>日期导航 · {day.slice(0,7)}</summary><TimeCalendarMonth day={day} timetable={v} cache={holiday?.cache} onSelect={setDate}/></details>:<TimeCalendarMonth day={day} timetable={v} cache={holiday?.cache} onSelect={setDate}/>}<DateRangeSettings value={v} day={day} onChange={setValue}/></div>}
    <div className="time-calendar-grid-area"><TimeCalendarGrid columns={columns} selected={{...selected,column:column.id,rangeLabel,targets}} onSelect={select} onEdit={()=>setEditing(true)} onChange={updateSlots} onCreate={createSlots} onReshape={reshapeSlot} onMove={moveWholePeriod} onScopeResize={resizeWholePeriod}/><div className="time-grid-legend"><small>拖动整体移动 · 边缘调整日期与时间 · Shift拖动重划范围</small></div>{!weekly&&<small className="time-standard-reference-note">虚线为标准参考，实线为节假日或本人调整；拖动网格绘制例外。</small>}{column.holiday&&<Help>{column.holiday.name} · {column.holiday.isOffDay?'放假':'补班'}{column.override?'，当前采用本人调整':''}。已有任务和日程保持不变。</Help>}</div>
    {editing&&!drawerEditor&&inspector}
   </div>
   {drawerEditor&&<Drawer open={editing} title={slot?'编辑推荐时段':'当天设置'} onClose={()=>setEditing(false)} size={360} footer={false}><div className="tm-app overlay-skin omni-app">{inspector}</div></Drawer>}
   <details className="time-calendar-basics"><summary>时间表与时区 <small>{v.name} · {v.timezone}</small></summary><div className="form-grid"><TextField label="时间表名称" value={v.name} onValueChange={name=>setValue({...v,name})}/><TextField label="时区" value={v.timezone} onValueChange={timezone=>setValue({...v,timezone})}/><DatePicker label="生效日期（选填）" value={v.effectiveFrom||''} onValueChange={effectiveFrom=>setValue({...v,effectiveFrom:effectiveFrom||null})}/></div></details>
   {error&&<p className="field-error" role="alert">{error}</p>}
   <DraftBar draft={calendarDraft} onSave={()=>void save()} onReload={async()=>{const fresh=await a.read('timetable.get');d.rebase(fresh.data,fresh.versions.personal);}}/>
  </>}
 </div>;
}

function DateRangeSettings({value,day,onChange}:{value:Data,day:string,onChange:(v:Data)=>void}){
 const [start,setStart]=useState(day),[end,setEnd]=useState(day),[profile,setProfile]=useState(''),[error,setError]=useState('');
 useEffect(()=>{setStart(day);setEnd(day);},[day]);
 return <details className="time-date-range"><summary>连续日期调整</summary><DatePicker label="开始日期" value={start} onValueChange={setStart}/><DatePicker label="结束日期" value={end} onValueChange={setEnd}/><Select label="采用作息" value={profile} options={[{value:'',label:'恢复继承'},...standardProfileOptions(value)]} onValueChange={setProfile}/><Button size="small" onClick={()=>{try{onChange(applyDateTemplate(value,start,end,profile,uid));setError('');}catch(e){setError((e as Error).message);}}}>应用到所选日期</Button>{error&&<p className="field-error" role="alert">{error}</p>}</details>;
}
