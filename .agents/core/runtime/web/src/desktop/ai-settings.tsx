import { LocalAIKeys } from './local-ai-keys';
import { AgentGrants } from './agent-grants';
import './ai-settings.css';
import { profileIdError } from '../../../src/ai-tasks/profile-id.js';
import { SettingsItemIcon } from './settings-icons';
import { AIProbe } from './ai-maintenance';
import { useSettingsMutation } from './settings-mutation';
import { SettingsField } from './settings-fields';
import { TextField } from '@ksf/sdk/text-field';
import { Dialog } from '@ksf/sdk/dialog';
import { Button } from '@ksf/sdk/button';
import { Form } from '@ksf/sdk/form';
import { SettingsSelect } from './settings-fields';
import { Switch } from '@ksf/sdk/switch';
import { useRef, useState } from 'react';
import { CodexLocalCheck } from './codex-local-check';
import {
  settingsError,
  SettingsGroup,
  SettingsStatus,
  SettingsActions,
  SettingsEmpty,
  useSettingsDraft,
  useSettingsDetail,
  useSettingsNavigation,
} from './settings-controls';
import { aiEffortLabels } from '@ksf/sdk/ai-tasks';
import { useCodexModels } from './use-codex-models';
import {
  saveSettingsItem,
  resolveModel,
  codexLabel,
  codexSettings,
  groupProfiles,
  type Connection,
} from './ai-connection.ts';
type Profile = {
  id: string;
  executorId: string;
  enabled: boolean;
  model?: string;
  reasoningEffort?: string;
  timeoutMs: number;
  imageTimeoutMs?: number;
  maxAttempts: number;
  retryDelayMs: number;
  extendedContext?: boolean;
  maxInputBytes: number;
  maxOutputBytes: number;
};
const efforts: Record<string, string> = aiEffortLabels;
const agyLabel = '本机 Antigravity（agy）';
const connectionLabel = (c: Connection) => c.kind === 'agy' ? agyLabel : codexLabel;
const inherit = 'follow default';
const emptyConnection: Connection = {
  id: '',
  kind: 'codex',
  enabled: true,
  concurrency: 4,
  executablePath: '',
};
const emptyProfile: Profile = {
  id: '',
  executorId: '',
  enabled: true,
  model: '',
  timeoutMs: 180000,
  maxAttempts: 1,
  retryDelayMs: 2000,
  maxInputBytes: 1048576,
  maxOutputBytes: 65536,
};
export function AISettingsContent() {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const [connection, setConnection] = useState<Connection>(emptyConnection),
    [profile, setProfile] = useState<Profile>(emptyProfile),
    [mode, setMode] = useState<'connection' | 'profile' | null>(null),
    [baseline, setBaseline] = useState(''),
    [title, setTitle] = useState('');
  const [confirmedConnection, setConfirmedConnection] = useState<Connection | null>(null);
  const [grantConnection, setGrantConnection] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; revision: string } | null>(null);
  const cancelDeletion = useRef<HTMLButtonElement>(null);
  const editingId = useRef<string | undefined>(undefined);
  const submittedDraft = useRef({ connections: '', profiles: '' });
  function saved(kind: 'connections' | 'profiles') {
    const raw = submittedDraft.current[kind];
    if (!raw) return;
    const { id } = JSON.parse(raw) as { id: string };
    if (kind === 'connections') setConfirmedConnection(connection);
    editingId.current = id;
    setTitle((kind === 'connections' ? '连接 · ' : '调用方案 · ') + id);
    setBaseline(raw);
  }
  const connectionsMutation = useSettingsMutation(
    'ai.connections',
    (values) => {
      const item = (values.items as Connection[] | undefined)?.find((v) => v.id === connection.id);
      if (item) {
        const draft = item;
        setConnection(draft);
        setBaseline(JSON.stringify(draft));
      }
    },
    () => saved('connections'),
  );
  const profilesMutation = useSettingsMutation(
    'ai.profiles',
    (values) => {
      const item = (values.items as Profile[] | undefined)?.find((v) => v.id === editingId.current);
      if (item) {
        const draft = item;
        setProfile(draft);
        setBaseline(JSON.stringify(draft));
      }
    },
    () => saved('profiles'),
  );
  const navigate = useSettingsNavigation(),
    dirty =
      mode === 'connection'
        ? JSON.stringify(connection) !== baseline
        : mode === 'profile'
          ? JSON.stringify(profile) !== baseline
          : false;
  useSettingsDraft(dirty, busy, () => {
    if (mode === 'connection') setConnection(JSON.parse(baseline));
    if (mode === 'profile') setProfile(JSON.parse(baseline));
  });
  useSettingsDetail(mode ? mode + ':' + title : null, title, () => {
    setMode(null);
    setError('');
    setNotice('');
  });
  // Use the same committed snapshot and revision as the editor. No task history or Desktop polling.
  const connections = connectionsMutation.view.committed?.value.items as Connection[] | undefined;
  const profiles = profilesMutation.view.committed?.value.items as Profile[] | undefined;
  const data =
    connections && profiles ? { connections: { items: connections }, profiles: { items: profiles } } : null;
  const unavailable = !data && (connectionsMutation.view.error || profilesMutation.view.error);
  function reload() {
    void connectionsMutation.store.refresh();
    void profilesMutation.store.refresh();
  }
  function editConnection(item?: Connection) {
    navigate(() => {
      editingId.current = item?.id;
      const value = item ? { ...item, concurrency: item.concurrency ?? 4 } : emptyConnection;
      setConfirmedConnection(null);
      setConnection(value);
      setBaseline(JSON.stringify(value));
      setTitle(item ? '连接 · ' + item.id : '新增服务连接');
      setMode('connection');
      setNotice('');
      setError('');
    });
  }
  function editProfile(item?: Profile, parentId = '') {
    navigate(() => {
      editingId.current = item?.id;
      const value = item ?? { ...emptyProfile, executorId: parentId };
      setProfile(value);
      setBaseline(JSON.stringify(value));
      setTitle(item ? '调用方案 · ' + item.id : '新增调用方案');
      setMode('profile');
      setNotice('');
      setError('');
    });
  }
  const copyConnection =
    mode === 'connection' && editingId.current !== undefined && editingId.current !== connection.id;
  const renameProfile =
    mode === 'profile' && editingId.current !== undefined && editingId.current !== profile.id;
  async function save(kind: 'connections' | 'profiles', item: Connection | Profile) {
    if (!data || busy) return;
    if (kind === 'connections') setConfirmedConnection(null);
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const originalId = copyConnection ? undefined : editingId.current;
      const items = saveSettingsItem<Connection | Profile>(data[kind].items, originalId, item);
      submittedDraft.current[kind] = JSON.stringify(kind === 'connections' ? connection : profile);
      const result = await (kind === 'connections' ? connectionsMutation : profilesMutation).submit({
        items,
      });
      if (!result) return;
      saved(kind);
      setNotice(
        result.application.state === 'failed'
          ? '已保存，尚未成功应用。'
          : renameProfile
            ? '已将原方案更新为“' + item.id + '”。使用旧 ID 的应用需要改用新 ID。'
            : copyConnection
              ? '已另存为 ' + item.id + '，原配置和引用保持不变。'
              : kind === 'connections'
                ? ''
                : '已保存，后续新任务使用此配置。',
      );
      if (result.application.error) setError(result.application.error.message);
    } catch (e) {
      setError(settingsError(e, true));
    } finally {
      setBusy(false);
    }
  }
  async function saveConnection() {
    if (connectionsMutation.blocked || profilesMutation.blocked) return;
    await save('connections', connection);
  }
  async function saveProfile() {
    if (cannotSave) return;
    const copy = { ...profile };
    if (copy.imageTimeoutMs === undefined) delete copy.imageTimeoutMs;
    if (!copy.model) delete copy.model;
    if (!copy.reasoningEffort) delete copy.reasoningEffort;
    await save('profiles', copy);
  }
  const field = (label: string, value: string, onChange: (value: string) => void, placeholder?: string) => (
    <SettingsField className="settings-field" label={<>{label}</>}>
      <TextField
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    </SettingsField>
  );
  const visible = codexSettings(connections ?? [], profiles ?? []);
  const savedConnection =
    editingId.current === connection.id && visible.connections.some((item) => item.id === connection.id);
  const selectedConnection = visible.connections.find((item) => item.id === profile.executorId);
  const agy = selectedConnection?.kind === 'agy';
  const catalog = useCodexModels(
    mode === 'profile' ? selectedConnection?.id : undefined,
    connectionsMutation.view.committed?.revision,
  );
  const { fallback, current, missing, unsupported } = resolveModel(catalog.models ?? [], profile);
  const invalidChoice = !!catalog.models && (missing || unsupported);
  const locked = !catalog.models || !selectedConnection;
  const loading = !!selectedConnection && !catalog.models && !catalog.error;
  const effortDefault = current?.defaultEffort ? efforts[current.defaultEffort] : undefined;
  const savedProfile = visible.profiles.find((item) => item.id === editingId.current);
  // Offline edits may disable or rename an existing plan without changing its model settings.
  const unchangedSelection =
    savedProfile &&
    savedProfile.executorId === profile.executorId &&
    savedProfile.model === profile.model &&
    savedProfile.reasoningEffort === profile.reasoningEffort;
  const idError =
    profileIdError(profile.id) ||
    (profile.id !== editingId.current && profiles?.some((item) => item.id === profile.id)
      ? '该方案 ID 已被使用，请换一个 ID 或返回列表编辑已有方案。'
      : '');
  const cannotSave =
    !!idError || (agy && !profile.model) ||
    !selectedConnection ||
    (profile.enabled && (invalidChoice || (locked && !unchangedSelection)));
  const savingConnection = mode === 'connection' && (busy || connectionsMutation.view.status === 'saving');
  const connectionConfirmed =
    connection === confirmedConnection &&
    !dirty &&
    !error &&
    connectionsMutation.view.status === 'saved' &&
    connectionsMutation.record?.application.state !== 'failed';
  const { status, error: saveError } = connectionsMutation.view;
  const connectionError =
    error ||
    (status === 'failed' && submittedDraft.current.connections === JSON.stringify(connection)
      ? settingsError(saveError?.message || '保存失败，请重试。', true)
      : '');
  const feedback = (
    <>
      {connectionsMutation.feedback}
      {profilesMutation.feedback}
      {dirty && (
        <SettingsStatus>
          {renameProfile ? '保存后将更改原方案的 ID。使用旧 ID 的应用需要改用新 ID。' : '有尚未保存的修改'}
        </SettingsStatus>
      )}
      {error && <SettingsStatus error>{error}</SettingsStatus>}
      {notice && !dirty && <SettingsStatus>{notice}</SettingsStatus>}
    </>
  );
  if (grantConnection) {
    const enabled = visible.connections.some(item => item.id === grantConnection && item.enabled);
    const plan = visible.profiles.find(item => item.executorId === grantConnection && item.enabled);
    return (
      <AgentGrants
        connectionId={grantConnection}
        unavailable={!enabled ? '连接已停用或不可用' : !plan ? '没有已启用的调用方案' : undefined}
        onBack={() => setGrantConnection(null)}
      />
    );
  }
  if (mode === 'connection')
    return (
      <div className="settings-editor ai-editor">
        <Form onCommit={saveConnection} disabled={savingConnection} layout="vertical">
          <SettingsGroup
            title="服务连接"
            description="连接决定如何接入服务，以及所有关联方案可以同时执行多少个任务。"
          >
            <fieldset className="settings-form-fields" disabled={busy}>
              {field(
                '连接 ID',
                connection.id,
                (value) => setConnection({ ...connection, id: value }),
                '例如 codex-local',
              )}
              <SettingsField className="settings-field" label={<>接入方式</>}>
                <SettingsSelect value={connection.kind} disabled={editingId.current !== undefined}
                  onChange={(e) => setConnection({ ...emptyConnection, id:connection.id, kind:e.target.value === 'agy' ? 'agy' : 'codex', concurrency:e.target.value === 'agy' ? 1 : 4 })}>
                  <option value="agy">{agyLabel}</option>
                  <option value="codex">{codexLabel}</option>
                </SettingsSelect>
              </SettingsField>
              <SettingsField
                className="settings-field"
                label={
                  <>
                    {connection.kind === 'agy' ? <>agy 程序路径<small>填写已登录的 agy 绝对路径，支持独立任务，SDK 生图需在方案中开启。</small></> : <>Codex CLI 程序路径<small>填写启动 App Server 的程序绝对路径。</small></>}
                  </>
                }
              >
                <TextField
                  required
                  value={connection.executablePath ?? ''}
                  placeholder={connection.kind === 'agy' ? '/path/to/agy' : '/path/to/codex'}
                  onChange={(event) => setConnection({ ...connection, executablePath: event.target.value })}
                />
              </SettingsField>
              <CodexLocalCheck agy={connection.kind === 'agy'}
                key={JSON.stringify([connection.id, connectionsMutation.view.committed?.revision, dirty])}
                executorId={connection.id}
                revision={
                  savedConnection && !dirty ? connectionsMutation.view.committed?.revision : undefined
                }
              />
              <SettingsField
                className="settings-field"
                label={
                  <>
                    共享并发上限
                    <small>可设 1–8。共用登录目录的连接取最小上限。</small>
                  </>
                }
              >
                <TextField
                  type="number"
                  min={1}
                  max={8}
                  required
                  value={connection.concurrency === 0 ? '' : String(connection.concurrency ?? 4)}
                  onChange={(e) => setConnection({ ...connection, concurrency: Number(e.target.value) })}
                />
              </SettingsField>
              <SettingsField
                className="settings-checkbox"
                label={
                  <>
                    启用连接<small>停用后，关联方案不再接受新任务。</small>
                  </>
                }
              >
                <Switch
                  checked={connection.enabled}
                  onCheckedChange={(checked) => setConnection({ ...connection, enabled: checked })}
                  label="启用连接"
                />
              </SettingsField>
            </fieldset>
          </SettingsGroup>
          {(status === 'conflict' || status === 'unknown') && connectionsMutation.feedback}
          <SettingsActions>
            <small className="ai-save-note" role={connectionError ? 'alert' : 'status'}>
              {connectionError ||
                (copyConnection ? '原有方案仍引用旧连接。' : dirty ? '有尚未保存的修改' : notice)}
            </small>
            <Button
              appearance="refraction"
              type="submit"
              className="ai-save-connection"
              label={copyConnection ? '另存为新连接' : '保存连接'}
              value={savingConnection ? 'saving' : connectionConfirmed ? 'success' : 'idle'}
              disabled={
                !data || (!savingConnection && (connectionsMutation.blocked || profilesMutation.blocked))
              }
            />
          </SettingsActions>
        </Form>
        {savedConnection &&
          !dirty &&
          !busy &&
          !visible.profiles.some((p) => p.executorId === connection.id) && (
            <SettingsActions>
              <Button type="button" onClick={() => editProfile(undefined, connection.id)}>
                为此连接新增方案
              </Button>
            </SettingsActions>
          )}
      </div>
    );
  if (mode === 'profile')
    return (
      <div className="settings-editor ai-editor">
        {feedback}
        <Form onCommit={saveProfile} disabled={busy} layout="vertical">
          <SettingsGroup title="调用方案" description="应用用方案 ID 选择模型和连接。修改只对新任务生效。">
            <fieldset className="settings-form-fields" disabled={busy}>
              <SettingsField className="settings-field" label={<>方案 ID</>}>
                <TextField
                  required
                  value={profile.id}
                  placeholder="例如 文案生成-中"
                  error={(profile.id || editingId.current) && idError ? idError : undefined}
                  onChange={(event) => setProfile({ ...profile, id: event.target.value })}
                />
              </SettingsField>
              <SettingsField
                className="settings-field"
                label={
                  <>
                    所属连接
                    <small>
                      {selectedConnection
                        ? selectedConnection.enabled
                          ? '共享并发上限 ' + (selectedConnection.concurrency ?? 4)
                          : '这条连接已停用，方案无法接收新任务。'
                        : '请选择一条有效连接。'}
                    </small>
                  </>
                }
              >
                <SettingsSelect
                  required
                  value={selectedConnection?.id ?? ''}
                  onChange={(e) => setProfile({ ...profile, executorId: e.target.value, extendedContext: undefined, model: undefined, reasoningEffort: undefined, imageTimeoutMs: undefined, maxAttempts: 1 })}
                >
                  <option value="">
                    {profile.executorId && !selectedConnection ? '未找到 ' + profile.executorId : '选择连接'}
                  </option>
                  {visible.connections.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.id} · {item.kind === 'agy' ? 'Antigravity' : '本机 Codex'}
                      {!item.enabled && '（已停用）'}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsField>
              <SettingsField
                className="settings-field"
                label={
                  <>
                    模型
                    <small>
                      {!selectedConnection
                        ? '请先选择连接'
                        : loading
                          ? '正在读取本机模型…'
                          : catalog.error
                            ? '暂时无法核对模型'
                            : profile.model
                              ? '固定使用所选模型'
                              : agy ? '请选择 Gemini 模型' : '随 Codex 默认模型更新'}
                    </small>
                  </>
                }
              >
                <SettingsSelect
                  disabled={locked}
                  value={profile.model || inherit}
                  onChange={(e) =>
                    setProfile({ ...profile, extendedContext: undefined, model: e.target.value === inherit ? undefined : e.target.value })
                  }
                >
                  <option value={inherit} disabled={agy}>
                    {agy ? '请选择 Gemini 模型' : fallback ? '跟随默认 · ' + fallback.name : '跟随 Codex 默认模型'}
                  </option>
                  {missing && (
                    <option disabled value={profile.model}>
                      {profile.model}
                      {catalog.models ? '（不可用）' : ''}
                    </option>
                  )}
                  {catalog.models?.map((m) => (
                    <option key={m.model} value={m.model}>
                      {m.name}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsField>
              <SettingsField
                className="settings-field"
                label={
                  <>
                    推理强度
                    <small>
                      {effortDefault
                        ? '模型默认值为“' +
                          effortDefault +
                          '”' +
                          (profile.reasoningEffort ? '，方案已单独指定。' : '。')
                        : '可选强度由模型决定'}
                    </small>
                  </>
                }
              >
                <SettingsSelect
                  disabled={locked || !current || (!current.efforts.length && !profile.reasoningEffort)}
                  value={profile.reasoningEffort || inherit}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      reasoningEffort: e.target.value === inherit ? undefined : e.target.value,
                    })
                  }
                >
                  <option value={inherit}>
                    {effortDefault ? '跟随模型 · ' + effortDefault : '跟随模型'}
                  </option>
                  {unsupported && profile.reasoningEffort && (
                    <option disabled value={profile.reasoningEffort}>
                      {efforts[profile.reasoningEffort] ?? profile.reasoningEffort}
                      {catalog.models ? '（不支持）' : ''}
                    </option>
                  )}
                  {current?.efforts.map((value) => (
                    <option key={value} value={value}>
                      {efforts[value] ?? value}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsField>
              {invalidChoice && (
                <SettingsStatus error>
                  {missing
                    ? '已保存的模型不在此连接的可用列表中，请重新选择。'
                    : '当前模型不支持所选推理强度，请重新选择或跟随模型。'}
                </SettingsStatus>
              )}
              {selectedConnection && !loading && (
                <div className="ai-catalog-refresh">
                  {catalog.error ? (
                    <SettingsStatus error>{catalog.error}</SettingsStatus>
                  ) : (
                    <span className="settings-field-note">
                      {agy ? 'Antigravity' : '本机 Codex'} 提供 {catalog.models?.length} 个模型
                    </span>
                  )}
                  <Button type="button" variant="text" onClick={catalog.refresh}>
                    {catalog.error ? '重试' : '刷新模型'}
                  </Button>
                </div>
              )}
              {selectedConnection?.kind === 'codex' && profile.model && (
                <SettingsField className="settings-checkbox" label={
                  <>扩展上下文<small>按本机目录使用所选模型的最大窗口。目录缺失时跟随默认窗口，长输入可能消耗更多额度。</small></>
                }>
                  <Switch label="扩展上下文" checked={!!profile.extendedContext}
                    onCheckedChange={(checked) => setProfile({ ...profile, extendedContext: checked || undefined })} />
                </SettingsField>
              )}
              {selectedConnection && (
                <SettingsField className="settings-field" label={
                  <>输入上限（字节）<small>{agy ? '长任务按约 14 万字节分段，最多 10 段，每段消耗一次调用。' : '普通任务请求最多 4 MiB，最终提示最多 1,048,576 个字符。'}</small></>
                }>
                  <TextField type="number" min={1} max={134217728} required
                    value={profile.maxInputBytes ? String(profile.maxInputBytes) : ''}
                    onChange={(e) => setProfile({ ...profile, maxInputBytes: Number(e.target.value) })} />
                </SettingsField>
              )}
              {(selectedConnection?.kind === 'codex' || agy) && (
                <SettingsField
                  className="settings-checkbox"
                  label={
                    <>
                      允许图片生成
                      <small>仅应用请求图片时启用。每次生成一张 PNG，消耗所选 CLI 额度，不自动重试。</small>
                    </>
                  }
                >
                  <Switch
                    checked={profile.imageTimeoutMs !== undefined}
                    onCheckedChange={(checked) =>
                      setProfile({ ...profile, imageTimeoutMs: checked ? 300000 : undefined })
                    }
                    label="允许图片生成"
                  />
                </SettingsField>
              )}
              {profile.imageTimeoutMs !== undefined && (
                <SettingsField
                  className="settings-field"
                  label={
                    <>
                      生图超时（秒）<small>默认 300 秒，独立于文本调用。</small>
                    </>
                  }
                >
                  <TextField
                    type="number"
                    min={1}
                    max={3600}
                    required
                    value={profile.imageTimeoutMs ? String(profile.imageTimeoutMs / 1000) : ''}
                    onChange={(e) =>
                      setProfile({ ...profile, imageTimeoutMs: Number(e.target.value) * 1000 })
                    }
                  />
                </SettingsField>
              )}
              <SettingsField className="settings-checkbox" label={<>启用方案</>}>
                <Switch
                  checked={profile.enabled}
                  onCheckedChange={(checked) => setProfile({ ...profile, enabled: checked })}
                  label="启用方案"
                />
              </SettingsField>
            </fieldset>
          </SettingsGroup>
          <SettingsActions>
            <Button
              type="submit"
              className="settings-primary"
              disabled={
                busy || !data || connectionsMutation.blocked || profilesMutation.blocked || cannotSave
              }
              variant="solid"
              tone="primary"
            >
              {busy ? '处理中…' : '保存方案'}
            </Button>
          </SettingsActions>
        </Form>
        {visible.profiles.some((p) => p.id === profile.id && p.enabled) && selectedConnection?.enabled && (
          <AIProbe
            key={JSON.stringify([
              profile.id,
              connectionsMutation.view.committed?.revision,
              profilesMutation.view.committed?.revision,
            ])}
            profileId={profile.id}
            disabled={dirty || busy || locked || invalidChoice || editingId.current !== profile.id}
            versions={{
              connections: connectionsMutation.view.committed?.revision,
              profiles: profilesMutation.view.committed?.revision,
            }}
          />
        )}
      </div>
    );
  const { groups, unbound } = groupProfiles(visible.connections, visible.profiles);
  const revision = profilesMutation.view.committed?.revision;
  const deletionBlocked = busy || profilesMutation.blocked || profilesMutation.view.dirty || !revision;
  async function deleteProfile() {
    if (!deleting || deletionBlocked || !profiles) return;
    const { id } = deleting;
    const current = profilesMutation.store.getSnapshot();
    if (
      deleting.revision !== current.committed?.revision ||
      current.dirty ||
      current.pending ||
      !visible.profiles.some((item) => item.id === id)
    ) {
      setDeleting(null);
      setError('方案列表已更新，请核对后重新选择。');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    // A deletion has no editor draft. Retain every other profile, including hidden routes.
    submittedDraft.current.profiles = '';
    try {
      const result = await profilesMutation.submit({ items: profiles.filter((item) => item.id !== id) });
      if (!result) {
        const state = profilesMutation.store.getSnapshot();
        // Never merge a stale deletion over another window's new configuration.
        if (!state.pending && state.status === 'conflict') {
          const refreshed = await profilesMutation.store.discard();
          setError(
            refreshed
              ? '方案列表已变化，未执行删除。请核对最新列表后重试。'
              : '未能核对最新方案，请重新读取。',
          );
        }
        return;
      }
      if (result.application.state === 'failed') setError('方案已从配置中删除，后台尚未成功应用。');
      else setNotice('已删除调用方案“' + id + '”。');
    } catch (e) {
      setError(settingsError(e));
    } finally {
      setDeleting(null);
      setBusy(false);
    }
  }
  function profileRow(item: Profile, parent?: Connection) {
    const model = item.model || (parent?.kind === 'codex' ? 'Codex 默认模型' : '未指定模型');
    const effort =
      parent?.kind === 'codex'
        ? item.reasoningEffort
          ? '推理强度 ' + (efforts[item.reasoningEffort] ?? item.reasoningEffort)
          : '推理强度跟随模型'
        : '';
    const state = !parent
      ? '缺少连接'
      : !item.enabled
        ? '方案已停用'
        : !parent.enabled
          ? '连接已停用'
          : '已启用';
    return (
      <div className="ai-plan" key={item.id}>
        <div className="ai-service-copy">
          <div className="ai-plan-id">
            <span>方案 ID</span> <strong>{item.id}</strong>
          </div>
          <span>
            {[model, effort, item.imageTimeoutMs && '支持生图', !parent && '原连接 ' + item.executorId]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <span className={'settings-status-badge ' + (parent?.enabled && item.enabled ? 'is-good' : '')}>
          {state}
        </span>
        <div className="ai-plan-actions">
          <Button
            variant="text"
            type="button"
            data-settings-link={'ai-profile-edit-' + item.id}
            onClick={() => editProfile(item)}
          >
            {parent ? '编辑方案' : '关联连接'}
          </Button>
          <Button
            type="button"
            variant="text"
            tone="danger"
            aria-label={'删除方案 ' + item.id}
            disabled={deletionBlocked}
            onClick={() => {
              if (revision) {
                setNotice('');
                setError('');
                setDeleting({ id: item.id, revision });
              }
            }}
          >
            删除
          </Button>
        </div>
      </div>
    );
  }
  return (
    <>
      {feedback}
      <LocalAIKeys />
      <Dialog
        open={!!deleting}
        centered
        width={460}
        title="删除调用方案？"
        initialFocus={cancelDeletion}
        closeOnOutside={false}
        showClose={false}
        onClose={() => {
          if (busy) return false;
          setDeleting(null);
        }}
        footer={
          <>
            <Button type="button" ref={cancelDeletion} disabled={busy} onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button
              type="button"
              variant="solid"
              tone="danger"
              disabled={deletionBlocked}
              loading={busy}
              onClick={() => void deleteProfile()}
            >
              确认删除
            </Button>
          </>
        }
      >
        <div className="ai-delete-message">
          <p>
            删除后，使用“<strong>{deleting?.id}</strong>”的应用需要改用其他方案才能提交新任务。
          </p>
          <p>已排队和运行中的任务不受影响，服务连接和历史记录会保留。</p>
        </div>
      </Dialog>
      {!data && !unavailable && <SettingsStatus>正在读取 AI 设置…</SettingsStatus>}
      {unavailable && (
        <SettingsActions>
          <Button onClick={reload}>重新读取</Button>
        </SettingsActions>
      )}
      <SettingsGroup
        title="服务连接"
        description="应用按方案 ID 调用模型。同一连接下的所有方案共享并发上限。"
        action={
          <Button
            className="settings-button"
            data-settings-link="ai-connection-new"
            disabled={!data}
            onClick={() => editConnection()}
            type="button"
          >
            新增连接
          </Button>
        }
      >
        {data && !groups.length && <SettingsEmpty>先连接本机 CLI，再为应用添加调用方案。</SettingsEmpty>}
        {data &&
          groups.map(({ connection: item, profiles: children }) => (
            <section key={item.id} className="ai-service" aria-label={connectionLabel(item) + ' ' + item.id}>
              <div className="ai-service-head">
                <span className="settings-link-icon">
                  <SettingsItemIcon kind="connection" />
                </span>
                <div className="ai-service-copy">
                  <strong>{connectionLabel(item)}</strong>
                  <span>
                    连接 ID　{item.id}　·　共享并发上限 {item.concurrency ?? 4}
                  </span>
                </div>
                <span className={'settings-status-badge ' + (item.enabled ? 'is-good' : '')}>
                  {item.enabled ? '已启用' : '已停用'}
                </span>
                <Button
                  type="button"
                  data-settings-link={'ai-connection-edit-' + item.id}
                  onClick={() => editConnection(item)}
                >
                  编辑连接
                </Button>
              </div>
              <div className="ai-plans-head">
                <strong>调用方案</strong>
                <Button
                  type="button"
                  variant="text"
                  tone="primary"
                  data-settings-link={'ai-profile-new-' + item.id}
                  onClick={() => editProfile(undefined, item.id)}
                >
                  新增方案
                </Button>
              </div>
              {children.length ? (
                children.map((p) => profileRow(p, item))
              ) : (
                <p className="settings-field-note">
                  还没有方案。新增方案后，应用就可以通过这条连接调用模型。
                </p>
              )}
              {item.kind === 'codex' && <div className="ai-plans-head ai-grants-head">
                <div className="ai-service-copy">
                  <strong>Agent 授权</strong>
                  <span>
                    {!item.enabled
                      ? '连接已停用'
                      : children.some((p) => p.enabled)
                        ? '默认方案 · ' + children.find((p) => p.enabled)?.id
                        : '请先启用一个调用方案'}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="text"
                  tone="primary"
                  data-settings-link={'ai-grants-' + item.id}
                  onClick={() => navigate(() => setGrantConnection(item.id))}
                >
                  管理授权
                </Button>
              </div>}
            </section>
          ))}
      </SettingsGroup>
      {data && unbound.length > 0 && (
        <SettingsGroup title="待关联的方案" description="原连接不存在，请为这些方案重新选择连接。">
          <div className="ai-service">{unbound.map((p) => profileRow(p))}</div>
        </SettingsGroup>
      )}
    </>
  );
}
