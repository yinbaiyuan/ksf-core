import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {Button} from '@ksf/sdk/button';
import {Switch} from '@ksf/sdk/switch';
import {TextField} from '@ksf/sdk/text-field';
import {Form} from '@ksf/sdk/form';
import {request} from '../apps/client';
import {SettingsField} from './settings-fields';
import {SettingsActions,SettingsStatus,settingsError} from './settings-controls';
import {SettingsLoadState} from './settings-feedback';
import {useSettingsMutation} from './settings-mutation';

const CollaborationEditor=lazy(()=>import('./collaboration-editor'));
const keys={service:'autostart',capture:'enabled',program:'routing'} as const;
export function PreferenceSwitch({domain,label}:{domain:keyof typeof keys;label:string}){
 const field=keys[domain];
 const {store,view,record,submit,blocked,feedback}=useSettingsMutation(domain,undefined,undefined,field);
 const [applying,setApplying]=useState(false),[error,setError]=useState('');
 if(domain==='service'&&record?.details?.capabilities?.loginStartup===false)return null;
 const checked=domain==='program'?(view.value.routing as {enabled?:boolean})?.enabled!==false:view.value[field]===true;
 const failed=record?.application.state==='failed';
 async function apply(){
  setApplying(true);setError('');
  try{
   await request('/api/config/'+domain,{operation:'apply',ifMatch:view.committed?.revision});
   await store.refresh();
  }catch(issue){setError(settingsError(issue,true));}finally{setApplying(false);}
 }
 return <SettingsLoadState state={view.ready?'ready':view.error?'error':'loading'} description={view.error?.message} onRetry={()=>void store.refresh()}>
  <SettingsField label={label}><Switch label={label} checked={checked} disabled={blocked||applying||view.dirty||record?.capabilities?.includes('write')===false}
   onCheckedChange={enabled=>{setError('');void submit({[field]:domain==='program'?{enabled}:enabled});}}/></SettingsField>
  {feedback}
  {view.dirty&&!blocked&&view.status==='failed'&&<Button onClick={()=>void store.discard()}>恢复原设置</Button>}
  {failed&&<SettingsStatus error>{error||record.application.error?.message||'设置已保存，尚未成功应用。'}</SettingsStatus>}
  {failed&&record.capabilities?.includes('apply')&&<Button disabled={applying||blocked||view.dirty} onClick={()=>void apply()}>重试应用</Button>}
 </SettingsLoadState>;
}

export function TextPreference({domain}:{domain:'instance'|'collaboration.user'|'collaboration.bot'}){
 const markdown=domain!=='instance',field=markdown?'text':'name';
 const {store,view,record,blocked,feedback}=useSettingsMutation(domain,undefined,undefined,field);
 const revision=useRef<string|null>(null);
 useEffect(()=>{
  if(markdown||!view.committed)return;
  if(revision.current!==null&&revision.current!==view.committed.revision)
   window.dispatchEvent(new Event('ksf:config-change'));
  revision.current=view.committed.revision;
 },[markdown,view.committed]);
 const value=String(view.value[field]??'');
 const change=(text:string)=>store.update({[field]:text});
 async function save(){
  if(!view.dirty||blocked)return;
  await store.save();
 }
 return <SettingsLoadState state={view.ready?'ready':view.error?'error':'loading'} description={view.error?.message} onRetry={()=>void store.refresh()}>
  {markdown?<Suspense fallback={<p role="status">正在准备编辑器…</p>}>
   <CollaborationEditor key={domain} documentId={domain} value={value} onChange={change} onSave={save} onDiscard={()=>store.discard()}
    readOnly={record?.capabilities?.includes('write')===false} dirty={view.dirty} blocked={blocked} status={view.status}
    feedback={['failed','conflict','unknown'].includes(view.status)?feedback:null}/>
  </Suspense>:<Form layout="vertical" className="ksf-settings-field-stack" disabled={blocked||record?.capabilities?.includes('write')===false} onCommit={save}>
   <SettingsField label="实例名称"><TextField value={value} onValueChange={change}/></SettingsField>
   {feedback}
   {view.dirty&&<SettingsActions>
    <Button type="button" disabled={blocked} onClick={()=>void store.discard()}>放弃修改</Button>
    <Button type="submit" variant="solid" tone="primary" disabled={blocked||view.status==='conflict'}>保存</Button>
   </SettingsActions>}
  </Form>}
 </SettingsLoadState>;
}
