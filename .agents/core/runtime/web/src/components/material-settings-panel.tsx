import { useRef,useState,useSyncExternalStore } from 'react';
import {desktopPreferences} from '../instance-preferences';
import {currentGroup} from '../desktop-model';
import {wallpapers} from './wallpaper-catalog';
import {WallpaperStudio} from './wallpaper-studio';
import {newDraft,type Draft} from './wallpaper-composer';
import {Dialog} from '@ksf/sdk/dialog';
import {chooseWallpaper,useWallpaper,generateWallpaper,deleteWallpaper,dismissWallpaperJob} from './wallpaper';
import { ImagePlus,Sparkles,Trash2,Check } from 'lucide-react';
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
  const {current,pending,error,gallery,progress,job,ready,choices,deskId}=useWallpaper();
  const {value}=useSyncExternalStore(desktopPreferences.subscribe,desktopPreferences.getSnapshot);
  const desktop=value.groups.find(g=>g.id===deskId)??currentGroup(value);
  const target=value.groups.find(g=>g.id===job?.groupId);
  const users=(id:string)=>value.groups.filter(g=>choices.get(g.id)===id).map(g=>g.name);
  const hint=progress?(target?'「'+target.name+'」':'')+progress:
    pending?'正在载入图片…':'仅更改「'+desktop.name+'」的背景。'+
    (current.id==='local'?'换图后将移除此桌面的本地副本。':'此浏览器内的各桌面共享 AI 图库。');
  const [draft,setDraft]=useState<Draft>();
  const previous=useRef<Draft|undefined>(undefined);
  const [deleting,setDeleting]=useState<string>();
  const selected=gallery.find(item=>item.id===deleting&&item.id!==current.id);
  const occupiedBy=selected?users(selected.id):[];
  const cancel=useRef<HTMLButtonElement>(null);
  const file=useRef<HTMLInputElement>(null);
  return <section className="settings-wallpaper-gallery" aria-busy={!!pending||!!progress}>
    <div className="settings-wallpaper-import">
      <strong>桌面背景</strong>
      <input hidden type="file" ref={file} accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{
        const selected=e.currentTarget.files?.[0];
        e.currentTarget.value='';
        if(selected)void chooseWallpaper(selected);
      }}/>
      <Button variant="outlined" disabled={!ready} onClick={()=>file.current?.click()}>
        {current.id==='local'?<img src={current.url} alt="当前背景" />:<ImagePlus size={16}/>}
        {current.id==='local'?'更换本地图片':'选择本地图片'}
      </Button>
      <Button tone="primary" variant="solid" loading={!!progress} disabled={!ready||!!progress||!!pending}
        onClick={()=>job?void generateWallpaper():setDraft(newDraft(previous.current?.recipe))}
        title={job?'继续接收已提交的背景':'挑选灵感或自写提示词'}>
        {!progress&&<Sparkles size={16}/>}
        {progress?'生成中…':job?'继续接收背景':'AI 生成背景图'}
      </Button>
    </div>
    {error?<small role="alert">{error}</small>:<small role="status">{hint}</small>}
    {job&&!progress&&error&&<Button variant="text" size="small" onClick={()=>void dismissWallpaperJob()}
      title="只清除等待记录，不会取消后台任务">放弃接收本次背景</Button>}
    {gallery.length>0&&<div className="settings-ai-wallpapers" role="group" aria-label="AI 生成的背景">
      {gallery.map(({id,label,thumbnail})=><div className="settings-ai-tile" key={id}>
        <button type="button" className="settings-ai-select" aria-pressed={id===current.id}
          title={users(id).length?'使用中 · '+users(id).join('、'):label}
          onClick={()=>void chooseWallpaper(id)}>
          <img className="settings-wallpaper-sample" src={thumbnail} alt="" loading="lazy"/>
          AI · {label}
          {id===current.id&&<span><Check size={13}/></span>}
        </button>
        {id!==current.id&&<Button className="settings-ai-remove" size="small" shape="circle" disabled={!!pending}
          aria-label={'删除背景「'+label+'」'} title="删除这张背景" onClick={()=>setDeleting(id)}><Trash2 size={14}/></Button>}
      </div>)}
    </div>}
    <RadioGroup className="settings-background-choices" label="内置背景" appearance="button"
      value={pending||current.id}
      options={wallpapers.map(({id,label,thumbnail})=>({
        value:id,label,icon:<img className="settings-wallpaper-sample" src={thumbnail} alt="" decoding="async" draggable={false}/>
      }))}
      onValueChange={id=>void chooseWallpaper(id)}/>
    {draft&&<WallpaperStudio initial={draft} previous={previous.current} disabled={!!progress||!!pending||!!job||!ready}
      onClose={(last,instruction)=>{
        previous.current=last;
        setDraft(undefined);
        if(instruction)void generateWallpaper(instruction);
      }}/>}
    {selected&&(occupiedBy.length>0?<Dialog open centered width={380} title="这张背景正在使用中"
      initialFocus={cancel} onClose={()=>setDeleting(undefined)}
      footer={<Button ref={cancel} variant="solid" onClick={()=>setDeleting(undefined)}>知道了</Button>}>
      桌面「{occupiedBy.join('」、「')}」正在使用这张背景。请先为{occupiedBy.length===1?'该桌面':'这些桌面'}更换背景，再删除这张图片。
    </Dialog>:<Dialog open centered width={380} title={'删除「'+selected.label+'」？'} initialFocus={cancel}
      onClose={()=>setDeleting(undefined)} footer={<>
        <Button ref={cancel} onClick={()=>setDeleting(undefined)}>取消</Button>
        <Button variant="solid" tone="danger" onClick={()=>{setDeleting(undefined);void deleteWallpaper(selected.id);}}>删除</Button>
      </>}>将从此浏览器的图库删除这张背景，无法撤销。</Dialog>)}
  </section>;
}
