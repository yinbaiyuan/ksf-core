import {lazy,Suspense,useState, type KeyboardEvent} from 'react';
import {Clock3, X} from 'lucide-react';
import {Button} from '@ksf/sdk/button';
import {TextField} from '@ksf/sdk/text-field';
import {ToggleGroup} from '@ksf/sdk/toggle-group';
import {useHostTheme} from '../components/host-theme';
import {SettingsDialog} from './settings-dialog';
import {SummitClock} from './summit-clock';
import {clockMotto, defaultClockMotto, secondsStyle, withClockSettings, type SecondsStyle} from './summit-time';
import './clock-card.css';

const TimeRoam=lazy(()=>import('./time-roam'));
const styles = [
  {value:'moving-scale', label:'刻度移动'},
  {value:'moving-pointer', label:'指针移动'},
] as const;

interface ClockCardProps {
  openApp:(appId:string,search:string)=>void;
  settingsOpen:boolean;
  closeSettings:()=>void;
  motion:boolean;
  editing:boolean;
  lower:boolean;
  config:unknown;
  editKey:(event:KeyboardEvent<HTMLDivElement>)=>void;
  configure:(config:unknown)=>void;
  remove:()=>void;
}

export function ClockCard({openApp,settingsOpen,closeSettings,motion,editing,lower,config,editKey,configure,remove}:ClockCardProps) {
  const theme=useHostTheme();
  const [roaming,roam]=useState(false);
  const current=secondsStyle(config);
  const motto=clockMotto(config);
  const [choice,choose]=useState<SecondsStyle|null>(null);
  const [draft,setDraft]=useState<string|null>(null);
  const style=choice??current;
  const text=draft??motto;
  const preview=text.trim()||defaultClockMotto;
  const close=()=>{choose(null);setDraft(null);closeSettings();};
  const apply=()=>{
    if(style!==current || preview!==motto)configure(withClockSettings(config,style,preview));
    close();
  };

  return <>
    <div className="summit-clock-frame widget-drag-handle" role="group" tabIndex={0} aria-haspopup="menu" aria-keyshortcuts="Shift+F10"
      data-lower={lower} aria-label={editing?'用方向键移动时钟，按住 Shift 调整大小':'时钟卡片'}
      onKeyDown={event=>{if(editing&&event.target===event.currentTarget)editKey(event);}}>
      <SummitClock tile style={current} motto={motto} onRoam={editing?undefined:()=>roam(true)}/>
      {editing&&<div className="widget-edit-tools"><button aria-label="移除时钟" onClick={remove}><X size={14}/></button></div>}
    </div>
    {roaming&&!editing&&<Suspense fallback={<span role="status">正在打开预见…</span>}>
      <TimeRoam openApp={openApp} close={()=>roam(false)} motto={motto}/>
    </Suspense>}
    <SettingsDialog open={settingsOpen} onClose={close} centered width={464}
      className="clock-settings desktop-card-dialog" data-ksf-theme={theme==='host-theme-dark'?'dark':'light'}
      title={<span className="clock-settings-title"><Clock3 size={20}/>时钟卡片设置</span>}
      footer={<>
        {editing&&<span className="clock-draft-note">完成桌面整理后保存</span>}
        <Button onClick={close}>取消</Button>
        <Button tone="primary" variant="solid" onClick={apply}>应用</Button>
      </>}>
      <div className="clock-preview" data-motion={motion} aria-hidden="true"><SummitClock tile style={style} motto={preview}/></div>
      <TextField label="座右铭" value={text} onValueChange={setDraft} clearable maxLength={48}
        placeholder={defaultClockMotto} description="最多 48 个字符，清空后恢复默认。"/>
      <ToggleGroup label="走秒样式" fullWidth options={styles}
        value={style} onValueChange={value=>choose(value==='moving-pointer'?'moving-pointer':'moving-scale')}/>
      <p className="clock-style-note">{style==='moving-pointer'
        ?'刻度固定，橙色指针每秒向右走一格。'
        :'指针居中，刻度向左移动，秒数在上方翻动。'}</p>
    </SettingsDialog>
  </>;
}
