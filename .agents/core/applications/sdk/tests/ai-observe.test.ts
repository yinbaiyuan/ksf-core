import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIClient, createAIImageReader, type AITask } from '../src/ai-tasks.ts';
import { observeAITask, type AITaskView } from '../src/ai-observe.ts';
import { taskState } from '../src/ai-task-ui.ts';

test('one SDK submission, shared snapshot and remount read only; stale attempts never leak text', async () => {
  const calls: string[] = [];
  const client = createAIClient({
    services: {
      async call<T>(_: string, method: string, args: unknown[] = []) {
        calls.push(method);
        if (method === 'submit') return { aiTaskId: 'a' } as T;
        const [id, cursor] = args;
        assert.equal(id, 'a');
        const i = Number(cursor) / 2,
          attemptId = i < 2 ? 'first' : 'second';
        const status = i === 3 ? 'succeeded' : 'running';
        return {
          afterSeq: (i + 1) * 2,
          hasMore: i < 3,
          snapshot: { aiTaskId: id, status, revision: 8, execution: { attempts: [{ attemptId }] } },
          events: [
            { seq: 2 * i + 1, type: 'text-delta', attemptId, text: String(i) },
            { seq: 2 * i + 2, type: 'text-delta', attemptId: 'old', text: 'stale' },
          ],
        } as T;
      },
    },
  });
  const task = await client.generate({
    profileId: 'p',
    instruction: 'hello',
    inputs: [],
    outputSpec: { format: 'text' },
    idempotencyKey: 'same',
  });
  for (let mount = 0; mount < 2; mount++) {
    const views: AITaskView[] = [];
    await observeAITask(client, task.aiTaskId, (v) => views.push(v), new AbortController().signal);
    assert.deepEqual(
      views.map((v) => v.preview?.text),
      ['0', '01', '2', undefined],
    );
    assert.equal(views.at(-1)?.task.status, 'succeeded');
  }
  assert.deepEqual(calls, ['submit', ...Array(8).fill('events')]);
});

test('observer ignores a detached view and refuses unrelated task data', async () => {
  const client = createAIClient({
    services: {
      async call<T>() {
        return { snapshot: { aiTaskId: 'foreign' }, events: [] } as T;
      },
    },
  });
  const abort = new AbortController();
  await assert.rejects(
    observeAITask(client, 'local', () => assert.fail(), abort.signal),
    /任务编号/,
  );
  abort.abort();
  await observeAITask(client, 'local', () => assert.fail(), abort.signal);
});

test('uncertain, pending and active states block submission and expose distinct labels', () => {
  const state = (t: Partial<AITask>) => taskState(t as AITask);
  for (const status of ['queued', 'retry_wait', 'running', 'reconciling'] as const)
    assert.ok(state({ status }).blocked);
  assert.equal(state({ status: 'cancelled', stopState: 'pending' }).label, '停止待确认');
  assert.ok(
    state({ status: 'failed', error: { code: 'unknown', message: '', outcomeUnknown: true } }).blocked,
  );
  assert.ok(state({ status: 'cancelled', stopState: 'unknown' }).blocked);
  assert.equal(state({ status: 'failed' }).blocked, false);
  assert.equal(state({ status: 'succeeded' }).blocked, false);
});

test('overlapping event pages do not duplicate preview text', async () => {
  let page = 0;
  const client = createAIClient({
    services: {
      async call<T>() {
        const n = ++page;
        return {
          snapshot: {
            aiTaskId: 'a',
            revision: 3,
            status: n === 3 ? 'succeeded' : 'running',
            execution: { attempts: [{ attemptId: 'one' }] },
          },
          events: Array.from({ length: n }, (_, i) => ({
            seq: i + 1,
            type: 'text-delta',
            attemptId: 'one',
            text: String(i + 1),
          })),
          afterSeq: n,
          hasMore: n < 3,
        } as T;
      },
    },
  });
  const views: AITaskView[] = [];
  await observeAITask(client, 'a', (v) => views.push(v), new AbortController().signal);
  assert.deepEqual(
    views.map((v) => v.preview?.text),
    ['1', '12', undefined],
  );
});

test('unfinished exit evidence blocks retry even without optional stopState', () => {
  for (const status of ['cancelled', 'failed'] as const) {
    const result = taskState({ status, execution: { attempts: [{ stopConfirmed: false }] } } as AITask);
    assert.equal(result.blocked, true);
  }
});

test('a nonadvancing page fails without another poll', async () => {
  let reads = 0;
  const client = createAIClient({
    services: {
      async call<T>() {
        if (++reads > 1) throw Error('duplicate poll');
        return {
          snapshot: { aiTaskId: 'a', revision: 1, status: 'running', execution: { attempts: [] } },
          events: [],
          afterSeq: 0,
          hasMore: true,
        } as T;
      },
    },
  });
  await assert.rejects(
    observeAITask(client, 'a', () => assert.fail(), new AbortController().signal),
    /游标/,
  );
  assert.equal(reads, 1);
});

import {
  adoptDemo,
  decodeDemo,
  directions,
  original,
  revise,
  type DemoState,
} from '../src/component-examples/ai-demo-state.ts';
test('editing the opening preserves both previously adopted additions', () => {
  const extended = revise(revise(original, directions[1]), directions[2]);
  const short = revise(extended, directions[0]);
  assert.ok(short.startsWith('脚一落地'));
  assert.ok(short.endsWith(extended.slice(original.length)));
  assert.equal(revise(short, directions[0]), short);
  assert.ok(revise(short, directions[3]).endsWith(extended.slice(original.length)));
});
test('example reload preserves direction and adoption without appending the same version twice', () => {
  const before: DemoState = {
    versions: [original],
    job: {
      id: 'a',
      answer: revise(original, directions[2]),
      model: 'editor',
      effort: 'medium',
      start: Date.now(),
      direction: directions[2],
    },
  };
  const saved = decodeDemo(JSON.stringify(adoptDemo(before, true)));
  assert.equal(saved.job?.direction, directions[2]);
  assert.equal(saved.job?.adopted, true);
  assert.deepEqual(saved.versions, [original, revise(original, directions[2])]);
  assert.deepEqual(adoptDemo(saved, true), saved);
});
test('damaged example state is recoverable without rendering invalid data', () => {
  for (const raw of ['{', 'null', '{"versions":[]}', '{"versions":[{}]}']) {
    const recovered = decodeDemo(raw);
    assert.ok(recovered.warning);
    assert.deepEqual(recovered.versions, [original]);
    assert.equal(recovered.job, undefined);
  }
});

test('invalid task timestamps still preserve readable draft history', () => {
  const data = decodeDemo('{"versions":["a"],"job":{"start":-1}}');
  assert.deepEqual(data.versions, ['a']);
  assert.ok(data.warning);
  assert.equal(data.job, undefined);
});

test('implicit pagination stalls stop before a second request', async () => {
  let reads = 0;
  const client = createAIClient({
    services: {
      async call<T>() {
        if (++reads > 1) throw Error('重复请求');
        return {
          snapshot: { aiTaskId: 'a', revision: 2, status: 'running', execution: { attempts: [] } },
          events: [],
          afterSeq: 0,
        } as T;
      },
    },
  });
  await assert.rejects(
    observeAITask(client, 'a', () => {}, new AbortController().signal),
    /游标/,
  );
  assert.equal(reads, 1);
});

test('an incomplete page must not publish truncated text', async () => {
  for (const seqs of [[1, 3], [1], [2, 1, 3]]) {
    const client = createAIClient({
      services: {
        async call<T>() {
          return {
            snapshot: {
              aiTaskId: 'a',
              status: 'running',
              revision: 3,
              execution: { attempts: [{ attemptId: 'one' }] },
            },
            events: seqs.map((seq) => ({ type: 'text-delta', seq, text: 'x', attemptId: 'one' })),
            afterSeq: 3,
            hasMore: false,
          } as T;
        },
      },
    });
    await assert.rejects(
      observeAITask(client, 'a', () => assert.fail('partial text'), new AbortController().signal),
      /序号/,
    );
  }
});

test('an inconsistent model or adoption record cannot be retried and does not erase good versions', () => {
  const versions = [original, 'v2'];
  for (const bad of [
    { model: 'quick', effort: 'high' },
    { model: 'quick', effort: 'low', inheritModel: true },
    { cancelled: true, adopted: true },
    { direction: directions[1], adopted: true },
  ]) {
    const job = {
      id: 'bad',
      start: Date.now() - 5000,
      answer: 'different',
      model: 'editor',
      effort: 'medium',
      ...bad,
    };
    const data = decodeDemo(JSON.stringify({ versions, job }));
    assert.ok(data.warning);
    assert.equal(data.job, undefined);
    assert.deepEqual(data.versions, versions);
  }
});

test('replaying a finished task across pages publishes the terminal snapshot only once', async () => {
  for (const status of ['succeeded', 'failed', 'cancelled', 'reconciling']) {
    let reads = 0;
    const client = createAIClient({
      services: {
        async call<T>() {
          const seq = ++reads;
          return {
            snapshot: { aiTaskId: 'a', status, revision: 2, execution: { attempts: [] } },
            events: [{ type: 'state', seq }],
            afterSeq: seq,
          } as T;
        },
      },
    });
    const views: AITaskView[] = [];
    await observeAITask(client, 'a', (v) => views.push(v), new AbortController().signal);
    assert.equal(reads, 2);
    assert.equal(views.length, 1);
    assert.equal(views[0].task.status, status);
  }
});
test('a failed second page cannot announce completion prematurely', async () => {
  let reads = 0;
  const client = createAIClient({
    services: {
      async call<T>() {
        if (++reads === 2) throw Error('disconnected');
        return {
          snapshot: { aiTaskId: 'a', status: 'succeeded', revision: 2, execution: { attempts: [] } },
          events: [{ type: 'accepted', seq: 1 }],
          afterSeq: 1,
          hasMore: true,
        } as T;
      },
    },
  });
  const views: AITaskView[] = [];
  await assert.rejects(
    observeAITask(client, 'a', (v) => views.push(v), new AbortController().signal),
    /disconnected/,
  );
  assert.equal(views.length, 0);
});

test('a broken legacy task does not discard valid A draft versions', async () => {
  const { restoreLegacyDemo } = await import('../src/component-examples/ai-demo-state.ts');
  const versions = ['v1', 'v2'];
  const data = restoreLegacyDemo('{', JSON.stringify(versions));
  assert.deepEqual(data.versions, versions);
  assert.equal(data.job, undefined);
  assert.ok(data.warning);
});
test('legacy adoption interrupted after saving the draft cannot append the same candidate twice', async () => {
  const { restoreLegacyDemo } = await import('../src/component-examples/ai-demo-state.ts');
  const answer = revise(original, directions[1]);
  const versions = [original, answer];
  const data = restoreLegacyDemo(
    JSON.stringify({
      id: 'job',
      answer,
      direction: directions[1],
      model: 'editor',
      effort: 'medium',
      start: 1,
    }),
    JSON.stringify(versions),
  );
  assert.equal(data.job?.adopted, true);
  assert.deepEqual(adoptDemo(data, true).versions, versions);
});

function receiptFixture(target?: string) {
  const receipt = { aiTaskId: 'a', deliveryId: 'd', status: 'pending' as const, confirmedAt: null };
  const ack = { ...receipt, status: 'delivered' as const, confirmedAt: new Date().toISOString() };
  let delivery: typeof ack | typeof receipt = receipt;
  const snapshot = () => ({
    aiTaskId: 'a',
    revision: 1,
    status: 'succeeded',
    execution: { attempts: [] },
    context: { deliveryTarget: target },
    delivery,
  });
  const create = () =>
    createAIClient({
      services: {
        async call<T>(_: string, method: string, args: unknown[] = []) {
          if (method === 'events')
            return { events: [{ seq: 1, type: 'completed' }], afterSeq: 1, snapshot: snapshot() } as T;
          if (method === 'get') return snapshot() as T;
          assert.equal(method, 'delivery');
          if (args[0] === 'claim') return { ...delivery, result: { value: 'draft' } } as T;
          assert.equal(args[0], 'ack');
          const input = args[1] as typeof receipt;
          if (input.aiTaskId !== 'a') return { ...ack, aiTaskId: input.aiTaskId } as T;
          if (input.deliveryId !== 'd') throw Error('conflict');
          return (delivery = ack) as T;
        },
      },
    });
  return { receipt, ack, create };
}
test('delivery updates the mounted view once without a second generation or mutation', async () => {
  const { receipt, ack, create } = receiptFixture(),
    c = create();
  const views: AITaskView[] = [];
  const controller = new AbortController();
  await observeAITask(c, 'a', (v) => views.push(v), controller.signal);
  await assert.rejects(
    c.deliveries.receive('a', async () => {
      throw Error('save');
    }),
    /save/,
  );
  await assert.rejects(c.deliveries.acknowledge({ ...receipt, deliveryId: 'other' }), /conflict/);
  await c.deliveries.acknowledge({ ...receipt, aiTaskId: 'b' });
  assert.equal(views.length, 1);
  let saves = 0;
  for (let i = 0; i < 2; i++)
    await c.deliveries.receive('a', async () => {
      saves++;
    });
  assert.equal(saves, 1);
  assert.deepEqual(
    views.map((v) => v.change),
    [undefined, 'delivery'],
  );
  assert.deepEqual(
    views.map((v) => v.task.delivery),
    [receipt, ack],
  );
  assert.equal(views[0].task.revision, views[1].task.revision);
  controller.abort();
});
test('a detached observer never receives a late confirmation', async () => {
  const { receipt, create } = receiptFixture(),
    c = create();
  const controller = new AbortController();
  let count = 0;
  await observeAITask(c, 'a', () => count++, controller.signal);
  controller.abort();
  await c.deliveries.acknowledge(receipt);
  assert.equal(count, 1);
});
test('an acknowledgement during event replay wins over the pending snapshot', async () => {
  const { receipt, create } = receiptFixture(),
    c = create();
  const views: AITaskView[] = [];
  const reading = observeAITask(c, 'a', (v) => views.push(v), new AbortController().signal);
  await c.deliveries.acknowledge(receipt);
  await reading;
  assert.deepEqual(
    views.map((v) => v.task.delivery?.status),
    ['delivered'],
  );
});
for (const target of [undefined, 'copy'])
  test((target ? 'routed' : 'manual') + ' delivery is reconciled across clients', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { receipt, create } = receiptFixture(target);
    const views: AITaskView[] = [];
    const controller = new AbortController();
    try {
      await observeAITask(create(), 'a', (v) => views.push(v), controller.signal);
      await create().deliveries.acknowledge(receipt);
      t.mock.timers.tick(2000);
      await new Promise((resolve) => setImmediate(resolve));
      assert.deepEqual(
        views.map((v) => v.task.delivery?.status),
        ['pending', 'delivered'],
      );
    } finally {
      controller.abort();
    }
  });

const v2 = revise(original, directions[1]);
const draftJob = {
  id: 'draft',
  model: 'editor',
  effort: 'medium' as const,
  start: 1,
  direction: directions[2],
  answer: revise(v2, directions[2]),
  baseText: v2,
  baseVersion: 2,
};
test('empty answers cannot destroy good history on adoption or reload', () => {
  const versions = [original, v2];
  for (const answer of ['', '  \n ']) {
    const state = { versions, job: { ...draftJob, answer } };
    assert.equal(adoptDemo(state, true), state);
    const restored = decodeDemo(JSON.stringify(state), true);
    assert.equal(restored.job, undefined);
    assert.ok(restored.warning);
    assert.deepEqual(restored.versions, versions);
    const damaged = decodeDemo(JSON.stringify({ ...state, versions: [...versions, answer] }), true);
    assert.deepEqual(damaged.versions, versions);
    assert.equal(damaged.job, undefined);
  }
});
test('a revision is bound to the exact draft and version on recovery and adoption', () => {
  const versions = [original, v2];
  for (const job of [
    { ...draftJob, baseVersion: 1 },
    { ...draftJob, baseText: original },
    { ...draftJob, answer: revise(original, directions[2]) },
    { ...draftJob, direction: undefined },
    { ...draftJob, baseVersion: undefined, baseText: undefined, answer: revise(original, directions[2]) },
  ]) {
    const state = { versions, job };
    assert.equal(adoptDemo(state, true), state);
    const restored = decodeDemo(JSON.stringify(state), true);
    assert.ok(restored.warning);
    assert.deepEqual(restored.versions, versions);
    assert.equal(restored.job, undefined);
  }
  const valid = decodeDemo(JSON.stringify({ versions, job: draftJob }), true);
  const saved = decodeDemo(JSON.stringify(adoptDemo(valid, true)), true);
  assert.deepEqual(saved.versions, [...versions, draftJob.answer]);
  assert.equal(saved.job?.adopted, true);
  assert.equal(adoptDemo(saved, true), saved);
});

for(const start of ['reconciling','cancelled'] as const)
  test('P4 follow: '+start+' tracks a later receipt on the original attempt only',async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const controller=new AbortController(),views:AITaskView[]=[],calls:string[]=[];
    const snapshot={aiTaskId:'a',revision:1,status:start,execution:{attempts:[{attemptId:'one',stopConfirmed:false}]}};
    const client=createAIClient({services:{async call<T>(_service:string,method:string){
      calls.push(method);
      if(method==='events')return {snapshot,events:[{type:'state',seq:1}],afterSeq:1} as T;
      if(method!=='get')throw Error('no resubmission');
      const n=calls.length;
      if(n===2)throw Error('temporary disconnect');
      return {...snapshot,revision:2,status:start==='cancelled'?'cancelled':'succeeded',
        execution:{attempts:[{attemptId:n===3?'foreign':'one',stopConfirmed:true}]},
        ...(start==='cancelled'?{stopState:'confirmed'}:{delivery:{aiTaskId:'a',deliveryId:'d',
          status:n===4?'pending':'delivered',confirmedAt:n===4?null:'now'}})} as T;
    }}});
    try{
      await observeAITask(client,'a',view=>views.push(view),controller.signal);
      for(let i=0;i<6;i++){t.mock.timers.tick(31000);await new Promise(r=>setImmediate(r))}
      assert.deepEqual(views.map(v=>v.task.execution.attempts[0].attemptId),start==='cancelled'?['one','one']:['one','one','one']);
      assert.equal(views.at(-1)?.task.execution.attempts[0].stopConfirmed,true);
      assert.equal(views.at(-1)?.change,start==='cancelled'?undefined:'delivery');
      assert.deepEqual(calls,['events',...Array(start==='cancelled'?3:4).fill('get')]);
    }finally{controller.abort()}
  });

test('P4 reports actual execution settings but falls back for invalid metadata',async()=>{
  const {executionLabel}=await import('../src/ai-task-ui.ts');
  const info={model:'requested',profileId:'p',reasoningEffort:'low',attempts:[{actualModel:'served',actualReasoningEffort:'high'}]};
  assert.equal(executionLabel(info as AITask['execution']),'served · 推理强度 高 · 尝试 1 次');
  assert.equal(executionLabel({...info,attempts:[{actualModel:{private:'data'}}]} as unknown as AITask['execution']),'requested · 推理强度 低 · 尝试 1 次');
  assert.equal(taskState({status:'failed',error:{outcomeUnknown:true},execution:{attempts:[{stopConfirmed:false}]}} as AITask).label,'执行待核对');
});

test('default model is distinct from a profile ID and invalid effort reports fall back to the snapshot',async()=>{
  const {executionLabel}=await import('../src/ai-task-ui.ts');
  const info={profileId:'文案-中',model:null,reasoningEffort:'medium',attempts:[{actualReasoningEffort:'unknown'}]};
  assert.equal(executionLabel(info as unknown as AITask['execution']),'默认模型（方案 文案-中） · 推理强度 中 · 尝试 1 次');
});

test('image reader fails closed on altered, incomplete or aborted chunks', async () => {
  const chunk = { size: 2, offset: 0, sha256: '0'.repeat(64), base64: 'AQI=' };
  await assert.rejects(createAIImageReader(async () => chunk)('id'), /摘要/);
  await assert.rejects(createAIImageReader(async () => ({ ...chunk, offset: 1 }))('id'), /分段/);
  await assert.rejects(createAIImageReader(async () => ({ ...chunk, size: 3 }))('id'), /分段/);
  const controller = new AbortController();
  let calls = 0;
  const read = createAIImageReader(async () => {
    calls++;
    controller.abort();
    return chunk;
  });
  await assert.rejects(read('id', controller.signal), { name: 'AbortError' });
  await assert.rejects(read('id', controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});
