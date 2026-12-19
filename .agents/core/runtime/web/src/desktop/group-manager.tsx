import {homeOf} from './work-records';
import {useGroupSort} from './group-sort';
import {Dialog} from '@ksf/sdk/dialog';
import {TextField} from '@ksf/sdk/text-field';
import {Button} from '@ksf/sdk/button';
import {useRef,useState} from 'react';
import {House,GripVertical,Check,Pencil,Plus,Trash2} from 'lucide-react';
import {currentGroup,groupNameError,removeGroup,type DesktopPreferences} from '../desktop-model';
import {randomId} from '../random-id';
import {SettingsGroup,useSettingsNavigation} from './settings-controls';

type Editor={id?:string;name:string};
type Props={value:DesktopPreferences;change:(value:DesktopPreferences)=>void;editing:boolean};

export function DesktopNameDialog({editor,value,change,close,editing}:Props&{editor:Editor;close:()=>void}){
  const input=useRef<HTMLInputElement>(null);
  const [name,setName]=useState(editor.name),[error,setError]=useState('');
  const save=()=>{
    if(editing)return false;
    if(editor.id&&!value.groups.some(g=>g.id===editor.id)){
      setError('该桌面已被删除。');
      return false;
    }
    const problem=groupNameError(name,value.groups,editor.id);
    if(problem){setError(problem.replaceAll('分组','桌面'));return false;}
    const id=editor.id??'group-'+randomId();
    const groups=editor.id
      ?value.groups.map(g=>g.id===id?{...g,name:name.trim()}:g)
      :[...value.groups,{id,name:name.trim(),icon:'grid' as const,layout:[]}];
    change({...value,groups,activeGroupId:editor.id?value.activeGroupId:id});
    return true;
  };
  return <Dialog open centered initialFocus={input} width={400} title={editor.id?'重命名桌面':'新建桌面'}
    confirmLabel={editor.id?'保存':'创建'} closeOnOutside={false} onConfirm={save} onClose={close}>
    <TextField id="desktop-group-name" ref={input} onFocus={e=>e.currentTarget.select()} aria-label="桌面名称" value={name} placeholder="输入桌面名称"
      aria-invalid={!!error} aria-describedby={error?'group-name-error':undefined}
      onValueChange={v=>{setName(v);setError('');}}
      onKeyDown={e=>{
        if(e.key!=='Enter')return;
        e.stopPropagation();
        if(e.nativeEvent.isComposing||e.keyCode===229)return;
        e.preventDefault();
        if(save())close();
      }}/>
    {error&&<p id="group-name-error" role="alert" className="settings-feedback is-error">{error}</p>}
  </Dialog>;
}

export function GroupManager({value,change,select,editing}:Props&{select:(id:string)=>void}){
    const [form,setForm]=useState<Editor|null>(null);
    const [deleting,setDeleting]=useState<string|null>(null),navigate=useSettingsNavigation();
    const sort=useGroupSort(value,editing||!!form||!!deleting,change);
    const home=homeOf(value);
    const afterDelete=deleting?removeGroup(value,deleting):null;
    const destination=afterDelete&&value.shortcuts?.homeGroupId===deleting?currentGroup(afterDelete).name:null;
    function openForm(next:Editor){navigate(()=>setForm(next));}
    return <><SettingsGroup title="桌面" action={<Button type="button" className="settings-button" data-settings-link="desktop-group-new" disabled={editing} onClick={() => openForm({ name: '' })}><Plus size={14}/>新建桌面</Button>}>{editing && <p className="settings-field-note">完成或取消桌面编辑后，即可管理桌面。</p>}<div className="settings-group-list" {...sort}>{value.groups.map((group, index) => { return <div key={group.id} className="settings-group-row">
        <Button type="button" variant="text" className="group-select" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" aria-label={'切换到' + group.name} aria-pressed={group.id === value.activeGroupId} onClick={() => navigate(() => select(group.id))}><GripVertical className="group-grip" aria-hidden="true" size={16}/><b className="group-ordinal" aria-hidden="true">{String(index+1).padStart(2,'0')}</b><span>{group.name}</span>{group.id === value.activeGroupId ? <Check size={15}/> : <small className="group-switch-hint" aria-hidden="true">切换到此桌面</small>}</Button>
      <div className="group-row-actions">
        {group.id===home
          ? <span className="desktop-home-badge" role="status" aria-label={group.name+'是默认桌面'}>
              <House size={14} aria-hidden="true"/>默认桌面
            </span>
          : <Button type="button" className="desktop-home-action" variant="text"
              aria-label={'将'+group.name+'设为默认桌面'} disabled={editing}
              onClick={()=>change({...value,defaultDesktopId:group.id})}>设为默认</Button>}
        <Button type="button" data-settings-link={'desktop-group-edit:'+group.id} aria-label={'重命名' + group.name} disabled={editing} onClick={() => openForm({ id: group.id, name: group.name })}><Pencil size={15}/></Button>
        <Button type="button" aria-label={'删除' + group.name} disabled={editing || value.groups.length === 1 || group.id===home} title={group.id===home?'请先将其他桌面设为默认桌面':'从所有设备删除'} onClick={() => setDeleting(group.id)}><Trash2 size={15}/></Button></div>
      <Dialog open={deleting===group.id} title="从所有设备删除桌面？" description={`删除“${group.name}”及其桌面布局，运行中的窗口将移至“${value.groups.find(g=>g.id===value.defaultDesktopId)?.name??value.groups[0].name}”。应用和原始内容保留。${destination ? '新安装的应用图标将放在“' + destination + '”。' : ''}`} centered danger closeOnOutside={false} onClose={()=>setDeleting(null)} confirmLabel="删除桌面" onConfirm={()=>{if(editing||!afterDelete||afterDelete===value||deleting!==group.id)return false;change(afterDelete);setDeleting(null);}}/></div>; })}</div></SettingsGroup>
      {form&&<DesktopNameDialog editor={form} value={value} editing={editing} change={change} close={()=>setForm(null)}/>}
    </>;
}
