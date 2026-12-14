import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,ArrowRight,CalendarDays,RefreshCw,X,ChevronRight,MountainSnow} from 'lucide-react';
import {request} from '../apps/client';
import {appDefinition} from './registry';
import {clockText,dateLabel,destination,detail,fittingPlans,nearest,position,spans,titles,type RecordPoint,type Snapshot,type Span} from './time-roam-model';
import './time-roam.css';

type Props={close:()=>void;openApp:(id:string,search:string)=>void;motto:string};
type Load={key:string;data?:Snapshot;error?:boolean};
function useTimeline(span:Span,revision:number){
  const key=span+'/'+revision;
  const [load,setLoad]=useState<Load>();
  useEffect(()=>{
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),20000);
    let live=true;
    request<Snapshot>('/api/clock/forecast?span='+span,undefined,controller.signal)
      .then(data=>{if(live)setLoad({key,data})},()=>{if(live)setLoad({key,error:true})})
      .finally(()=>clearTimeout(timeout));
    return ()=>{live=false;clearTimeout(timeout);controller.abort()};
  },[key,span]);
  return load?.key===key?load:undefined;
}
const y=(x:number)=>28+(x-320)**2/3000;
const ticks=Array.from({length:81},(_,i)=>{
  const x=20+i*7.5,l=i%5?7:14;
  return <path key={i} d={'M'+x+' '+(y(x)-l/2)+'v'+l} stroke="currentColor" opacity={i%5?.64:1}
    strokeWidth={i%5?1.1:1.7} strokeLinecap="round" transform={'rotate('+(Math.atan((x-320)/1500)*180/Math.PI)+' '+x+' '+y(x)+')'}/>;
});
const ink={free:'#8dfbdc',busy:'#ffac54',due:'#ff957e',plan:'#bbdaff'};
function Dial({future,index,select,scale,label}:{future:RecordPoint[];index:number;select:(i:number)=>void;scale:(n:number)=>void;label:string}){
  const last=useRef(0);
  function marks(items:RecordPoint[]){
    const count=Math.min(16,items.length);
    const ordinals=Array.from({length:count},(_,n)=>1+Math.round(n*(items.length-1)/Math.max(1,count-1)));
    const selected=index;
    if(selected>0&&!ordinals.includes(selected))ordinals.push(selected);
    let prev=-Infinity,previousText='';
    return ordinals.map((n,k)=>{
      const row=items[n-1],i=n;
      const distance=Math.abs(300*position(i,items.length));
      if(i!==index&&selected>0&&Math.abs(distance-300*position(selected,items.length))<16)return null;
      const caption=row.at===null||row.allDay?dateLabel(row,0):row.time;
      const show=!!caption&&k<count&&distance>=42&&distance-prev>80&&distance<295&&caption!==previousText;
      if(show){prev=distance;previousText=caption}
      return mark(row,i,show?caption:'');
    });
  }
  function mark(row:RecordPoint,i:number,caption:string){
    const total=future.length;
    const x=320+300*position(i,total),level=y(x)-12,active=i===index;
    return <g key={row.id+row.kind}>
      {caption&&<text x={x} y={level+39} textAnchor="middle" fill="currentColor" fontSize="12" fontWeight="500">{caption}</text>}
      {row.end&&<path d={'M'+(x-6)+' '+level+'h12'} stroke={ink[row.kind]} strokeWidth={4} strokeLinecap="round"/>}
      <circle cx={x} cy={level} r={active?6:4.2} stroke="white" strokeWidth={1.5} fill={ink[row.kind]}/>
      {active&&<><circle cx={x} cy={level} r={10} stroke="#fff" strokeWidth={1.4} fill="none"/><path d={'M'+x+' '+(level+10)+'v14'} stroke="#fff" strokeWidth={2}/></>}
    </g>
  }
  function choose(e:React.PointerEvent<HTMLDivElement>){
    const b=e.currentTarget.getBoundingClientRect();
    select(nearest(((e.clientX-b.left)/b.width*640-20)/600,future.length));
  }
  return <div className="roam-dial" aria-label="时间节点" role="slider" tabIndex={0} aria-valuemin={0} aria-valuemax={future.length}
    aria-valuenow={index} aria-valuetext={label} title="左右拖动选择记录，滚动切换时间跨度"
    onWheel={e=>{if(!e.ctrlKey&&Date.now()-last.current>320&&Math.abs(e.deltaY)>3){last.current=Date.now();scale(Math.sign(e.deltaY))}}}
    onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);choose(e)}}}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))choose(e)}}>
    <svg viewBox="0 0 640 78" aria-hidden="true">
      {ticks}
      {marks(future)}
      {index===0&&<circle cx="320" cy="16" r="12" fill="#fff2" stroke="#fffc"/>}
      <path fill="#ff812e" stroke="#fff6e4" strokeWidth="1.5" strokeLinejoin="round" d="M314 9h12v10l-4.4 5v16h-3.2V24L314 19Z"/>
    </svg>
  </div>;
}
export default function TimeRoam({close,openApp,motto}:Props){
  const win=useRef<HTMLDialogElement>(null);
  const [span,setSpan]=useState<Span>('day'),[revision,reload]=useState(0);
  const [index,select]=useState(0),[now,setNow]=useState(Date.now),[warning,warn]=useState('');
  const forecast=useTimeline(span,revision);
  const future=forecast?.data?.events??[];
  const row=future[index-1];
  const stale=row?.kind==='free'&&row.at!=null&&row.at<now-60000;
  const fits=forecast?.data?.partial||stale?[]:fittingPlans(row,future,now);
  const [trial,setTrial]=useState<string>();
  const proposed=fits.find(e=>e.id===trial);
  const target=proposed??row??future[0];
  const stamp=row?(row.allDay?'全天':row.time||dateLabel(row,now)):clockText(now);
  const heading=proposed?'试排 · 仅比较时长':row?titles[row.kind]:'预见 · 未来安排';
  const date=row&&row.at===null?'未指定时刻':dateLabel(row,now);
  const timezone=forecast?.data?.timezone;
  const unknown=forecast?.data?.days?.filter(d=>!d.known).length;
  const nextInfo=!forecast?'读取时间管理中…':forecast.error?'时间管理暂不可用':!forecast.data?.initialized?'请先初始化时间管理':forecast.data.partial?'预见仅展示前 500 条':unknown?'有 '+unknown+' 天未设作息，不推算空闲':!future.length?'范围内没有安排':'';
  const selectRecord=(n:number)=>{setTrial(undefined);warn('');select(Math.max(0,Math.min(n,future.length)))};
  function change(n:number){
    const next=spans[n]?.[0];if(!next||next===span)return;
    setSpan(next);selectRecord(0);
  }
  function launch(point?:RecordPoint){
    const {app,search}=point?destination(point):{app:'com.yinbaiyuan.time-management',search:'tmIntent='+crypto.randomUUID()+'&tmView=forecast'};
    if(!appDefinition(app)){warn('应用未启用，请在应用商店检查。');return}
    close();openApp(app,search);
  }
  useEffect(()=>{
    const dialog=win.current!;dialog.showModal();
    let timer:ReturnType<typeof setTimeout>;
    const tick=()=>{
      const at=Date.now();setNow(at);
      timer=setTimeout(tick,60000-at%60000);
    };
    tick();
    return ()=>{clearTimeout(timer);dialog.close()};
  },[]);
  const refresh=()=>{setNow(Date.now());selectRecord(0);reload(x=>x+1)};
  const scale=spans.findIndex(([k])=>k===span);
  return createPortal(<dialog ref={win} aria-label="预见" className="roam-window"
    onCancel={e=>{e.preventDefault();close()}} onContextMenu={e=>e.stopPropagation()}
    onKeyDown={e=>{
      e.stopPropagation();
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();selectRecord(index+(e.key==='ArrowLeft'?-1:1))}
      if(e.key==='Home'||e.key==='End'){e.preventDefault();selectRecord(e.key==='Home'?0:future.length)}
      if(e.key===' '&&e.target instanceof HTMLElement&&e.target.tagName!=='BUTTON'){e.preventDefault();selectRecord(0)}
      if(e.key==='Enter'&&e.target instanceof HTMLElement&&e.target.getAttribute('role')==='slider'&&target){e.preventDefault();launch(target)}
    }}>
    <div className="roam-scene">
      <header><b><MountainSnow size={23}/> 预见</b>
        <button onClick={refresh} title="刷新记录" aria-label="刷新记录"><RefreshCw size={16}/></button>
        <button aria-label="关闭预见" title="关闭 · Esc" onClick={close}><X size={18}/></button>
      </header>
      <section className="roam-sky">
        <div className="roam-date">{date}　{index>0?'预见':'此刻'}</div>
        <div className="roam-digits" data-day={!!row&&(row.at===null||row.allDay)}>{stamp}</div>
        <Dial future={future} index={index} select={selectRecord} scale={n=>change(scale+n)} label={stamp+' '+(row?.name??'此刻')}/>
        <div className="roam-nav">
          {index>1&&<button onClick={()=>selectRecord(index-1)}><ArrowLeft size={15}/>上一项</button>}
          <button className="roam-home" onClick={()=>selectRecord(0)}>{index?'回到此刻':'此刻'}</button>
          <button disabled={index>=future.length} onClick={()=>selectRecord(index+1)}>{index?'下一项':'预见'}<ArrowRight size={15}/></button>
        </div>
        <div className="roam-motto" dir="auto">{index?index+' / '+future.length:motto}</div>
      </section>
      <div className="roam-bottom">
        <article aria-live="polite">
          <div className="roam-copy">
            <small><CalendarDays size={15}/> {heading}
              {index>0&&timezone?' · '+timezone:''}</small>
            <h2 dir="auto" title={target?.name}>{target?.name??(nextInfo||'范围内没有安排')}</h2>
            <p>{proposed?row!.time+' – '+row!.endTime+' 内 · 预计 '+proposed.estimated+' 分钟 · 未写入日程':stale?'时段已经开始，刷新查看剩余时间':target?(row?'':dateLabel(target,now)+' '+(target.time||'')+' · ')+detail(target):'可前往时间管理查看安排'}</p>
            {fits.length>0&&<div className="roam-trial">
              {(!proposed||fits.length>1)&&<button onClick={()=>setTrial(fits[(fits.findIndex(x=>x.id===trial)+1)%fits.length].id)}>{proposed?'换一项':'试排当天计划'} · {fits.length} 项</button>}
              {proposed&&<button onClick={()=>setTrial(undefined)}>取消试排</button>}
            </div>}
          </div>
          <button className="roam-go"  onClick={()=>launch(target)}>{!target?'时间管理':target.taskId?'查看任务':'查看预测'}<ChevronRight size={16}/></button>
        </article>
        <nav aria-label="时间范围" title="一天可看到明天结束">{spans.map(([key,label],i)=><button key={key} aria-pressed={key===span} onClick={()=>change(i)}>{label}</button>)}</nav>
        <div className="roam-note" role="status">{warning||nextInfo||'左右拨动刻度，滚轮切换范围'}</div>
      </div>
      <footer>{forecast?.data?.asOf?clockText(forecast.data.asOf)+' 更新　·　':''}{future.length} 条预见</footer>
      <button className="roam-open" onClick={()=>launch()}>时间管理 <ChevronRight size={14}/></button>
    </div>
  </dialog>,document.body);
}
