import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request, translate, failure, estimatedTokens } from '../tools/claude-messages.mjs';
const user = {
  role: 'user',
  content: [
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
    { type: 'text', text: 'read' },
  ],
};
const reminder = { role: 'system', content: 'reminder' };
const tools = [{ name: 'mcp__lookup', input_schema: { type: 'object' } }];
const body = { messages: [user, reminder], stream: true, tools };
test('Claude Code trailing system reminders preserve the one user task and ordered media', () => {
  for (const kind of ['agy', 'codex']) {
    const payload = request(body, { kind });
    const m = payload.messages.find((m) => m.role === 'user');
    assert.equal(m.content[0].image_url.url, 'data:image/png;base64,AAAA');
    assert.equal(m.content[1].text, 'read');
    assert.equal(payload.messages.find((m) => m.role === 'system').content, 'reminder');
    const n = estimatedTokens(payload);
    m.content[0].image_url.url += 'AAAA'.repeat(100000);
    assert.equal(estimatedTokens(payload), n);
    if (kind === 'agy') {
      assert.equal(payload.messages.at(-1), m);
      assert.ok(!payload.tools);
    } else assert.equal(payload.tools[0].function.name, 'ext__lookup');
  }
});
test('agy refuses history, tool replay and required calls', () => {
  for (const patch of [
    { messages: [user, user] },
    { messages: [user, { role: 'assistant', content: 'answer' }, user] },
    { messages: [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'ok' }] }] },
    { tool_choice: { type: 'any' } },
  ])
    assert.throws(() => request({ ...body, ...patch }, { kind: 'agy' }), /independent/);
});
function recorder() {
  return {
    data: '',
    setHeader() {},
    write(v) {
      this.headersSent = true;
      this.data += v;
    },
    end(v = '') {
      this.data += v;
    },
  };
}
test('KSF stream failures terminate with a Claude error, never a success', async () => {
  const res = recorder();
  const r = new Response(
    'data: {"choices":[{"delta":{"content":"partial"}}]}\n\ndata: {"error":{"code":"generation_failed"}}\n\n',
  );
  await assert.rejects(translate(r, res, body, 1), { code: 'generation_failed' });
  failure(res, 502, 'generation_failed');
  assert.match(res.data, /event: error/);
  assert.doesNotMatch(res.data, /message_stop/);
});
test('Claude tool identity survives response and matching result', async () => {
  const res = recorder();
  const tool = { id: 'x', function: { name: 'ext__lookup', arguments: '{"n":1}' } };
  const r = Response.json({ choices: [{ message: { tool_calls: [tool] } }] });
  await translate(r, res, { ...body, stream: false }, 1);
  const assistant = JSON.parse(res.data);
  assert.equal(assistant.content[0].name, tools[0].name);
  const result = { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }] };
  const payload = request({ ...body, messages: [user, assistant, result] }, { kind: 'codex' });
  assert.equal(
    payload.messages.find((m) => m.role === 'tool').tool_call_id,
    payload.messages[1].tool_calls[0].id,
  );
});

test('never expose an executable Claude tool before upstream commits the whole turn', async () => {
  const frame = (delta, finish_reason = null) =>
    'data: ' + JSON.stringify({ choices: [{ delta, finish_reason }] }) + '\n\n';
  const tool = { index: 0, id: 'x', function: { name: 'ext__lookup', arguments: '{"n":1}' } };
  const start = frame({ tool_calls: [tool] });
  const stop = frame({}, 'tool_calls');
  const done = 'data: [DONE]\n\n';
  for (const wire of [
    start,
    start + stop,
    start + start + stop + done,
    start + frame({}, 'stop') + done,
    stop + done,
    start + 'data: {"error":{"code":"failed"}}\n\n',
  ]) {
    const res = recorder();
    await assert.rejects(translate(new Response(wire), res, body, 1));
    assert.doesNotMatch(res.data, /tool_use|input_json_delta|message_stop/);
  }
  const res = recorder();
  await translate(new Response(start + stop + done), res, body, 1);
  assert.equal(res.data.match(/event: content_block_start/g)?.length, 1);
  assert.match(res.data, /input_json_delta.*\n\n[\s\S]*message_stop/);
});

test('Claude stop sequences reach the gateway and retain their exact stop reason', async () => {
  const b = { ...body, stop_sequences: ['END'], max_tokens: 42 };
  const payload = request(b, { kind: 'codex' });
  assert.deepEqual(payload.stop, ['END']);
  assert.equal(payload.max_tokens, 42);
  const choice = {
    message: { content: 'done' },
    delta: { content: 'done' },
    finish_reason: 'stop',
    ksf_stop_sequence: 'END',
  };
  for (const stream of [true, false]) {
    const res = recorder();
    const r = stream
      ? new Response('data: ' + JSON.stringify({ choices: [choice] }) + '\n\ndata: [DONE]\n\n')
      : Response.json({ choices: [choice] });
    await translate(r, res, { ...b, stream }, 1);
    assert.match(res.data, /"stop_reason":"stop_sequence"/);
    assert.match(res.data, /"stop_sequence":"END"/);
  }
});

test('Claude model discovery is scoped to the selected route and never invents a window', async () => {
  const { describeClaudeModel } = await import('../tools/claude-messages.mjs');
  const alias = { id: 'claude-ksf-test' };
  const route = { model: 'a/b', secret: 'private' };
  const signal = new AbortController().signal;
  const read = (info) => describeClaudeModel(alias, route, signal, async (url, opts) => {
    if (url !== 'http://127.0.0.1/v1/models/a%2Fb' || opts.redirect !== 'error' ||
        opts.headers.authorization !== 'Bearer private') throw Error('bad route');
    return Response.json(info);
  });
  const cap = { effectiveTokens: 258400, inputBudgetTokens: 236554 };
  const info = { id: 'a/b', ksf: { contextWindow: cap, private: true } };
  assert.deepEqual(await read(info), { ...alias, max_input_tokens: 258400, ksf: { contextWindow: cap } });
  assert.deepEqual(await read({ ...info, id: 'other' }), alias);
  info.ksf.contextWindow = { effectiveTokens: null, source: 'unknown' };
  assert.equal('max_input_tokens' in await read(info), false);
  assert.deepEqual(await describeClaudeModel(alias, route, signal, async () => Response.error()), alias);
});
