import {useSyncExternalStore} from 'react';
import {Button} from '@ksf/sdk/button';
import {SettingsGroup} from './settings-controls';
import {SettingsLoadState,SettingsPreview} from './settings-feedback';
import {appearancePreferences as store} from '../instance-preferences';
import {MaterialSettingsContent} from '../components/material-settings-panel';
import {configurationDifferences} from './settings-comparison';

export function AppearanceEditor(){
 const view=useSyncExternalStore(store.subscribe,store.getSaveSnapshot);
 const unavailable=!view.ready?(view.error?'error':'loading'):'ready';
 return <SettingsLoadState state={unavailable} description={view.error?.message} onRetry={()=>void store.load()}>
  {view.status==='conflict'&&view.remote&&<SettingsGroup title="比较外观版本">
   <SettingsPreview content={{changes:configurationDifferences(view.value.value,view.remote.value.value),resetOverrides:view.value.reset}}/>
   <Button onClick={()=>{store.keepDraftOnLatest();void store.flush();}}>应用本页外观</Button>
  </SettingsGroup>}
  <MaterialSettingsContent/>
 </SettingsLoadState>;
}
