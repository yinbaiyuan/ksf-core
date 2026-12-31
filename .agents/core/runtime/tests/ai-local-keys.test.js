import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { createWorkbenchHTTP } from '../src/services/workbench-http.js';
import { samplePNG } from './helpers/image.js';

async function fixture(t, live = false, execute) {
  const root = await mkdtemp(join(tmpdir(), 'ksf-key-'));
  const imageBase64 = (await samplePNG()).toString('base64');
  const calls = [];
  const codex = {
    async execute({ task }) {
      calls.push(task);
      return task.request.outputSpec.format === 'image' ? { imageBase64 } : { text: 'OK' };
    },
  };
  const wb = createWorkbenchHTTP(root, {
    ai: {
      pollMs: 10,
      ...(!live
        ? { executors: { codex: execute ? { execute } : codex, agy: execute ? { execute } : codex } }
        : {}),
    },
  });
  const server = createServer((req, res) => {
    void wb.handle(
      req,
      new URL(req.url, 'http://localhost'),
      (status, data) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(data);
      },
      res,
    );
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port;
  t.after(async () => {
    await new Promise((r) => server.close(r));
    await wb.close();
    await rm(root, { recursive: true, force: true });
  });
  const base = {
    id: 'cli',
    kind: 'codex',
    executablePath: process.env.KSF_LOCAL_KEY_CLI || process.execPath,
    concurrency: 1,
    enabled: true,
  };
  await wb.ai.config('connections', {
    revision: 0,
    items: [
      base,
      { ...base, id: 'agy', kind: 'agy', executablePath: process.env.KSF_AGY_KEY_CLI || process.execPath },
    ],
  });
  const profile = {
    id: 'plan',
    executorId: 'cli',
    enabled: true,
    model: process.env.KSF_LOCAL_KEY_MODEL || 'test-model',
    maxAttempts: 1,
    retryDelayMs: 0,
    timeoutMs: 180000,
    imageTimeoutMs: 260000,
    maxInputBytes: 524288,
    maxOutputBytes: 65536,
  };
  await wb.ai.config('profiles', {
    revision: 0,
    items: [
      profile,
      {
        ...profile,
        id: 'gem',
        model: process.env.KSF_AGY_KEY_MODEL || 'gemini-low',
        executorId: 'agy',
        imageTimeoutMs: undefined,
      },
    ],
  });
  const session = (await (await fetch(url + '/api/workbench/session')).json()).data;
  const manage = async (input) => {
    const response = await fetch(url + '/api/ai/local-keys', {
      method: 'POST',
      headers: { origin: url, 'x-ksf-token': session.token, 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
    return response.json();
  };
  const options = (await manage({ action: 'list' })).data.options;
  assert.deepEqual(
    options.map((p) => p.profileId),
    ['plan', 'gem'],
  );
  const create = async (image) =>
    (await manage({ ...options[0], image, name: 'Demo', action: 'create' })).data;
  const request = async (secret, path, body, headers = {}) => {
    const response = await fetch(url + '/v1/' + path, {
      headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json', ...headers },
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
    });
    return { status: response.status, ...(await response.json()) };
  };
  return {
    options,
    root,
    wb,
    calls,
    manage,
    create,
    request,
    imageBase64,
    url,
    profile,
    model: profile.model,
  };
}
test('loopback API keys are scoped, one-time, revocable and support text and PNG', async (t) => {
  const { root, wb, calls, manage, create, request, imageBase64, url, profile, model } = await fixture(t);
  const result = await fetch(url + '/api/ai/local-keys', {
    method: 'POST',
    headers: { origin: url, 'content-type': 'application/json' },
    body: '{"action":"list"}',
  });
  assert.equal(result.status, 403);
  const a = await create(true),
    b = await create(false);
  assert.ok(a.secret && a.secret !== b.secret);
  const listed = JSON.stringify(await manage({ action: 'list' }));
  assert(!listed.includes(a.secret) && !listed.includes('"hash"'));
  assert(
    !(await readFile(join(root, '.agents/user-data/ai/local-api-keys.json'), 'utf8')).includes(a.secret),
  );
  assert.equal((await request('invalid', 'models')).status, 401);
  assert.equal((await request(a.secret, 'models', undefined, { origin: 'http://evil.invalid' })).status, 403);
  assert.equal((await request(a.secret, 'models')).data[0].id, model);
  const chat = {
    model,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Hello' }] }],
    stream: false,
  };
  const pic = {
    model,
    prompt: 'a synthetic card',
    aspect_ratio: '3:4',
    image: ['data:image/png;base64,' + imageBase64],
  };
  assert.equal((await request(a.secret, 'chat/completions', { ...chat, model: 'gemini-low' })).status, 403);
  assert.equal((await request(a.secret, 'chat/completions', { ...chat, stream: 1 })).status, 400);
  assert.equal((await request(b.secret, 'images/generations', pic)).status, 403);
  assert.equal(
    (await request(a.secret, 'images/generations', { ...pic, image: ['file:///etc/passwd'] })).status,
    400,
  );
  assert.equal(calls.length, 0);
  assert.equal((await request(a.secret, 'chat/completions', chat)).choices[0].message.content, 'OK');
  const png = await request(a.secret, 'images/generations', pic);
  assert.equal(png.status, 200, JSON.stringify(png.error));
  assert.equal(png.data[0].b64_json, imageBase64);
  assert.ok(calls[1].snapshot.imageReference);
  assert(!JSON.stringify(calls).includes(a.secret));
  await manage({ action: 'revoke', id: a.keys[0].id });
  assert.equal((await request(a.secret, 'models')).status, 401);
  assert.equal((await request(b.secret, 'models')).status, 200);
  await wb.ai.config('profiles', { revision: 1, items: [{ ...profile, model: 'changed' }] });
  assert.equal((await request(b.secret, 'chat/completions', chat)).status, 403);
});
test('live Codex via temporary local key', { skip: !process.env.KSF_LOCAL_KEY_CLI }, async (t) => {
  const { create, request, model } = await fixture(t, true);
  const { secret } = await create(true);
  const result = await request(secret, 'chat/completions', {
    model,
    messages: [{ role: 'user', content: '只输出数字 73' }],
    stream: false,
  });
  assert.equal(result.status, 200, JSON.stringify(result.error));
  assert.equal(result.choices[0].message.content.trim(), '73');
  t.diagnostic('Text verified');
  if (process.env.KSF_LOCAL_KEY_IMAGE === '1') {
    const pic = await request(secret, 'images/generations', {
      model,
      prompt: 'A single orange ceramic cup on a simple mint background, no writing.',
      size: '1024x1024',
    });
    assert.equal(pic.status, 200, JSON.stringify(pic.error));
    assert.ok(pic.data[0].b64_json.startsWith('iVBOR'));
    t.diagnostic('PNG verified, bytes ' + Buffer.from(pic.data[0].b64_json, 'base64').length);
  }
});

async function verifyAgyKey(t, live) {
  const { options, manage, request, calls } = await fixture(t, live);
  const plan = options.find((p) => p.kind === 'agy');
  assert.equal(plan.image, process.platform === 'darwin');
  const input = { ...plan, image: false, action: 'create', name: 'Gemini test' };

  assert.equal((await manage({ ...input, kind: 'codex' })).ok, false);
  const { secret, keys } = (await manage(input)).data;
  const path = 'chat/completions';
  const body = {
    model: plan.model,
    stream: false,
    messages: [
      { role: 'system', content: '只交付数字。' },
      { role: 'user', content: '统计以下三笔模拟订单的总件数：12件、31件、30件。' },
    ],
  };
  assert.equal((await request(secret, 'models')).data[0].id, plan.model);
  assert.equal(
    (await request(secret, 'images/generations', { model: plan.model, prompt: 'test' })).status,
    403,
  );
  assert.equal((await request(secret, path, { ...body, model: 'wrong' })).status, 403);
  for (const patch of [
    { stream: 1 },
    { tools: [{}] },
    { messages: [...body.messages, { role: 'assistant', content: 'hi' }, body.messages[1]] },
    { messages: [body.messages[1], body.messages[1]] },
  ])
    assert.equal((await request(secret, path, { ...body, ...patch })).status, 400);
  assert.equal(calls.length, 0);
  const ids = new Set();
  for (const [n, answer] of [
    [30, '73'],
    [50, '93'],
  ]) {
    body.messages[1].content = '统计以下三笔模拟订单的总件数：12件、31件、' + n + '件。';
    const result = await request(secret, path, body);
    assert.equal(result.status, 200, JSON.stringify(result.error));
    assert.equal(result.object, 'chat.completion');
    assert.equal(result.model, plan.model);
    assert.equal(result.choices[0].message.content.trim(), live ? answer : 'OK');
    ids.add(result.id);
  }
  assert.equal(ids.size, 2);
  if (!live) {
    assert.equal(calls.length, 2);
    assert.equal(calls[1].request.instruction.includes('30件'), false);
    assert(!JSON.stringify(calls).includes(secret));
  }
  await manage({ action: 'revoke', id: keys[0].id });
  assert.equal((await request(secret, path, body)).status, 401);
}
test('agy keys scope independent text tasks and revoke', (t) => verifyAgyKey(t, false));
test('live agy via temporary local key', { skip: !process.env.KSF_AGY_KEY_CLI }, (t) =>
  verifyAgyKey(t, true),
);

const lookup = {
  type: 'function',
  function: {
    name: 'lookup_code',
    description: 'Look up a product code',
    parameters: {
      type: 'object',
      properties: { item: { type: 'string' } },
      required: ['item'],
      additionalProperties: false,
    },
  },
};
async function streamChat(url, secret, body) {
  const response = await fetch(url + '/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, stream: true, stream_options: { include_usage: true } }),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const frames = [];
  let buffer = '';
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    while (buffer.includes('\n\n')) {
      const i = buffer.indexOf('\n\n');
      const data = buffer.slice(0, i).slice(6);
      buffer = buffer.slice(i + 2);
      if (data === '[DONE]') return frames;
      const frame = JSON.parse(data);
      assert(!frame.error, JSON.stringify(frame.error));
      frames.push(frame);
    }
  }
  assert.fail('missing DONE');
}
test('native live tool round trip and text deltas', { skip: !process.env.KSF_LOCAL_KEY_CLI }, async (t) => {
  const { url, create, request, model } = await fixture(t, true);
  const { secret } = await create(false);
  const messages = [
    { role: 'user', content: 'Call lookup_code for item ABC, then output the exact code received.' },
  ];
  const result = await request(secret, 'chat/completions', {
    model,
    messages,
    tools: [lookup],
    tool_choice: 'required',
  });
  assert.equal(result.status, 200, JSON.stringify(result.error));
  const { message, finish_reason } = result.choices[0];
  assert.equal(finish_reason, 'tool_calls');
  const call = message.tool_calls[0];
  assert.equal(call.function.name, 'lookup_code');
  assert.equal(JSON.parse(call.function.arguments).item, 'ABC');
  const answer = await request(secret, 'chat/completions', {
    model,
    tools: [lookup],
    messages: [...messages, message, { role: 'tool', tool_call_id: call.id, content: 'PEAR7294' }],
  });
  assert.match(answer.choices[0].message.content, /PEAR7294/);
  await verifyStream(url, secret, model);
});
async function verifyStream(url, secret, model) {
  const frames = await streamChat(url, secret, {
    model,
    messages: [
      { role: 'user', content: 'List the integers from 1 through 150 separated by spaces, no other text.' },
    ],
  });
  const parts = frames.map((f) => f.choices[0]?.delta?.content).filter(Boolean);
  console.log(model, parts.length, 'deltas');
  assert(parts.length > 1);
  assert.match(parts.join(''), /150/);
  assert.equal(frames.at(-2).choices[0].finish_reason, 'stop');
}
test('native live agy deltas', { skip: !process.env.KSF_AGY_KEY_CLI }, async (t) => {
  const { url, manage, options } = await fixture(t, true);
  const { secret } = (await manage({ ...options[1], name: 'agy stream', action: 'create' })).data;
  await verifyStream(url, secret, options[1].model);
});
test('native SSE emits before settlement, matches client call IDs and rejects malformed input', async (t) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  t.after(() => release());
  const { url, model, request, create } = await fixture(t, false, async ({ task, progress }) => {
    if (task.snapshot.clientTools?.length) {
      assert.equal(task.snapshot.clientTools[0].name, 'lookup_code');
      return {
        text: JSON.stringify({ name: 'lookup_code', arguments: '{"item":"A"}' }),
        execution: { clientTool: true },
      };
    }
    await progress('早');
    await gate;
    return { text: '早安' };
  });
  const { secret } = await create(false);
  const body = { model, messages: [{ role: 'user', content: 'hello' }] };
  const frames = await streamChat(url, secret, { ...body, tools: [lookup] });
  const call = frames[1].choices[0].delta.tool_calls[0];
  assert.equal(call.function.name, 'lookup_code');
  assert.equal(frames.at(-2).choices[0].finish_reason, 'tool_calls');
  const path = 'chat/completions';
  const messages = [
    ...body.messages,
    { role: 'assistant', tool_calls: [call] },
    { role: 'tool', content: 'A', tool_call_id: 'wrong' },
  ];
  for (const patch of [
    { messages },
    { tools: [lookup, lookup] },
    { tools: [{}] },
    { tool_choice: 'required' },
    { tools: [lookup], tool_choice: { type: 'function', function: { name: 'other' } } },
  ]) {
    assert.equal((await request(secret, path, { ...body, ...patch })).status, 400);
  }
  messages.at(-1).tool_call_id = call.id;
  const r = await fetch(url + '/v1/' + path, {
    method: 'POST',
    signal: AbortSignal.timeout(5000),
    headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: true }),
  });
  let raw = '';
  for await (const part of r.body.pipeThrough(new TextDecoderStream())) {
    raw += part;
    if (raw.includes('早')) release();
  }
  assert.match(raw, /早.*安.*\[DONE\]/s);
  assert.equal(raw.split('早').length, 2);
});

test('agy model lookup and structured results validate before delivery', async (t) => {
  let text = '{"total":27}';
  const specs = [];
  const { url, manage, request, options } = await fixture(t, false, async ({ task }) => {
    specs.push(task.request.outputSpec);
    assert(!task.snapshot.localStream);
    return { text };
  });
  const plan = options.find((p) => p.kind === 'agy');
  const { secret } = (await manage({ ...plan, name: 'Orders', action: 'create' })).data;
  assert.equal((await request(secret, 'models/' + plan.model)).id, plan.model);
  assert.equal((await request(secret, 'models/unknown')).status, 404);
  const schema = {
    type: 'object',
    properties: { total: { type: 'integer' } },
    additionalProperties: false,
    required: ['total'],
  };
  const path = 'chat/completions';
  const body = {
    model: plan.model,
    messages: [{ role: 'user', content: 'Sum 12 + 15 as JSON' }],
    response_format: { type: 'json_schema', json_schema: { name: 'Order', schema, strict: true } },
  };
  const invalid = { ...schema, additionalProperties: true };
  const response_format = { type: 'json_schema', json_schema: { name: 'Order', schema: invalid } };
  assert.equal((await request(secret, path, { ...body, response_format })).status, 400);
  assert.equal(specs.length, 0);
  const result = await request(secret, path, body);
  assert.equal(result.choices[0].message.content, text);
  assert.deepEqual(specs[0], { format: 'json', schema });
  body.response_format = { type: 'json_object' };
  const frames = await streamChat(url, secret, body);
  assert.equal(frames[1].choices[0].delta.content, text);
  text = '[1,2]';
  const bad = await request(secret, path, { ...body, stream: true });
  assert.equal(bad.status, 502);
  assert.equal(bad.error.code, 'invalid_json_output');
});

test('agy vision accepts bounded inline user pictures only and releases temporary files', async (t) => {
  const { root, options, manage, request, imageBase64, calls, create } = await fixture(t);
  const plan = options.find((p) => p.kind === 'agy');
  const { secret } = (await manage({ ...plan, name: 'Vision', action: 'create' })).data;
  const path = 'chat/completions';
  const image = (url) => ({ type: 'image_url', image_url: { url } });
  const picture = image('data:image/png;base64,' + imageBase64);
  const body = (parts) => ({
    model: plan.model,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Describe.' }, ...parts] }],
  });
  for (const parts of [
    [image('file:///etc/hosts')],
    [picture, image('http://127.0.0.1/')],
    [image('data:image/png;base64,YQ==')],
    Array(5).fill(picture),
  ])
    assert.equal((await request(secret, path, body(parts))).status, 400);
  const other = await create(false);
  assert.equal(
    (await request(other.secret, path, { ...body([picture]), model: options[0].model })).status,
    200,
  );
  assert.equal(calls.shift().snapshot.visionImages.length, 1);
  assert.equal(calls.length, 0);
  const result = await request(secret, path, body([picture, picture]));
  assert.equal(result.status, 200);
  const task = calls[0];
  assert.equal(task.snapshot.visionImages.length, 2);
  assert.match(task.request.instruction, /图片 1.*图片 2/s);
  assert(!JSON.stringify(task).includes(imageBase64));
  assert(!(await readdir(join(root, '.agents/user-data/ai/results'))).some((f) => /\.(png|jpg)$/.test(f)));
});

test(
  'agy generation needs an opted-in key and accepts one inline reference',
  { skip: process.platform !== 'darwin' },
  async (t) => {
    const { options, manage, request, imageBase64, calls } = await fixture(t);
    const plan = options.find((p) => p.kind === 'agy');
    const { secret, keys } = (await manage({ ...plan, image: true, action: 'create', name: 'Pictures' }))
      .data;
    const body = { model: plan.model, prompt: 'desk lamp', size: '1024x1024', response_format: 'b64_json' };
    const path = 'images/generations';
    for (const extra of [
      { stream: true },
      { n: 2 },
      { image: ['file:///tmp/x'] },
      { output_format: 'webp' },
      { background: 'transparent' },
      { response_format: 'url' },
    ]) {
      assert.equal((await request(secret, path, { ...body, ...extra })).status, 400);
    }
    assert.equal(calls.length, 0);
    const response = await request(secret, path, {
      ...body,
      image: ['data:image/png;base64,' + imageBase64],
    });
    assert.ok(calls[0].snapshot.imageReference);
    assert.equal(response.status, 200);
    assert.equal(response.data[0].b64_json, imageBase64);
    assert.equal(calls[0].snapshot.connection.kind, 'agy');
    assert.equal(calls[0].snapshot.profile.maxAttempts, 1);
    await manage({ action: 'revoke', id: keys[0].id });
    assert.equal((await request(secret, path, body)).status, 401);
  },
);

test('two CLI targets expose scoped capabilities, strict JSON and registered PNGs', async (t) => {
  const { options, manage, request, wb, imageBase64, profile } = await fixture(t, false, async ({ task }) => {
    if (task.request.outputSpec.format === 'image') return { imageBase64 };
    return { text: JSON.stringify({ count: task.snapshot.visionImages?.length ?? 0 }) };
  });
  const caller = { appId: 'demo.images' };
  const ai = wb.ai;
  const material = await ai.register(caller, { name: 'card', mimeType: 'image/png' }, imageBase64);
  const input = { kind: 'material', materialId: material.materialId, sha256: material.sha256 };
  const schema = {
    type: 'object',
    properties: { count: { type: 'integer' } },
    required: ['count'],
    additionalProperties: false,
  };
  const response_format = { type: 'json_schema', json_schema: { name: 'Count', schema, strict: true } };
  const base = {
    contractVersion: 'ai-task-v1',
    instruction: 'count',
    inputs: [input],
    outputSpec: { format: 'json', schema },
  };
  async function finish(job) {
    for (let i = 0; i < 250; i++) {
      const task = await ai.get(caller, job.aiTaskId);
      if (task.status === 'succeeded') return (await ai.readResult(caller, job.aiTaskId)).value;
      assert.notEqual(task.status, 'failed', JSON.stringify(task.error));
      await new Promise((r) => setTimeout(r, 20));
    }
    assert.fail('timeout');
  }
  for (const o of options) {
    const { secret } = (await manage({ ...o, image: false, name: o.kind, action: 'create' })).data;
    const caps = (await request(secret, 'models')).data[0].ksf.capabilities;
    assert(caps.includes('vision') && !caps.includes('image'));
    const r = await request(secret, 'chat/completions', {
      model: o.model,
      messages: [{ role: 'user', content: 'count' }],
      response_format,
    });
    assert.equal(r.choices[0].message.content, '{"count":0}');
    const req = { ...base, profileId: o.profileId, idempotencyKey: o.kind };
    await assert.rejects(ai.submit({ appId: 'another.app' }, req), { code: 'AI_MATERIAL_INVALID' });
    assert.deepEqual(await finish(await ai.submit(caller, req)), { count: 1 });
  }
  await assert.rejects(ai.register(caller, { name: 'bad', mimeType: 'image/png' }, 'YWJj'), {
    code: 'AI_MATERIAL_INVALID',
  });
  const img = { ...base, profileId: 'gem', outputSpec: { format: 'image' }, idempotencyKey: 'picture' };
  await assert.rejects(ai.submit(caller, img), { code: 'AI_CAPABILITY_UNSUPPORTED' });
  if (process.platform !== 'darwin') return;
  await ai.config('profiles', {
    revision: 1,
    items: [profile, { ...profile, id: 'gem', executorId: 'agy', model: options[1].model }],
  });
  const job = await ai.submit(caller, img);
  await finish(job);
  const req = {
    ...base,
    inputs: [],
    visionTaskIds: [job.aiTaskId],
    idempotencyKey: 'see',
    profileId: 'plan',
  };
  await assert.rejects(ai.submit({ appId: 'another.app' }, req), { code: 'AI_TASK_NOT_FOUND' });
  assert.deepEqual(await finish(await ai.submit(caller, req)), { count: 1 });
});

test('Codex replays user images with tools without copying image bytes into history', async (t) => {
  const { create, request, imageBase64, calls, model } = await fixture(t);
  const { secret } = await create(false);
  const image = { type: 'image_url', image_url: { url: 'data:image/png;base64,' + imageBase64 } };
  const messages = [
    { role: 'user', content: [image, { type: 'text', text: 'inspect' }] },
    {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'c1', type: 'function', function: { name: 'lookup_code', arguments: '{}' } }],
    },
    { role: 'tool', tool_call_id: 'c1', content: 'ok' },
  ];
  const run = () => request(secret, 'chat/completions', { model, messages, tools: [lookup] });
  assert.equal((await run()).status, 200);
  assert.equal(calls[0].snapshot.visionImages.length, 1);
  assert.equal(calls[0].snapshot.clientTools[0].name, 'lookup_code');
  assert.ok(!calls[0].request.instruction.includes(imageBase64));
  messages.push({ role: 'user', content: Array(4).fill(image) });
  assert.equal((await run()).status, 400);
  assert.equal(calls.length, 1);
});

test('long history retains early context and tool pairs within profile and request byte limits', async (t) => {
  const { create, request, calls, model } = await fixture(t);
  const { secret } = await create(false);
  const messages = [{ role: 'user', content: 'EARLY-' + 'x'.repeat(85000) }];
  for (let i = 0; i < 90; i++) {
    messages.push(
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          { id: 'step' + i, type: 'function', function: { name: 'lookup_code', arguments: '{}' } },
        ],
      },
      { role: 'tool', tool_call_id: 'step' + i, content: 'answer' + i },
    );
  }
  messages.push({ role: 'user', content: 'LAST' });
  const run = () => request(secret, 'chat/completions', { model, messages, tools: [lookup] });
  assert.equal((await run()).status, 200);
  assert.match(calls[0].request.instruction, /EARLY-.*answer89.*LAST/s);
  messages[0].content = '文'.repeat(180000);
  assert.equal((await run()).error.code, 'AI_INPUT_TOO_LARGE');
  messages[0].content = '文'.repeat(270000);
  assert.equal((await run()).error.code, 'AI_INPUT_TOO_LARGE');
  messages[0].content = 'small';
  messages[2].tool_call_id = 'unmatched';
  assert.equal((await run()).error.code, 'invalid_tool_result');
  assert.equal(calls.length, 1);
});

test('capacity discovery distinguishes catalog limits, observed ACP and unknown CLI defaults', async (t) => {
  const { capacity, assess, modelCatalog, observedWindows } = await import('../src/ai-tasks/capacity.js');
  const { writeFile } = await import('node:fs/promises');
  const dir = await mkdtemp(join(tmpdir(), 'ksf-capacity-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const c = { id: 'cli', kind: 'codex', codexHome: dir },
    p = { model: 'm', maxInputBytes: 10000, maxOutputBytes: 3000 };
  await writeFile(
    join(dir, 'models_cache.json'),
    JSON.stringify({
      models: [
        { slug: 'm', context_window: 20000, max_context_window: 40000, effective_context_window_percent: 95 },
      ],
    }),
  );
  const catalog = await modelCatalog(c, {});
  assert.equal(capacity(p, c, catalog).effectiveTokens, 19000);
  const cap = capacity({ ...p, extendedContext: true }, c, catalog);
  assert.equal(cap.inputBudgetTokens, 37000);
  assert.equal(assess(cap, 8100, 8100, 8100, 0).pressure, 'near');
  assert.equal(capacity({ ...p, model: undefined }, c, catalog).effectiveTokens, null);
  const agy = { kind: 'agy', id: 'g' };
  const tasks = [
    {
      status: 'succeeded',
      snapshot: { connection: agy, connectionRevision: 1, profile: p },
      timestamps: { updatedAt: 'now' },
      attempts: [{ actualModel: 'm', modelContextWindow: 99999 }],
    },
  ];
  assert.equal(capacity(p, agy, null, observedWindows(tasks, 1)).effectiveTokens, 99999);
  assert.equal(capacity(p, agy, null, observedWindows(tasks, 2)).effectiveTokens, null);
});

test('explicit HTTP idempotency survives concurrent consumers, rejects conflicts and acknowledges transport only', async (t) => {
  const { url, wb, calls, model, create, request } = await fixture(t);
  const { secret } = await create(false);
  const headers = { 'idempotency-key': 'stable-1' };
  const body = { model, messages: [{ role: 'user', content: 'test' }] };
  const send = (b = body) => request(secret, 'chat/completions', b, headers);
  const [r, duplicate] = await Promise.all([send(), send()]);
  assert.equal(r.status, 200);
  assert.equal(duplicate.id, r.id);
  assert.equal((await send()).id, r.id);
  assert.equal(calls.length, 1);
  assert.equal((await send({ ...body, stop: 'K' })).status, 409);
  const original = await wb.ai.get(calls[0].caller, calls[0].aiTaskId);
  assert.equal(original.delivery.channel, 'http-write');
  assert.equal(original.delivery.status, 'delivered');
  const other = await create(false);
  assert.notEqual((await request(other.secret, 'chat/completions', body, headers)).id, r.id);
  assert.equal(calls.length, 2);
  const res = await fetch(url + '/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, max_completion_tokens: 1, stop: 'K' }),
  });
  assert.match(res.headers.get('x-ksf-unsupported-limits'), /max_completion_tokens/);
  assert.equal((await res.json()).choices[0].message.content, 'O');
  assert.equal(
    (await request(secret, 'chat/completions', { ...body, max_tokens: 1 }, { 'x-ksf-strict-limits': '1' }))
      .status,
    400,
  );
});

test('stop strings spanning stream frames never reach the consumer', async (t) => {
  const { url, create, model } = await fixture(t, false, async ({ progress }) => {
    await progress('first-EN');
    await progress('D-second');
    return { text: 'first-END-second' };
  });
  const { secret } = await create(false);
  const res = await fetch(url + '/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: 'test' }],
      stop: ['END'],
      stream: true,
    }),
  });
  const raw = await res.text();
  const frames = raw
    .split('\n\n')
    .filter((l) => l.startsWith('data: {'))
    .map((l) => JSON.parse(l.slice(6)));
  assert.equal(frames.map((f) => f.choices[0].delta.content ?? '').join(''), 'first-');
  assert.ok(raw.includes('[DONE]'));
});

test('keyed SSE reconnect reuses work after the original client detaches', async (t) => {
  let count = 0,
    release;
  const gate = new Promise((r) => {
    release = r;
  });
  const { model, create, url } = await fixture(t, false, async ({ progress }) => {
    count++;
    await progress('start');
    await gate;
    return { text: 'start-end' };
  });
  const { secret } = await create(false);
  const run = () =>
    fetch(url + '/v1/chat/completions', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + secret,
        'content-type': 'application/json',
        'idempotency-key': 'sse-reconnect',
      },
      body: JSON.stringify({ stream: true, model, messages: [{ role: 'user', content: 'test' }] }),
    });
  const a = await run();
  try {
    await a.body.cancel();
    await new Promise((r) => setTimeout(r, 120));
  } finally {
    release();
  }
  const raw = await (await run()).text();
  assert.match(raw, /start/);
  assert.match(raw, /-end/);
  assert.match(raw, /\[DONE\]/);
  assert.equal(count, 1);
});

test('implicit Codex windows use recent matching successful reports, independent of storage order', async () => {
  const { capacity, observedWindows } = await import('../src/ai-tasks/capacity.js');
  const c = { id: 'c', kind: 'codex' }, p = { id: 'high', maxInputBytes: 9000, maxOutputBytes: 3000 };
  const now = Date.now();
  const row = (ms, model, size) => ({
    status: 'succeeded', snapshot: { connection: c, connectionRevision: 3, profileRevision: 4, profile: p },
    timestamps: { updatedAt: new Date(now - ms).toISOString() },
    attempts: [{ actualModel: model, modelContextWindow: size }],
  });
  const get = (tasks, profile = p) => capacity(profile, c, new Map(), observedWindows(tasks, 3, 4, now));
  const first = row(100, 'a', 258400), tool = row(50, 'a'), changed = row(20, 'b');
  for (const tasks of [[first, tool], [tool, first]]) {
    const cap = get(tasks);
    assert.equal(cap.source, 'codex-observed');
    assert.equal(cap.observedModel, 'a');
    assert.equal(cap.observedAt, first.timestamps.updatedAt);
    assert.equal(cap.effectiveTokens, 258400);
    assert.equal(cap.inputBudgetTokens, 257400);
    assert.equal(cap.selectedTokens, null);
    assert.equal(get([...tasks, changed]).effectiveTokens, null);
    assert.equal(get([changed, ...tasks]).effectiveTokens, null);
    assert.equal(get([...tasks, row(10, 'b', 65000)]).effectiveTokens, 65000);
  }
  assert.equal(get([first], { ...p, model: 'a' }).effectiveTokens, null);
  assert.equal(get([first], { ...p, id: 'other' }).effectiveTokens, null);
  for (const patch of [{ connectionRevision: 1 }, { profileRevision: 1 }, { profile: { ...p, model: 'a' } }])
    assert.equal(get([{ ...first, snapshot: { ...first.snapshot, ...patch } }]).effectiveTokens, null);
  assert.equal(get([row(86400000, 'a', 12345), { ...first, status: 'failed' },
    { ...first, request: { outputSpec: { format: 'image' } } }]).source, 'unknown');
});
