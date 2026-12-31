import { randomUUID } from 'node:crypto';
const json = JSON.stringify;
function blocks(content) {
  return typeof content === 'string' ? [{ type: 'text', text: content }] : content || [];
}
function plain(content) {
  return blocks(content)
    .map((c) => {
      if (c.type === 'image' || c.type === 'document') throw Error('media');
      return c.type === 'text' ? c.text : '';
    })
    .join('\n');
}
function toolName(name) {
  return name.replace(/^mcp__/, 'ext__');
}
function userContent(items) {
  if (!items.some((c) => c.type === 'image')) return plain(items);
  return items.map((c) => {
    if (c.type === 'text') return { type: 'text', text: c.text };
    const src = c.source;
    if (
      c.type !== 'image' ||
      src?.type !== 'base64' ||
      !['image/png', 'image/jpeg'].includes(src.media_type) ||
      typeof src.data !== 'string'
    )
      throw Error('media');
    return { type: 'image_url', image_url: { url: 'data:' + src.media_type + ';base64,' + src.data } };
  });
}
export function request(b, p) {
  if (!Array.isArray(b.messages) || !b.messages.length) throw Error('messages');
  if (p.kind === 'agy') {
    // Claude Code may append a system reminder after a single user task.
    const turns = b.messages.filter((m) => m.role !== 'system');
    if (
      turns.length !== 1 ||
      turns[0].role !== 'user' ||
      b.messages.some((m) =>
        blocks(m.content).some((c) => c.type !== 'text' && !(m.role === 'user' && c.type === 'image')),
      ) ||
      (b.tool_choice && !['auto', 'none'].includes(b.tool_choice.type))
    )
      throw Error('independent');
  }
  const messages = [];
  const system = plain(b.system);
  if (system.trim()) messages.push({ role: 'system', content: system });
  for (const m of b.messages) {
    const items = blocks(m.content);
    const content =
      m.role === 'user' ? userContent(items.filter((c) => c.type !== 'tool_result')) : plain(items);
    const calls = items
      .filter((c) => c.type === 'tool_use')
      .map((c) => ({
        type: 'function',
        id: c.id,
        function: { name: toolName(c.name), arguments: json(c.input) },
      }));
    for (const c of items.filter((c) => c.type === 'tool_result'))
      messages.push({
        role: 'tool',
        tool_call_id: c.tool_use_id,
        content: (c.is_error ? 'Error: ' : '') + plain(c.content),
      });
    if (Array.isArray(content) || content.trim() || calls.length)
      messages.push({
        role: m.role,
        content: content || null,
        ...(calls.length ? { tool_calls: calls } : {}),
      });
  }
  const base = { model: p.model, stream: !!b.stream };
  if (b.stop_sequences?.length) base.stop = b.stop_sequences;
  if (b.max_tokens != null) base.max_tokens = b.max_tokens;
  if (b.stream) base.stream_options = { include_usage: true };
  if (p.kind === 'agy') {
    const task = messages.find((m) => m.role === 'user');
    if (!task) throw Error('independent');
    return { ...base, messages: [...messages.filter((m) => m.role === 'system'), task] };
  }
  const cwd = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content.match(/Primary working directory: (\/[^\r\n]+)/)?.[1])
    .find(Boolean);
  if (cwd)
    messages.push({
      role: 'system',
      content:
        'Client filesystem tools operate on the desktop in ' +
        JSON.stringify(cwd) +
        '. Resolve relative paths there. The ephemeral ksf-ai-codex worker directory is unrelated and inaccessible to the client.',
    });
  const tools = (b.tools || [])
    .filter((t) => t.input_schema && t.name !== 'DeferredToolPlaceholder')
    .map((t) => ({
      type: 'function',
      function: { name: toolName(t.name), description: t.description, parameters: t.input_schema },
    }));
  // A KSF completion can request one action. Each subsequent call is a fresh worker.
  if (tools.length && b.tool_choice?.type !== 'none') {
    messages.push({
      role: 'system',
      content:
        'Resume the original user request. Only one client tool can be called per turn. ' +
        'Check the matching tool results for each requested action. A read does not complete a requested write. ' +
        'Request the next unfinished action before giving the final answer. If blocked or denied, report it. ' +
        'Never repeat a completed or denied action or infer success from a tool request alone.',
    });
  }
  const choice = b.tool_choice;
  return {
    ...base,
    messages,
    tools,
    tool_choice:
      choice?.type === 'tool'
        ? { type: 'function', function: { name: toolName(choice.name) } }
        : choice?.type === 'any'
          ? 'required'
          : choice?.type || 'auto',
  };
}
export async function translate(r, res, b, input_tokens) {
  if (r.headers?.get?.('x-ksf-unsupported-limits')) res.setHeader('X-KSF-Unsupported-Limits', 'max_tokens');
  const m = {
    id: 'msg_' + randomUUID(),
    type: 'message',
    role: 'assistant',
    model: b.model,
    content: [],
    stop_reason: null,
    stop_sequence: null,
    usage: { input_tokens, output_tokens: 0 },
  };
  function call(c) {
    const matches = b.tools?.filter((t) => toolName(t.name) === c.function.name);
    if (matches?.length !== 1 || !c.id) throw Error('invalid tool');

    return {
      type: 'tool_use',
      id: c.id,
      name: matches[0].name,
      input: JSON.parse(c.function.arguments),
    };
  }
  function usage(u) {
    if (u) m.usage = { input_tokens: u.prompt_tokens, output_tokens: u.completion_tokens };
  }
  if (!b.stream) {
    const j = await r.json(),
      v = j.choices[0].message;
    if (v.content) m.content.push({ type: 'text', text: v.content });
    for (const c of v.tool_calls || []) m.content.push(call(c));
    usage(j.usage);
    m.stop_reason = v.tool_calls?.length
      ? 'tool_use'
      : j.choices[0].finish_reason === 'length'
        ? 'max_tokens'
        : 'end_turn';
    if (m.stop_reason === 'end_turn' && j.choices[0].ksf_stop_sequence) {
      m.stop_reason = 'stop_sequence';
      m.stop_sequence = j.choices[0].ksf_stop_sequence;
    }
    return res.end(json(m));
  }
  res.setHeader('content-type', 'text/event-stream');
  const emit = (type, d = {}) => res.write('event: ' + type + '\ndata: ' + json({ type, ...d }) + '\n\n');
  emit('message_start', { message: m });
  // A completed Claude tool block may trigger an action immediately.
  // KSF sends one whole call per turn. Hold it until finish_reason and [DONE] agree.
  let pendingTool;
  let buffer = '',
    index = 0,
    writing = false,
    stop = null;
  function close() {
    if (writing) {
      emit('content_block_stop', { index });
      index++;
      writing = false;
    }
  }
  for await (const part of r.body.pipeThrough(new TextDecoderStream())) {
    buffer += part;
    while (buffer.includes('\n\n')) {
      const end = buffer.indexOf('\n\n'),
        frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (!frame.startsWith('data: ')) continue;
      const data = frame.slice(6);
      if (data === '[DONE]') {
        if (!stop || (stop === 'tool_use') !== Boolean(pendingTool)) throw Error('incomplete');
        close();
        if (pendingTool) {
          emit('content_block_start', { index, content_block: { ...call(pendingTool), input: {} } });
          emit('content_block_delta', {
            index,
            delta: { type: 'input_json_delta', partial_json: pendingTool.function.arguments },
          });
          emit('content_block_stop', { index });
        }
        emit('message_delta', {
          delta: { stop_reason: stop, stop_sequence: m.stop_sequence },
          usage: m.usage,
        });
        emit('message_stop');
        return res.end();
      }
      const j = JSON.parse(data);
      if (j.error) throw Object.assign(Error('upstream'), { code: j.error.code });
      usage(j.usage);
      const choice = j.choices[0];
      if (!choice) continue;
      if (stop) throw Error('invalid stream');
      const d = choice.delta;
      if (d.content) {
        if (!writing) {
          emit('content_block_start', { index, content_block: { type: 'text', text: '' } });
          writing = true;
        }
        emit('content_block_delta', { index, delta: { type: 'text_delta', text: d.content } });
      }
      for (const c of d.tool_calls || []) {
        if (pendingTool || (c.index !== undefined && c.index !== 0)) throw Error('invalid tool');
        pendingTool = c;
      }
      if (choice.finish_reason)
        stop =
          choice.finish_reason === 'tool_calls'
            ? 'tool_use'
            : choice.finish_reason === 'length'
              ? 'max_tokens'
              : 'end_turn';
      if (stop === 'end_turn' && choice.ksf_stop_sequence) {
        stop = 'stop_sequence';
        m.stop_sequence = choice.ksf_stop_sequence;
      }
    }
  }
  throw Error('incomplete');
}

export function failure(res, status, message) {
  const type =
    status === 401
      ? 'authentication_error'
      : status === 429
        ? 'rate_limit_error'
        : status >= 500
          ? 'api_error'
          : 'invalid_request_error';
  const data = json({ type: 'error', error: { type, message } });
  if (res.destroyed || res.writableEnded) return;
  if (res.headersSent) return res.end('event: error\ndata: ' + data + '\n\n');
  res.statusCode = status;
  res.end(data);
}

// The local count endpoint is an estimate. Base64 bytes are transport overhead.
export function estimatedTokens(body) {
  let images = 0;
  const compact = JSON.stringify(body, (k, v) => {
    if (k === 'image_url' && typeof v?.url === 'string' && v.url.startsWith('data:image/')) {
      images++;
      return {};
    }
    return v;
  });
  return Math.ceil(Buffer.byteLength(compact) / 3) + images * 1600;
}

// Read from the exact key and model used for messages. A missing measurement
// must not prevent the other configured aliases from being listed.
export async function describeClaudeModel(alias, route, signal, send = fetch) {
  try {
    const url = 'http://127.0.0.1/v1/models/' + encodeURIComponent(route.model);
    const response = await send(url, {
      headers: { authorization: 'Bearer ' + route.secret },
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    });
    if (!response.ok) return alias;
    const info = await response.json();
    const cap = info.ksf?.contextWindow;
    if (info.id !== route.model || !cap) return alias;
    const tokens = cap.effectiveTokens;
    return {
      ...alias,
      ...(Number.isSafeInteger(tokens) && tokens > 0 ? { max_input_tokens: tokens } : {}),
      ksf: { contextWindow: cap },
    };
  } catch {
    return alias;
  }
}
