import {useSettingsMutation} from './settings-mutation';
import {SettingsField} from './settings-fields';
import {TextField} from '@ksf/sdk/text-field';
import {Button} from '@ksf/sdk/button';
import {Form} from '@ksf/sdk/form';
import {SettingsSelect} from './settings-fields';
import {Switch} from '@ksf/sdk/switch';
import { useRef, useState } from 'react';
import { createWorkbenchClient } from '../apps/request-client';
import { settingsError, SettingsGroup, SettingsLink, SettingsStatus, SettingsActions, SettingsEmpty, useSettingsDraft, useSettingsDetail, useSettingsNavigation } from './settings-controls';
type Connection = {
    id: string;
    kind: 'api' | 'codex';
    enabled: boolean;
    concurrency: number;
    protocolId?: string;
    baseURL?: string;
    credentialRef?: string;
    executablePath?: string;
    codexHome?: string;
};
type Profile = {
    id: string;
    executorId: string;
    enabled: boolean;
    model?: string;
    timeoutMs: number;
    maxAttempts: number;
    retryDelayMs: number;
    maxInputBytes: number;
    maxOutputBytes: number;
};
const client = createWorkbenchClient();
const emptyConnection: Connection = { id: '', kind: 'codex', enabled: true, concurrency: 1, executablePath: '' };
const emptyProfile: Profile = { id: '', executorId: '', enabled: true, model: '', timeoutMs: 180000, maxAttempts: 1, retryDelayMs: 2000, maxInputBytes: 1048576, maxOutputBytes: 65536 };
const apiDefaults: Record<string, {
    baseURL: string;
    credentialRef: string;
}> = {
    'deepseek-responses-v1': { baseURL: 'https://api.deepseek.com', credentialRef: 'env:DEEPSEEK_API_KEY' },
    'openai-responses-v1': { baseURL: 'https://api.openai.com/v1', credentialRef: 'env:OPENAI_API_KEY' },
    'openai-transcription-v1': { baseURL: 'https://api.openai.com/v1', credentialRef: 'env:OPENAI_API_KEY' },
};
export function AISettingsContent() {
    const [error, setError] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
    const [connection, setConnection] = useState<Connection>(emptyConnection), [profile, setProfile] = useState<Profile>(emptyProfile), [mode,setMode]=useState<'connection'|'profile'|null>(null), [baseline, setBaseline] = useState(''), [title,setTitle]=useState('');
    const submittedDraft=useRef({connections:'',profiles:''});
    const connectionsMutation=useSettingsMutation('ai.connections',values=>{const item=(values.items as Connection[]|undefined)?.find(v=>v.id===connection.id);if(item){const draft=item;setConnection(draft);setBaseline(JSON.stringify(draft));}},()=>{if(submittedDraft.current.connections)setBaseline(submittedDraft.current.connections);});
    const profilesMutation=useSettingsMutation('ai.profiles',values=>{const item=(values.items as Profile[]|undefined)?.find(v=>v.id===profile.id);if(item){const draft=item;setProfile(draft);setBaseline(JSON.stringify(draft));}},()=>{if(submittedDraft.current.profiles)setBaseline(submittedDraft.current.profiles);});
    const navigate = useSettingsNavigation(), dirty = mode === 'connection' ? JSON.stringify(connection) !== baseline : mode === 'profile' ? JSON.stringify(profile) !== baseline : false;
    useSettingsDraft(dirty, busy, () => { if (mode === 'connection')
        setConnection(JSON.parse(baseline)); if (mode === 'profile')
        setProfile(JSON.parse(baseline)); });
    useSettingsDetail(mode?mode+':'+title:null,title,()=>setMode(null));
    // Use the same committed snapshot and revision as the editor. No task history or Desktop polling.
    const connections=connectionsMutation.view.committed?.value.items as Connection[]|undefined;
    const profiles=profilesMutation.view.committed?.value.items as Profile[]|undefined;
    const data=connections&&profiles?{connections:{items:connections},profiles:{items:profiles}}:null;
    const unavailable=!data&&(connectionsMutation.view.error||profilesMutation.view.error);
    function reload(){void connectionsMutation.store.refresh();void profilesMutation.store.refresh();}
    function editConnection(item?: Connection) { navigate(() => { const value = item ?? emptyConnection; setConnection(value); setBaseline(JSON.stringify(value)); setTitle(item ? '连接 · ' + item.id : '新增服务连接'); setMode('connection'); setNotice(''); setError(''); }); }
    function editProfile(item?: Profile) { navigate(() => { const value = item ?? emptyProfile; setProfile(value); setBaseline(JSON.stringify(value)); setTitle(item ? '执行配置 · ' + item.id : '新增模型配置'); setMode('profile'); setNotice(''); setError(''); }); }
    async function save(kind: 'connections' | 'profiles', item: Connection | Profile) {
        if (!data||busy)
            return;
        setBusy(true);
        setNotice('');
        setError('');
        try {
            const config = data[kind];
            submittedDraft.current[kind]=JSON.stringify(kind==='connections'?connection:profile);
            const result=await (kind==='connections'?connectionsMutation:profilesMutation).submit({items:config.items.some(v=>v.id===item.id)?config.items.map(v=>v.id===item.id?item:v):[...config.items,item]});
            if(!result)return;
            setBaseline(JSON.stringify(kind === 'connections' ? connection : profile));
            setNotice(result.application.state === 'failed' ? '已保存，尚未成功应用。' : '已保存，后续新任务使用此配置。');
            if (result.application.error)
                setError(result.application.error.message);
        }
        catch (e) {
            setError(settingsError(e, true));
        }
        finally {
            setBusy(false);
        }
    }
    async function saveConnection(){await save('connections',connection);}
    async function saveProfile(){const copy={...profile};if(!copy.model)delete copy.model;await save('profiles',copy);}
    function selectProtocol(protocolId: string) { const previous = apiDefaults[connection.protocolId ?? ''], next = apiDefaults[protocolId]; setConnection({ ...connection, protocolId, baseURL: !connection.baseURL || connection.baseURL === previous?.baseURL ? next.baseURL : connection.baseURL, credentialRef: !connection.credentialRef || connection.credentialRef === previous?.credentialRef ? next.credentialRef : connection.credentialRef }); }
    const field = (label: string, value: string, onChange: (value: string) => void, placeholder?: string) => <SettingsField className="settings-field" label={<>{label}</>}><TextField value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} required/></SettingsField>;
    const feedback = <>{connectionsMutation.feedback}{profilesMutation.feedback}{dirty && <SettingsStatus>有尚未保存的修改</SettingsStatus>}{error && <SettingsStatus error>{error}</SettingsStatus>}{notice && <SettingsStatus>{notice}</SettingsStatus>}</>;
    if (mode === 'connection')
        return <div className="settings-editor">{feedback}<Form onCommit={saveConnection} disabled={busy} layout="vertical"><SettingsGroup title="连接设置"><fieldset className="settings-form-fields" disabled={busy}>
  {field('连接标识', connection.id, value => setConnection({ ...connection, id: value }), '例如 codex-local')}
  <SettingsField className="settings-field" label={<>执行方式</>}><SettingsSelect value={connection.kind} onChange={e => setConnection(e.target.value === 'codex' ? { ...emptyConnection, id: connection.id, concurrency:connection.concurrency } : { id: connection.id, kind: 'api', enabled: true, concurrency: connection.concurrency, protocolId: 'deepseek-responses-v1', ...apiDefaults['deepseek-responses-v1'] })}><option value="codex">Codex CLI</option><option value="api">API</option></SettingsSelect></SettingsField>
  {connection.kind === 'api' ? <>{field('API 基础地址', connection.baseURL ?? '', value => setConnection({ ...connection, baseURL: value }))}<SettingsField className="settings-field" label={<>协议</>}><SettingsSelect value={connection.protocolId} onChange={e => selectProtocol(e.target.value)}><option value="deepseek-responses-v1">DeepSeek Responses</option><option value="openai-responses-v1">OpenAI Responses</option><option value="openai-transcription-v1">OpenAI 文件转写</option></SettingsSelect></SettingsField>{field('后台凭据引用', connection.credentialRef ?? '', value => setConnection({ ...connection, credentialRef: value }), 'env:DEEPSEEK_API_KEY')}<p className="settings-field-note">仅填写环境变量引用，后台服务须能读取该变量。</p>{connection.protocolId === 'deepseek-responses-v1' && <p className="settings-field-note">录音需使用单独的转写配置，或提供转写稿。</p>}</> : <>{field('Codex 可执行文件路径', connection.executablePath ?? '', value => setConnection({ ...connection, executablePath: value }), '/path/to/codex')}<p className="settings-field-note">使用后台服务账号已有的 Codex 登录。</p></>}
  <SettingsField className="settings-checkbox" label={<>接受此连接的新任务</>}><Switch checked={connection.enabled} onCheckedChange={(checked) => setConnection({ ...connection, enabled: checked })} label="接受此连接的新任务"/></SettingsField>
 </fieldset></SettingsGroup><SettingsActions><Button type="button" disabled={busy || dirty || !data?.connections.items.some(item => item.id === connection.id)} onClick={() => { setBusy(true); void client.request<{
            message: string;
        }>('/api/ai/check', { executorId: connection.id }).then(result => { setNotice(result.message); setError(''); }).catch(e => setError(settingsError(e))).finally(() => setBusy(false)); }}>检查已保存的连接</Button><Button type="submit" className="settings-primary" disabled={busy || !data || connectionsMutation.blocked || profilesMutation.blocked} variant="solid" tone="primary">{busy ? '处理中…' : '保存连接'}</Button></SettingsActions></Form></div>;
    if (mode === 'profile')
        return <div className="settings-editor">{feedback}<Form onCommit={saveProfile} disabled={busy} layout="vertical"><SettingsGroup title="执行配置" description="配置变更只影响新任务，已接收任务保留原快照。"><fieldset className="settings-form-fields" disabled={busy}>
  {field('配置标识', profile.id, value => setProfile({ ...profile, id: value }), '例如 text-codex')}
  <SettingsField className="settings-field" label={<>连接</>}><SettingsSelect required value={profile.executorId} onChange={e => { const chosen = data?.connections.items.find(item => item.id === e.target.value); setProfile({ ...profile, executorId: e.target.value, model: profile.model || (chosen?.protocolId === 'deepseek-responses-v1' ? 'deepseek-flash' : '') }); }}><option value="">选择连接</option>{data?.connections.items.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}</SettingsSelect></SettingsField>
  <SettingsField className="settings-field" label={<>模型<small>API 必填；CLI 可使用默认值</small></>}><TextField required={data?.connections.items.find(item => item.id === profile.executorId)?.kind === 'api'} value={profile.model ?? ''} onChange={e => setProfile({ ...profile, model: e.target.value })}/></SettingsField>
  <SettingsField className="settings-checkbox" label={<>启用执行配置</>}><Switch checked={profile.enabled} onCheckedChange={(checked) => setProfile({ ...profile, enabled: checked })} label="启用执行配置"/></SettingsField>
</fieldset></SettingsGroup><SettingsActions><Button type="submit" className="settings-primary" disabled={busy || !data || connectionsMutation.blocked || profilesMutation.blocked} variant="solid" tone="primary">{busy ? '处理中…' : '保存配置'}</Button></SettingsActions></Form></div>;
    return <>{feedback}
  {!data&&!unavailable&&<SettingsStatus>正在读取 AI 设置…</SettingsStatus>}
  {unavailable&&<SettingsActions><Button onClick={reload}>重新读取</Button></SettingsActions>}
  <SettingsGroup title="服务连接" action={<Button className="settings-button" data-settings-link="ai-connection-new" disabled={!data} onClick={() => editConnection()} type="button">新增连接</Button>}>{data?.connections.items.map(item => <SettingsLink key={item.id} title={item.id} icon="connection" description={item.kind === 'codex' ? 'Codex CLI' : item.protocolId?.startsWith('deepseek')?'DeepSeek API':item.protocolId==='openai-transcription-v1'?'OpenAI 转写':'OpenAI API'} value={<span className={'settings-status-badge ' + (item.enabled ? 'is-good' : '')}>{item.enabled ? '启用' : '停用'}</span>} onClick={() => editConnection(item)}/>)}{data && !data.connections.items.length && <SettingsEmpty>尚未添加服务连接。</SettingsEmpty>}</SettingsGroup>
  <SettingsGroup title="模型配置" action={<Button className="settings-button" data-settings-link="ai-profile-new" disabled={!data} onClick={() => editProfile()} type="button">新增配置</Button>}>{data?.profiles.items.map(item => <SettingsLink key={item.id} title={item.id} icon="model" description={item.executorId + ' · ' + (item.model || 'CLI 默认模型')} value={item.enabled ? '启用' : '停用'} onClick={() => editProfile(item)}/>)}{data && !data.profiles.items.length && <SettingsEmpty>尚未添加模型配置。</SettingsEmpty>}</SettingsGroup>
 </>;
}
