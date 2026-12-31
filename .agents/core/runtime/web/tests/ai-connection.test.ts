import test from 'node:test';
import assert from 'node:assert/strict';
import {
  saveSettingsItem,
  groupProfiles,
  codexSettings,
  resolveModel,
  type Connection,
} from '../src/desktop/ai-connection.ts';

const cli: Connection = {
  id: 'demo',
  kind: 'codex',
  enabled: false,
  concurrency: 2,
  executablePath: '/fake',
  codexHome: '/example',
};

test('settings only offer local Codex while retaining the complete source for saves', () => {
  const api: Connection = {
    id: 'api',
    kind: 'api',
    enabled: true,
    concurrency: 2,
    protocolId: 'openai-responses-v1',
  };
  const audio = { ...api, id: 'audio', protocolId: 'openai-transcription-v1' };
  const connections = [api, cli, audio];
  const profiles = ['api', 'demo', 'audio', 'missing'].map((executorId) => ({ executorId }));
  const original = structuredClone({ connections, profiles });
  assert.deepEqual(codexSettings(connections, profiles), {
    connections: [cli],
    profiles: [profiles[1], profiles[3]],
  });
  assert.deepEqual({ connections, profiles }, original);
});

test('AI settings keep empty, shared and disabled connections and unmatched profiles editable', () => {
  const other = { ...cli, id: 'other' };
  const profiles = ['demo', 'missing', 'demo'].map((executorId, id) => ({ executorId, id }));
  const { groups, unbound } = groupProfiles([other, cli], profiles);
  assert.deepEqual(groups, [
    { connection: other, profiles: [] },
    { connection: cli, profiles: [profiles[0], profiles[2]] },
  ]);
  assert.deepEqual(unbound, [profiles[1]]);
  assert.deepEqual(groupProfiles([], profiles).unbound, profiles);
});

test('API-only settings do not leave misleading unbound schemes', () => {
  const api: Connection = { id: 'api', kind: 'api', enabled: false, concurrency: 1 };
  assert.deepEqual(codexSettings([api], [{ executorId: 'api' }]), { connections: [], profiles: [] });
});

test('Codex catalog keeps the connection default distinct from pinned settings', () => {
  const models = [
    {
      model: 'one',
      name: 'One',
      isDefault: true,
      efforts: ['low', 'medium', 'persistent'],
      defaultEffort: 'medium',
    },
    { model: 'two', name: 'Two', isDefault: false, efforts: ['medium'], defaultEffort: 'medium' },
  ];
  assert.equal(resolveModel(models, {}).current, models[0]);
  assert.equal(resolveModel(models, { reasoningEffort: 'low' }).unsupported, false);
  assert.equal(resolveModel(models, { model: 'two', reasoningEffort: 'persistent' }).unsupported, true);
  assert.equal(resolveModel(models, { model: 'gone' }).missing, true);
  assert.equal(resolveModel(models.slice(1), {}).current, undefined);
});

test('renaming an edited profile and saving again replaces the original row in place', () => {
  const first = { id: 'codex-6.3-Astra-中', effort: 'medium' };
  const other = { id: 'hidden', effort: 'low' };
  const renamed = { id: 'codex-6.3-Astra-高', effort: 'high' };
  const original = Object.freeze([first, other]);
  const changed = saveSettingsItem(original, first.id, renamed);
  assert.deepEqual(changed, [renamed, other]);
  const next = { ...renamed, effort: 'xhigh' };
  assert.deepEqual(saveSettingsItem(changed, renamed.id, next), [next, other]);
  assert.deepEqual(original, [first, other]);
});

test('only creation adds a row and edits reject missing or occupied IDs', () => {
  const items = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(saveSettingsItem(items, undefined, { id: 'c' }), [...items, { id: 'c' }]);
  assert.throws(() => saveSettingsItem(items, 'a', { id: 'b' }), /已被使用/);
  assert.throws(() => saveSettingsItem(items, undefined, { id: 'a' }), /已被使用/);
  assert.throws(() => saveSettingsItem(items, 'gone', { id: 'new' }), /已删除或改名/);
});

test('agy Gemini profiles remain selectable alongside Codex',()=>{
  const agy:Connection={id:'agy',kind:'agy',enabled:true,concurrency:1,executablePath:'/example/agy'};
  const profiles=[{executorId:'agy'}];
  assert.deepEqual(codexSettings([cli,agy],profiles),{connections:[cli,agy],profiles});
});
