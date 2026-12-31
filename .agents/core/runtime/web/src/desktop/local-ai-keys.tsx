import { useEffect, useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { Dialog } from '@ksf/sdk/dialog';
import { TextField } from '@ksf/sdk/text-field';
import { Switch } from '@ksf/sdk/switch';
import { createWorkbenchClient } from '../apps/request-client';
import { SettingsField, SettingsSelect } from './settings-fields';
import { SettingsGroup, SettingsStatus, settingsError } from './settings-controls';

type Plan = { kind: 'codex' | 'agy'; profileId: string; executorId: string; model: string; image: boolean };
type KeyRow = Plan & { id: string; name: string; suffix: string; created: string; available: boolean };
type Catalog = { options: Plan[]; keys: KeyRow[] };
const client = createWorkbenchClient();
const endpoint = '/api/ai/local-keys';

export function LocalAIKeys() {
  const [data, setData] = useState<Catalog>();
  const [name, setName] = useState('');
  const [selection, setSelection] = useState('');
  const [image, setImage] = useState(false);
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<KeyRow>();
  const plan = data?.options.find((p) => p.profileId === selection) ?? data?.options[0];
  const base = 'http://127.0.0.1' + (location.port ? ':' + location.port : '') + '/v1';
  async function change(input: Record<string, unknown>) {
    setBusy(true);
    setError('');
    setCopied('');
    try {
      const {
        keys,
        options,
        secret: issued,
      } = await client.request<Catalog & { secret?: string }>(endpoint, input);
      setData({ keys, options });
      if (issued) setSecret(issued);
      setRemoving(undefined);
    } catch (e) {
      setError(settingsError(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void change({ action: 'list' });
  }, []);
  function close() {
    if (busy) return false;
    setOpen(false);
    setSecret('');
    setName('');
    setSelection('');
    setImage(false);
    setRemoving(undefined);
    setError('');
    setCopied('');
  }
  function copy(label: string, value: string) {
    return (
      <Button
        type="button"
        variant="text"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(label);
            setError('');
          } catch {
            setError('剪贴板不可用，请选中文字手动复制。');
          }
        }}
      >
        {copied === label ? '已复制' : '复制' + (label === 'Base URL' ? '地址' : label.split(' ')[0])}
      </Button>
    );
  }
  return (
    <SettingsGroup
      title="本机 API Key"
      description="为每个应用单独创建密钥，仅允许本机后端调用。使用所选 CLI 方案的额度。"
      action={
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(true);
            void change({ action: 'list' });
          }}
        >
          创建 API Key
        </Button>
      }
    >
      <div className="ai-service">
        <div className="ai-plan">
          <div className="ai-service-copy">
            <strong>Base URL</strong>
            <span>{base}</span>
          </div>
          <div />
          {copy('地址', base)}
        </div>
        {data?.keys.map((key) => (
          <div className="ai-plan" key={key.id}>
            <div className="ai-service-copy">
              <strong>
                {key.name} · ••••{key.suffix}
              </strong>
              <span>
                {key.model} · {key.profileId} ·{' '}
                {key.kind === 'agy'
                  ? key.image
                    ? 'agy 文本、图片理解和生图'
                    : 'agy 文本与图片理解'
                  : key.image
                    ? '文本、图片理解和生图'
                    : '文本与图片理解'}
              </span>
              <span>
                {new Date(key.created).toLocaleDateString()} 创建{key.available ? '' : ' · 方案已失效'}
              </span>
            </div>
            <div className="ai-plan-actions">{copy('模型 ' + key.id, key.model)}</div>
            <Button
              type="button"
              tone="danger"
              disabled={busy}
              onClick={() => {
                setRemoving(key);
                setError('');
              }}
            >
              撤销
            </Button>
          </div>
        ))}
      </div>
      {error && !open && !removing && <SettingsStatus error>{error}</SettingsStatus>}
      <Dialog
        open={open || !!removing}
        title={removing ? '撤销 API Key？' : secret ? '保存连接信息' : '创建 API Key'}
        width={496}
        centered
        closeOnOutside={false}
        onClose={close}
        footer={
          <>
            <Button type="button" disabled={busy} onClick={close}>
              {secret ? '完成' : '取消'}
            </Button>
            {removing ? (
              <Button
                type="button"
                variant="solid"
                tone="danger"
                disabled={busy}
                onClick={() => void change({ action: 'revoke', id: removing.id })}
              >
                确认撤销
              </Button>
            ) : (
              !secret && (
                <Button
                  type="button"
                  variant="solid"
                  disabled={!name.trim() || !plan || busy}
                  onClick={() =>
                    void change({ ...plan, action: 'create', name, image: !!plan?.image && image })
                  }
                >
                  创建密钥
                </Button>
              )
            )}
          </>
        }
      >
        {error && <SettingsStatus error>{error}</SettingsStatus>}
        {removing ? (
          <p>
            撤销后，{removing.name} 的密钥（尾号 {removing.suffix}
            ）将无法再发起请求。已提交的任务可能继续消耗额度。
          </p>
        ) : secret ? (
          <div className="local-key-form">
            <SettingsStatus>密钥只显示一次。请将以下三项保存到 {name} 的后端配置中。</SettingsStatus>
            {(
              [
                ['Base URL', base],
                ['模型', plan?.model || ''],
                ['密钥', secret],
              ] as const
            ).map(([key, value]) => (
              <div className="local-key-value" key={key}>
                <div>
                  <strong>{key}</strong>
                  <code>{value}</code>
                </div>
                {copy(key, value)}
              </div>
            ))}
          </div>
        ) : (
          <div className="local-key-form">
            <SettingsField label="应用名称">
              <TextField
                value={name}
                maxLength={60}
                placeholder="例如 红墨"
                onChange={(e) => setName(e.target.value)}
              />
            </SettingsField>
            <SettingsField label="调用方案">
              <SettingsSelect
                value={plan?.profileId ?? ''}
                disabled={busy}
                onChange={(e) => {
                  setSelection(e.target.value);
                  setImage(false);
                }}
              >
                {data?.options.map((p) => (
                  <option key={p.profileId} value={p.profileId}>
                    {p.kind === 'agy' ? 'agy' : 'Codex'} · {p.model} · {p.profileId}
                  </option>
                ))}
              </SettingsSelect>
            </SettingsField>
            {!busy && !plan && <SettingsStatus>请先启用一个本机 Codex 或 agy 调用方案。</SettingsStatus>}
            {plan?.image && (
              <SettingsField label="允许生图">
                <Switch label="允许生图" checked={image} onCheckedChange={setImage} />
              </SettingsField>
            )}
            <span>
              {plan?.kind === 'agy'
                ? '每次提交一条独立任务，可附最多 4 张内嵌 PNG 或 JPEG，整个请求不超过 8 MiB。文本支持流式响应，JSON 校验后完整返回。不支持工具、连续对话或代理循环'
                : '支持文本对话、流式响应、JSON、最多 4 张内嵌图片理解和客户端函数调用'}
              {image && plan?.image
                ? plan.kind === 'agy'
                  ? '。生图支持一张参考图，返回单张 PNG，画幅由模型决定'
                  : '和单张 PNG 生成'
                : ''}
              。持有密钥的本机程序均可使用此权限。
            </span>
          </div>
        )}
      </Dialog>
    </SettingsGroup>
  );
}
