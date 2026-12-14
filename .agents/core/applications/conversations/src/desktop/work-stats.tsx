import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ChartNoAxesCombined, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type { WidgetProps } from '@ksf/sdk/desktop/registry';
import type { WorkActivity, WorkMetric, WorkPeriod, WorkStats, WorkTarget } from '../types';
import { Sheet } from '@ksf/sdk/components/ui/sheet';
import { currentWorkBucket, workMetricCount, workBucketLabel, workBucketRows, nextWorkMidnight, workDateRange, workMetrics, workPageSize, workPeriodLabels, workRows, workSearch, workTargets, workTasks, workTurnBuckets, type WorkBucket, type WorkSummary } from '../work-stats-model';
import './work-stats.css';

function useWorkStats(visible: boolean) {
  const [data, setData] = useState<WorkStats | WorkSummary | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const refresh = useRef<(force?: boolean) => void>(() => {});
  useEffect(() => {
    if (!visible) return;
    let live = true, pending = false, midnight: ReturnType<typeof setTimeout>; const controller = new AbortController();
    const load = async (force = false) => {
      if (pending || document.hidden) return; pending = true; setBusy(true);
      try {
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const response = await fetch('/api/work-stats?' + new URLSearchParams({ timeZone, view:'summary', ...(force ? { refresh: '1' } : {}) }), { cache: 'no-store', signal: controller.signal });
        const body = await response.json();
        if (!response.ok || !body.data) throw Error(body.error?.message ?? '工作统计暂时无法读取。');
        if (live) { setData(body.data); setError(''); }
      } catch (error) { if (live && !controller.signal.aborted) setError((error as Error).message); }
      finally { pending = false; if (live) setBusy(false); }
    };
    const boundary = () => { midnight = setTimeout(() => { void load(true); boundary(); }, nextWorkMidnight()); };
    const visibleAgain = () => { if (!document.hidden) { clearTimeout(midnight); boundary(); void load(); } };
    refresh.current = force => { void load(force); }; void load(); boundary();
    const interval = setInterval(() => { void load(); }, 15000); document.addEventListener('visibilitychange', visibleAgain);
    return () => { live = false; controller.abort(); clearTimeout(midnight); clearInterval(interval); document.removeEventListener('visibilitychange', visibleAgain); refresh.current = () => {}; };
  }, [visible]);
  return { data, error, busy, refresh: () => refresh.current(true) };
}
type Detail = { bucket?: WorkBucket; data: WorkStats; period: WorkPeriod; metric: WorkMetric | null; target: WorkTarget | null; page: number; parentPage: number };
const time = (at: string, zone: string) => new Intl.DateTimeFormat('zh-CN', { timeZone: zone, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at));

const cardCount = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumSignificantDigits: 2 });
function StatsTable({ data, choose }: { data: WorkStats | null; choose: (period: WorkPeriod, metric: WorkMetric) => void }) {
  return <table className="work-stats-table"><caption className="sr-only">今日和本周工作统计</caption><colgroup><col className="work-stats-period-column" />{workMetrics.map(({ id }) => <col key={id} />)}</colgroup><thead><tr><th scope="col"><span className="sr-only">周期</span></th>{workMetrics.map(({ id, label }) => <th scope="col" key={id}>{label}</th>)}</tr></thead><tbody>{(['today', 'week'] as const).map(period => <tr key={period}><th scope="row"><span>{workPeriodLabels[period]}</span><small>{data ? workDateRange(data, period) : '—'}</small></th>{workMetrics.map(({ id, label }, index) => <td key={id} className={index < 2 ? 'work-stats-main' : ''}><button disabled={!data} title={data ? `${label}：${data[period].counts[id].toLocaleString('zh-CN')}` : undefined} aria-label={`${workPeriodLabels[period]}${label} ${data?.[period].counts[id] ?? '读取中'}，查看明细`} onClick={() => choose(period, id)}>{data ? data[period].counts[id].toLocaleString('zh-CN') : '—'}</button></td>)}</tr>)}</tbody></table>;
}
// The thumb follows the original grab point. Commit a drag once, on release.
// Both buttons remain native click and keyboard targets.
function PeriodSwitch({period, change}:{period:WorkPeriod; change:(next:WorkPeriod)=>void}) {
  const rail=useRef<HTMLDivElement>(null);
  const drag=useRef<{id:number; x:number; width:number; start:number; moved:boolean}|null>(null);
  const skipClick=useRef(false);
  const end=(next?:WorkPeriod)=>{
    if(!drag.current)return;
    skipClick.current=drag.current.moved||!next;
    drag.current=null;
    const el=rail.current!;
    el.style.removeProperty('--slide');
    delete el.dataset.preview;
    if(next)change(next);
  };
  const offset=(x:number)=>{
    const d=drag.current!;
    return Math.max(0,Math.min(1,d.start+(x-d.x)/d.width));
  };
  return <div ref={rail} className="work-stats-switch" role="group" aria-label="统计周期" data-period={period}
    onKeyDown={e=>{
      if(e.key==='Escape'&&drag.current){e.preventDefault();e.stopPropagation();end();return;}
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const first=e.key==='Home'||e.key==='ArrowLeft';
      end();change(first?'today':'week');
      e.currentTarget.querySelectorAll('button')[first?0:1].focus({preventScroll:true});
    }}
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0||drag.current)return;
      const button=(e.target as HTMLElement).closest('button');
      if(!button)return;
      skipClick.current=false;
      drag.current={id:e.pointerId,x:e.clientX,width:button.getBoundingClientRect().width,start:period==='today'?0:1,moved:false};
      button.focus({preventScroll:true});
      button.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{
      const d=drag.current;
      if(!d||e.pointerId!==d.id||(!d.moved&&Math.abs(e.clientX-d.x)<3))return;
      d.moved=true;
      const pos=offset(e.clientX);
      e.currentTarget.style.setProperty('--slide',pos*100+'%');
      e.currentTarget.dataset.preview=pos<.5?'today':'week';
    }}
    onPointerUp={e=>{
      const d=drag.current;
      if(!d||d.id!==e.pointerId)return;
      const r=e.currentTarget.getBoundingClientRect();
      if(e.clientY<r.top-8||e.clientY>r.bottom+8){end();return;}
      if(d.moved)end(offset(e.clientX)<.5?'today':'week');
      else if(e.clientX<r.left||e.clientX>r.right)end();
      else drag.current=null;
    }}
    onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)end();}}
    onPointerCancel={e=>{if(drag.current?.id===e.pointerId)end();}}>
    {(['today','week'] as const).map(id=><button key={id} type="button" aria-pressed={period===id}
      onClick={e=>{
        if(!skipClick.current||e.detail===0)change(id);
        skipClick.current=false;
      }}>{workPeriodLabels[id]}</button>)}
  </div>;
}

function MetricValue({value}:{value:number|undefined}){
  const label=value===undefined?'—':value>=10000?cardCount.format(value):value.toLocaleString('zh-CN');
  const previous=useRef(label);
  useEffect(()=>{previous.current=label;},[label]);
  return <strong data-empty={value===0} aria-hidden="true">{[...label].map((digit,i)=>{
    const place=label.length-1-i;
    const changed=previous.current!=='—' && previous.current.at(-1-place)!==digit;
    return <span className="work-stats-digit" key={place+':'+digit} data-flip={changed}>{digit}</span>;
  })}</strong>;
}

function Distribution({data,period,metricName,unit,buckets,values,open}:{
  data:WorkStats|WorkSummary;period:WorkPeriod;metricName:string;unit:string;
  buckets:WorkBucket[];values:number[];open:(index?:number)=>void;
}){
  const current=useMemo(()=>currentWorkBucket(data,period),[data,period]);
  const [hover,setHover]=useState<number|null>(null);
  const [focus,setFocus]=useState<number|null>(null);
  const refs=useRef<(HTMLButtonElement|null)[]>([]);
  const peak=Math.max(0,...values);
  const index=hover??focus??current;
  const future=(i:number)=>i>current&&!values[i];
  const range=(i:number)=>workBucketLabel(data,period,buckets[i],i);
  const count=(i:number)=>future(i)?'尚未到来':values[i].toLocaleString('zh-CN')+unit;
  const empty=!peak&&hover===null&&focus===null;
  return <div className="work-stats-plot">
    <div className="work-stats-readout">
      <div>{empty?workPeriodLabels[period]+'暂无'+metricName+'记录':<>{range(index)}<b>{count(index)}</b></>}</div>
      <button onClick={()=>open()} aria-label={'查看'+workPeriodLabels[period]+metricName+'明细'}>查看明细<ArrowUpRight size={13}/></button>
    </div>
    <div className="work-stats-bars" role="group" aria-label={workPeriodLabels[period]+metricName+'分布，左右方向键浏览'}
      onPointerLeave={()=>setHover(null)} onPointerCancel={()=>setHover(null)}>
      {buckets.map((bucket,i)=>{
        const n=values[i];
        return <button key={bucket.label} ref={node=>{refs.current[i]=node;}}
          aria-label={range(i)+' · '+count(i)} aria-disabled={!n} tabIndex={i===(focus??current)?0:-1}
          data-peak={n>0&&n===peak} data-current={i===current} data-future={future(i)}
          onFocus={()=>setFocus(i)} onBlur={()=>setFocus(null)}
          onPointerEnter={e=>{if(e.pointerType!=='touch')setHover(i);}}
          onKeyDown={e=>{
            const to=({ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:buckets.length-1} as Record<string,number>)[e.key];
            if(to===undefined)return;
            e.preventDefault();e.stopPropagation();setHover(null);
            refs.current[Math.max(0,Math.min(to,buckets.length-1))]?.focus({preventScroll:true});
          }}
          onClick={()=>{if(n>0){setHover(null);open(i);}}}>
          <span className="work-stats-track"><i style={{transform:'scaleY('+n/(peak||1)+')'}}/>
            {!n&&!!peak&&!future(i)&&<small aria-hidden="true">0</small>}
          </span>
          <span>{bucket.label}</span>
        </button>;
      })}
    </div>
  </div>;
}

export function WorkStatsWidget({ compact, visible = true, open }: WidgetProps) {
  const stats = useWorkStats(visible), [detail, setDetail] = useState<Detail | null>(null);
  const [period, setPeriod] = useState<WorkPeriod>('week');
  const [metric, setMetric] = useState<WorkMetric>('turns');
  const metricName=workMetrics.find(v=>v.id===metric)!.label;
  const unit={tasks:' 个聊天',turns:' 轮对话',projects:' 个项目',knowledge:' 项知识',abilities:' 项能力'}[metric];
  const buckets = useMemo(() => stats.data ? workTurnBuckets(stats.data, period) : [], [stats.data, period]);
  const values=useMemo(()=>{
    const data=stats.data;
    return data&&'buckets' in data?data.buckets[period].map(counts=>counts[metric]):buckets.map(bucket=>workMetricCount(bucket.rows,metric));
  },[stats.data,buckets,metric,period]);
  const detailsRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (detailsRef.current) detailsRef.current.scrollTop = 0; }, [detail?.page, detail?.metric, detail?.target?.key]);
  const [intent,setIntent]=useState<{period:WorkPeriod;metric:WorkMetric|null;index?:number;timeZone:string;start:string}|null>(null);
  const [detailError,setDetailError]=useState('');
  const show=(period:WorkPeriod='today',metric:WorkMetric|null=null,index?:number)=>{
    const data=stats.data;
    if(!data)return;
    setDetailError('');
    setIntent({period,metric,index,timeZone:data.timeZone,start:data[period].startAt});
  };
  useEffect(()=>{
    if(!intent)return;
    const {period,metric,index,timeZone,start}=intent;
    const controller=new AbortController();
    async function load(){
      try{
        const response=await fetch('/api/work-stats?'+new URLSearchParams({timeZone}),{cache:'no-store',signal:controller.signal});
        const body=await response.json();
        const data:WorkStats=body.data;
        if(!response.ok||!Array.isArray(data?.activity))throw Error('明细读取失败，请重试。');
        if(controller.signal.aborted)return;
        if(data[period].startAt!==start)throw Error('统计周期已改变，请关闭并刷新卡片。');
        const bucket=index===undefined?undefined:workTurnBuckets(data,period)[index];
        const selected=bucket&&index!==undefined?{...bucket,range:workBucketLabel(data,period,bucket,index)}:undefined;
        setDetail({data,period,metric,target:null,bucket:selected,page:0,parentPage:0});
        setIntent(null);
      }catch(error){if(!controller.signal.aborted)setDetailError((error as Error).message);}
    }
    void load();
    return ()=>controller.abort();
  },[intent]);
  const choose = (period: WorkPeriod, metric: WorkMetric) => {
    if (detail) setDetail({ ...detail, bucket: undefined, period, metric, target: null, page: 0, parentPage: 0 }); else show(period, metric);
  };
  const openTurn = (row: WorkActivity) => { const target = detail?.target?.key; setDetail(null); open(workSearch(row, target), true); };
  const rows = detail ? (detail.bucket ? workBucketRows(detail.bucket,detail.target?.key) : workRows(detail.data, detail.period, detail.target?.key)) : [];
  const targets = detail && ['projects', 'knowledge', 'abilities'].includes(detail.metric ?? '') && !detail.target ? workTargets(rows, detail.metric!) : null;
  const tasks = detail?.metric !== 'turns' && !targets ? workTasks(rows) : null;
  const count = targets?.length ?? tasks?.length ?? rows.length, page = detail?.page ?? 0;
  const pageStart = page * workPageSize;
  const notices = [stats.error && `${stats.error}${stats.data ? ' 显示上次统计。' : ''}`, !!stats.data?.errors.length && '部分记录无法读取，统计可能不完整。', stats.data && !stats.data.capture.enabled && '对话采集未开启，仅统计已有记录。'].filter(Boolean).join(' ');
  const status = stats.error ? '更新失败，可重试' : stats.data?.errors.length ? '部分记录不可用' : stats.data && !stats.data.capture.enabled ? '采集未开启' : '';
  return <>
    <div className="work-stats-card" data-compact={!!compact} aria-busy={!stats.data && stats.busy}>
     <div className="work-stats-dashboard">
      <div className="work-stats-header">
        <h2><button className="work-stats-title" aria-label="工作统计，查看统计口径" title={notices || '查看统计口径与明细'} disabled={!stats.data} onClick={() => show(period)}>工作统计<ChevronRight size={15} /></button></h2>
        <div className="work-stats-actions">
          <button aria-label={stats.error ? '重试工作统计' : '刷新工作统计'} title={stats.error || (stats.data ? '刷新统计 · 更新于 ' + time(stats.data.generatedAt, stats.data.timeZone) : '刷新统计')} disabled={stats.busy || !visible} onClick={stats.refresh}><RefreshCw size={13} className={stats.busy ? 'work-stats-spinning' : ''} /></button>
          <PeriodSwitch period={period} change={setPeriod}/>
        </div>
      </div>
      <div className="work-stats-metrics" style={{'--metric-index':workMetrics.findIndex(item=>item.id===metric)} as React.CSSProperties}>
        {workMetrics.map(({ id, label }) => {
          const n = stats.data?.[period].counts[id];
          const title = workPeriodLabels[period] + label + ' ' + (n ?? '读取中');
          const selected=metric===id;
          const hint=title+(selected?'，查看明细':'，切换到'+label+'分布');
          return <button key={id} disabled={!stats.data} title={hint} aria-label={hint} aria-pressed={selected}
            onClick={() => selected?choose(period,id):setMetric(id)}>
            <MetricValue value={n}/>
            <span>{label}</span>
          </button>;
        })}
      </div>
      {stats.data?<Distribution key={period} data={stats.data} period={period} metricName={metricName}
        unit={unit} buckets={buckets} values={values} open={i=>show(period,metric,i)}/>:
        <span className="work-stats-loading">{stats.error?'统计暂不可用':'正在读取…'}</span>}
      {status && <span className="work-stats-status" title={notices} aria-label={notices} role={stats.error ? 'alert' : 'status'}>{status}</span>}
     </div>
     <button className="work-stats-compact widget-shortcut" aria-label={stats.error && !stats.data ? '重试工作统计' : '展开工作统计'} title={stats.error || '展开完整工作统计'} disabled={!stats.data && stats.busy} onClick={() => stats.data ? show() : stats.refresh()}><ChartNoAxesCombined size={24} /><span>{stats.error && !stats.data ? '重试统计' : stats.busy && !stats.data ? '读取中…' : '工作统计'}</span></button>
    </div>
    <Sheet solid open={!!detail||!!intent} onOpenChange={value => { if (!value){setIntent(null);setDetail(null);} }} className="work-stats-sheet" title={detail?.metric ? `${workPeriodLabels[detail.period]} · ${workMetrics.find(item => item.id === detail.metric)?.label}${detail.target ? ` · ${detail.target.label}` : ''}` : '工作统计'} description="按已记录的用户轮次统计；点击记录可定位原对话。">
      {intent&&(detailError?<div role="alert">{detailError} <button onClick={()=>{setDetailError('');setIntent({...intent});}}>重试</button></div>:<p role="status">正在读取明细…</p>)}
      {detail && <>
        {detail.metric === null ? <><StatsTable data={detail.data} choose={choose} />
      <div className="work-stats-today-targets" aria-label="今日涉及的项目、知识和能力">{workMetrics.slice(2).map(({ id, label }) => {
        const items = workTargets(workRows(detail.data, 'today'), id);
        const first = items[0]?.target;
        return <div className="work-stats-target-row" key={id}><span className="work-stats-target-label">今日{label}</span><div className="work-stats-target-names">{first ? <><button className="work-stats-target-preview" title={first.label} aria-label={`查看今日${label} ${first.label} 的关联任务`} onClick={() => setDetail({ ...detail, period: 'today', metric: id, target: first, page: 0, parentPage: 0 })}>{first.label}{first.lifecycle === 'planned' && '（待创建）'}</button>{items.length > 1 && <button className="work-stats-more" aria-label={`查看今日全部${label}，共${items.length}项`} onClick={() => choose('today', id)}>+{items.length - 1}</button>}</> : <span className="work-stats-no-target">{'暂无'}</span>}</div></div>;
      })}</div>
        <div className="work-stats-method"><h3>统计口径</h3><p>一个聊天算一个任务；本期开始的用户轮次才计入，进行中和中断的轮次也包括在内。</p><p>项目、知识、能力按本期曾作为主归属的对象去重。仅关联或使用过的能力不计入，三项数量不相加。</p><p>点击指标切换柱状图，再次点击查看明细。绿色标出最高值。每个时段单独去重，同一聊天或对象可能出现在多个时段。今日从零点开始，每三小时一组。本周从周一开始，每天一组。时区：{detail.data.timeZone}。仅统计已记录的内容，未记录和策略待确认的轮次不计入。</p></div></> : <>
          <div className="work-stats-detailbar">{detail.target && <button onClick={() => setDetail({ ...detail, target: null, page: detail.parentPage })}><ArrowLeft size={14} />返回对象列表</button>}<span>{workDateRange(detail.data, detail.period)}{detail.bucket && ' · ' + detail.bucket.range} · {count.toLocaleString('zh-CN')} {targets ? '个对象' : tasks ? '个任务' : '轮对话'}</span></div>
          <div className="work-stats-details" ref={detailsRef}>
            {targets ? targets.slice(pageStart, pageStart + workPageSize).map(item => <button className="work-stats-detail" key={item.target.key} onClick={() => setDetail({ ...detail, target: item.target, page: 0, parentPage: detail.page })}><span><strong>{item.target.label}{item.target.lifecycle === 'planned' && <small>（待创建）</small>}</strong><small>{item.tasks.size} 个任务 · {item.turns.size} 轮对话</small></span><ChevronRight size={16} /></button>)
              : tasks ? tasks.slice(pageStart, pageStart + workPageSize).map(item => <button className="work-stats-detail" key={item.id} onClick={() => openTurn(item.latest)}><span><strong>{item.title}</strong><small>{item.turns} 轮 · 最近 {time(item.latest.startedAt, detail.data.timeZone)}</small></span><span aria-hidden="true">↗</span></button>)
                : rows.slice(pageStart, pageStart + workPageSize).map(row => <button className="work-stats-detail" key={`${row.taskId}:${row.turnId}`} onClick={() => openTurn(row)}><span><strong>{row.title}</strong><small>{time(row.startedAt, detail.data.timeZone)} · {row.taskTitle}</small><small>{row.primaryTargets.map(target => target.label).join('、') || '本轮未上报具体归属'}</small></span><span aria-hidden="true">↗</span></button>)}
            {!count && <p className="work-stats-empty">本期没有符合该口径的记录。</p>}
          </div>
          <div className="work-stats-pagination"><button aria-label="上一页统计明细" disabled={!page} onClick={() => setDetail({ ...detail, page: page - 1 })}><ChevronLeft size={16} />上一页</button><span>{page + 1} / {Math.max(1, Math.ceil(count / workPageSize))}</span><button aria-label="下一页统计明细" disabled={pageStart + workPageSize >= count} onClick={() => setDetail({ ...detail, page: page + 1 })}>下一页<ChevronRight size={16} /></button></div>
        </>}
        <p className="work-stats-note">统计至 {time(detail.data.generatedAt, detail.data.timeZone)} · 明细保留打开时的记录。</p>
        {!!detail.data.errors.length && <p className="work-stats-warning">部分记录无法读取，当前仅展示可核对的记录。</p>}
      </>}
    </Sheet>
  </>;
}
