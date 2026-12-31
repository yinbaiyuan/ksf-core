import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, realpath, writeFile, readFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { createAITaskService } from '../src/ai-tasks/service.js';

const appId = 'com.example.agent';
async function fixture(t, turn = async () => '{"text":"ok"}') {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'ksf-agent-')));
  const calls = [];
  const openAgent = async (options) => {
    calls.push(options);
    return {
      threadId: options.session.threadId ?? options.session.sessionId,
      close: async () => options.onClose?.(),
      turn: (text) => turn(options, text),
      steer: (text) => options.emit('message', text),
      answer: (a) => options.reply(a),
    };
  };
  const start = () =>
    createAITaskService(root, {
      pollMs: 10,
      openAgent,
      executors: { codex: { execute: async () => ({ text: 'ordinary' }) } },
    });
  let ai = start();
  t.after(async () => {
    await ai.close();
    await rm(root, { recursive: true, force: true });
  });
  await ai.config('connections', {
    revision: 0,
    items: [{ id: 'cli', kind: 'codex', enabled: true, executablePath: process.execPath, concurrency: 1 }],
  });
  await ai.config('profiles', {
    revision: 0,
    items: [
      {
        id: 'base',
        executorId: 'cli',
        enabled: true,
        timeoutMs: 3000,
        maxAttempts: 1,
        retryDelayMs: 0,
        maxInputBytes: 4096,
        maxOutputBytes: 4096,
      },
    ],
  });
  const call = (...args) => ai.agent({ appId }, ...args);
  await assert.rejects(call('create'), { code: 'AI_AGENT_PERMISSION' });
  await ai.agentAdmin({ action: 'grant', appId, ifMatch: null, allow: true, write: true, network: true });
  const { sessionId } = await call('create');
  async function wait({ runId }, condition = (r) => r.finishedAt) {
    for (let i = 0; i < 300; i++) {
      const r = await call('get', { runId });
      if (condition(r)) return r;
      await sleep(10);
    }
    assert.fail('execution stalled');
  }
  const submit = (input) => call('submit', { sessionId, instruction: 'go', ...input });
  return {
    root,
    sessionId,
    calls,
    call,
    submit,
    wait,
    ai,
    async grant(change) {
      const current = (await ai.agentAdmin({ action: 'list' })).find(
        (g) => g.appId === appId && g.connectionId === (change.connectionId ?? 'cli'),
      );
      return ai.agentAdmin({
        action: 'grant',
        appId,
        connectionId: 'cli',
        ifMatch: current?.revision ?? null,
        ...change,
      });
    },
    async restart() {
      await ai.close();
      ai = start();
    },
  };
}
test('Agent grants and session routing are scoped to the selected Codex connection', async (t) => {
  const f = await fixture(t);
  for (const kind of ['connections', 'profiles']) {
    const { items, revision } = await f.ai.config(kind);
    const extra = kind === 'connections' ? { id: 'second' } : { id: 'other', executorId: 'second' };
    await f.ai.config(kind, { revision, items: [...items, { ...items[0], ...extra }] });
  }
  const grant = { action: 'grant', appId, allow: true, ifMatch: null };
  await assert.rejects(f.ai.agentAdmin(grant), /Codex 连接/);
  await assert.rejects(f.ai.agentAdmin({ ...grant, connectionId: 'missing' }), /Codex 连接/);
  const opts = { connectionId: 'second', readOnly: true, network: false };
  await assert.rejects(f.call('create', opts), { code: 'AI_AGENT_PERMISSION' });
  await f.ai.agentAdmin({ ...grant, connectionId: 'second' });
  await assert.rejects(f.call('create'), /connectionId/);
  await assert.rejects(f.call('create', { connectionId: 'second' }), { code: 'AI_AGENT_PERMISSION' });
  const { sessionId } = await f.call('create', opts);
  await assert.rejects(f.submit({ sessionId, profileId: 'base' }), { code: 'AI_PROFILE_UNAVAILABLE' });
  await assert.rejects(f.submit({ profileId: 'other' }), { code: 'AI_PROFILE_UNAVAILABLE' });
  await f.wait(await f.submit({ sessionId }));
  assert.equal(f.calls.at(-1).connection.id, 'second');
  const remaining = await f.grant({ connectionId: 'second', allow: false });
  assert.deepEqual(
    remaining.map((g) => g.connectionId),
    ['cli'],
  );
  await f.restart();
  await assert.rejects(f.submit({ sessionId }), { code: 'AI_AGENT_PERMISSION' });
  assert.equal((await f.wait(await f.submit())).status, 'succeeded');
  assert.equal(f.calls.at(-1).connection.id, 'cli');
});

test('Agent session, deduplication, owner, JSON correction and restart', async (t) => {
  let n = 0;
  const f = await fixture(t, async () => (++n === 1 ? '{"json":"wrong"}' : '{"json":42}'));
  const input = { key: 'one', output: { json: { type: 'integer' } } };
  const run = await f.submit(input);
  assert.equal((await f.submit(input)).runId, run.runId);
  await assert.rejects(f.submit({ ...input, instruction: 'two' }), { code: 'AI_IDEMPOTENCY_CONFLICT' });
  await assert.rejects(f.ai.agent({ appId: 'another' }, 'get', { runId: run.runId }), { code: 'AI_SESSION_NOT_FOUND' });
  const done = await f.wait(run);
  assert.equal(done.status, 'succeeded');
  assert.equal(done.json, 42);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].session.limited, true);
  assert.equal(f.calls[1].run.network, false);
  await f.restart();
  assert.equal((await f.submit(input)).json, 42);
  assert.equal((await f.wait(await f.submit({ ...input, key: 'two' }))).json, 42);
  assert.equal(f.calls.at(-1).session.threadId, f.sessionId);
});
test('Agent serializes a session, shares capacity, handles steer, cancellation and monitor', async (t) => {
  const f = await fixture(
    t,
    async ({ signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(Object.assign(Error(), { code: 'AI_AGENT_INTERRUPTED' })));
      }),
  );
  const r = await f.submit();
  await f.wait(r, () => f.calls.length);
  await assert.rejects(f.submit(), { code: 'AI_SESSION_BUSY' });
  const other = await f.call('create');
  const queued = await f.submit({ sessionId: other.sessionId });
  await sleep(40);
  assert.equal(f.calls.length, 1);
  assert.equal((await f.call('cancel', queued)).status, 'cancelled');
  const steering = await f.call('steer', { runId: r.runId, text: 'more' });
  assert.equal(steering.events.at(-1).type, 'steer');
  const task = (await f.ai.monitorSnapshot()).tasks[0];
  await f.ai.monitorCancel(task.nativeId, task.version);
  assert.equal((await f.wait(r)).status, 'cancelled');
});
test('Agent accepts one answer, rejects stale replies and returns blocked separately', async (t) => {
  const f = await fixture(t, async (o) => {
    if (!o.run.interactive) return '{"blocked":"need source"}';
    o.emit('question', [{ id: 'source', question: 'source?' }]);
    const answers = await new Promise((resolve) => {
      o.reply = resolve;
    });
    return JSON.stringify({ text: answers.source.answers[0] });
  });
  const r = await f.wait(await f.submit({ interactive: true }), (r) => r.question);
  const reply = { id: r.question.id, runId: r.runId, answers: { source: 'document' } };
  await f.call('answer', reply);
  await assert.rejects(f.call('answer', reply));
  assert.equal((await f.wait(r)).text, 'document');
  assert.equal((await f.wait(await f.submit())).status, 'blocked');
});
test('Agent snapshots, file delivery, downstream reference, expiry, private paths', async (t) => {
  const f = await fixture(t, async ({ run }) => {
    const bytes = await readFile(run.materials[0].path);
    await writeFile(join(run.outDir, 'result.txt'), bytes);
    return '{"text":"ok"}';
  });
  await writeFile(join(f.root, 'input.txt'), 'first');
  const output = { text: true, files: [{ name: 'result.txt' }, { name: 'extra', optional: true }] };
  const r = await f.submit({ output, materials: [{ path: 'input.txt', snapshot: true }] });
  await writeFile(join(f.root, 'input.txt'), 'second');
  const done = await f.wait(r);
  assert.equal(done.files.length, 1);
  const next = await f.wait(await f.submit({ output, materials: [{ runId: r.runId, file: 'result.txt' }] }));
  const result = await f.call('read', { runId: next.runId, name: 'result.txt' });
  assert.equal(Buffer.from(result.base64, 'base64').toString(), 'first');
  assert.ok((await f.call('retain', { runId: r.runId, days: 60 })).expiresAt > done.expiresAt);
  assert.ok((await f.call('ack', { runId: r.runId })).expiresAt < done.expiresAt);
  await symlink(join(f.root, '.agents'), join(f.root, 'alias'));
  for (const path of [
    '.agents/runtime-data/ai/agents/grants.json',
    'alias/runtime-data/ai/agents/grants.json',
    '../',
  ]) {
    await assert.rejects(f.submit({ materials: [{ path }] }));
  }
  await assert.rejects(f.submit({ output: { files: [{ name: '../escape' }] } }));
});
test('Agent isolation, disabled Desktop, revocation and no replay on disconnect', async (t) => {
  const f = await fixture(t, async () => {
    throw Error('lost');
  });
  await assert.rejects(f.call('create', { desktop: 'view' }), { code: 'AI_CAPABILITY_UNSUPPORTED' });
  const s = await f.call('create', { limited: true, network: false });
  await assert.rejects(f.submit({ sessionId: s.sessionId, network: true }));
  await assert.rejects(f.submit({ sessionId: s.sessionId, readOnly: false }));
  const r = await f.wait(await f.submit());
  assert.equal(r.status, 'unknown');
  await assert.rejects(f.submit(), { code: 'AI_SESSION_BUSY' });
  assert.equal(f.calls.length, 1);
  await f.grant({ allow: false });
  await assert.rejects(f.submit(), { code: 'AI_AGENT_PERMISSION' });
});
test('Agent review preserves unknown, permits explicit continuation and cannot replay original', async (t) => {
  const f = await fixture(t, async () => {
    throw Error('lost');
  });
  const r = await f.wait(await f.submit({ key: 'first' }));
  const evidence = await f.call('evidence', { runId: r.runId, outcome: 'partial', note: 'partial receipt' });
  assert.equal(evidence.status, 'unknown');
  assert.equal(evidence.evidence.note, 'partial receipt');
  await assert.rejects(f.submit(), { code: 'AI_SESSION_BUSY' });
  const reviewed = await f.ai.agentReview({ runId: r.runId, resolve: true });
  assert.equal(reviewed.resolution.kind, 'manual');
  assert.equal(reviewed.status, 'unknown');
  assert.equal((await f.submit({ key: 'first' })).runId, r.runId);
  await f.call('archive', { sessionId: f.sessionId });
  assert.equal((await f.call('list'))[0].archived, true);
  const fresh = await f.wait(await f.submit({ key: 'next' }));
  assert.notEqual(r.runId, fresh.runId);
  assert.equal(f.calls.length, 2);
});
test('Agent execution and interaction timeouts do not retry', async (t) => {
  const f = await fixture(t, async (o) => {
    if (o.run.interactive) o.emit('question', [{ id: 'q', question: 'q' }]);
    return new Promise((resolve, reject) =>
      o.signal.addEventListener('abort', () => reject(Object.assign(Error(), { code: 'AI_AGENT_INTERRUPTED' }))),
    );
  });
  assert.equal((await f.wait(await f.submit({ timeoutMs: 90 }))).status, 'failed');
  assert.equal(
    (await f.wait(await f.submit({ interactive: true, interactionMs: 90, timeoutMs: 0 }))).status,
    'blocked',
  );
  assert.equal(f.calls.length, 2);
});
test('Business operation reservations survive lost responses across sessions and restart', async (t) => {
  const f = await fixture(t);
  const a = await f.wait(await f.submit());
  const { sessionId } = await f.call('create');
  const b = await f.wait(await f.submit({ sessionId }));
  const first = { runId: a.runId, key: 'order-1', input: { quantity: 1 } };
  const next = { ...first, runId: b.runId };
  const pair = await Promise.all([first, next].map((x) => f.call('operation', x)));
  assert.deepEqual(pair.map((x) => x.state).sort(), ['pending', 'reserved']);
  await f.restart();
  assert.equal((await f.call('operation', next)).state, 'pending');
  await assert.rejects(f.call('operation', { ...first, input: { quantity: 2 } }), { code: 'AI_IDEMPOTENCY_CONFLICT' });
  const receipt = { order: 'x' };
  await f.call('operation', { ...next, receipt });
  assert.deepEqual((await f.call('operation', first)).receipt, receipt);
});
test('Monitor retains full messages and deletes a conversation independently of file adoption', async (t) => {
  const message = '测试'.repeat(5000);
  const f = await fixture(t, async ({ run, emit }) => {
    emit('message', message);
    for (let i = 0; i < 210; i++) emit('tool', { type: 'fileChange', status: 'completed' });
    await writeFile(join(run.outDir, 'one.json'), '{"a":123}');
    await writeFile(join(run.outDir, 'two.txt'), 'success');
    await writeFile(join(run.outDir, 'fake.pdf'), 'fake');
    return '{}';
  });
  const files = [
    { name: 'one.json', schema: { type: 'object', properties: { a: { type: 'integer' } }, required: ['a'] } },
    { name: 'two.txt', minBytes: 4 },
    { name: 'fake.pdf', optional: true },
  ];
  const r = await f.wait(await f.submit({ output: { files } }));
  const { runId } = r;
  assert.equal(r.files.length, 2);
  assert.equal(r.events.length, 200);
  const page = await f.ai.agentReview({ runId });
  assert.equal(page.events.find((e) => e.type === 'message').data, message);
  assert.equal(page.nextOffset, 50);
  assert.equal((await f.ai.agentReview({ runId, offset: page.nextOffset })).events.length, 50);
  const partial = await f.call('ack', { runId, names: ['two.txt'] });
  assert.equal(partial.acceptedAt, undefined);
  const finished = await f.call('ack', { runId, names: ['one.json'], discard: true, release: true });
  assert.ok(finished.settledAt);
  assert.equal(finished.acceptedAt, undefined);
  await assert.rejects(f.call('read', { runId, name: 'one.json' }));
  await assert.rejects(f.call('remove', { runId }));
  assert.deepEqual(await f.ai.agentReview({ runId, remove: true }), { deleted: true });
  assert.deepEqual(await f.ai.agentReview({}), []);
  await f.restart();
  assert.deepEqual(await f.call('list'), []);
  await assert.rejects(f.submit(), { code: 'AI_SESSION_NOT_FOUND' });
  const file = await f.call('read', { runId, name: 'two.txt' });
  assert.equal(Buffer.from(file.base64, 'base64').toString(), 'success');
  assert.equal((await f.call('get', { runId })).instruction, undefined);
});
test('Invalid output schema and signature fail, supplementary materials are staged in the same Run', async (t) => {
  const gate = Promise.withResolvers();
  const f = await fixture(t, async ({ run }) => {
    await gate.promise;
    await writeFile(join(run.outDir, 'one.json'), '"hello"');
    await writeFile(join(run.outDir, 'picture.png'), 'fake');
    return '{}';
  });
  const r = await f.submit({
    corrections: 0,
    output: { files: [{ name: 'one.json', schema: { type: 'integer' } }, { name: 'picture.png' }] },
  });
  await f.wait(r, () => f.calls.length);
  const current = await f.call('steer', { runId: r.runId, text: 'use', materials: [{ data: { number: 11 } }] });
  assert.ok(current.events.some((e) => e.type === 'steer' && e.data.includes('number')));
  gate.resolve();
  const done = await f.wait(r);
  assert.equal(done.status, 'failed');
  assert.deepEqual(done.issues, ['one.json', 'picture.png']);
});

test('Limited directory snapshots freeze contents and never follow private paths or links', async (t) => {
  const f = await fixture(t, async ({ run }) =>
    JSON.stringify({ text: await readFile(join(run.materials[0].path, 'a.txt'), 'utf8') }),
  );
  const { sessionId } = await f.call('create', { limited: true });
  const dir = join(f.root, 'files');
  await mkdir(dir);
  await writeFile(join(dir, 'a.txt'), 'original');
  const input = { sessionId, materials: [{ path: 'files' }] };
  const r = await f.submit(input);
  await writeFile(join(dir, 'a.txt'), 'changed');
  assert.equal((await f.wait(r)).text, 'original');
  await symlink(join(f.root, '.agents'), join(dir, 'secret'));
  await assert.rejects(f.submit(input));
  await rm(join(dir, 'secret'));
  await mkdir(join(dir, '.agents'));
  await assert.rejects(f.submit(input));
});

test('Storage accounts for owned files, protects unknowns and expires only managed copies', async (t) => {
  const f = await fixture(t, async ({ run }) => {
    await writeFile(join(run.outDir, 'result.txt'), 'delivery');
    if (run.instruction === 'unknown') throw Error('lost');
    return '{}';
  });
  const output = { files: [{ name: 'result.txt' }] };
  const first = await f.wait(await f.submit({ output }));
  const second = await f.wait(await f.submit({ output, instruction: 'unknown' }));
  const storage = await f.ai.storage();
  assert.ok(storage.apps.find((a) => a.appId === appId).runtime > 0);
  assert.equal(storage.cleanable, 0);
  await writeFile(join(f.root, 'adopted.txt'), 'delivery');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 31 * 86400000 });
  await f.restart();
  await assert.rejects(f.call('read', { runId: first.runId, name: 'result.txt' }));
  assert.equal((await f.call('get', first)).cleaned, true);
  assert.equal((await f.call('read', { runId: second.runId, name: 'result.txt' })).size, 8);
  assert.equal(await readFile(join(f.root, 'adopted.txt'), 'utf8'), 'delivery');
});

test('Desktop display is opt-in for both user and app and never substitutes for strict modes', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.call('list'))[0].desktop, 'off');
  await assert.rejects(f.call('create', { desktop: 'show' }), { code: 'AI_AGENT_PERMISSION' });
  await f.grant({ allow: true, desktop: true, write: true, network: true });
  for (const desktop of ['intervene', 'view', 'other'])
    await assert.rejects(f.call('create', { desktop }), { code: 'AI_CAPABILITY_UNSUPPORTED' });
  const { sessionId } = await f.call('create', { desktop: 'show' });
  await assert.rejects(f.submit({ sessionId, desktop: 'show' }), { code: 'AI_REQUEST_INVALID' });
  await f.grant({ allow: true, write: true, network: true });
  await assert.rejects(f.submit({ sessionId }), { code: 'AI_AGENT_PERMISSION' });
  assert.equal(f.calls.length, 0);
});
test('Desktop history requires the exact project, latest turn and no queued messages', async () => {
  const { checkHistory } = await import('../src/ai-tasks/executors/agent-desktop.js');
  const state = {
    'thread/read': { thread: { id: 'id', projectId: 'project' } },
    'thread/turns/list': { data: [{ id: 'mine' }] },
    'thread/queue/list': { data: [] },
  };
  const read = (id = 'id', project = 'project', turn = 'mine') =>
    checkHistory({ call: async (method) => state[method] }, id, project, turn);
  await read();
  await assert.rejects(read('wrong'), { code: 'AI_AGENT_DESKTOP' });
  await assert.rejects(read('id', 'wrong'), { code: 'AI_AGENT_DESKTOP' });
  await assert.rejects(read('id', 'project', 'other'), { code: 'AI_AGENT_DESKTOP' });
  state['thread/queue/list'].data.push({ id: 'unexpected' });
  await assert.rejects(read(), { code: 'AI_AGENT_DESKTOP' });
});

test('Interrupted tool stays unknown until stopped and verified, never replays', async (t) => {
  const f = await fixture(t, async ({ run, emit, signal }) => {
    if (run.instruction === 'next') return '{"text":"ok"}';
    await writeFile(join(run.outDir, 'partial.txt'), 'partial');
    emit('tool', { id: 'op', type: 'commandExecution', status: 'inProgress' });
    return new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(Object.assign(Error(), { code: 'AI_AGENT_INTERRUPTED' }))),
    );
  });
  const run = await f.submit({ key: 'payment', output: { files: [{ name: 'partial.txt' }] } });
  await f.wait(run, (r) => r.events.some((e) => e.type === 'tool'));
  await f.call('cancel', run);
  const r = await f.wait(run);
  assert.equal(r.status, 'unknown');
  assert.equal(r.files[0].name, 'partial.txt');
  await assert.rejects(f.submit(), { code: 'AI_SESSION_BUSY' });
  const reviewed = await f.call('evidence', {
    runId: r.runId,
    outcome: 'not_completed',
    note: 'ledger shows no transaction, original request voided',
  });
  assert.equal(reviewed.resolution?.kind, 'verified');
  assert.equal(reviewed.status, 'unknown');
  assert.equal((await f.wait(await f.submit({ instruction: 'next' }))).status, 'succeeded');
  assert.equal(f.calls.length, 2);
});
test('Lost session and verified non-completion allow new work without claiming success', async (t) => {
  const f = await fixture(t, async () => {
    throw Error('lost');
  });
  const r = await f.wait(await f.submit());
  assert.equal(
    (await f.call('evidence', { runId: r.runId, outcome: 'not_completed', note: 'order was rejected' })).resolution
      ?.kind,
    'verified',
  );
});
test('Correction keeps accepted bytes and only adds missing files', async (t) => {
  let pass = 0;
  const f = await fixture(t, async ({ run }) => {
    await writeFile(join(run.outDir, 'report.txt'), ++pass === 1 ? 'original' : 'changed');
    if (pass > 1) await writeFile(join(run.outDir, 'extra.txt'), 'new');
    return pass === 1 ? '{}' : '{"json":42}';
  });
  const r = await f.wait(
    await f.submit({ output: { json: { type: 'integer' }, files: [{ name: 'report.txt' }, { name: 'extra.txt' }] } }),
  );
  assert.equal(r.status, 'succeeded');
  assert.equal(r.files.length, 2);
  assert.equal(
    Buffer.from((await f.call('read', { runId: r.runId, name: 'report.txt' })).base64, 'base64').toString(),
    'original',
  );
});
test('Document delivery rejects a fake workbook and reports missing optional items', async (t) => {
  const f = await fixture(t, async ({ run }) => {
    await writeFile(
      join(run.outDir, 'fake.xlsx'),
      Buffer.concat([Buffer.from([80, 75, 3, 4]), Buffer.from('[Content_Types].xml')]),
    );
    await writeFile(join(run.outDir, 'fig1.txt'), 'one');
    await writeFile(join(run.outDir, 'fig2.txt'), 'two');
    return '{}';
  });
  assert.equal(
    (await f.wait(await f.submit({ corrections: 0, output: { files: [{ name: 'fake.xlsx' }] } }))).status,
    'failed',
  );
  const r = await f.wait(
    await f.submit({
      output: {
        text: true,
        optional: ['text'],
        files: [
          { name: 'fig{n}.txt', purpose: '图示', count: 2 },
          { name: 'extra.txt', optional: true },
        ],
      },
    }),
  );
  assert.equal(r.status, 'succeeded');
  assert.deepEqual(
    r.files.map((f) => f.purpose),
    ['图示', '图示'],
  );
  assert.deepEqual(r.optionalMissing, ['extra.txt', 'text']);
});

test('A completed native failure differs from loss, structured blocking keeps partial output', async (t) => {
  const f = await fixture(t, async ({ run }) => {
    if (run.instruction === 'fail') throw Object.assign(Error('failed'), { code: 'AI_AGENT_FAILED' });
    return JSON.stringify({ text: 'draft', blocked: { reason: 'missing', progress: 'drafted', needed: 'source' } });
  });
  assert.equal((await f.wait(await f.submit({ instruction: 'fail' }))).status, 'failed');
  const r = await f.wait(await f.submit());
  assert.deepEqual(
    [r.status, r.error, r.progress, r.needed, r.text],
    ['blocked', 'missing', 'drafted', 'source', 'draft'],
  );
});

test('A question pauses only idle time and cannot be answered after timeout', async (t) => {
  const f = await fixture(t, async (o) => {
    if (o.run.instruction === 'working') o.emit('tool', { id: 'op', type: 'commandExecution', status: 'inProgress' });
    o.emit('question', [{ id: 'confirm_action', question: 'approve?' }]);
    return new Promise((resolve, reject) => {
      o.reply = () => resolve('{"text":"ok"}');
      o.signal.addEventListener('abort', () => reject(Object.assign(Error(), { code: 'AI_AGENT_INTERRUPTED' })));
    });
  });
  const opts = { interactive: true, timeoutMs: 150, interactionMs: 1200 };
  const a = await f.wait(await f.submit(opts), (r) => r.question);
  assert.equal(a.question.kind, 'confirmation');
  await sleep(220);
  await assert.rejects(f.call('answer', { runId: a.runId, id: a.question.id, answers: { confirm_action: 'other' } }));
  await f.call('answer', { runId: a.runId, id: a.question.id, answers: { confirm_action: 'decline' } });
  assert.equal((await f.wait(a)).status, 'succeeded');
  const b = await f.wait(await f.submit({ ...opts, instruction: 'working' }), (r) => r.question);
  assert.equal((await f.wait(b)).stopReason, 'timeout');
  await assert.rejects(f.call('answer', { runId: b.runId, id: b.question.id, answers: { confirm_action: 'approve' } }));
});

test('KSF entry checks use the current grant environment before a session exists', async (t) => {
  const f = await fixture(t);
  const entry = join(f.root, '.agents/core/abilities/assistants/ksf-entry');
  await mkdir(entry, { recursive: true });
  await writeFile(join(f.root, '.agents/ksf'), 'fixture');
  await writeFile(
    join(entry, 'assistant.md'),
    '---\nid: assistant.ksf.entry\nname: 测试入口\ndescription: 测试\nversion: 0.1.0\nstatus: active\n---\n测试入口。',
  );
  await writeFile(join(f.root, 'source.txt'), 'reference');
  await assert.rejects(f.call('create'), /未授权加载 KSF/);
  assert.equal((await f.call('create', { ksf: false })).ksf, false);
  await f.grant({ allow: true, write: true, network: true, ksf: true });
  assert.equal((await f.call('create')).ksf, true);
  const ref = await f.call('create', { mode: 'reference', target: 'source.txt' });
  assert.equal(ref.readOnly, true);
  assert.equal('environment' in ref, false);
  await f.restart();
  assert.equal((await f.wait(await f.submit({ sessionId: ref.sessionId }))).status, 'succeeded');
});

test('Skip a broken launcher, optional references disappearing while queued do not block', async (t) => {
  const gate = Promise.withResolvers();
  const f = await fixture(t, async ({ run }) => {
    if (run.instruction === 'hold') await gate.promise;
    return '{"text":"ok"}';
  });
  await mkdir(join(f.root, 'child', '.agents'), { recursive: true });
  await writeFile(join(f.root, 'child', '.agents', 'ksf'), 'fixture');
  const s = await f.call('create', { cwd: 'child' });
  assert.equal(s.ksf, false);
  const first = await f.submit({ instruction: 'hold' });
  await f.wait(first, () => f.calls.length);
  const path = join(f.root, 'child', 'test.txt');
  await writeFile(path, 'source');
  const second = await f.submit({ sessionId: s.sessionId, materials: [{ path: 'test.txt', optional: true }] });
  await rm(path);
  gate.resolve();
  const r = await f.wait(second);
  assert.equal(r.status, 'succeeded');
  assert.deepEqual(r.missingMaterials, ['test.txt']);
});

test('Valid Office parts pass, corrupt CRC fails; copy in progress survives expiry and restart', async (t) => {
  const { storedZip } = await import('./helpers/platform.js');
  const xlsx = storedZip([
    { path: '[Content_Types].xml', bytes: '<Types><Override PartName="/xl/workbook.xml"/></Types>' },
    { path: '_rels/.rels', bytes: '<Relationships><Relationship Target="xl/workbook.xml"/></Relationships>' },
    { path: 'xl/workbook.xml', bytes: '<workbook><sheets><sheet r:id="rId1"/></sheets></workbook>' },
    {
      path: 'xl/_rels/workbook.xml.rels',
      bytes: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    },
    { path: 'xl/worksheets/sheet1.xml', bytes: '<worksheet><sheetData/></worksheet>' },
  ]);
  const f = await fixture(t, async ({ run }) => {
    await writeFile(join(run.outDir, 'book.xlsx'), xlsx);
    await writeFile(join(run.outDir, 'large.txt'), Buffer.alloc(500000, 65));
    return '{}';
  });
  const input = { output: { files: [{ name: 'book.xlsx' }, { name: 'large.txt' }] }, corrections: 0 };
  const r = await f.wait(await f.submit(input));
  assert.equal(r.status, 'succeeded');
  xlsx[xlsx.indexOf('<sheets') + 1] ^= 1;
  assert.equal((await f.wait(await f.submit(input))).status, 'failed');
  t.mock.timers.enable({ apis: ['Date'], now: r.expiresAt - 1000 });
  const part = await f.call('read', { runId: r.runId, name: 'large.txt' });
  t.mock.timers.tick(2000);
  await f.restart();
  const end = await f.call('read', {
    runId: r.runId,
    name: 'large.txt',
    offset: Buffer.from(part.base64, 'base64').length,
  });
  assert.equal(end.offset + Buffer.from(end.base64, 'base64').length, 500000);
  await assert.rejects(f.call('read', { runId: r.runId, name: 'book.xlsx' }));
  await f.call('ack', { runId: r.runId, names: ['large.txt'] });
});

test('Monitor sees submitted material, owning app can recover all events across restart', async (t) => {
  const f = await fixture(t, async ({ emit }) => {
    for (let i = 0; i < 220; i++) emit('message', 'msg' + i);
    emit('usage', { totalTokens: 42 });
    return '{"text":"ok"}';
  });
  const { runId } = await f.wait(await f.submit({ materials: [{ data: { value: 23 } }] }));
  const reviewed = await f.ai.agentReview({ runId });
  assert.equal(reviewed.materials[0].data.value, 23);
  assert.equal(reviewed.usage.totalTokens, 42);
  await assert.rejects(f.ai.agent({ appId: 'other' }, 'events', { runId }));
  await f.restart();
  const events = [];
  let offset = 0;
  do {
    const p = await f.call('events', { runId, offset });
    events.push(...p.events);
    offset = p.nextOffset;
  } while (offset);
  assert.deepEqual(
    events.filter((e) => e.type === 'message').map((e) => e.data),
    Array.from({ length: 220 }, (_, i) => 'msg' + i),
  );
  assert.ok(events.every((e, i) => e.seq === i + 1));
});

test('Correction can recheck an authorized original via a read-only snapshot', async (t) => {
  const f = await fixture(t, async ({ run }, prompt) => {
    if (!run.issues) return '{}';
    const value = await readFile(join(run.inputDir, 'repair-0-source'), 'utf8');
    assert.ok(prompt.includes('repair-0-source'));
    return JSON.stringify({ text: value });
  });
  await writeFile(join(f.root, 'source'), 'original');
  const r = await f.wait(await f.submit({ materials: [{ path: 'source' }] }));
  assert.equal(r.text, 'original');
  assert.equal(f.calls.at(-1).session.limited, true);
  assert.equal(f.calls.at(-1).run.network, false);
});

test('Closing a native writer cannot publish success before final verification', async (t) => {
  const f = await fixture(t, async (o) => {
    const path = join(o.run.outDir, 'report.txt');
    await writeFile(path, 'first');
    o.onClose = () => writeFile(path, 'changed');
    return '{}';
  });
  const r = await f.wait(await f.submit({ output: { files: [{ name: 'report.txt' }] } }));
  assert.equal(r.status, 'failed');
  assert.equal(r.files.length, 0);
  assert.ok(!(await f.call('events', { runId: r.runId })).events.some((e) => e.type === 'succeeded'));
});

test('File delivery needs a valid final response even if the draft is readable', async (t) => {
  const f = await fixture(t, async ({ run }) => {
    await writeFile(join(run.outDir, 'draft.txt'), 'draft');
    return run.instruction;
  });
  for (const [instruction, status] of [
    ['无法完成，缺审批', 'failed'],
    ['{"error":"审批未通过"}', 'failed'],
    ['{"blocked":"审批"}', 'blocked'],
    ['```json\n{"blocked":{"reason":"审批"}}\n```', 'blocked'],
    ['{}', 'succeeded'],
  ]) {
    const r = await f.wait(await f.submit({ instruction, output: { files: [{ name: 'draft.txt' }] } }));
    assert.equal(r.status, status, instruction);
    assert.equal(r.files.length, 1);
    if (status !== 'succeeded') assert.ok(!r.events.some((e) => e.type === 'succeeded'));
  }
});

test('Cancellation and evidence respect pending and conflicting once receipts across restart', async (t) => {
  const f = await fixture(
    t,
    (o) =>
      new Promise((_, reject) =>
        o.signal.addEventListener('abort', () => reject(Object.assign(Error(), { code: 'AI_AGENT_INTERRUPTED' }))),
      ),
  );
  const r = await f.submit();
  await f.wait(r, () => f.calls.length);
  const ref = { runId: r.runId, key: 'checkout', input: 1 };
  assert.equal((await f.call('operation', ref)).state, 'reserved');
  await f.call('cancel', r);
  assert.equal((await f.wait(r)).status, 'unknown');
  await f.restart();
  const evidence = (outcome) => f.call('evidence', { runId: r.runId, note: 'checked', outcome });
  assert.equal((await evidence('not_completed')).resolution, undefined);
  await assert.rejects(f.submit(), { code: 'AI_SESSION_BUSY' });
  await assert.rejects(f.call('operation', { ...ref, receipt: { state: 'pending' } }), { code: 'AI_AGENT_UNKNOWN' });
  assert.equal((await f.call('operation', ref)).state, 'pending');
  await f.call('operation', { ...ref, receipt: { state: 'completed', id: 123 } });
  assert.equal((await evidence('not_completed')).resolution, undefined);
  await assert.rejects(f.submit(), { code: 'AI_SESSION_BUSY' });
  const resolved = await evidence('completed');
  assert.equal(resolved.resolution.kind, 'verified');
  assert.equal(resolved.status, 'unknown');
  assert.equal((await f.call('operation', ref)).state, 'done');
});

test('Unknown tool outcome cannot lead to repair or success', async (t) => {
  const f = await fixture(t, async (o) => {
    o.emit('tool', { type: 'commandExecution', id: 'tool', status: 'inProgress' });
    return '{}';
  });
  const r = await f.wait(await f.submit());
  assert.equal(r.status, 'unknown');
  assert.equal(f.calls.length, 1);
});

test('Missing required material reports what to restore before native execution', async (t) => {
  const gate = Promise.withResolvers();
  const f = await fixture(t, async () => {
    await gate.promise;
    return '{"text":"ready"}';
  });
  const first = await f.submit();
  await f.wait(first, () => f.calls.length);
  const s = await f.call('create');
  const path = join(f.root, 'source.txt');
  await writeFile(path, 'draft');
  const second = await f.submit({ sessionId: s.sessionId, materials: [{ path: 'source.txt' }] });
  await rm(path);
  gate.resolve();
  const r = await f.wait(second);
  assert.equal(r.status, 'blocked');
  assert.deepEqual(r.missingMaterials, ['source.txt']);
  assert.ok(r.progress);
  assert.match(r.needed, /source.txt/);
  assert.equal(f.calls.length, 1);
});

test('Reject conflicting configuration and invalid required data before dispatch', async (t) => {
  const f = await fixture(t);
  for (const opts of [
    { limited: true, ksf: true },
    { limited: true, readOnly: false },
    { mode: 'reference', readOnly: false },
  ])
    await assert.rejects(f.call('create', opts));
  for (const base64 of ['!!!!', 'YQ==###', 'x']) await assert.rejects(f.submit({ materials: [{ base64 }] }));
  const r = await f.wait(
    await f.submit({ materials: [{ base64: '!!!!', name: 'bad', optional: true }, { base64: 'YQ==' }] }),
  );
  assert.deepEqual(r.missingMaterials, ['bad']);
  assert.equal(f.calls.length, 1);
});

test('Steer the same correction, retain sandbox and sum usage over both turns', async (t) => {
  const gate = Promise.withResolvers();
  const f = await fixture(t, async (o) => {
    o.emit('usage', { totalTokens: o.run.issues ? 20 : 100, inputTokens: 10 });
    if (!o.run.issues) return '{}';
    await gate.promise;
    return '{"text":"ok"}';
  });
  const r = await f.submit();
  await f.wait(r, (x) => x.correction === 1);
  const reply = await f.call('steer', { runId: r.runId, text: 'only fix the format' });
  assert.equal(reply.runId, r.runId);
  await assert.rejects(f.call('operation', { runId: r.runId, key: 'no-replay', input: 5 }));
  assert.equal(f.calls.at(-1).run.network, false);
  assert.equal(f.calls.at(-1).session.limited, true);
  gate.resolve();
  assert.equal((await f.wait(r)).status, 'succeeded');
  const review = await f.ai.agentReview({ runId: r.runId });
  assert.equal(review.usage.totalTokens, 120);
  assert.equal(review.usage.inputTokens, 20);
  assert.ok(review.events.some((e) => e.type === 'steer'));
});

test('Permission questions disallow accepting native sandbox expansion', async (t) => {
  const f = await fixture(t, async (o) => {
    o.emit('permission', { method: 'item/fileChange/requestApproval', reason: 'test' });
    const answers = await new Promise((resolve) => {
      o.reply = resolve;
    });
    return JSON.stringify({ text: answers.permission.answers[0] });
  });
  const r = await f.wait(await f.submit({ interactive: true }), (x) => x.question);
  assert.equal(r.question.kind, 'permission');
  const answer = (permission) => f.call('answer', { id: r.question.id, runId: r.runId, answers: { permission } });
  await assert.rejects(answer('accept'));
  await answer('decline');
  assert.equal((await f.wait(r)).text, 'decline');
});

test('Timeout wins before late delivery, no retry and validated partials survive', async (t) => {
  const f = await fixture(t, async (o) => {
    await new Promise((resolve) => o.signal.addEventListener('abort', resolve, { once: true }));
    return '{"text":"late"}';
  });
  const r = await f.wait(await f.submit({ timeoutMs: 100, corrections: 3 }));
  assert.equal(r.status, 'failed');
  assert.equal(r.stopReason, 'timeout');
  assert.equal(r.text, 'late');
  assert.equal(f.calls.length, 1);
});

test('Expiration of tool details does not delete unresolved evidence or artifacts', async (t) => {
  const f = await fixture(t, async (o) => {
    o.emit('tool', { id: 'op', type: 'commandExecution', status: 'inProgress' });
    await writeFile(join(o.run.outDir, 'part.txt'), 'part');
    throw Error('lost');
  });
  const r = await f.wait(await f.submit({ output: { files: [{ name: 'part.txt' }] } }));
  t.mock.timers.enable({ apis: ['Date'], now: r.finishedAt + 31 * 86400000 });
  await f.restart();
  assert.equal((await f.call('get', r)).status, 'unknown');
  await assert.rejects(readFile(join(f.calls[0].run.dir, 'detail.jsonl')), { code: 'ENOENT' });
  assert.ok((await f.call('events', r)).events.some((e) => e.type === 'tool'));
  assert.equal((await f.call('read', { runId: r.runId, name: 'part.txt' })).size, 4);
});

test('A slow batch copy retains all parts until successful application acknowledgement', async (t) => {
  const { agentClient } = await import('../../applications/sdk/src/ai-agent.ts');
  const f = await fixture(t, async ({ run }) => {
    for (const name of ['a', 'b']) await writeFile(join(run.outDir, name), name);
    return '{}';
  });
  const client = agentClient((_, action, input) => f.call(action, input));
  const { runId, expiresAt } = await f.wait(await f.submit({ output: { files: [{ name: 'a' }, { name: 'b' }] } }));
  t.mock.timers.enable({ apis: ['Date'], now: expiresAt - 5000 });
  const saved = [];
  const names = await client.copyFiles(runId, async (name, bytes) => {
    assert.equal(Buffer.from(bytes).toString(), name);
    saved.push(name);
    t.mock.timers.tick(16 * 60000);
  });
  assert.deepEqual(saved, ['a', 'b']);
  assert.ok((await client.ack(runId, names)).acceptedAt);
});

test('Unconfirmed app actions block automatic correction and a nominal successful result', async (t) => {
  const gate = Promise.withResolvers();
  const f = await fixture(t, async () => {
    await gate.promise;
    return '{"text":"ready"}';
  });
  const r = await f.submit();
  await f.wait(r, () => f.calls.length);
  const ref = { runId: r.runId, key: 'charge', input: 42 };
  await f.call('operation', ref);
  gate.resolve();
  assert.equal((await f.wait(r)).status, 'unknown');
  assert.equal(f.calls.length, 1);
  await f.call('operation', { ...ref, receipt: { state: 'not_completed' } });
  const evidence = (outcome) => f.call('evidence', { runId: r.runId, note: 'checked', outcome });
  assert.equal((await evidence('completed')).resolution, undefined);
  assert.equal((await evidence('not_completed')).resolution.kind, 'verified');
});

test('Timeout between completed turn and repair cannot dispatch a new turn', async (t) => {
  const f = await fixture(t, async (o) => {
    o.onClose = () =>
      o.signal.aborted
        ? undefined
        : new Promise((resolve) => o.signal.addEventListener('abort', resolve, { once: true }));
    return '{}';
  });
  const r = await f.wait(await f.submit({ timeoutMs: 250, corrections: 2 }));
  assert.equal(r.status, 'failed');
  assert.equal(r.stopReason, 'timeout');
  assert.equal(f.calls.length, 1);
  assert.ok(!r.events.some((e) => e.type === 'repair'));
});

test('Concurrent release cannot remove a batch another window is still saving', async (t) => {
  const { agentClient } = await import('../../applications/sdk/src/ai-agent.ts');
  const f = await fixture(t, async ({ run }) => {
    for (const name of ['a', 'b']) await writeFile(join(run.outDir, name), name);
    return '{}';
  });
  const client = agentClient((_, action, input) => f.call(action, input));
  const { runId } = await f.wait(await f.submit({ output: { files: [{ name: 'a' }, { name: 'b' }] } }));
  const names = await client.copyFiles(runId, async (name, bytes) => {
    assert.equal(Buffer.from(bytes).toString(), name);
    if (name === 'a') {
      await client.ack(runId, undefined, true);
      await f.restart();
    }
  });
  assert.deepEqual(names, ['a', 'b']);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 3601000 });
  await f.restart();
  await assert.rejects(client.readFile(runId, 'b'));
});

test('Reopening an archived session survives restart even when the first dispatch is blocked', async (t) => {
  const f = await fixture(t);
  await f.call('archive', { sessionId: f.sessionId });
  await f.ai.pauseDispatch();
  await assert.rejects(f.submit(), { code: 'AI_SERVICE_STOPPING' });
  f.ai.resumeDispatch();
  await f.ai.controlDispatch(true, (await f.ai.activity({})).dispatchVersion);
  await writeFile(join(f.root, 'input.txt'), 'x');
  const r = await f.submit({ materials: [{ path: 'input.txt' }] });
  await rm(join(f.root, 'input.txt'));
  await f.ai.controlDispatch(false, (await f.ai.activity({})).dispatchVersion);
  assert.equal((await f.wait(r)).status, 'blocked');
  assert.equal((await f.call('list'))[0].archived, false);
  await f.restart();
  assert.equal((await f.call('list'))[0].archived, false);
});

test('An operation cannot start on a provisional success while the native writer closes', async (t) => {
  const closing = Promise.withResolvers(),
    release = Promise.withResolvers();
  const f = await fixture(t, async (o) => {
    o.onClose = () => {
      closing.resolve();
      return release.promise;
    };
    return '{"text":"done"}';
  });
  const r = await f.submit();
  await f.wait(r, () => f.calls[0]?.run.finishedAt);
  await closing.promise;
  try {
    assert.equal((await f.call('get', r)).status, 'running');
    await assert.rejects(f.call('operation', { runId: r.runId, key: 'late', input: 123 }));
  } finally {
    release.resolve();
  }
  assert.equal((await f.wait(r)).status, 'succeeded');
});

test('Single-field output instructions remain exact on retry and reject extra text', async (t) => {
  const prompts = [];
  const f = await fixture(t, async (_, prompt) => {
    prompts.push(prompt);
    return prompts.length === 1 ? '{"text":"109","json":109}' : '{"json":109}';
  });
  const done = await f.wait(await f.submit({ output: { json: { type: 'integer' } } }));
  assert.equal(done.json, 109);
  assert.equal(done.status, 'succeeded');
  assert.equal(prompts.length, 2);
  for (const prompt of prompts) assert.match(prompt, /顶层字段仅有 json。/);
});

test('unresolved receipt cannot advance a run or suppress later reconciliation', async (t) => {
  const { agentClient } = await import('../../applications/sdk/src/ai-agent.ts');
  let finish;
  const f = await fixture(t, () => new Promise((resolve) => (finish = resolve)));
  const agent = agentClient((_, ...args) => f.call(...args));
  const r = await f.submit();
  await f.wait(r, () => !!finish);
  let count = 0;
  const submit = () =>
    agent.once(r.runId, 'invoice', {}, async () => {
      count++;
      return false;
    });
  try {
    await assert.rejects(submit(), { code: 'AI_AGENT_UNKNOWN' });
  } finally {
    finish('{"text":"ok"}');
  }
  assert.equal((await f.wait(r)).status, 'unknown');
  await f.restart();
  await assert.rejects(submit(), { code: 'AI_AGENT_UNKNOWN' });
  for (const receipt of [
    '',
    '   ',
    false,
    true,
    {},
    [],
    { ok: false },
    { id: 'x', ok: false },
    { error: 'failed' },
    { state: 'completed', success: false },
    { status: 'failed', ok: true },
    { status: 'processing' },
    { state: 'queued' },
    { state: 'unexpected' },
    { state: 'done', status: 'processing' },
    { status: null },
  ])
    await assert.rejects(agent.reconcileOperation(r.runId, 'invoice', {}, receipt), { code: 'AI_AGENT_UNKNOWN' });
  await agent.reconcileOperation(r.runId, 'invoice', {}, { status: 'failed' });
  assert.deepEqual(await submit(), { status: 'failed' });
  assert.equal(count, 1);
  assert.equal((await agent.evidence(r.runId, 'not_completed', 'checked')).resolution.kind, 'verified');
});

test('stale grant editor cannot overwrite a change or restore revoked access', async (t) => {
  const f = await fixture(t);
  const admin = (input) => f.ai.agentAdmin(input);
  const [g] = await admin({ action: 'list' });
  const edit = { action: 'grant', appId, connectionId: 'cli', allow: true, ifMatch: g.revision };
  await admin({ ...edit, appId: 'other', ifMatch: null });
  const [changed] = (await admin({ ...edit, write: true })).filter((x) => x.appId === appId);
  const conflict = { code: 'AI_AGENT_GRANT_CONFLICT' };
  await assert.rejects(admin(edit), conflict);
  await admin({ ...edit, allow: false, ifMatch: changed.revision });
  await assert.rejects(admin({ ...edit, ifMatch: changed.revision }), conflict);
  await assert.rejects(admin({ ...edit, ifMatch: undefined }), conflict);
  assert.deepEqual(
    (await admin({ action: 'list' })).map((x) => x.appId),
    ['other'],
  );
});

test('Agent discovery only reports caller grants and requires a usable plan', async (t) => {
  const f = await fixture(t);
  await f.grant({ allow: true });
  await assert.rejects(f.call('create'), /写入工作区、联网/);
  await f.call('create', { readOnly: true, network: false, ksf: false });
  const { items, revision } = await f.ai.config('connections');
  await f.ai.config('connections', { revision, items: [...items, { ...items[0], id: 'second', enabled: false }] });
  await f.grant({ allow: true, connectionId: 'second' });
  assert.deepEqual(await f.ai.agent({ appId: 'other' }, 'describe'), []);
  const [first, second] = await f.call('describe');
  assert.deepEqual(first, {
    connectionId: 'cli',
    write: false,
    network: false,
    ksf: false,
    desktop: false,
    available: true,
    profileIds: ['base'],
    limits: [{ profileId: 'base', instructionBytes: 4096, responseBytes: 4096 }],
  });
  assert.equal(second.available, false);
  assert.match(second.reason, /停用/);
  assert.equal((await f.call('create', { readOnly: true, network: false, ksf: false })).connectionId, 'cli');
  await assert.rejects(f.call('create', { connectionId: 'second' }), /停用/);
  const profiles = await f.ai.config('profiles');
  await f.ai.config('profiles', { revision: profiles.revision, items: [] });
  await assert.rejects(f.call('create'), { code: 'AI_PROFILE_UNAVAILABLE' });
});

test('Agent checks actual run permissions after a downgrade and still allows delivery', async (t) => {
  const gate = Promise.withResolvers();
  const f = await fixture(t, async (o) => {
    await writeFile(join(o.run.outDir, 'ok.txt'), 'ok');
    await gate.promise;
    return '{}';
  });
  const reduced = { readOnly: true, network: false, output: { files: [{ name: 'ok.txt' }] } };
  const first = await f.submit(reduced);
  try {
    await f.wait(first, () => f.calls.length);
    await f.grant({ allow: true });
    assert.equal((await f.call('get', first)).status, 'running');
    await f.call('steer', { runId: first.runId, text: 'keep going' });
  } finally {
    gate.resolve();
  }
  const done = await f.wait(first);
  assert.equal(done.status, 'succeeded');
  assert.equal((await f.call('read', { runId: first.runId, name: 'ok.txt' })).size, 2);
  assert.equal((await f.call('events', first)).finished, true);
  await assert.rejects(f.submit(), { code: 'AI_AGENT_PERMISSION' });
  assert.equal((await f.wait(await f.submit(reduced))).status, 'succeeded');
  await f.grant({ allow: false });
  await assert.rejects(f.call('read', { runId: first.runId, name: 'ok.txt' }), { code: 'AI_AGENT_PERMISSION' });
  await assert.rejects(f.submit(reduced), { code: 'AI_AGENT_PERMISSION' });
});

test('Agent uses client model defaults and lets each request override both', async (t) => {
  const { createAIClient } = await import('../../applications/sdk/src/ai-tasks.ts');
  const f = await fixture(t);
  const { items, revision } = await f.ai.config('profiles');
  await f.ai.config('profiles', {
    revision,
    items: [
      { ...items[0], model: 'one', reasoningEffort: 'low' },
      { ...items[0], id: 'other', model: 'two' },
    ],
  });
  const agent = createAIClient(
    { services: { call: (_, m, args) => f.call(...args) } },
    { model: 'two', reasoningEffort: 'high' },
  ).agent;
  const input = { sessionId: f.sessionId, instruction: 'demo' };
  await f.wait(await agent.submit(input));
  await f.wait(await agent.submit({ ...input, model: 'one', reasoningEffort: 'medium' }));
  assert.deepEqual(
    f.calls.map(({ profile: p }) => [p.model, p.reasoningEffort]),
    [
      ['two', 'high'],
      ['one', 'medium'],
    ],
  );
  await assert.rejects(agent.submit({ ...input, model: 'absent' }));
});

test('Agent settlement is distinct from acceptance and retained files survive the seventh day', async (t) => {
  const f = await fixture(t, async (o) => {
    await writeFile(join(o.run.outDir, 'x'), 'x');
    return '{}';
  });
  const input = { output: { files: [{ name: 'x' }] } };
  const first = await f.wait(await f.submit(input));
  const discarded = await f.call('ack', { runId: first.runId, discard: true });
  assert.ok(discarded.settledAt && !discarded.acceptedAt);
  await assert.rejects(f.call('ack', { runId: first.runId }), /不同/);
  const { runId } = await f.wait(await f.submit(input));
  const ack = await f.call('ack', { runId });
  const keep = await f.call('retain', { runId, days: 60 });
  assert.ok(ack.acceptedAt && keep.version > ack.version && keep.files[0].expiresAt > ack.files[0].expiresAt);
  assert.equal(keep.files[0].expiresAt, keep.expiresAt);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 8 * 86400000 });
  await f.restart();
  assert.equal((await f.call('read', { runId, name: 'x' })).size, 1);
  await assert.rejects(f.call('read', { runId: first.runId, name: 'x' }));
});

test('Legacy sessions use only the original recorded connection, ambiguous origins require a new session', async (t) => {
  const f = await fixture(t);
  await f.wait(await f.submit());
  const empty = await f.call('create');
  const mixed = await f.call('create');
  const one = await f.wait(await f.submit({ sessionId: mixed.sessionId }));
  await f.wait(await f.submit({ sessionId: mixed.sessionId }));
  const oldRun = join(f.root, '.agents/runtime-data/ai/agents', mixed.sessionId, one.runId, 'run.json');
  const data = JSON.parse(await readFile(oldRun, 'utf8'));
  data.connection.id = 'old-connection';
  await writeFile(oldRun, JSON.stringify(data));
  for (const id of [f.sessionId, empty.sessionId, mixed.sessionId]) {
    const file = join(f.root, '.agents/runtime-data/ai/agents', id, 'session.json');
    const s = JSON.parse(await readFile(file, 'utf8'));
    delete s.connectionId;
    await writeFile(file, JSON.stringify(s));
  }
  await f.restart();
  const sessions = await f.call('list');
  assert.equal(sessions.find((s) => s.sessionId === empty.sessionId).needsNewSession, true);
  await assert.rejects(f.submit({ sessionId: empty.sessionId }), /新建会话/);
  await assert.rejects(f.submit({ sessionId: mixed.sessionId }), /新建会话/);
  assert.equal(sessions.find((s) => s.sessionId === f.sessionId).connectionId, 'cli');
  assert.equal((await f.wait(await f.submit())).status, 'succeeded');
});

test('Agent rejects lossy inline JSON and files, corrects once, and preserves string IDs', async (t) => {
  const bad = ['{"n":1,"\\u006e":2}', '{"n":9007199254740993}'];
  let calls = 0;
  const f = await fixture(t, async ({ run }) => {
    const raw = bad[calls++] ?? '{"n":"9007199254740993"}';
    await writeFile(join(run.outDir, 'x.json'), raw);
    return '{"json":' + raw + '}';
  });
  const output = { json: { type: 'object' }, files: [{ name: 'x.json' }] };
  const rejected = await f.wait(await f.submit({ output, corrections: 0 }));
  assert.equal(rejected.status, 'failed');
  assert.equal(rejected.json, undefined);
  assert.equal(rejected.files.length, 0);
  const fixed = await f.wait(await f.submit({ output }));
  assert.equal(fixed.status, 'succeeded');
  assert.equal(calls, 3);
  assert.deepEqual(fixed.json, { n: '9007199254740993' });
  assert.equal(fixed.files.length, 1);
});

test('Agent grants track environment changes and permit revoking deleted connections', async (t) => {
  const f = await fixture(t);
  const {
    items: [conn],
  } = await f.ai.config('connections');
  const set = (revision, ...items) => f.ai.config('connections', { revision, items });
  await set(1, { ...conn, concurrency: 2 });
  assert.equal((await f.call('describe'))[0].available, true);
  await set(2, { ...conn, codexHome: f.root });
  assert.equal((await f.call('describe'))[0].available, false);
  await assert.rejects(f.submit(), { code: 'AI_AGENT_PERMISSION' });
  await f.grant({ allow: true, write: true, network: true });
  assert.equal((await f.call('list'))[0].needsNewSession, true);
  await assert.rejects(f.submit(), { code: 'AI_AGENT_PERMISSION' });
  await f.call('create');
  await set(3);
  await set(4, { ...conn, codexHome: f.root });
  assert.equal((await f.call('describe'))[0].available, false);
  await set(5);
  await f.grant({ allow: false });
  await f.restart();
  assert.deepEqual(await f.call('describe'), []);
});

test('ordinary and Agent jobs rotate across apps and share activity counts, usage and stop versions', async (t) => {
  const entered = Promise.withResolvers(),
    release = Promise.withResolvers();
  const f = await fixture(t, async ({ emit }) => {
    emit('usage', { inputTokens: 150, outputTokens: 15, totalTokens: 165 });
    entered.resolve();
    await release.promise;
    return '{"text":"done"}';
  });
  const app = { appId: 'other' };
  const hold = async (value) => f.ai.controlDispatch(value, (await f.ai.activity({})).dispatchVersion);
  await hold(true);
  const ordinary = (key) =>
    f.ai.submit(app, {
      contractVersion: 'ai-task-v1',
      profileId: 'base',
      idempotencyKey: key,
      instruction: 'generate',
      inputs: [],
      outputSpec: { format: 'text' },
    });
  const first = await ordinary('first');
  const second = await ordinary('second');
  const job = await f.submit();
  const next = await f.submit({ sessionId: (await f.call('create')).sessionId });
  await hold(false);
  try {
    await entered.promise;
    assert.equal((await f.ai.get(app, first.aiTaskId)).status, 'succeeded');
    assert.equal((await f.ai.get(app, second.aiTaskId)).status, 'queued');
    const report = await f.ai.activity({});
    assert.equal(report.pools[0].running, 1);
    assert.equal(report.pools[0].queued, 2);
    const row = report.current.find((t) => t.id === 'agent-' + next.runId);
    await f.ai.monitorCancel(row.id, row.version);
  } finally {
    release.resolve();
  }
  assert.equal((await f.wait(job)).status, 'succeeded');
  assert.equal((await f.wait(next)).status, 'cancelled');
  assert.equal((await f.ai.activity({})).total.inputTokens, 150);
});

test('Agent enforces advertised profile bytes for UTF-8 instructions and response envelopes', async (t) => {
  const f = await fixture(t, async () => JSON.stringify({ text: 'z'.repeat(4300) }));
  await assert.rejects(f.submit({ instruction: '字'.repeat(1400) }), { code: 'AI_INPUT_TOO_LARGE' });
  const r = await f.wait(await f.submit({ instruction: 'z'.repeat(4096) }));
  assert.equal(r.status, 'failed');
  assert.equal(r.text, undefined);
  assert.equal(r.correction, 1);
});

test('Agent verifies just the requested chunk and hides internal digests', async (t) => {
  const bytes = Buffer.alloc(4 * 1024 * 1024, 65);
  const f = await fixture(t, async ({ run }) => {
    await writeFile(join(run.outDir, 'x.bin'), bytes);
    return '{}';
  });
  const r = await f.wait(await f.submit({ output: { files: [{ name: 'x.bin' }] } }));
  const ref = { runId: r.runId, name: 'x.bin' };
  assert.equal(r.files[0].chunks, undefined);
  const { agentClient } = await import('../../applications/sdk/src/ai-agent.ts');
  const agent = agentClient((_, ...args) => f.call(...args));
  assert.deepEqual(Buffer.from(await agent.readFile(r.runId, 'x.bin')), bytes);
  const offset = 384 * 1024;
  bytes[offset] = 66;
  await writeFile(join(f.calls[0].run.outDir, 'x.bin'), bytes);
  assert.equal((await f.call('read', ref)).size, bytes.length);
  await assert.rejects(f.call('read', { ...ref, offset }), /成果内容已变化/);
  await assert.rejects(f.call('read', { ...ref, offset: 1 }));
});

test('Worker registration precedes execution and an interrupted launch can be reviewed without replay', async (t) => {
  const f = await fixture(t);
  await f.ai.controlDispatch(true, (await f.ai.activity({})).dispatchVersion);
  const r = await f.submit();
  await f.ai.close();
  const runPath = (id) => join(f.root, '.agents/runtime-data/ai/agents', f.sessionId, id, 'run.json');
  const path = runPath(r.runId);
  const snapshot = JSON.parse(await readFile(path, 'utf8'));
  Object.assign(snapshot, { status: 'running', worker: crypto.randomUUID(), launchBarrier: 1, startedAt: Date.now() });
  await writeFile(path, JSON.stringify(snapshot));
  // process.execPath is intentionally not Codex. The real worker must reach the version
  // check and report a blocked Run, without credentials or a network request.
  const host = createAITaskService(f.root, { pollMs: 15 });
  t.after(() => host.close());
  const get = (id) => host.agent({ appId }, 'get', { runId: id });
  const finish = async (id) => {
    // Windows probes process identity via PowerShell (up to 10s) before checking the CLI.
    const deadline = Date.now() + (process.platform === 'win32' ? 30000 : 10000);
    while (Date.now() < deadline) {
      const result = await get(id);
      if (result.finishedAt) return result;
      await sleep(20);
    }
    assert.fail('worker failed to settle: ' + JSON.stringify(await get(id)));
  };
  try {
    const unknown = await finish(r.runId);
    assert.equal(unknown.status, 'unknown');
    assert.equal(unknown.closed, true);
    await host.agentReview({ runId: r.runId, resolve: true });
    const next = await host.agent({ appId }, 'submit', { sessionId: f.sessionId, instruction: 'version probe' });
    const done = await finish(next.runId);
    assert.equal(done.status, 'blocked', JSON.stringify(done));
    assert.match(done.error, /Codex 版本/);
    const record = JSON.parse(await readFile(runPath(next.runId), 'utf8'));
    assert.ok(record.pid && record.processStart && record.closed);
  } finally {
    await host.close();
  }
});

test('Legacy grants without a confirmed environment require explicit consent; history remains readable', async (t) => {
  const f = await fixture(t);
  const completed = await f.wait(await f.submit());
  await f.ai.close();
  const path = join(f.root, '.agents/runtime-data/ai/agents/grants.json');
  const grants = JSON.parse(await readFile(path, 'utf8'));
  delete grants[0].environment;
  await writeFile(path, JSON.stringify(grants));
  await f.restart();
  assert.equal((await f.call('describe'))[0].available, false);
  assert.equal((await f.call('get', { runId: completed.runId })).text, 'ok');
  await assert.rejects(f.submit(), { code: 'AI_AGENT_PERMISSION' });
});
