import {Button} from '@ksf/sdk/button';
import {Slider} from '@ksf/sdk/slider';
import { useId } from 'react';
import { DOCK_SIZE } from '../desktop-model';
import { SettingsGroup } from './settings-controls';
export function DockSizeSettings({ size, change, auto, setAuto }: {
    auto?:boolean;setAuto?:(v:boolean|undefined)=>void;size: number;
    change: (size: number) => void;
}) {
    const id = useId();
    return <SettingsGroup title="Dock 大小" action={<Button type="button" className="settings-button" disabled={size === DOCK_SIZE.default} onClick={() => change(DOCK_SIZE.default)}>恢复默认</Button>}>
    <div className="dock-size-setting"><div><label htmlFor={id}>图标大小</label><output htmlFor={id}>{size} 像素</output></div><Slider id={id} min={DOCK_SIZE.min} max={DOCK_SIZE.max} step={1} value={size} aria-label="Dock 图标大小" aria-valuetext={`${size} 像素`} onValueChange={change} label="Dock 图标大小"/><div className="dock-size-labels" aria-hidden="true"><span>小</span><span>大</span></div></div>
  {setAuto&&<label className="dock-size-setting"><span>自动隐藏 Dock</span><select value={auto===undefined?'follow':String(auto)} onChange={e=>setAuto(e.target.value==='follow'?undefined:e.target.value==='true')}>
      <option value="follow">最大化或分屏时隐藏</option><option value="true">始终自动隐藏</option><option value="false">始终显示</option>
    </select></label>}
  </SettingsGroup>;
}
