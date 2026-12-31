import { useEffect, useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { Dialog } from '@ksf/sdk/dialog';
import { Switch } from '@ksf/sdk/switch';
import type { ApplicationSnapshot } from '../apps/application-model';
import { createWorkbenchClient } from '../apps/request-client';
import {
  SettingsActions,
  SettingsEmpty,
  SettingsGroup,
  SettingsLink,
  SettingsStatus,
  settingsError,
  useSettingsDetail,
  useSettingsDraft,
  useSettingsNavigation,
} from './settings-controls';

const permissions = [
  ['write', '写入工作区', '允许创建、修改和删除工作区内的文件。'],
  ['network', '允许联网', '允许 Agent 在执行任务时访问网络。'],
  ['ksf', '加载 KSF', '在 KSF 实例中读取入口规则，使用已授权的能力。'],
  [
    'desktop',
    '允许在 Codex Desktop 显示',
    '应用可在新会话中开启显示。对话、输入和结果会保留在 Desktop，删除 KSF 记录不会同步删除。任务由原应用控制。',
  ],
] as const;
type Grant = { invalidated?: boolean; revision?: string; appId: string; connectionId: string } & Partial<
  Record<(typeof permissions)[number][0], boolean>
>;
const client = createWorkbenchClient();

function summary(g: Grant) {
  return [g.write ? '读写' : '只读', g.network && '联网', g.ksf && 'KSF', g.desktop && 'Desktop']
    .filter(Boolean)
    .join(' · ');
}
export function AgentGrants({
  connectionId,
  unavailable,
  onBack,
}: {
  connectionId: string;
  unavailable?: string;
  onBack: () => void;
}) {
  const [apps, setApps] = useState<ApplicationSnapshot['installed']>([]);
  const [items, setItems] = useState<Grant[]>();
  const [draft, setDraft] = useState<Grant>();
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const navigate = useSettingsNavigation();

  async function load() {
    setError('');
    try {
      const [snapshot, grants] = await Promise.all([
        client.request<ApplicationSnapshot>('/api/apps/installed'),
        client.request<Grant[]>('/api/ai/agent', { action: 'list' }),
      ]);
      setApps(
        snapshot.installed.filter(
          ({ enabled, active: { manifest } }) => enabled && manifest.backend && manifest.permissions.includes('ai'),
        ),
      );
      setItems(grants);
    } catch (e) {
      setError(settingsError(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const grants = new Map(items?.filter((g) => g.connectionId === connectionId).map((g) => [g.appId, g]));
  const names = new Map(apps.map((a) => [a.id, a.active.manifest.name]));
  const ids = [...new Set([...grants.keys(), ...names.keys()])];
  const existing = draft && grants.get(draft.appId);
  const name = draft && (names.get(draft.appId) ?? draft.appId);
  const reduced = existing && draft && permissions.some(([key]) => existing[key] && !draft[key]);
  const dirty = !!draft && permissions.some(([key]) => !!draft[key] !== !!existing?.[key]);
  function cancel() {
    if (conflict) {
      setItems(undefined);
      void load();
    }
    setConflict(false);
    setDraft(undefined);
    setError('');
    setConfirm(false);
  }
  // The settings window invokes the pending navigation after discarding the draft.
  useSettingsDraft(dirty && !conflict, busy, () => {
    if (draft) setDraft(existing ?? { appId: draft.appId, connectionId });
    setError('');
  });
  useSettingsDetail(
    'grants:' + connectionId + ':' + (draft?.appId ?? ''),
    name ?? 'Agent 授权',
    draft ? cancel : onBack,
    draft ? 'Agent 授权' : undefined,
  );

  async function save(allow: boolean) {
    if (!draft || busy || conflict) return;
    setBusy(true);
    setError('');
    try {
      setItems(
        await client.request<Grant[]>('/api/ai/agent', {
          ...draft,
          action: 'grant',
          allow,
          ifMatch: existing?.revision ?? null,
        }),
      );
      cancel();
    } catch (e) {
      setConfirm(false);
      if ((e as { code?: string })?.code === 'AI_AGENT_GRANT_CONFLICT') setConflict(true);
      setError(settingsError(e));
    } finally {
      setBusy(false);
    }
  }

  if (!draft)
    return (
      <SettingsGroup
        title={'Codex 连接 · ' + connectionId}
        description={
          unavailable
            ? unavailable + '，可撤销已有授权。'
            : '仅用于应用内 Agent。指令与最终回复受调用方案的字节上限约束，文件另计。执行超时由应用设置。'
        }
      >
        {error ? (
          <>
            <SettingsStatus error>{error}</SettingsStatus>
            <SettingsActions>
              <Button onClick={() => void load()}>重新读取</Button>
            </SettingsActions>
          </>
        ) : !items ? (
          <SettingsStatus>正在读取应用…</SettingsStatus>
        ) : !ids.length ? (
          <SettingsEmpty>暂无可授权的应用</SettingsEmpty>
        ) : (
          ids.map((appId) => {
            const grant = grants.get(appId);
            return (
              <SettingsLink
                key={appId}
                icon="privacy"
                title={names.get(appId) ?? appId}
                description={
                  names.has(appId) ? (grant ? appId + '　·　' + summary(grant) : appId) : '应用不可用，仅可撤销授权'
                }
                disabled={!!unavailable && !grant}
                value={grant?.invalidated ? '需重新授权' : grant ? <span className="settings-status-badge is-good">已授权</span> : '未授权'}
                onClick={() => navigate(() => setDraft(grant ?? { appId, connectionId }))}
              />
            );
          })
        )}
      </SettingsGroup>
    );
  const available = names.has(draft.appId) && !unavailable;
  return (
    <div className="settings-editor ai-grant-editor">
      <SettingsGroup
        title={'Codex 连接 · ' + connectionId}
        description={
          available
            ? '基础授权允许读取工作区资料和使用工具。SDK 默认请求写入、联网，并在实例内加载 KSF。应用可主动缩小范围。'
            : (unavailable ?? '应用不可用') + '，可撤销已有授权。'
        }
      >
        {available &&
          permissions.map(([key, label, description]) => (
            <div className="settings-option-row" key={key}>
              <div>
                {label}
                <small>{description}</small>
              </div>
              <Switch
                label={label}
                disabled={busy || conflict}
                checked={!!draft[key]}
                onCheckedChange={(checked) => setDraft({ ...draft, [key]: checked })}
              />
            </div>
          ))}
      </SettingsGroup>
      {existing?.invalidated && <SettingsStatus>旧授权无法确认当前连接环境。请核对上方权限，确认授权后新建会话。</SettingsStatus>}
      {reduced && !conflict && (
        <SettingsStatus>保存后，仍需要这些权限的任务会停止。已交付的文件仍可领取。</SettingsStatus>
      )}
      {error && <SettingsStatus error>{error}</SettingsStatus>}
      <SettingsActions>
        {conflict && <Button onClick={cancel}>重新读取</Button>}
        {existing && !conflict && (
          <Button className="ai-revoke" variant="text" tone="danger" disabled={busy} onClick={() => setConfirm(true)}>
            撤销授权
          </Button>
        )}
        {!conflict && (
          <Button disabled={busy} onClick={cancel}>
            取消
          </Button>
        )}
        {available && !conflict && (
          <Button
            variant="solid"
            tone="primary"
            loading={busy && !confirm}
            disabled={busy || (!!existing && !existing.invalidated && !dirty)}
            onClick={() => void save(true)}
          >
            {existing && !existing.invalidated ? '保存更改' : '确认授权'}
          </Button>
        )}
      </SettingsActions>
      <Dialog
        open={confirm}
        title="撤销授权？"
        centered
        width={440}
        onClose={() => {
          if (busy) return false;
          setConfirm(false);
        }}
        footer={
          <>
            <Button disabled={busy} onClick={() => setConfirm(false)}>
              取消
            </Button>
            <Button variant="solid" tone="danger" disabled={busy} loading={busy} onClick={() => void save(false)}>
              确认撤销
            </Button>
          </>
        }
      >
        撤销后，「{name}」通过 {connectionId} 执行的 Agent 任务将停止，应用也无法再领取该连接的文件。其他连接不受影响。
      </Dialog>
    </div>
  );
}
