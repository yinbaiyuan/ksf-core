import {ToggleGroup} from '@ksf/sdk/toggle-group';
import React,{useEffect,useState,useRef} from 'react';
import {ChevronLeft,ChevronRight,Flag,Check,History,ArrowRight} from 'lucide-react';
import {useApp,useDraft} from './state';
import {Button,TextArea,Select,Help,Conflicts} from './components';
import {Data,dayLabel,shiftDay,today,dateSummary} from './shared';
import {monthGrid} from './calendar-model.mjs';
import {at,epoch} from '../domain/dates.mjs';
import {REVIEW_GROUPS,dailyReviewAccess,boundedReviewDate} from '../domain/daily-review-fields.mjs';
import './daily-review.css';

function useReviewToday(timezone:string){
 const [,setDay]=useState(()=>today(timezone));
 useEffect(()=>{let timer:ReturnType<typeof setTimeout>;const update=()=>{clearTimeout(timer);const day=today(timezone);setDay(day);const midnight=epoch(at(shiftDay(day,1),'00:00',timezone),timezone)!;timer=setTimeout(update,Math.max(25,Math.min(60000,midnight-Date.now()+25)));};update();document.addEventListener('visibilitychange',update);return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',update);};},[timezone]);
 return today(timezone);
}

function CalendarMarker({state,cleared=false}:{state?:string,cleared?:boolean}){
 return <span className={'review-calendar-marker '+(state||'')+(cleared?' is-cleared':'')} aria-hidden="true">{state==='completed'?<Check size={12}/>:state?<i/>:null}</span>;
}

export function ReviewDirectory(){
 const a=useApp(),[items,setItems]=useState<Data[]>([]),[clearedDates,setClearedDates]=useState<string[]>([]),day=useReviewToday(a.w.timezone),selected=boundedReviewDate(a.date,day),monthToday=day.slice(0,7)+'-01',requestedMonth=a.ui.reviewMonth||selected.slice(0,7)+'-01',base=requestedMonth>monthToday?monthToday:requestedMonth;
 useEffect(()=>{if(a.date!==selected)a.setDate(selected);a.updateUi({reviewMonth:selected.slice(0,7)+'-01'});},[a.date,selected]);
 useEffect(()=>{let alive=true;a.read('dailyReview.list').then((r:Data)=>{if(alive){setItems(r.data.items);setClearedDates(r.data.inboxClearedDates||[]);}}).catch((e:Error)=>a.setError(e.message));return()=>{alive=false;};},[a.collectionRevision.records,a.collectionRevision.tasks,day]);
 const cleared=new Set(clearedDates);
 const status=new Map(items.map(item=>[item.date,item.status]));
 for(const [key,draft]of Object.entries(a.drafts) as [string,Data][])if(key.startsWith('daily-review:')&&JSON.stringify(draft.base)!==JSON.stringify(draft.value))status.set(key.slice(13),'draft');
 function month(delta:number){const d=new Date(base+'T12:00Z');d.setUTCMonth(d.getUTCMonth()+delta);const next=d.toISOString().slice(0,10);if(next<=monthToday)a.updateUi({reviewMonth:next});}
 function select(date:string){if(date>day)return;a.setDate(date);a.updateUi({reviewMonth:date.slice(0,7)+'-01',selectedTask:null,inspectorKind:null});}
 return <div className="of-forecast-directory review-directory">
  <button className={'of-forecast-range '+(a.date===day?'selected':'')} onClick={()=>select(day)}><span>今天</span><small>{day.slice(5).replace('-','/')}</small></button>
  <div className="of-month-heading"><Button size="small" shape="circle" aria-label="复盘上个月" onClick={()=>month(-1)} icon={<ChevronLeft size={14}/>}/><strong>{base.slice(0,4)}年{Number(base.slice(5,7))}月</strong><Button size="small" shape="circle" aria-label="复盘下个月" disabled={base>=monthToday} onClick={()=>month(1)} icon={<ChevronRight size={14}/>}/></div>
  <div className="of-month-weekdays of-month-weekdays--aligned">{['日','一','二','三','四','五','六'].map(d=><span key={d}>周{d}</span>)}</div>
  <div className="of-month-grid of-month-grid--aligned review-month-grid">{monthGrid(base).map(d=><button key={d} disabled={d>day} aria-label={d+'，'+(d>day?'未来日期不可选择':(status.get(d)==='completed'?'已完成复盘':status.has(d)?'有草稿':'未复盘')+(cleared.has(d)?'，当天已清空收件箱':''))} aria-pressed={selected===d} aria-current={d===day?'date':undefined} className={(selected===d?'selected ':'')+(d===day?'is-today ':'')+(d.slice(0,7)!==base.slice(0,7)?'outside-month':'')} onClick={()=>select(d)}><small className="of-month-date">{Number(d.slice(8))}</small><span className="of-month-meta review-calendar-marks" aria-hidden="true">{d<=day&&(status.has(d)||cleared.has(d))&&<CalendarMarker state={status.get(d)} cleared={cleared.has(d)}/>}</span></button>)}</div>
  <div className="review-calendar-legend"><span><CalendarMarker state="completed"/>已完成</span><span><CalendarMarker state="draft"/>有草稿</span><span><CalendarMarker cleared/>当天清空过</span></div>
 </div>;
}

export function Review({onOpen}:{onOpen:(id:string)=>void}){
 const a=useApp(),[data,setData]=useState<Data|null>(null),[failure,setFailure]=useState(''),currentDay=useReviewToday(a.w.timezone),selected=boundedReviewDate(a.date,currentDay);
 const currentDate=useRef(selected);currentDate.current=selected;
 useEffect(()=>{if(a.date!==selected)a.setDate(selected);},[a.date,selected]);
 async function load(){const day=selected,r=await a.read('dailyReview.get',{date:day});if(currentDate.current===day){setData(r.data);setFailure('');}return r.data;}
 function accept(out:Data){if(currentDate.current!==out.data.date)return;setData(prev=>prev?{...prev,record:{...out.data,_version:out.versions[out.data.id]},form:out.data.dailyReview.draft||out.data.dailyReview.versions.at(-1)?.form,latest:out.data.dailyReview.versions.at(-1)||null}:prev);}
 useEffect(()=>{let alive=true;a.read('dailyReview.get',{date:selected}).then((r:Data)=>{if(alive){setData(r.data);setFailure('');}}).catch((e:Error)=>{if(alive)setFailure(e.message);});return()=>{alive=false;};},[selected,currentDay,a.collectionRevision.tasks,a.collectionRevision.projects,a.collectionRevision.records,a.collectionRevision.timetable]);
 if(failure)return <div className="daily-review"><Help>{failure}</Help><Button onClick={()=>void load().catch((e:Error)=>setFailure(e.message))}>重试读取</Button></div>;
 if(!data||data.date!==selected)return <div className="daily-review"><Help>正在读取这一天的复盘…</Help></div>;
 return <ReviewDay key={selected} data={data} currentDay={currentDay} onLoad={load} onSaved={accept} onOpen={onOpen}/>;
}

function ReviewDay({data,currentDay,onLoad,onSaved,onOpen}:{data:Data,currentDay:string,onLoad:()=>Promise<Data>,onSaved:(out:Data)=>void,onOpen:(id:string)=>void}){
 const a=useApp(),record=data.record,review=record?.dailyReview,latest=data.latest;
 const d=useDraft('daily-review:'+data.date,data.form,record?._version||'missing');
 const [priorityOnly,setPriorityOnly]=useState(false),[history,setHistory]=useState(false),[version,setVersion]=useState<number|null>(null),[busy,setBusy]=useState(false),[failure,setFailure]=useState('');
 const tomorrowField=useRef<HTMLDivElement>(null);
 const completing=a.ui['reviewCompleting:'+data.date];
 useEffect(()=>{if(completing&&!a.unknown&&latest?.number>=completing){a.updateUi({['reviewCompleting:'+data.date]:null,['reviewEditing:'+data.date]:false});setFailure('');}},[completing,a.unknown,latest?.number]);
 const access=dailyReviewAccess(data.date,currentDay,!!latest),past=data.date<currentDay,locked=!access.canWrite;
 const editing=!!a.ui['reviewEditing:'+data.date]||!!review?.draft||d.dirty;
 const readOnly=locked||version!=null||!!latest&&!editing;
 const chosen=version!=null?review?.versions.find((v:Data)=>v.number===version):latest;
 const facts=past&&latest?chosen?.facts||latest.facts:readOnly?chosen?.facts||data.facts:data.facts,fields=locked&&!chosen?d.value:readOnly?chosen?.form||data.form:d.value,tz=facts.timezone,completedView=readOnly&&!!chosen,hasDraft=!!review?.draft||d.dirty,showWriting=!locked||!!latest||hasDraft;
 const total=facts.priority,rows=facts.rows.filter((row:Data)=>!priorityOnly||row.flagged),activity=a.activity[d.key];
 const clearing=data.inboxClearing,isToday=data.date===currentDay,clearedAt=clearing?.firstClearedAt?new Intl.DateTimeFormat('zh-CN',{timeZone:clearing.timezone||tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(clearing.firstClearedAt)):'';
 const available=data.tomorrowTasks as Data[],tomorrowOptions=[{value:'',label:'暂不选择'},...available.map(task=>({value:task.id,label:(task.flagged?'重点 · ':'')+task.name}))];
 if(fields.tomorrowTaskId&&!available.some(task=>task.id===fields.tomorrowTaskId))tomorrowOptions.push({value:fields.tomorrowTaskId,label:latest?.arrangement?.name||'原任务已关闭或移除'});
 const nextSelection=chosen?.arrangement||(fields.tomorrowTaskId?{taskId:fields.tomorrowTaskId,name:available.find(task=>task.id===fields.tomorrowTaskId)?.name||'原先选择的任务'}:null);
 const timeText=(value:Data|null)=>{const text=dateSummary(value,tz);return text.startsWith(data.date.slice(0,4)+'-')?text.slice(5):text||'—';};
 const set=(key:string,value:string)=>{if(locked)return;setFailure('');d.set({...d.value,[key]:value});};
 async function save(complete:boolean){
  if(!dailyReviewAccess(data.date,today(a.w.timezone),!!latest).canWrite){setFailure('新建复盘仅限当天，过去未完成的复盘只能查看。');return;}
  setBusy(true);setFailure('');const submitted=structuredClone(past&&latest?{...d.value,tomorrowTaskId:latest.form.tomorrowTaskId||''}:d.value);
  if(past&&d.value.tomorrowTaskId!==submitted.tomorrowTaskId)d.set(submitted);
  if(complete)a.updateUi({['reviewCompleting:'+data.date]:(latest?.number||0)+1});
  try{
   const out=await a.write(complete?'dailyReview.complete':'dailyReview.save',{date:data.date,form:submitted,ifMatch:d.version,...(complete?{token:data.token}:{})},{draftKey:d.key,draftValue:submitted,message:complete?(latest?'已保存更正，历史版本已保留':'已完成复盘，快照已保留'):'草稿已保存'});
   onSaved(out);d.confirm(submitted,submitted,out.versions[out.data.id]);
   a.updateUi({['reviewEditing:'+data.date]:!complete,['reviewCompleting:'+data.date]:null});setVersion(null);
  }catch(e){const code=(e as Data).code;if(code&&!['INVALID_RESPONSE','OUTCOME_UNKNOWN','INTERNAL_ERROR'].includes(code))a.updateUi({['reviewCompleting:'+data.date]:null});setFailure((e as Error).message);if(code==='INVALID_TOMORROW_TASK'){tomorrowField.current?.scrollIntoView({block:'center'});tomorrowField.current?.focus();}}finally{setBusy(false);}
 }
 async function update(){try{const fresh=await onLoad();if((fresh.record?._version||'missing')!==d.version)d.rebase(fresh.form,fresh.record?._version||'missing');setFailure('');}catch(e){setFailure((e as Error).message);}}
 function correct(){if(locked)return;setVersion(null);a.updateUi({['reviewEditing:'+data.date]:true});}
 return <div className="daily-review">
  <header className="of-page-heading review-heading"><div><h1>{dayLabel(data.date)} · 日复盘</h1><p>{data.date.replaceAll('-','/')}<span className={'review-status '+(completedView?'is-completed':'')}>{completedView?'已完成':locked?(hasDraft?'草稿（仅查看）':'未复盘'):editing?'草稿':'待复盘'}{completedView?' · 第'+chosen.number+'版':''}</span>{past&&facts.basis!=='snapshot'&&<span>按当前数据回看</span>}</p></div><div className="review-heading-actions"><button className="icon-action" aria-label="复盘前一天" onClick={()=>a.setDate(shiftDay(data.date,-1))}><ChevronLeft size={17}/></button><button className="icon-action" aria-label="复盘后一天" disabled={data.date>=currentDay} onClick={()=>a.setDate(boundedReviewDate(shiftDay(data.date,1),currentDay))}><ChevronRight size={17}/></button>{review?.versions.length>0&&<button className="of-text-command" onClick={()=>setHistory(!history)}><History size={14}/>修改记录</button>}</div></header>
  {history&&<section className="review-history" aria-label="复盘修改记录">{review.versions.slice().reverse().map((v:Data)=><button key={v.number} aria-pressed={version===v.number} onClick={()=>setVersion(v.number)}>第{v.number}版 <time>{new Date(v.completedAt).toLocaleString('zh-CN',{timeZone:tz,hour12:false})}</time></button>)}{version!=null&&<Button size="small" variant="text" onClick={()=>setVersion(null)}>返回当前复盘</Button>}</section>}
  <section className="review-overview" aria-label="标旗重点完成情况"><div className="review-priority-label"><Flag size={17} fill="currentColor"/><strong>当天重点</strong><span>标旗任务</span></div><div className="review-totals"><span><b>{total.total}</b> 总数</span><span className="review-done"><b>{total.completed}</b> 完成</span><span><b>{total.unfinished}</b> 未完成</span>{total.unknown>0&&<span><b>{total.unknown}</b> 待核对</span>}</div></section>
  <div className="review-inbox" aria-label="当日收件箱清空情况"><span>收件箱</span><strong>{clearing?.cleared?'当天已清空过':isToday?'今日尚无清空记录':'暂无记录'}</strong>{clearedAt&&<small>首次 {clearedAt}</small>}{isToday&&!clearing?.cleared&&<button className="of-text-command" onClick={()=>{a.updateUi({taskScope:'inbox',inboxView:'collected'});a.setPage('tasks');}}>去整理<ArrowRight size={12}/></button>}</div>
  <div className="review-list-tools"><h2>任务清单</h2><ToggleGroup label="任务显示范围" value={priorityOnly?'priority':'all'} onValueChange={next=>setPriorityOnly(next==='priority')} options={[{value:'all',label:'全部'},{value:'priority',label:'只看重点',icon:<Flag size={13}/>}]} /></div>
  <div className="review-table-scroll"><table className="review-task-table"><caption className="review-visually-hidden">{data.date}任务清单；点击任务名称查看详情</caption><colgroup><col className="review-col-name"/><col className="review-col-state"/><col className="review-col-date"/><col className="review-col-date"/></colgroup><thead><tr><th scope="col">任务名称</th><th scope="col">状态</th><th scope="col">截止时间</th><th scope="col">实际完成时间</th></tr></thead>{REVIEW_GROUPS.map(([id,title],index)=>{const items=rows.filter((row:Data)=>row.group===id);if(index>2&&!items.length)return null;return <tbody key={id} data-review-group={id}><tr className="review-group"><th colSpan={4} scope="rowgroup"><span>{title}</span><small>{items.length} 项</small>{items.some((row:Data)=>row.flagged)&&<small className="review-group-priority"><Flag size={10}/>{items.filter((row:Data)=>row.flagged).length}</small>}</th></tr>{items.length?items.map((row:Data)=><tr key={row.id} data-review-task={row.id} className={row.flagged?'is-priority':''}><td><button className="review-task-name" onClick={()=>onOpen(row.id)} title={row.name}>{row.flagged&&<Flag size={12} fill="currentColor" aria-label="标旗重点"/>}<span>{row.name}</span></button></td><td className={row.completed?'review-done':''}>{row.status}</td><td><time title={dateSummary(row.dueDate,tz)} dateTime={row.dueDate?.value}>{timeText(row.dueDate)}</time></td><td><time title={dateSummary(row.completionDate,tz)} dateTime={row.completionDate?.value}>{timeText(row.completionDate)}</time></td></tr>):<tr><td colSpan={4} className="review-empty">{priorityOnly?'没有这类重点任务':'没有这类任务'}</td></tr>}</tbody>;})}</table></div>
  <details className="review-scope"><summary>统计口径与来源</summary><p>按截止日期分组，标旗即重点；无截止日期单列。未完成清单包含当日及往期到期任务。当天计划和标旗的无截止任务也会列出。未完成不代表没有推进。</p><p>{facts.basis==='snapshot'?'任务清单为完成复盘时保留的快照；收件箱清空情况独立显示当日操作记录。点击名称打开任务当前详情。':'当前按应用内任务数据回看；历史标旗与改期前状态无法还原。过去日期没有可靠清空记录时保留未知。完成复盘后固定任务清单。'}</p></details>
  {locked&&<p className="review-date-notice" role="status">{hasDraft?'当日未完成复盘，已保留的草稿仅供查看，不能跨日补做。':'当天没有已完成的复盘，只能查看任务记录；新建复盘仅限今天。'}</p>}
  {showWriting&&<section className="review-writing" aria-label="补充复盘"><h2>补充复盘 <small>选填</small></h2><Conflicts draft={d} labels={{remember:'今天最值得记住什么',adjust:'下一次准备怎么调整',tomorrowTaskId:'明日任务'}}/>
   <TextArea label="今天最值得记住什么（选填）" value={fields.remember} readOnly={readOnly} disabled={busy} onValueChange={v=>set('remember',v)} placeholder="一件做得好的事，或一个值得记住的发现。" autoSize minRows={2} maxRows={12}/>
   <TextArea label="下一次准备怎么调整（选填）" value={fields.adjust} readOnly={readOnly} disabled={busy} onValueChange={v=>set('adjust',v)} placeholder="写一个下次可以直接照做的调整。" autoSize minRows={2} maxRows={12}/>
   {readOnly||past?<div className="review-next-read"><strong>{past?'当时选择的明日任务（只读）':'明天先做哪项任务（选填）'}</strong><p>{nextSelection?<button className="of-text-command" onClick={()=>onOpen(nextSelection.taskId)}>{nextSelection.name}</button>:'未选择'}</p>{chosen?.arrangement&&<small>已安排至 {chosen.arrangement.date}</small>}</div>:<div ref={tomorrowField} tabIndex={-1}><Select label="明天先做哪项任务（选填）" value={fields.tomorrowTaskId} options={tomorrowOptions} onValueChange={v=>set('tomorrowTaskId',v)} disabled={busy}/><p className="review-field-help">完成复盘时，将所选任务的计划移至 {shiftDay(data.date,1)}，保留已有时刻与日程时长。</p></div>}
  </section>}
  {(failure||activity?.state==='error')&&<div className="review-error" role="alert"><span>{failure||activity.message}</span>{['CONFLICT','REVIEW_CHANGED'].includes(activity?.code)&&<Button size="small" onClick={()=>void update()}>更新清单并保留输入</Button>}</div>}
  <footer className="review-footer"><span>{locked?'此日期仅可查看':readOnly?'已保留任务快照与复盘内容':busy?'正在保存…':past?'更正历史内容，原任务快照与安排保留':'填写时自动保留草稿'}</span><div>{locked?<Button onClick={()=>a.setDate(currentDay)}>回到今天</Button>:readOnly?<Button onClick={correct} disabled={busy||!!a.unknown}>补充或更正</Button>:<><Button onClick={()=>void save(false)} disabled={busy||!!a.unknown||d.conflicts.length>0}>保存草稿</Button><Button variant="solid" tone="primary" onClick={()=>void save(true)} disabled={busy||!!a.unknown||d.conflicts.length>0}>{latest?'保存更正':'完成复盘'}</Button></>}</div></footer>
 </div>;
}
