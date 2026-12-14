import {useState} from 'react';
import {Check, Monitor, Plus, SquarePen} from 'lucide-react';
import {Button} from '@ksf/sdk/button';
import type {WidgetLayout} from '../desktop-model';
import type {PreferenceStatus} from '../configuration-preferences';
import {widgetDefinition, type WidgetDefinition} from './registry';
import {useHostTheme} from '../components/host-theme';
import {SettingsDialog} from './settings-dialog';
import {CommandArt} from './summit-menu-art';
import {clockCard, isClock} from './summit-model';
import {defaultClockMotto} from './summit-time';
import './card-library.css';

interface LibraryProps {
  open: boolean;
  desktop: string;
  layout: WidgetLayout[];
  widgets: WidgetDefinition[];
  editing: boolean;
  status: PreferenceStatus;
  onClose: () => void;
  onEdit: () => void;
  onAdd: (id: string) => void;
  onAddClock: () => void;
}

const clock = clockCard('preview');
const tasks = 'com.yinbaiyuan.time-management:attention';
const stats = 'com.ksf.conversations:work-stats';
const descriptions: Record<string,string> = {
  [tasks]: '查看待办和日程，快速记录任务。',
  [stats]: '查看今日或本周的工作量和趋势。',
};

// Illustrations only. Opening the catalog must not start apps or read personal data.
function Sample({widget}: {widget?: WidgetDefinition}) {
  if (!widget) return <div className="catalog-clock">
    <strong>09:41</strong><b>26″</b><i/><span>{defaultClockMotto}</span>
  </div>;
  if (widget.id===tasks) return <div className="catalog-slip">
    <strong><i className="catalog-task-art"/>当前任务</strong>
    {['确认设计方案','整理会议记录','完成本周复盘'].map((name,i)=>
      <div className="catalog-line" key={name}><i>{i===2&&<Check size={9}/>}</i><span>{name}</span>
        <small>{['10:30','14:00','17:30'][i]}</small></div>)}
  </div>;
  if (widget.id===stats) return <div className="catalog-slip">
    <strong><i className="catalog-stats-art"/>工作统计</strong>
    <div className="catalog-graph">{[46,68,38,82,58,98,32].map((h,i)=>
      <i key={i} style={{height:h+'%'}}/>)}</div>
  </div>;
  return <div className="catalog-generic"><widget.icon size={38}/></div>;
}

function CardOption({widget, count=0, disabled, add}: {
  widget?: WidgetDefinition;
  count?: number;
  disabled: boolean;
  add: (name:string) => void;
}) {
  const name=widget?.id===tasks?'当前任务':widget?.name ?? clock.name!;
  const {w,h}=widget?.defaultSize ?? clock;
  const unique=!widget && count>0;
  const action=unique?'已添加':count?'再添加':'添加';
  return <article className="catalog-option" aria-label={name}>
    <div className="catalog-sample" data-kind={widget?.id??'clock'} aria-hidden="true">
      <Sample widget={widget}/>
    </div>
    <div className="catalog-details">
      <div className="catalog-name"><h3>{name}</h3>
        <span aria-label={w+' 列 '+h+' 行'} title={w+' 列 '+h+' 行'}>{w} × {h}</span>
      </div>
      <small>{widget?.appName??'工作台'}</small>
      <p>{widget ? descriptions[widget.id]||widget.description : '显示时分、秒刻度、日期和座右铭。'}</p>
    </div>
    <div className="catalog-action">
      <span key={count}>{unique?'每个桌面限一张':count?'已有 '+count+' 张':'可添加多张'}</span>
      <Button disabled={disabled||unique} aria-label={action+'「'+name+'」'}
        icon={unique?<Check size={15}/>:<Plus size={15}/>} onClick={()=>add(name)}>{action}</Button>
    </div>
  </article>;
}

export function CardLibrary({open,desktop,layout,widgets,editing,status,onClose,onEdit,onAdd,onAddClock}:LibraryProps) {
  const theme=useHostTheme();
  const [last,setLast]=useState('');
  const blocked=status==='failed'||status==='conflict'||status==='unknown';
  const disabled=blocked||status==='loading'||layout.length>=200;
  const message=blocked?'桌面更改未确认，请返回桌面检查保存状态。':
    layout.length>=200?'当前桌面已满':last&&(editing?'已放入布局草稿':status==='saved'?'已添加':'正在添加')+'「'+last+'」';
  const close=()=>{setLast('');onClose();};
  const counts=new Map<string,number>();
  for (const item of layout) {
    if (item.kind==='app') continue;
    const id=isClock(item)?'clock':widgetDefinition(item.appId??'com.ksf.conversations',item.cardId??item.i)?.id;
    if (id) counts.set(id,(counts.get(id)??0)+1);
  }
  const options=[...widgets].sort((a,b)=>Number(b.id===tasks)-Number(a.id===tasks));
  return <SettingsDialog open={open} centered width={864} className="card-catalog desktop-card-dialog"
    data-ksf-theme={theme==='host-theme-dark'?'dark':'light'}
    title={<span className="catalog-title"><CommandArt name="add"/>添加卡片</span>}
    onClose={close} footer={<>
      <div className="catalog-feedback" role="status" data-alert={blocked||undefined}>
        {message|| (editing?'完成桌面整理后保存':'整理桌面时可拖动和缩放卡片')}
      </div>
      {!editing&&<Button icon={<SquarePen size={15}/>} onClick={()=>{close();onEdit();}}>整理桌面</Button>}
      <Button tone="primary" variant="solid" onClick={close}>{editing?'返回桌面':'完成'}</Button>
    </>}>
    <div className="catalog-destination"><Monitor size={16}/><span>添加到</span><strong>{desktop}</strong></div>
    <div className="catalog-grid">
      {options.map(widget=><CardOption key={widget.id} widget={widget} count={counts.get(widget.id)} disabled={disabled}
        add={name=>{onAdd(widget.id);setLast(name);}}/>)}
      <CardOption count={counts.get('clock')} disabled={disabled} add={name=>{onAddClock();setLast(name);}}/>
    </div>
  </SettingsDialog>;
}
