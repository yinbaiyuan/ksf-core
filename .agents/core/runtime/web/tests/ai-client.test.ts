import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIClient } from '../../../applications/sdk/src/ai-tasks.ts';
test('AI SDK forwards arrays through the managed bridge and resumes polling from the last cursor', async () => {
  const calls: any[] = [];
  const ai = createAIClient({
    services: {
      async call(service, method, params) {
        calls.push({ service, method, params });
        if (method === 'events') {
          const seq = (params?.[1] as number) === 0 ? 2 : 3;
          return {
            events: [
              ...(seq === 2 ? [{ seq: 1, type: 'accepted', status: 'queued' }] : []),
              { seq, type: 'state', status: seq === 2 ? 'running' : 'succeeded' },
            ],
            afterSeq: seq,
            snapshot: { aiTaskId: 'synthetic', revision: seq, status: seq === 2 ? 'running' : 'succeeded' },
          } as any;
        }
        return { aiTaskId: 'synthetic' } as any;
      },
    },
  });
  const batches = [];
  for await (const batch of ai.watch('synthetic', { intervalMs: 250 })) batches.push(batch);
  assert.equal(batches.length, 2);
  assert.deepEqual(
    calls.map((v) => v.params),
    [
      ['synthetic', 0],
      ['synthetic', 2],
    ],
  );
  assert.ok(calls.every((v) => v.service === 'ai'));
});
test('stopping a UI subscription does not issue an AI cancellation', async () => {
  const methods: string[] = [];
  const controller = new AbortController();
  const ai = createAIClient({
    services: {
      async call(_service, method) {
        methods.push(method);
        return { events: [], afterSeq: 0, snapshot: { aiTaskId: 'synthetic', revision: 0, status: 'running' } } as any;
      },
    },
  });
  const iterator = ai.watch('synthetic', { signal: controller.signal });
  assert.equal((await iterator.next()).done, false);
  controller.abort(new Error('stop-view'));
  assert.equal((await iterator.next()).done, true);
  assert.deepEqual(methods, ['events']);
});

test('UI subscriptions reject skipped events and cursor advancement on empty pages', async () => {
  for (const events of [[], [{ seq: 2, type: 'state' }]]) {
    const ai = createAIClient({
      services: {
        async call() {
          return { events, afterSeq: 2, snapshot: { aiTaskId: 'synthetic', revision: 2, status: 'running' } } as any;
        },
      },
    });
    await assert.rejects(ai.watch('synthetic').next(), /事件/);
  }
});
