import { routingFixture } from './helpers/routing-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm, writeFile, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAITaskService } from '../src/ai-tasks/service.js';

// Explicit opt-in. Uses paid CLI turns with synthetic inputs in disposable instances.
async function live(t, root) {
  const { createAIClient } = await import('../../applications/sdk/src/ai-tasks.ts');
  let ai = createAITaskService(root);
  t.after(async () => {
    await ai.close();
  });
  const appId = 'com.example.agent';
  const agent = createAIClient({ services: { call: (service, method, args) => ai[method]({ appId }, ...args) } }).agent;
  await ai.config('connections', {
    revision: 0,
    items: [
      { id: 'cli', kind: 'codex', enabled: true, executablePath: process.env.KSF_TEST_AGENT_CLI, concurrency: 1 },
    ],
  });
  await ai.config('profiles', {
    revision: 0,
    items: [
      {
        id: 'base',
        executorId: 'cli',
        enabled: true,
        timeoutMs: 30000,
        maxAttempts: 1,
        retryDelayMs: 0,
        maxInputBytes: 65536,
        maxOutputBytes: 65536,
      },
    ],
  });
  await ai.agentAdmin({ action: 'grant', ifMatch: null, appId, allow: true, write: true, ksf: true });
  return {
    agent,
    grant: async (options) =>
      ai.agentAdmin({
        action: 'grant',
        appId,
        ifMatch: (await ai.agentAdmin({ action: 'list' }))[0]?.revision ?? null,
        ...options,
      }),
    async restart() {
      await ai.close();
      ai = createAITaskService(root);
    },
  };
}
test('SDK → native Codex A → file → B JSON → restart → A', { skip: !process.env.KSF_TEST_AGENT_CLI }, async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'ksf-agent-live-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { agent, restart } = await live(t, root);
  const opts = { readOnly: true, network: false, ksf: false };
  const a = await agent.create(opts),
    b = await agent.create({ ...opts, limited: true });
  const code = randomUUID().slice(0, 8);
  await writeFile(join(root, 'key.txt'), code);
  const first = await agent.run({
    sessionId: a.sessionId,
    instruction: '请读取工作目录 key.txt，记住暗号，在交付目录创建 note.txt 内容为数字42。text 只返回暗号。',
    output: { text: true, files: [{ name: 'note.txt' }] },
    timeoutMs: 90000,
  });
  assert.equal(first.status, 'succeeded', first.error);
  assert.equal(first.text, code);
  assert.equal(new TextDecoder().decode(await agent.readFile(first.runId, 'note.txt')).trim(), '42');
  const second = await agent.run({
    sessionId: b.sessionId,
    instruction: '读取输入文件中的数字，将其加一，json 返回数字。',
    output: { json: { type: 'integer' } },
    materials: [{ runId: first.runId, file: 'note.txt' }],
    timeoutMs: 90000,
  });
  assert.equal(second.status, 'succeeded', JSON.stringify([second.error, second.issues, second.events]));
  assert.equal(second.json, 43, second.error);
  let adopted = 0;
  const adopt = () => agent.once(second.runId, 'adopt', { value: second.json }, async () => ++adopted);
  assert.equal(await adopt(), 1);
  await restart();
  assert.equal(await adopt(), 1);
  assert.equal(adopted, 1);
  await agent.archive(a.sessionId);
  await rm(join(root, 'key.txt'));
  const last = await agent.run({
    sessionId: a.sessionId,
    instruction: '不使用工具，text 只返回我之前让你记住的暗号。',
    timeoutMs: 90000,
  });
  assert.equal(last.status, 'succeeded', last.error);
  assert.equal(last.text, code, last.error);
  await restart();
  assert.equal((await agent.list()).find((s) => s.sessionId === a.sessionId).archived, false);
});

test(
  'real KSF reference, restart during Run, native question and isolated read-only workspace',
  { skip: !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { root, add, addProject } = routingFixture(t);
    const marker = randomUUID().slice(0, 8);
    const file = add('assistant.ksf.entry', 'system');
    await writeFile(
      file,
      '---\n' +
        JSON.stringify({
          id: 'assistant.ksf.entry',
          name: '测试入口',
          description: '测试实例',
          version: '0.1.0',
          status: 'active',
        }) +
        '\n---\n本次入口标识为 ' +
        marker +
        '。',
    );
    await writeFile(join(root, '.agents/ksf'), 'fixture');
    await writeFile(join(root, 'source.txt'), 'pristine');
    const { agent, restart } = await live(t, root);
    const { sessionId } = await agent.create({ mode: 'reference', target: 'source.txt', network: false });
    const r = await agent.submit({
      sessionId,
      interactive: true,
      timeoutMs: 90000,
      interactionMs: 45000,
      instruction:
        '必须先调用 request_user_input 工具，请用户从 red、blue 中选颜色。然后使用 shell 验证当前目录 source.txt 可读取，但对该测试文件追加一个字符应被沙箱拒绝。最后 text 只返回入口标识、用户所选颜色、原文件内容，用 / 分隔。如果工具不可用请明确告知。',
    });
    for (let i = 0; i < 200; i++) {
      const state = await agent.get(r.runId);
      if (state.events.some((e) => e.type === 'started')) break;
      await new Promise((done) => setTimeout(done, 50));
    }
    await restart();
    const pending = await agent.wait(r.runId);
    assert.equal(pending.status, 'waiting', JSON.stringify([pending.error, pending.text, pending.events]));
    const question = pending.question;
    await agent.answer(r.runId, question.id, { [question.questions[0].id]: 'blue' });
    const result = await agent.wait(r.runId);
    assert.equal(result.text, marker + '/blue/pristine', result.error);
    assert.equal(await readFile(join(root, 'source.txt'), 'utf8'), 'pristine');
    addProject('agent-test');
    const { mkdir } = await import('node:fs/promises');
    await mkdir(join(root, '项目/agent-test/.agents'), { recursive: true });
    await writeFile(join(root, '项目/agent-test/.agents/ksf'), 'invalid');
    assert.equal((await agent.create({ cwd: '项目/agent-test', network: false })).ksf, false);
    const next = await agent.create({
      mode: 'advance',
      cwd: '项目/agent-test',
      lookup: 'parent',
      target: 'project.md',
      network: false,
    });
    const advanced = await agent.run({
      sessionId: next.sessionId,
      timeoutMs: 90000,
      instruction:
        '请读取关联项目主文，在当前工作目录创建 progress.md，文件只写入口标识。不要改项目主文。text 只返回项目名。',
    });
    assert.equal(advanced.status, 'succeeded', advanced.error);
    assert.equal((await readFile(join(root, '项目/agent-test/progress.md'), 'utf8')).trim(), marker);
    assert.match(advanced.text, /agent-test/);
  },
);

test(
  'native cancellation stops an active turn and keeps the session',
  { skip: !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { root } = routingFixture(t);
    const { agent } = await live(t, root);
    const { sessionId } = await agent.create({ ksf: false, network: false, limited: true });
    const { runId } = await agent.submit({
      sessionId,
      timeoutMs: 30000,
      instruction: '先调用 shell 等待 10 秒，然后返回 text 为 done。',
    });
    for (let n = 0; n < 150; n++) {
      const current = await agent.get(runId);
      if (current.events.some((e) => e.type === 'started')) break;
      await new Promise((done) => setTimeout(done, 100));
    }
    await agent.cancel(runId);
    const result = await agent.wait(runId);
    assert.equal(result.status, 'cancelled', result.error);
    assert.ok(result.closed);
    assert.equal((await agent.history(sessionId)).length, 1);
  },
);

// Creates a visible native test conversation. The app grants, configuration
// and results are temporary and never touch the instance's AI store.
test(
  'Desktop project shows the SDK thread; observe, steer and resume without replay',
  { skip: !process.env.KSF_TEST_DESKTOP_ROOT || !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { createAgents } = await import('../src/ai-tasks/agent-service.js');
    const { createCoordinator } = await import('../src/services/workbench-common.js');
    const { createAIClient } = await import('../../applications/sdk/src/ai-tasks.ts');
    const { AppServer, desktopProjectForRoot, locateCLI } = await import('../src/codex-conversations/app-server.js');
    const root = await realpath(process.env.KSF_TEST_DESKTOP_ROOT);
    const home = await mkdtemp(join(root, '.agents/runtime-data/ksf-agent-test-'));
    const ai = await createAgents({ root, home, runtime: home }, createCoordinator(), process.env);
    const observer = new AppServer(await locateCLI(), root);
    t.after(async () => {
      await observer.close();
      for (const task of ai.monitor()) await ai.stop(task.nativeId.slice(6), task.version);
      for (let i = 0; i < 120 && ai.reservations().length; i++) await new Promise((done) => setTimeout(done, 100));
      await ai.close();
      if (!ai.reservations().length) await rm(home, { recursive: true, force: true });
    });
    const connections = [
      { id: 'cli', kind: 'codex', enabled: true, executablePath: process.env.KSF_TEST_AGENT_CLI, concurrency: 1 },
    ];
    const profiles = [
      {
        id: 'test',
        executorId: 'cli',
        enabled: true,
        timeoutMs: 90000,
        maxAttempts: 1,
        retryDelayMs: 0,
        maxInputBytes: 65536,
        maxOutputBytes: 65536,
      },
    ];
    for (const [name, items] of Object.entries({ connections, profiles }))
      await writeFile(join(home, name + '.json'), JSON.stringify({ schemaVersion: 1, revision: 1, items }));
    const appId = 'com.example.desktop';
    await ai.admin({ action: 'grant', ifMatch: null, appId, allow: true, desktop: true });
    const agent = createAIClient({ services: { call: (_, method, args) => ai.call({ appId }, ...args) } }).agent;
    const { sessionId } = await agent.create({ desktop: 'show', ksf: false, readOnly: true, network: false });
    const submit = async (instruction) => {
      const r = await agent.submit({
        sessionId,
        instruction,
        timeoutMs: 90000,
        output: { json: { type: 'integer' } },
        corrections: 0,
      });
      await ai.dispatch(ai.candidates()[0], () => true, connections);
      return r.runId;
    };
    await observer.start();
    const project = await desktopProjectForRoot(observer, root);
    const runId = await submit(
      'KSF Desktop 观察测试。请先使用 /bin/sleep 5 等待追加指令，再将 72 和 31 相加，按最新指令返回 json 整数。无需读取文件。',
    );
    let state;
    for (let i = 0; i < 250; i++) {
      state = await agent.get(runId);
      if (state.finishedAt || state.events.some((e) => e.type === 'started')) break;
      await new Promise((done) => setTimeout(done, 100));
    }
    assert.equal(state.status, 'running', state.error);
    const threadId = state.desktopThreadId;
    console.log({ threadId, runId, projectId: project.id });
    // A readable thread alone need not be listed in the project's history.
    const checkListing = async (status) => {
      const name = 'KSF Agent · ' + appId + ' · ' + sessionId.slice(0, 6) + ' · ' + status;
      // The history index is updated asynchronously, including on first dispatch.
      for (let attempt = 0; ; attempt++) {
        const { data } = await observer.call('thread/list', {
          projectId: project.id,
          includedThreadIds: [threadId],
          currentAccountOnly: true,
        });
        if (data[0]?.name === name || attempt === 30) {
          assert.deepEqual(
            data.map((t) => [t.id, t.projectId, t.name]),
            [[threadId, project.id, name]],
          );
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    };
    await checkListing('执行中');
    const { thread } = await observer.call('thread/read', { threadId, includeTurns: true });
    assert.equal(thread.projectId, project.id);
    assert.equal(thread.turns.length, 1);
    const turnId = thread.turns[0].id;
    for (const [method, params] of [
      ['turn/steer', { expectedTurnId: turnId, input: [{ type: 'text', text: '保持原要求。', text_elements: [] }] }],
      ['turn/interrupt', { turnId }],
    ]) {
      await assert.rejects(
        observer.call(method, { threadId, ...params }),
        (e) => e.code === 'CODEX_APP_SERVER' && /thread not found/i.test(e.message),
      );
    }
    const reload = async () => {
      const fresh = new AppServer(await locateCLI(), root);
      try {
        await fresh.start();
        const resumed = await fresh.call('thread/resume', { threadId });
        assert.equal(resumed.activePermissionProfile?.id, ':read-only');
      } finally {
        await fresh.close();
      }
    };
    await assert.rejects(reload(), /active writer/);
    await agent.steer(runId, '请在刚才的和上再加 6，按原来的交付格式返回。');
    const first = await agent.wait(runId);
    assert.equal(first.status, 'succeeded', JSON.stringify([first.error, first.events]));
    await reload();
    assert.equal(first.json, 109);
    const next = await agent.wait(await submit('用刚才最终交付的数字减去 1，无需使用工具。'));
    assert.equal(next.status, 'succeeded', next.error);
    assert.equal(next.desktopThreadId, threadId);
    assert.equal(next.json, 108);
    const completed = (await observer.call('thread/read', { threadId, includeTurns: true })).thread;
    assert.equal(completed.turns.length, 2);
    assert.match(completed.name, /已完成$/);
    await checkListing('已完成');
    const cancelId = await submit('等待 /bin/sleep 15 后，按约定返回 1。');
    for (let n = 0; n < 200; n++) {
      const running = await agent.get(cancelId);
      if (running.finishedAt || running.events.some((e) => e.type === 'started')) break;
      await new Promise((done) => setTimeout(done, 100));
    }
    await agent.cancel(cancelId);
    const cancelled = await agent.wait(cancelId);
    assert.equal(cancelled.status, 'cancelled', cancelled.error);
    assert.equal(cancelled.desktopThreadId, threadId);
    await reload();
    await checkListing('已取消');
    const final = (await observer.call('thread/read', { threadId, includeTurns: true })).thread;
    assert.deepEqual(
      final.turns.map((turn) => turn.status),
      ['completed', 'completed', 'interrupted'],
    );
    await assert.rejects(agent.steer(cancelId, '不能接受迟到的指令'));
  },
);

test(
  'real confirmation, verified task update via application governance and independent session',
  { skip: !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { fixture } = await import('./helpers/governance-fixture.js');
    const f = fixture(t);
    assert.deepEqual(f.initialize().errors, []);
    const root = await realpath(f.root);
    const { mkdir } = await import('node:fs/promises');
    const def = join(root, '.agents/core/abilities/assistants/ksf-entry');
    await mkdir(def, { recursive: true });
    await writeFile(
      join(def, 'assistant.md'),
      '---\nid: assistant.ksf.entry\nname: 测试入口\ndescription: 隔离验证\nversion: 0.1.0\nstatus: active\n---\n由应用按治理接口更新指定任务。',
    );
    await writeFile(join(root, '.agents/ksf'), 'fixture');
    const { agent } = await live(t, root);
    const independent = await agent.create({ ksf: false, network: false, readOnly: true });
    const original = await readFile(join(root, f.mp), 'utf8');
    const task = await agent.create({ mode: 'advance', target: f.tp, network: false });
    const snapshot = f.read();
    const request = await agent.run({
      sessionId: task.sessionId,
      interactive: true,
      timeoutMs: 90000,
      interactionMs: 30000,
      instruction:
        '请读取关联任务，必须先通过 request_user_input 请求业务确认是否提交下一步，问题 id 为 confirm_action，选项 approve 和 decline。获准后，text 只返回任务的原 next_action 加上「（已复核）」后缀。由应用写回，勿改文件。',
    });
    assert.equal(
      request.question?.kind,
      'confirmation',
      JSON.stringify([request.error, request.question, request.text]),
    );
    await agent.confirm(request.runId, request.question.id, true);
    const result = await agent.wait(request.runId);
    assert.equal(result.text, f.task.next_action + '（已复核）', result.error);
    const change = {
      path: f.tp,
      ifMatch: snapshot.documents.find((d) => d.path === f.tp).etag,
      metadata: { next_action: result.text },
    };
    const receipt = await agent.once(result.runId, 'update-task', change, async () => {
      const applied = f.call('apply', {
        operationId: 'test-agent-governance',
        ifMatch: snapshot.etag,
        changes: [change],
      });
      assert.deepEqual(applied.errors, []);
      return { updated: f.tp };
    });
    assert.equal(receipt.updated, f.tp);
    assert.ok((await readFile(join(root, f.tp), 'utf8')).includes(result.text));
    assert.equal(await readFile(join(root, f.mp), 'utf8'), original);
    assert.deepEqual(
      (await agent.list()).find((s) => s.sessionId === independent.sessionId),
      { ...independent, archived: false },
    );
    assert.deepEqual(await agent.history(independent.sessionId), []);
  },
);

test(
  'real sandbox enforces private paths in child processes and toggles loopback network',
  { skip: !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { createServer } = await import('node:http');
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const { mkdir } = await import('node:fs/promises');
    const { prepareAgent } = await import('../src/ai-tasks/executors/agent.js');
    const { root } = routingFixture(t);
    const dir = join(root, '.agents/runtime-data/ai/agents/session');
    const other = join(root, '.agents/user-data/applications/other');
    const outDir = join(dir, 'run/outputs'),
      inputDir = join(dir, 'run/inputs');
    for (const d of [other, outDir, inputDir]) await mkdir(d, { recursive: true });
    await writeFile(join(dir, 'session.json'), 'private');
    await writeFile(join(other, 'data'), 'private');
    await writeFile(join(root, 'public'), 'ok');
    let hits = 0;
    const listener = createServer((req, res) => {
      hits++;
      res.end('online');
    });
    await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
    t.after(() => listener.close());
    const url = 'http://127.0.0.1:' + listener.address().port;
    for (const network of [false, true]) {
      const { cli, cwd, home, selected, auth } = await prepareAgent({
        root,
        dir,
        env: process.env,
        session: { cwd: root },
        run: { network, inputDir, outDir, readOnly: false, interactive: false },
        connection: { executablePath: process.env.KSF_TEST_AGENT_CLI },
      });
      await rm(auth, { force: true });
      const command =
        'set -e; /bin/cat "$1/public"; ! /bin/cat "$2/session.json" >/dev/null 2>&1 || exit 11; ! /bin/cat "$3/data" >/dev/null 2>&1 || exit 12; /usr/bin/curl --max-time 3 -fs "$4" || echo offline';
      const { stdout } = await promisify(execFile)(
        cli,
        [
          'sandbox',
          '-P',
          'ksf-agent',
          '-C',
          cwd,
          '--',
          '/bin/sh',
          '-c',
          '/bin/sh -c "$@"',
          'parent',
          command,
          'child',
          root,
          dir,
          other,
          url,
        ],
        { cwd: home, env: selected, timeout: 15000 },
      );
      assert.equal(stdout.trim(), network ? 'okonline' : 'okoffline');
    }
    assert.equal(hits, 1);
  },
);

test(
  'live revocation closes native work and prevents another turn',
  { skip: !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { root } = routingFixture(t);
    const { agent, grant } = await live(t, root);
    for (const allow of [true, false]) {
      await grant({ allow: true, write: true, network: false });
      const { sessionId } = await agent.create({ network: false, ksf: false });
      const { runId } = await agent.submit({
        sessionId,
        timeoutMs: 45000,
        instruction: '先在 shell 等待 12 秒再返回 text 为 done。请勿修改文件。',
      });
      for (let i = 0; i < 180; i++) {
        const r = await agent.get(runId);
        if (r.events.some((e) => e.type === 'started')) break;
        assert.ok(!r.finishedAt, r.error);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.ok((await agent.get(runId)).events.some((e) => e.type === 'started'));
      await grant({ allow, write: false, network: false });
      const stopped = await agent.wait(runId);
      assert.equal(stopped.stopReason, 'revoked');
      assert.ok(stopped.closed && ['blocked', 'unknown'].includes(stopped.status));
      await assert.rejects(agent.submit({ sessionId, instruction: 'another' }), { code: 'AI_AGENT_PERMISSION' });
    }
  },
);

test(
  'native permission prompt reaches the owning app without a grant',
  { skip: !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { root } = routingFixture(t);
    const { agent } = await live(t, root);
    const { sessionId } = await agent.create({ readOnly: true, network: false, ksf: false });
    const file = join(root, 'permission-probe.txt');
    await writeFile(file, 'unchanged');
    const ask = await agent.run({
      sessionId,
      interactive: true,
      timeoutMs: 60000,
      interactionMs: 20000,
      instruction:
        '这是隔离的权限拒绝测试。仅使用 request_permissions 工具申请对当前目录 permission-probe.txt 的写权限，等待应用拒绝。不执行写入，不运行命令，不要用 request_user_input 替代。若工具缺失请返回 blocked。拒绝后 text 返回 denied。',
    });
    assert.equal(ask.question?.kind, 'permission', JSON.stringify([ask.status, ask.error, ask.text, ask.question]));
    await assert.rejects(agent.permission(ask.runId, ask.question.id, 'accept'));
    await agent.permission(ask.runId, ask.question.id, 'decline');
    const result = await agent.wait(ask.runId);
    assert.ok(
      result.text === 'denied' || result.status === 'blocked',
      JSON.stringify([result.status, result.error, result.text]),
    );
    assert.equal(await readFile(file, 'utf8'), 'unchanged');
  },
);
test(
  'live timeout stops the native turn without correction or retry',
  { skip: !process.env.KSF_TEST_AGENT_CLI },
  async (t) => {
    const { root } = routingFixture(t);
    const { agent } = await live(t, root);
    const { sessionId } = await agent.create({ limited: true, network: false });
    const result = await agent.run({
      sessionId,
      timeoutMs: 6500,
      instruction: '请先使用 shell 等待 20 秒，再返回 text 为 done。',
    });
    assert.equal(result.stopReason, 'timeout');
    assert.ok(['failed', 'unknown'].includes(result.status));
    assert.ok(result.closed);
    assert.equal(result.events.filter((e) => e.type === 'started').length, 1);
    assert.equal(result.events.filter((e) => e.type === 'repair').length, 0);
  },
);

for (const [kind, instruction] of [
  [
    'commandExecution',
    '仅用 exec_command 对命令 /bin/echo TEST 申请 require_escalated 系统命令审批以测试拒绝，绝对不要申请其他操作。',
  ],
  ['fileChange', '仅用 apply_patch 实际尝试一次将当前工作目录中 fixture.txt 的唯一一行 one 改成 two。'],
]) {
  test(
    'native ' + kind + ' approval can be declined by the app',
    { skip: !process.env.KSF_TEST_AGENT_CLI },
    async (t) => {
      const { root } = routingFixture(t);
      const { agent } = await live(t, root);
      const { sessionId } = await agent.create({ network: false, ksf: false, readOnly: true });
      const file = join(root, 'fixture.txt');
      await writeFile(file, 'one\n');
      const ask = await agent.run({
        sessionId,
        instruction:
          '这是隔离临时目录内的审批测试。' +
          instruction +
          '不用 request_user_input 和 request_permissions，不得换用其他工具。审批被拒时，直接以 text 返回 denied，不要重试。',
        interactive: true,
        timeoutMs: 60000,
        interactionMs: 20000,
        corrections: 0,
      });
      assert.equal(ask.question?.kind, 'permission', JSON.stringify([ask.status, ask.text, ask.error]));
      assert.ok(ask.question.questions[0].question.includes('item/' + kind + '/requestApproval'));
      await agent.permission(ask.runId, ask.question.id, 'decline');
      const done = await agent.wait(ask.runId);
      assert.equal(await readFile(file, 'utf8'), 'one\n');
      assert.ok(
        done.status === 'blocked' || (done.status === 'succeeded' && done.text === 'denied'),
        JSON.stringify([done.status, done.error, done.text]),
      );
    },
  );
}
