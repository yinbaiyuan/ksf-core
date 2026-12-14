const pad=(part:number)=>String(part).padStart(2,'0');

// Use local calendar parts so the weekday follows the date at midnight.
export function statusClockParts(date:Date) {
  return {
    day:date.getMonth()+1+'月'+date.getDate()+'日 周'+'日一二三四五六'[date.getDay()],
    time:[date.getHours(),date.getMinutes(),date.getSeconds()].map(pad).join(':'),
  };
}

// Five-second divisions either side of a fixed index. Include one extra
// division off screen so that the next tick can slide in across 59 → 00.
export function secondsTape(second:number) {
  const base=second-second%5;
  return Array.from({length:9},(_,i)=>{
    const mark=base+(i-4)*5;
    return {offset:mark-second,label:pad((mark+60)%60)};
  });
}

export type SecondsStyle='moving-scale'|'moving-pointer';
export const defaultClockMotto='每一步，都向更高处';

export function clockMotto(config:unknown):string {
  const value=config && typeof config==='object' && 'motto' in config ? config.motto : null;
  return typeof value==='string' ? value.trim() || defaultClockMotto : defaultClockMotto;
}

export function secondsStyle(config:unknown):SecondsStyle {
  return config && typeof config==='object' && 'secondsStyle' in config && config.secondsStyle==='moving-pointer'
    ? 'moving-pointer' : 'moving-scale';
}

export function withSecondsStyle(config:unknown, style:SecondsStyle) {
  const current=config && typeof config==='object' && !Array.isArray(config)?config:{};
  return {...current,secondsStyle:style};
}

export function withClockSettings(config:unknown,style:SecondsStyle,motto:string) {
  const next:Record<string,unknown>=withSecondsStyle(config,style);
  const text=motto.trim();
  // Keep the default implicit so clearing the field also resets old cards.
  if(text && text!==defaultClockMotto)next.motto=text;
  else delete next.motto;
  return next;
}

// A circle with this radius retains the previous shallow rise x² / 1650.
// Use arc length for spacing so one rotation advances every tick by one second.
export function secondsArc(centerX:number, baseline:number, pitch:number) {
  const radius=825, centerY=baseline+radius;
  const step=pitch/radius;
  function mark(offset:number,top:number,height:number) {
    const angle=offset*step, sin=Math.sin(angle), cos=Math.cos(angle);
    const x=centerX+(centerY-top)*sin, y=centerY-(centerY-top)*cos;
    return `M${x} ${y}l${-height*sin} ${height*cos}`;
  }
  return {
    mark,
    origin:`${centerX}px ${centerY}px`,
    rotation:(offset:number)=>`rotate(${offset*step}rad)`
  };
}
