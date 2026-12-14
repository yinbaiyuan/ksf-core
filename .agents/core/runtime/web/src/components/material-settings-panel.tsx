import { useRef } from 'react';
import {wallpapers} from './wallpaper-catalog';
import {chooseWallpaper,useWallpaper} from './wallpaper';
import { ImagePlus } from 'lucide-react';
import { useMaterial } from './material-provider';
import {Button} from '@ksf/sdk/button';
import {RadioGroup} from '@ksf/sdk/radio-group';
import {Switch} from '@ksf/sdk/switch';
export function MaterialSettingsContent() {
  const {settings,update}=useMaterial();
  const modes=[['system','跟随系统'],['light','浅色'],['dark','深色']] as const;
  return <div className="material-settings-inline">
    <div className="material-settings-base">
    <RadioGroup className="settings-theme-choices" label="主题" appearance="button" fullWidth value={settings.themeMode??'system'} options={modes.map(([value,label])=>({value,label,icon:<span aria-hidden="true" className="settings-theme-sample" data-mode={value}><i/><i/></span>}))} onValueChange={mode=>update(v=>({...v,themeMode:mode as 'system'|'light'|'dark'}))}/>
    <WallpaperGallery/>
    </div>
    <div className="material-settings-bottom"><div className="settings-option-row"><div><span>界面动效</span><small>遵循系统的减少动态效果偏好。</small></div><Switch label="启用界面动效" checked={settings.motion} onCheckedChange={motion=>update(v=>({...v,motion}))}/></div>
    </div>
  </div>;
}

function WallpaperGallery(){
  const {current,pending,error}=useWallpaper();
  const file=useRef<HTMLInputElement>(null);
  return <section className="settings-wallpaper-gallery" aria-busy={!!pending}>
    <RadioGroup className="settings-background-choices" label="桌面背景" appearance="button"
      value={pending||current.id}
      options={wallpapers.map(({id,label,thumbnail})=>({
        value:id,label,icon:<img className="settings-wallpaper-sample" src={thumbnail} alt="" decoding="async" draggable={false}/>
      }))}
      onValueChange={id=>void chooseWallpaper(id)}/>
    <div className="settings-wallpaper-import">
      <input hidden type="file" ref={file} accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{
        const selected=e.currentTarget.files?.[0];
        e.currentTarget.value='';
        if(selected)void chooseWallpaper(selected);
      }}/>
      <Button variant="outlined" onClick={()=>file.current?.click()}>
        {current.id==='local'?<img src={current.url} alt="当前背景" />:<ImagePlus size={16}/>}
        {current.id==='local'?'更换本地图片':'选择本地图片'}
      </Button>
    </div>
    {error?<small role="alert">{error}</small>:<small role="status">{pending?'正在载入图片…':current.id==='local'?'正在使用本地图片，切换后将移除浏览器中的副本。':'背景选择仅保存在此浏览器，本地图片不会上传。'}</small>}
  </section>;
}
