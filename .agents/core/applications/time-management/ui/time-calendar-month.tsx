import React,{useLayoutEffect,useRef} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {Button} from './components';import {Data,shiftDay,today} from './shared';
import {weekStart,weekdayOf} from './time-calendar-model.mjs';
import {resolveDay} from '../domain/projections.mjs';

/** A small date navigator; editing remains in the time grid and public date fields. */
export function TimeCalendarMonth({day,timetable,cache,onSelect}:{day:string,timetable:Data,cache:Data,onSelect:(date:string)=>void}){
 const month=day.slice(0,7),start=weekStart(month+'-01'),dates=Array.from({length:42},(_,i)=>shiftDay(start,i)),current=today(timetable.timezone),buttons=useRef(new Map<string,HTMLButtonElement>()),pending=useRef<string|null>(null);
 useLayoutEffect(()=>{if(pending.current){buttons.current.get(pending.current)?.focus({preventScroll:true});pending.current=null;}},[day]);
 function nextMonth(delta:number){const date=new Date(month+'-01T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+delta);return date.toISOString().slice(0,10);}
 function key(event:React.KeyboardEvent,date:string){if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;const next=event.key==='ArrowLeft'?shiftDay(date,-1):event.key==='ArrowRight'?shiftDay(date,1):event.key==='ArrowUp'?shiftDay(date,-7):event.key==='ArrowDown'?shiftDay(date,7):event.key==='Home'?shiftDay(date,1-weekdayOf(date)):event.key==='End'?shiftDay(date,7-weekdayOf(date)):event.key==='PageUp'?nextMonth(-1):event.key==='PageDown'?nextMonth(1):null;if(next){event.preventDefault();pending.current=next;onSelect(next);}}
 return <div className="time-mini-month" role="group" aria-label="选择例外日期">
  <div className="time-mini-month-heading"><Button size="small" variant="text" aria-label="例外月历上个月" onClick={()=>onSelect(nextMonth(-1))}><ChevronLeft size={13}/></Button><strong>{month.slice(0,4)}年{Number(month.slice(5))}月</strong><Button size="small" variant="text" aria-label="例外月历下个月" onClick={()=>onSelect(nextMonth(1))}><ChevronRight size={13}/></Button></div>
  <table role="grid" aria-label={month+' 日期导航'}><thead><tr>{['一','二','三','四','五','六','日'].map(d=><th key={d} scope="col">{d}</th>)}</tr></thead><tbody>{Array.from({length:6},(_,row)=><tr key={row}>{dates.slice(row*7,row*7+7).map(date=>{const resolved=resolveDay(timetable,date,cache),mark=resolved.override||resolved.periodOverride?'本人调整':resolved.holiday?(resolved.holiday.isOffDay?'放假':'补班'):'',selected=date===day;return <td key={date} role="gridcell" aria-selected={selected}><button ref={node=>{if(node)buttons.current.set(date,node);else buttons.current.delete(date);}} type="button" tabIndex={selected?0:-1} aria-label={date+(mark?'，'+mark:'')} aria-current={date===current?'date':undefined} data-selected={selected||undefined} data-outside={!date.startsWith(month)||undefined} data-today={date===current||undefined} onClick={()=>onSelect(date)} onKeyDown={e=>key(e,date)}>{Number(date.slice(8))}{mark&&<i className={resolved.override||resolved.periodOverride?'manual':resolved.holiday?.isOffDay?'holiday':'makeup'} title={mark} aria-hidden/>}</button></td>;})}</tr>)}</tbody></table>
 </div>;
}
