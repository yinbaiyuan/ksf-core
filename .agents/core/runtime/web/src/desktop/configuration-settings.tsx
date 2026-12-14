import {useEffect,useSyncExternalStore} from 'react';
import {Button} from '@ksf/sdk/button';
import type {ConfigurationPreferences} from '../configuration-preferences';
import {desktopPreferences,appearancePreferences,preferenceStatus} from '../instance-preferences';
import {settingsError,SettingsActions,SettingsStatus,SettingsTechnical} from './settings-controls';

function PreferenceMigration<T>({ store, label }: {
    store: ConfigurationPreferences<T>;
    label: string;
}) {
    // Desktop and MaterialProvider already own the live subscriptions and requests.
    const state = useSyncExternalStore(store.subscribe,store.getSnapshot);
    useEffect(()=>store.flushOnLeave,[store]);
    if (state.legacy === null && !['failed', 'conflict', 'unknown'].includes(state.status))
        return null;
    return <section className="configuration-migration settings-group-body">{['failed', 'conflict', 'unknown'].includes(state.status) && <SettingsStatus>{preferenceStatus(state.status)}</SettingsStatus>}{state.error && <SettingsStatus error>{settingsError(state.error, true)}</SettingsStatus>}
  {state.legacy !== null && <SettingsTechnical title={`发现浏览器旧${label}，可比较或导入`}><p>导入会替换实例的这项设置；旧浏览器原件保留。</p><SettingsTechnical title="比较迁移内容"><h5>当前实例</h5><pre>{JSON.stringify(state.value, null, 2)}</pre><h5>浏览器旧设置</h5><pre>{JSON.stringify(state.legacy, null, 2)}</pre></SettingsTechnical><SettingsActions><Button disabled={!state.ready || ['saving', 'unknown', 'conflict'].includes(state.status)} onClick={() => void store.importLegacy()} type="button">导入浏览器{label}</Button><Button onClick={store.keepInstance} type="button">保留实例设置</Button></SettingsActions></SettingsTechnical>}
  {state.dirty && ['failed', 'conflict', 'unknown'].includes(state.status) && <SettingsTechnical title="查看保留的本地草稿"><pre>{JSON.stringify(state.value, null, 2)}</pre></SettingsTechnical>}
  {['failed', 'conflict', 'unknown'].includes(state.status) && <SettingsActions><Button onClick={() => void store.reload()} type="button">{state.status === 'unknown' ? '核对保存结果' : '读取实例设置'}</Button>{state.status !== 'conflict' && state.ready && <Button onClick={() => void store.retry()} type="button">核对后重试保存</Button>}</SettingsActions>}
 </section>;
}
export function DesktopMigration(){
 return <PreferenceMigration store={desktopPreferences} label="桌面布局"/>;
}
export function AppearanceMigration() { return <PreferenceMigration store={appearancePreferences} label="外观"/>; }
