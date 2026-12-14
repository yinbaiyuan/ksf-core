import {useEffect, useState, type CSSProperties} from 'react';
import {defaultClockMotto, secondsArc, secondsTape, statusClockParts, type SecondsStyle} from './summit-time';

const digits = new Intl.DateTimeFormat('zh-CN', {hourCycle:'h23', hour:'2-digit', minute:'2-digit'});
const day = new Intl.DateTimeFormat('zh-CN', {month:'long',day:'numeric',weekday:'long'});
// Only the engraved figures that change move. The previous impression lives
// in a pseudo-element, keeping the accessible value and copied text current.
function ClockInk({time,previous}:{time:string;previous?:string}) {
  return <>{Array.from(time,(letter,i)=>{
    if(letter===':')return <span key={i}>{letter}</span>;
    const from=previous?.[i];
    return <span key={i} className="summit-drum">
      <span key={letter} data-from={from!==letter?from:undefined}>{letter}</span>
    </span>;
  })}</>;
}
// The readout and index stay still. Each new group starts one tick
// to the right, exactly where the previous set of divisions finished.
const tape=secondsArc(0,24,6);
const tapeMotion={transformOrigin:tape.origin,'--notch':tape.rotation(1)} as CSSProperties;
const fixed=secondsArc(122,8,4);
function SecondRail({second,previous}:{second:number;previous?:Date}) {
  const marks=secondsTape(second);
  const value=String(second).padStart(2,'0');
  const from=previous && String(previous.getSeconds()).padStart(2,'0');
  return <span className="summit-seconds" aria-hidden="true">
    <span className="second-value">
      <ClockInk time={value} previous={from}/>
      <svg viewBox="0 0 9 8" fill="currentColor"><path d="M2 0h2L2 7H0zm5 0h2L7 7H5z"/></svg>
    </span>
    <svg className="second-tape" viewBox="-108 0 216 37">
      <g key={second} style={tapeMotion} className={previous?'second-step':undefined}>
        {marks.map(({offset,label})=>{
          const large=label.endsWith('0');
          return <g key={label} stroke="currentColor" strokeLinecap="round">
            <path d={tape.mark(offset,large?18:20,large?11:8)} strokeWidth="1.4"/>
            <path d={[1,2,3,4].map(i=>tape.mark(offset+i,22,4)).join('')} opacity=".78"/>
          </g>;
        })}
      </g>
    </svg>
    <svg className="second-legend" data-step={!!previous} viewBox="-108 0 216 37" fill="currentColor" textAnchor="middle">
      {marks.map(({offset,label})=>{
        // Fade whole labels before they reach the readout or rail edge.
        const distance=Math.abs(offset);
        const opacity=Math.max(0,Math.min(1,(distance-3)/3,(17-distance)/3));
        return <text key={label} y={13} opacity={opacity} style={{transformOrigin:tape.origin,transform:tape.rotation(offset)}}>{label}</text>;
      })}
    </svg>
    <svg className="second-index" viewBox="0 0 10 16">
      <path d="M1 1H9L6 6V14H4V6Z" fill="#ff802d" stroke="#fffbec" strokeLinejoin="round" strokeWidth="1.2"/>
    </svg>
  </span>;
}

const scale=Array.from({length:61},(_,i)=>{
  const height=i%15===0?10:i%5===0?7:3;
  return fixed.mark(i-30,8-height/2,height);
}).join('');

// The old scale has sixty intervals. Reset at the minute boundary without
// animating a backwards trip, and snap to wall time after a suspended tab.
function FixedScale({second,previous}:{second:number;previous?:Date}) {
  const step=previous && second===previous.getSeconds()+1;
  return <svg className="summit-fixed-scale" viewBox="-2 0 248 26" aria-hidden="true">
    <path d={scale} stroke="currentColor" strokeOpacity=".76" strokeWidth="1.15" strokeLinecap="round"/>
    <g className="second-carriage" data-step={!!step} style={{transformOrigin:fixed.origin,transform:fixed.rotation(second-30)}}>
      <path transform="translate(122 0)" d="M-2.75 1H2.75V5L1.15 7V14.75H-1.15V7L-2.75 5Z" fill="#ff8144" stroke="#fff7e6" strokeLinejoin="round" strokeWidth="1.2"/>
    </g>
  </svg>;
}

export function SummitClock({tile=false,status=false,style='moving-scale',motto=defaultClockMotto,onRoam}:{onRoam?:()=>void;tile?:boolean;status?:boolean;style?:SecondsStyle;motto?:string}) {
  // Keep desktop chooser thumbnails on their inexpensive minute cadence.
  const period=(status||tile)?1000:60000;
  const [{date,previous},setClock] = useState<{date:Date;previous?:Date}>(() => ({date:new Date()}));
  useEffect(() => {
    let timer:ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      if(document.hidden) return;
      const now=new Date();
      setClock(old=>{
        const delta=Math.floor(now.getTime()/period)-Math.floor(old.date.getTime()/period);
        if(!delta && old.date.getTimezoneOffset()===now.getTimezoneOffset())return old;
        return {date:now,previous:tile && delta===1?old.date:undefined};
      });
      timer=setTimeout(tick,period-Date.now()%period+8);
    };
    tick();
    document.addEventListener('visibilitychange',tick);
    window.addEventListener('pageshow',tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',tick);
      window.removeEventListener('pageshow',tick);
    };
  },[tile,period]);
  if(status){
    const value=statusClockParts(date);
    const fullLabel=date.getFullYear()+'年'+value.day+' '+value.time;
    return <time dateTime={date.toISOString()} aria-label={fullLabel} title={fullLabel}>
      <span className="status-date">{value.day}</span>{' '}<span className="status-time">{value.time}</span>
    </time>;
  }
  const time=digits.format(date), full=day.format(date).replace('星期','　星期');
  const label=date.getFullYear()+'年'+full+' '+time;
  if(tile) return <div className="summit-clock">
    <time dateTime={date.toISOString()} aria-label={label+':'+String(date.getSeconds()).padStart(2,'0')}>
      <ClockInk time={time} previous={previous && digits.format(previous)}/>
    </time>
    <span className="summit-rail">
    {style==='moving-pointer'
      ? <FixedScale second={date.getSeconds()} previous={previous}/>
      : <SecondRail second={date.getSeconds()} previous={previous}/>}
    {onRoam&&<button type="button" className="roam-trigger" data-no-card-drag aria-label="打开预见" title="预见 · 查看未来安排" onClick={onRoam}/>}
    </span>
    <div>{full}</div><p dir="auto">{motto}</p>
  </div>;
  return <time dateTime={date.toISOString()} aria-label={label} title={label}>
    <span className="status-time">{time}</span>
  </time>;
}
