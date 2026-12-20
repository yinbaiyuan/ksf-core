import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIClient } from '../src/ai-tasks.ts';
import { createAIQuickAction } from '../src/ai-quick-action.ts';

const ticket = { key: 'ef42e80e-865c-47ad-9591-a1c85c375467', version: 'v1' };
const config = {
  scope: 'project:1',
  prepare: async (v: string) => {
    assert.equal(v, 'v1');
    return { profileId: 'demo', instruction: '摘要', inputs: [{ kind: 'text' as const, text: '底稿' }] };
  },
};
test('lost acknowledgement: lookup and repeated start reuse the scoped task, never submit twice', async () => {
  let key = '',
    writes = 0;
  const ai = createAIClient({
    services: {
      async call<T>(_: string, m: string, args: unknown[] = []) {
        if (m === 'lookup') return (args[0] === key ? { aiTaskId: 't' } : null) as T;
        if (m === 'submit') {
          writes++;
          key = (args[0] as { idempotencyKey: string }).idempotencyKey;
          throw Error('lost');
        }
        assert.equal(args[0], 't');
        if (m === 'readResult') return { format: 'text', value: '正文' } as T;
        if (m === 'events') {
          assert.equal(args[1], 2);
          return 'page' as T;
        }
        return m as T;
      },
    },
  });
  const run = createAIQuickAction(ai, config);
  await assert.rejects(run({ ...ticket, op: 'start' }), /lost/);
  assert.equal(await run({ ...ticket, op: 'lookup' }), 't');
  assert.equal(await run({ ...ticket, op: 'start' }), 't');
  assert.equal(await run({ ...ticket, op: 'events', after: 2 }), 'page');
  assert.equal(await run({ ...ticket, op: 'result' }), '正文');
  assert.equal(await run({ ...ticket, op: 'cancel' }), 'cancel');
  const other = createAIQuickAction(ai, { ...config, scope: 'project:2' });
  await assert.rejects(other({ ...ticket, op: 'cancel' }), /原任务/);
  await assert.rejects(run({ ...ticket, op: 'result', version: 'v2' }), /原任务/);
  assert.equal(writes, 1);
});
test('invalid input and missing material do not dispatch', async () => {
  const ai = createAIClient({
    services: {
      async call<T>(_: string, m: string) {
        assert.equal(m, 'lookup');
        return null as T;
      },
    },
  });
  const run = createAIQuickAction(ai, {
    ...config,
    prepare: async () => ({ ...(await config.prepare('v1')), inputs: [] }),
  });
  await assert.rejects(run({ ...ticket, op: 'start' }), /材料/);
  await assert.rejects(run({ ...ticket, op: 'start', key: '' }), /无效/);
});
