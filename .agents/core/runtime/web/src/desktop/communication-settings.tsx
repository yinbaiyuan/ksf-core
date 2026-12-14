import {SettingsNumberField} from './settings-fields';
import {Dialog} from '@ksf/sdk/dialog';
import {useSettingsMutation} from './settings-mutation';
import {configurationNumber} from './settings-numbers';
import {Button} from '@ksf/sdk/button';
import {SettingsField} from './settings-fields';
import {TextArea} from '@ksf/sdk/text-area';
import {Form} from '@ksf/sdk/form';
import {TextField} from '@ksf/sdk/text-field';
import {SettingsSelect} from './settings-fields';
import {Checkbox} from '@ksf/sdk/checkbox';
import {Switch} from '@ksf/sdk/switch';
import { useEffect, useState,useRef } from 'react';
import { createWorkbenchClient } from '../apps/request-client';
import { settingsError, SettingsGroup, SettingsLink, SettingsStatus, SettingsActions, SettingsEmpty, SettingsTechnical, useSettingsDraft, useSettingsDetail, useSettingsNavigation } from './settings-controls';
type Grant = {
    peers: string[];
    activation: boolean;
};
type Pairing = {
    requestId: string;
    name: string;
    host: string;
    appId: string;
    appName?: string;
    code: string;
    status: string;
    direction: string;
};
type NetworkState = 'offline' | 'starting' | 'online' | 'network-changed' | 'failed' | 'degraded';
type Snapshot = {
    network?: {
        state: NetworkState;
        online: boolean;
        requiresOnline: boolean;
        error?: {
            code: string;
            message: string;
        } | null;
    };
    device?: {
        name: string;
        custom: boolean;
    };
    pairingRequests: Pairing[];
    pairingListener?: {
        host: string;
        port: number;
    } | null;
    pairingError?: {
        message: string;
    };
    config: {
        enabled: boolean;
        host: string;
        port: number;
        discovery: boolean;
        maxMessageBytes: number;
        maxStorageBytes: number;
        peers: Record<string, {
            nodeId: string;
            name: string;
            host: string;
            port: number;
            fingerprint: string;
        }>;
        grants: Record<string, Grant>;
        endpoints: Record<string, {
            key: string;
            enabled: boolean;
            channels: string[];
            peers: string[];
        }>;
    };
    identity: {
        nodeId: string;
        fingerprint: string;
    } | null;
    listener: {
        host: string;
        port: number;
    } | null;
    interfaces: {
        name: string;
        address: string;
        internal: boolean;
    }[];
    discovered: {
        nodeId: string;
        host: string;
        port: number;
    }[];
    routes: {
        appId: string;
        name: string;
        channel: string;
        enabled: boolean;
    }[];
    background: {
        applications: Record<string, Record<string, {
            reason: string;
        }>>;
    };
    deliveries: {
        messageId: string;
        to: {
            endpoint: {
                id: string;
            };
        };
        delivery: {
            state: string;
            error?: {
                message: string;
            };
        };
    }[];
    operations: {
        operationId: string;
        status: string;
        error?: {
            message: string;
        };
    }[];
    discoveryError?: {
        message: string;
    };
    dispatchError?: {
        message: string;
    };
};
const client = createWorkbenchClient();
const emptyPeer = { identity: '', fingerprint: '', host: '', port: '45731', name: '' };
const networkLabels: Record<NetworkState, string> = { offline: '未上线', starting: '正在上线', online: '已在线', 'network-changed': '网络已变化，待应用网络设置', failed: '上线失败，可重试', degraded: '部分通信功能尚未就绪' };
const currentHost = (value: Snapshot, host: string) => value.interfaces.some(item => item.address === host) ? host : (() => { const choices = value.interfaces.filter(item => !item.internal); return choices.length === 1 ? choices[0].address : ''; })();
export function CommunicationSettingsContent() {
    const [loadError, setLoadError] = useState(''), [data, setData] = useState<Snapshot | null>(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [identity, setIdentity] = useState(''), [view, setView] = useState<'identity' | 'peers' | 'peer-manual' | 'grants' | null>(null);
    const [form, setForm] = useState({ enabled: false, host: '', discovery: true }), [deviceName, setDeviceName] = useState(''), [baseline, setBaseline] = useState('');
    const [peer, setPeer] = useState(emptyPeer), [revoke, setRevoke] = useState<string | null>(null), [grant, setGrant] = useState({ route: '', peers: [] as string[], activation: false }), [grantBaseline, setGrantBaseline] = useState('');
    const submittedDraft=useRef({form:'',deviceName:''});
    const communicationMutation=useSettingsMutation('communication',()=>{void load(true);},()=>{if(submittedDraft.current.form)setBaseline(old=>JSON.stringify({...JSON.parse(old||'{}'),form:JSON.parse(submittedDraft.current.form)}));void load();}),deviceMutation=useSettingsMutation('device',()=>{void load(true);},()=>{setBaseline(old=>JSON.stringify({...JSON.parse(old||'{}'),deviceName:submittedDraft.current.deviceName}));void load();});
    const navigate = useSettingsNavigation(), titles = { identity: '本机身份', peers: '节点配对', grants: '接收权限', 'peer-manual':'手动节点配对' };
    const dirty = view === 'peer-manual' ? JSON.stringify(peer) !== JSON.stringify(emptyPeer) : view === 'grants' ? !!grantBaseline && JSON.stringify(grant) !== grantBaseline : !view ? !!baseline && JSON.stringify({ form, deviceName }) !== baseline : false;
    useSettingsDraft(dirty, busy, () => { if (view === 'peer-manual')
        setPeer({ ...emptyPeer });
    else if (view === 'grants' && grantBaseline)
        setGrant(JSON.parse(grantBaseline));
    else if (!view && baseline) {
        const old = JSON.parse(baseline);
        setForm(old.form);
        setDeviceName(old.deviceName);
    } });
    useSettingsDetail(view,view?titles[view]:'',()=>setView(view==='peer-manual'||view==='identity'?'peers':null),view==='identity'||view==='peer-manual'?titles.peers:undefined);
    function open(next: NonNullable<typeof view>) { navigate(() => { setView(next); setError(''); setNotice(''); }); }
    const load = async (initial = false) => {
        const value = await client.request<Snapshot>('/api/communication/state');
        setData(value);
        setLoadError('');
        if (initial) {
            const next = { enabled: value.config.enabled, host: currentHost(value, value.config.host), discovery: value.config.discovery }, name = value.device?.name ?? '';
            setDeviceName(name);
            setForm(next);
            setBaseline(JSON.stringify({ form: next, deviceName: name }));
            setError('');
        }
        else
            setForm(current => ({ ...current, host: currentHost(value, current.host) }));
    };
    useEffect(() => { void load(true).catch(e => setLoadError(settingsError(e))); const refresh = () => { if (document.visibilityState !== 'hidden')
        void load().catch(e => setLoadError(settingsError(e))); }; const timer = setInterval(refresh, 3000); document.addEventListener('visibilitychange', refresh); return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); }; }, []);
    async function act(operation: string, input: unknown, message = '已保存。', savedForm = form) {
        setBusy(true);
        setError('');
        setNotice('');
        try {
            let applicationError = '';
            if (operation === 'configure' || operation === 'device.set') {
                const domain = operation === 'configure' ? 'communication' : 'device';
                if(domain==='communication')submittedDraft.current.form=JSON.stringify(savedForm);else submittedDraft.current.deviceName=deviceName;
                const result=await (domain==='communication'?communicationMutation:deviceMutation).submit(input as Record<string,unknown>);
                if(!result)return;
                setBaseline(old => JSON.stringify({ ...JSON.parse(old||'{}'), ...(operation === 'configure' ? { form: savedForm } : { deviceName }) }));
                if (result.application.state === 'failed')
                    applicationError = result.application.error?.message ?? '配置已保存，但应用失败。';
            }
            else {
                await client.request('/api/communication/' + operation, input);
                if (operation === 'trust')
                    setPeer({ ...emptyPeer });
                if (operation === 'grant')
                    setGrantBaseline(JSON.stringify(grant));
            }
            await load();
            setNotice(applicationError ? '已保存，尚未成功应用。' : message);
            if (applicationError)
                setError(applicationError);
            setRevoke(null);
        }
        catch (e) {
            setError(settingsError(e, true));
        }
        finally {
            setBusy(false);
        }
    }
    async function exportIdentity() { setBusy(true); try {
        setIdentity(JSON.stringify(await client.request('/api/communication/identity', {}), null, 2));
        await load();
        setError('');
    }
    catch (e) {
        setError(settingsError(e));
    }
    finally {
        setBusy(false);
    } }
    function declareOnline(enabled:boolean){
        const next={...form,enabled};setForm(next);
        void act('configure',next,enabled?'已在当前网络上线。':'已下线，设备身份和已有配对已保留。',next);
    }
    const networkState: NetworkState = data?.network?.state ?? (data?.listener ? 'online' : 'offline');
    const feedback = <>{communicationMutation.feedback}{deviceMutation.feedback}{loadError && <SettingsStatus error>通信状态暂时无法读取：{loadError}</SettingsStatus>}{!data && !error && !loadError && <SettingsStatus>正在读取通信设置…</SettingsStatus>}{dirty && <SettingsStatus>有尚未保存的修改</SettingsStatus>}{error && <SettingsStatus error>{error}</SettingsStatus>}{notice && <SettingsStatus>{notice}</SettingsStatus>}</>;
    if (view === 'identity')
        return <>{feedback}<SettingsGroup title="节点身份" description="公共身份用于配对，指纹用于核对节点。"><dl className="settings-metadata"><div><dt>节点</dt><dd>{data?.identity?.nodeId ?? '尚未创建'}</dd></div><div><dt>指纹</dt><dd>{data?.identity?.fingerprint ?? '尚未创建'}</dd></div></dl></SettingsGroup><SettingsActions><Button disabled={busy} onClick={() => void exportIdentity()} type="button">导出公共身份</Button></SettingsActions>{identity && <SettingsGroup title="公共身份"><div className="settings-form-fields"><SettingsField className="settings-field is-wide" label={<>将此公共身份交给对方配对</>}><TextArea className="settings-code" readOnly value={identity} rows={8}/></SettingsField></div></SettingsGroup>}</>;
    if (view === 'peers')
        return <>{feedback}<SettingsGroup title="节点配对" description="在内网通信应用中请求配对，对方同意后即可收发。">{Object.values(data?.config.peers ?? {}).map(node => <article className="settings-record" key={node.nodeId}><div className="settings-record-heading"><strong>{node.name}</strong><span>{node.host}:{node.port}</span></div><SettingsTechnical title="指纹与信任"><p>{node.fingerprint}</p><SettingsActions><Button className="settings-danger" disabled={busy} onClick={() => setRevoke(node.nodeId)} type="button" tone="danger">撤销信任</Button></SettingsActions><Dialog open={revoke===node.nodeId} title="撤销节点信任？" description={`撤销对“${node.name}”的信任后，后续通信需重新配对。`} centered danger closeOnOutside={false} confirming={busy} onClose={()=>{if(busy)return false;setRevoke(null);}} confirmLabel="撤销信任" onConfirm={async()=>{if(busy)return false;await act('untrust',{nodeId:node.nodeId},'已撤销对端信任。');return false;}}/></SettingsTechnical></article>)}{!Object.keys(data?.config.peers ?? {}).length && <SettingsEmpty>尚无已配对节点。</SettingsEmpty>}{data?.pairingError && <SettingsStatus error>{data.pairingError.message}</SettingsStatus>}</SettingsGroup>
  <SettingsLink title="本机身份" description="配对时核对本机指纹" onClick={()=>open('identity')}/>
  <SettingsLink title="手动交换公共身份" description="兼容旧节点或通过其他通道核对指纹" onClick={()=>open('peer-manual')}/></>;
    if(view==='peer-manual')return <>{feedback}<SettingsGroup title="兼容与高级配对"><p>供兼容旧节点或经其他通道核对指纹时使用。</p>{!!data?.discovered.length && <div className="settings-inline-list">{data.discovered.map(node => <Button type="button" className="settings-button" key={node.nodeId} onClick={() => setPeer({ ...peer, host: node.host, port: String(node.port) })}>{node.host}:{node.port}</Button>)}</div>}<Form onSubmit={e => { e.preventDefault(); try {
            void act('trust', { ...peer,port:configurationNumber(peer.port,'对端端口',1,65535), identity: JSON.parse(peer.identity) }, '已保存对端信任。对方也需要导入本机身份。');
        }
        catch {
            setError('请检查对端公共身份 JSON 和 1–65535 范围内的端口。');
        } }} layout="vertical"><fieldset className="settings-form-fields" disabled={busy}><SettingsField className="settings-field is-wide" label={<>对端公共身份</>}><TextArea required className="settings-code" rows={5} value={peer.identity} onChange={e => setPeer({ ...peer, identity: e.target.value })}/></SettingsField><SettingsField className="settings-field is-wide" label={<>经双方核对的完整指纹</>}><TextField required value={peer.fingerprint} onChange={e => setPeer({ ...peer, fingerprint: e.target.value.trim() })}/></SettingsField><SettingsField className="settings-field" label={<>对端 IPv4</>}><TextField required value={peer.host} onChange={e => setPeer({ ...peer, host: e.target.value.trim() })}/></SettingsField><SettingsField className="settings-field" label={<>对端端口</>}><SettingsNumberField inputMode="decimal" required min="1" max="65535" value={peer.port} onChange={e => setPeer({ ...peer, port: e.target.value })}/></SettingsField><SettingsField className="settings-field" label={<>名称</>}><TextField value={peer.name} onChange={e => setPeer({ ...peer, name: e.target.value })}/></SettingsField></fieldset><SettingsActions><Button className="settings-primary" disabled={busy} type="submit" variant="solid" tone="primary">信任此节点</Button></SettingsActions></Form></SettingsGroup></>;
    if (view === 'grants')
        return <>{feedback}<Form onSubmit={e => { e.preventDefault(); const [appId, channel] = grant.route.split('|'); void act('grant', { appId, channel, peers: grant.peers, activation: grant.activation }); }} layout="vertical"><SettingsGroup title="接收授权" description="消息激活应用接收入口，任务与 AI 执行仍由接收应用决定。"><fieldset className="settings-form-fields" disabled={busy}><SettingsField className="settings-field is-wide" label={<>应用通道</>}><SettingsSelect required value={grant.route} onChange={e => { const route = e.target.value, saved = data?.config.grants[route], next = { route, peers: saved?.peers ?? [], activation: saved?.activation ?? false }; navigate(() => { setGrant(next); setGrantBaseline(JSON.stringify(next)); }); }}><option value="">选择应用通道</option>{data?.routes.map(route => <option key={route.appId + '|' + route.channel} value={route.appId + '|' + route.channel}>{route.name} · {route.channel}{route.enabled ? '' : '（已停用）'}</option>)}</SettingsSelect></SettingsField><h4 className="settings-field-note">允许来信的节点</h4>{Object.values(data?.config.peers ?? {}).map(node => <SettingsField className="settings-checkbox" key={node.nodeId} label={<>{node.name}</>}><Checkbox checked={grant.peers.includes(node.nodeId)} onChange={e => setGrant({ ...grant, peers: e.target.checked ? [...grant.peers, node.nodeId] : grant.peers.filter(id => id !== node.nodeId) })}/></SettingsField>)}{!Object.keys(data?.config.peers ?? {}).length && <SettingsEmpty>先配对节点，再分配接收授权。</SettingsEmpty>}<SettingsField className="settings-checkbox" label={<>允许新消息激活未运行的应用</>}><Switch checked={grant.activation} onCheckedChange={(checked) => setGrant({ ...grant, activation: checked })} label="允许新消息激活未运行的应用"/></SettingsField></fieldset></SettingsGroup><SettingsActions><Button className="settings-primary" disabled={busy || !grant.route} type="submit" variant="solid" tone="primary">保存接收授权</Button></SettingsActions></Form></>;
    return <>{feedback}<SettingsGroup title="本机名称"><Form className="settings-form-fields" onSubmit={e => { e.preventDefault(); void act('device.set', { name: deviceName }, '本机名称已保存。'); }} layout="vertical"><SettingsField className="settings-field" label={<>附近设备看到的名称</>}><TextField required maxLength={64} disabled={busy} value={deviceName} placeholder="例如：超哥的 Mac" onChange={e => setDeviceName(e.target.value)}/></SettingsField>{baseline&&deviceName!==JSON.parse(baseline).deviceName&&<SettingsActions><Button disabled={busy || !data || communicationMutation.blocked || deviceMutation.blocked} type="submit">保存本机名称</Button></SettingsActions>}</Form></SettingsGroup>
  <SettingsGroup title="网络与发现">
   {data && <SettingsStatus error={['failed', 'degraded'].includes(networkState)}>{networkState==='network-changed'?'网络已变化，请选择当前网络并应用设置。':data.network?.error?.message||networkLabels[networkState]}</SettingsStatus>}
   <Form className="ksf-settings-field-stack" onSubmit={e => { e.preventDefault(); declareOnline(true); }} layout="vertical">
    <fieldset className="settings-form-fields" disabled={busy || !data || communicationMutation.blocked || deviceMutation.blocked}>
     <SettingsField className="settings-field" label={<>当前网络</>}><SettingsSelect required value={form.host} onChange={e => setForm({ ...form, host: e.target.value })}><option value="">选择当前可用网络</option>{data?.interfaces.map(item => <option key={item.address} value={item.address}>{item.name} · {item.address}{item.internal ? '（本机测试）' : ''}</option>)}</SettingsSelect></SettingsField>
     <SettingsField className="settings-checkbox" label={<>发现当前网段的节点</>}><Switch checked={form.discovery} onCheckedChange={(checked) => setForm({ ...form, discovery: checked })} label="发现当前网段的节点"/></SettingsField>
    </fieldset>
    <div className="settings-group-footer"><SettingsActions><Button className="settings-primary" disabled={busy || !data || communicationMutation.blocked || deviceMutation.blocked} type="submit" variant="solid" tone="primary">{busy ? '正在应用…' : networkState === 'offline' ? '上线' : '应用网络设置'}</Button><Button type="button" disabled={busy || !data || !data.config.enabled && !data.listener} onClick={() => declareOnline(false)}>下线</Button></SettingsActions></div>
   </Form>
  </SettingsGroup>
  <SettingsGroup title="连接与接收"><SettingsLink title="节点配对" description="查看和管理已信任的设备" value={data ? `${Object.keys(data.config.peers).length} 个节点` : undefined} onClick={() => open('peers')}/><SettingsLink title="接收权限" description="管理允许接收消息的节点和应用" onClick={() => open('grants')}/></SettingsGroup>
  {loadError&&<SettingsActions><Button disabled={busy} onClick={() => navigate(() => void load(true).catch(e => setError(settingsError(e))))} type="button">重试</Button></SettingsActions>}
 </>;
}
