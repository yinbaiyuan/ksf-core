import React,{useEffect,useRef,useState} from 'react';
import {CalendarDays,CheckCircle2} from 'lucide-react';
import {useApp,useDraft} from './state';
import {Button,Select,Help,Conflicts} from './components';
import {Data,today} from './shared';
import {holidayConfiguration} from '../domain/holiday-model.mjs';
import {changedFields} from './edit-queue.mjs';
import {holidayProfileSummary,holidayProfileOptions,holidayMappingError,standardScheduleDraftChanged,holidayActivationState,holidayRefreshMessage,holidayDateGroups} from './holiday-settings-model.mjs';
import './holiday-settings.css';

export function HolidaySettings({onEditStandard,onViewDate}:{onEditStandard:()=>void,onViewDate:(day:string)=>void}){
 const a=useApp(),tt=a.w.timetable,d=useDraft('holiday-subscription',holidayConfiguration(tt),tt._version),v=d.value;
 const [status,setStatus]=useState<Data|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[phase,setPhase]=useState(''),[year,setYear]=useState(today(tt.timezone).slice(0,4));
 const alive=useRef(true),locked=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function load(){const out=await a.read('holidays.status');if(alive.current)setStatus(out.data);return out;}
 useEffect(()=>{void load().catch((e:Error)=>{if(alive.current)setError(e.message);});},[a.collectionRevision.timetable,a.revision]);
 useEffect(()=>{if(d.dirty&&d.version!==tt._version)d.rebase(holidayConfiguration(tt),tt._version);},[tt._version]);
 const actual=status?.configuration||holidayConfiguration(tt),enabled=actual.enabled,profiles=holidayProfileOptions(tt,v),state=holidayActivationState(status,year),busy=!!phase||!!a.unknown;
 const mappingDirty=['offProfileId','workProfileId'].some(key=>v[key]!==d.base[key]),hasDraft=d.dirty,standardDraft=standardScheduleDraftChanged(a.drafts.timetable),years=[...new Set([Number(today(tt.timezone).slice(0,4))-1,Number(today(tt.timezone).slice(0,4)),Number(today(tt.timezone).slice(0,4))+1,...(status?.years||[]).map((r:Data)=>r.year)])].sort((a,b)=>a-b);
 const groups=holidayDateGroups(status?.cache,year),record=status?.years?.find((r:Data)=>r.year===Number(year));
 const stamp=(value:string)=>new Date(value).toLocaleString('zh-CN',{timeZone:tt.timezone});
 async function update(force=true){
  if(alive.current)setPhase('updating');
  const out=await a.write('holidays.refresh',{force,year:Number(year)},{quiet:true,local:true});
  if(alive.current){setStatus(out.data);setMessage(holidayRefreshMessage(out.data,year));}
  return out;
 }
 async function run(save:boolean,stop=false){
  if(locked.current||a.unknown)return;locked.current=true;setError('');setMessage('');setPhase(save?'saving':'updating');
  try{
   if(save){
    const submitted=structuredClone({...v,enabled:!stop});
    if(!stop){const problem=holidayMappingError(tt,submitted);if(problem)throw Error(problem);}
    const fresh=await a.read('timetable.get'),latest=holidayConfiguration(fresh.data);
    if(changedFields(d.base,submitted,latest).length){d.rebase(latest,fresh.versions.personal);throw Error('订阅设置在别处已改变，请核对标出的内容后再保存。');}
    // Stopping changes only the saved subscription switch; unfinished mapping edits stay in the draft.
    const patch=stop?{enabled:false}:submitted;
    const out=await a.write('holidays.configure',{patch,ifMatch:fresh.versions.personal},{draftKey:stop?undefined:d.key,draftValue:v,quiet:true,local:true});
    if(stop){d.rebase(holidayConfiguration(out.data),out.versions.personal);if(alive.current)setMessage('订阅已停用，已下载的数据保留。');}
    else d.confirm(v,holidayConfiguration(out.data),out.versions.personal);
    const loaded=await load();
    if(!stop&&loaded.data.configuration.enabled)await update(true);
   }else await update();
  }catch(e){
   const err=e as Error&{code?:string};if(alive.current)setError(err.message);
   if(err.code==='CONFLICT')try{const fresh=await a.read('timetable.get');d.rebase(holidayConfiguration(fresh.data),fresh.versions.personal);}catch{/* Keep the local draft when a fresh read is unavailable. */}
  }finally{locked.current=false;if(alive.current)setPhase('');}
 }
 return <div className="holiday-settings holiday-subscription-page" aria-busy={!!phase}>
  <div className="holiday-subscription-heading"><CalendarDays size={21}/><h2>中国大陆节假日与调休</h2></div>
  <div className={'holiday-activation-state is-'+state.tone} role="status">{state.tone==='ready'&&<CheckCircle2 size={15}/>}<strong>{a.unknown?.method?.startsWith('holidays.')?'订阅操作结果待核对':phase==='saving'?'正在保存订阅设置…':phase==='updating'?'正在获取放假与补班日期…':state.label}</strong><span>{status?.lastCheckedAt?'最近检查 '+stamp(status.lastCheckedAt):'尚未获取节假日安排'}</span></div>
  {!enabled&&<Help>选择放假日和补班日采用的作息，然后启用。启用后每天自动检查更新。</Help>}
  <Conflicts draft={d} labels={{enabled:'启用订阅',offProfileId:'放假作息',workProfileId:'补班作息'}}/>
  <div className="holiday-mappings">
   {([['offProfileId','放假日'],['workProfileId','补班日']] as const).map(([key,label])=><div className="holiday-mapping-row" key={key}><Select label={label+'采用'} placeholder="选择标准作息" value={v[key]||''} disabled={busy} options={[{value:'',label:'请选择标准作息'},...profiles]} onValueChange={value=>{d.set({...v,[key]:value||null});setError('');}}/><p className="holiday-profile-preview">{holidayProfileSummary(tt,v[key])}</p></div>)}
  </div>
  {standardDraft&&<p className="holiday-standard-draft">标准作息有未保存修改，订阅暂用已保存版本。<Button size="small" variant="text" onClick={onEditStandard}>去保存作息</Button></p>}
  <div className="holiday-subscription-actions"><Button size="small" variant="solid" tone="primary" loading={!!phase} disabled={busy||d.conflicts.length>0||!status} onClick={()=>void run(!enabled||mappingDirty)}>{enabled?(mappingDirty?'保存并更新':'立即更新'):'启用并更新'}</Button>{enabled&&<Button size="small" disabled={busy} onClick={()=>void run(true,true)}>停用订阅</Button>}{hasDraft&&<Button size="small" variant="text" disabled={busy} onClick={()=>{d.clear();setError('');}}>撤销修改</Button>}{!standardDraft&&<Button size="small" variant="text" onClick={onEditStandard}>编辑标准作息</Button>}<span>{mappingDirty?'作息修改尚未应用':enabled?'应用打开时每天检查一次':'点击启用后立即下载'}</span></div>
  {error&&<p role="alert" className="field-error">{error}</p>}{message&&<p role="status" className="holiday-update-message">{message}</p>}
  <Help>本人日期例外优先；订阅只调整推荐作息，已有任务和日程保持不变。</Help>
  <div className="holiday-downloaded"><div className="holiday-downloaded-heading"><h3>放假与补班安排</h3><Select aria-label="查看订阅年份" size="small" value={year} options={years.map(value=>({value:String(value),label:value+'年'}))} onValueChange={setYear}/></div>
   <p className="holiday-year-state">{record?({ready:'已获取',cached:'使用最近成功缓存',unpublished:'待公布',error:'获取失败'} as Data)[record.state]:'尚未下载'}{groups.length>0&&' · '+groups.reduce((n:number,g:Data)=>n+g.days.length,0)+'个日期'}{!enabled&&groups.length>0&&' · 订阅已停用，当前不应用'}{record?.lastSuccessAt&&<span>最近成功 {stamp(record.lastSuccessAt)}</span>}</p>
   {record?.error&&<p className="field-error">{record.error.message}</p>}
   {groups.length?<table className="holiday-dates-table"><thead><tr><th scope="col">日期</th><th scope="col">节日</th><th scope="col">安排</th></tr></thead><tbody>{groups.map((g:Data)=><tr key={g.start}><td><button type="button" onClick={()=>onViewDate(g.start)} aria-label={'查看 '+g.start+' 的日期例外'}>{g.start.slice(5).replace('-','月')+'日'}{g.end!==g.start&&'–'+g.end.slice(5).replace('-','月')+'日'}</button></td><td>{g.name}</td><td>{g.isOffDay?'放假':'补班'}</td></tr>)}</tbody></table>:<p className="holiday-empty">{!enabled?'启用后，这里会列出获取到的放假和补班日期。':record?.state==='unpublished'?'该年安排尚未公布，后续自动检查。':'暂无该年安排，可点击立即更新重试。'}</p>}
   <details className="holiday-source-details"><summary>数据来源与相邻年份</summary><p><a href="https://github.com/NateScarlet/holiday-cn" target="_blank" rel="noreferrer">holiday-cn</a> 根据政府公告整理；离线时保留成功缓存。</p>{status?.years.map((r:Data)=><div key={r.year}><strong>{r.year}年</strong> <span>{({ready:'已获取',cached:'使用缓存',unpublished:'待公布',error:'更新失败'} as Data)[r.state]}</span>{r.papers.map((url:string,i:number)=><a key={url} href={url} target="_blank" rel="noreferrer">公告{r.papers.length>1?' '+(i+1):''}</a>)}</div>)}</details>
  </div>
 </div>;
}
