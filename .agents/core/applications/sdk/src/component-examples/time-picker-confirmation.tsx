import {useState} from 'react';
import {TimePicker} from '@ksf/sdk/time-picker';
import {Checkbox} from '@ksf/sdk/checkbox';
import '@ksf/sdk/component-examples/catalog-examples.css';
export function TimePickerConfirmationExample(){
  const [value,setValue]=useState('14:59'),[carry,setCarry]=useState(false);
  return <div className="ksf-demo-stack">
    <TimePicker dayPeriod label="评审时间" value={value} onValueChange={setValue} carryMinutes={carry} needConfirm showNow={false}/>
    <output role="status">已提交 {value||'未选择'}</output>
    <Checkbox label="拖动分钟时联动小时" checked={carry} onCheckedChange={setCarry}/>
    <small>{carry?'从 59 向上拖一格，时间进到下一小时。':'直接点选分钟只改变分钟。'}确定后提交，Esc 撤销。</small>
  </div>;
}
