import test from 'node:test';
import assert from 'node:assert/strict';
import { types, identity, graph, rules, conflicts, prompt, search } from '../model.js';
import { activate } from '../backend.mjs';

const node = (type, key, extra = {}) => ({
  type,
  id: type + '.demo.' + key,
  name: key,
  source: 'user',
  version: '1.0.0',
  description: '',
  status: 'active',
  definition_digest: 'one',
  user_revision: 1,
  ...extra,
});
const partner = node('partner', 'product', { name: '产品搭档', description: '判断需求' });
const method = node('competency', 'discovery', { name: '需求洞察' });
const data = node('data-package', 'notes');
test('按序、跨字段、完整名称和 ID 检索', () => {
  const pool = [method, partner, node('partner', 'third', { name: '产品搭档培训' })];
  for (const q of ['产搭', '产品 需求', '产品搭档', 'PARTNER.DEMO.PRODUCT'])
    assert.equal(search(pool, q)[0], partner);
  assert.deepEqual(search(pool, '搭产'), []);
  assert.equal(search(pool, ' ').length, 3);
});
test('引用方向、文件、缺失、双向引用与来源', () => {
  const g = graph([
    { ...partner, references: [method, method, { kind: 'file' }, { error: { message: '失效' } }] },
    { ...method, references: [partner] },
    { ...method, source: 'system' },
  ]);
  assert.equal(g.edges.length, 2);
  const n = g.nodes.get(identity(partner));
  assert.deepEqual(n.out, [identity(method)]);
  assert.deepEqual(n.inc, n.out);
  assert.equal(n.unresolved.length, 1);
  assert.equal(g.nodes.get('system:' + method.id + '@1.0.0').inc.length, 0);
});
test('四类能力 × 17 种声明的 4624 个组合，正反顺序一致', () => {
  const names = Object.keys(types),
    sets = Array.from({ length: 16 }, (_, i) => names.filter((_, j) => i & (1 << j))).concat([['*']]);
  for (const x of names)
    for (const y of names)
      for (const a of sets)
        for (const b of sets) {
          const one = node(x, 'a', { exclusive_with: a }),
            two = node(y, 'b', { exclusive_with: b });
          const expected = a.includes('*') || b.includes('*') || a.includes(y) || b.includes(x);
          for (const pair of [
            [one, two],
            [two, one],
          ])
            assert.equal(Boolean(conflicts(pair).length), expected);
        }
  for (const v of [null, true, false, '*', {}, [4], ['unknown'], ['partner', 'partner'], ['*', 'assistant']])
    assert.throws(() => rules({ exclusive_with: v }));
});
test('限制与提示词覆盖所有成员，去重且不泄露定义', () => {
  assert.throws(() => prompt([partner, { ...method, exclusive_with: ['data-package'] }, data]));
  assert.throws(() => prompt([partner, { ...partner, version: '2.0.0' }]));
  assert.throws(() => prompt([partner, node('partner', 'b')]));
  const line = prompt([{ ...partner, body: 'private' }, method, method, data], '问题');
  assert.equal(line.split(method.name).length, 2);
  assert.doesNotMatch(line, /private|【/);
  assert.match(prompt([data], ''), /^请调用数据包「notes」。/);
});
test('后端在生成与投递前复核，阻止失效摘要、冲突和篡改请求', async () => {
  const rows = [partner, method, data];
  let calls = 0;
  const app = activate({
    services: {
      call: async (s, m, [p]) => {
        if (m === 'readObject') {
          const n = rows.find((x) => p.ref === x.id + '@' + x.version);
          return { errors: [], data: { object: { ...n, metadata: n } } };
        }
        if (m === 'create') {
          calls++;
          return p;
        }
        throw Error('unexpected ' + s + m);
      },
    },
  });
  const req = {
    operationId: 'attempt',
    project: { scope: 'current', name: '测试' },
    question: '问题',
    members: [partner, method, data],
  };
  req.text = await app.call('prepare', req);
  await assert.rejects(app.call('chat.create', { ...req, text: 'wrong' }), /已变化/);
  await app.call('chat.create', req);
  rows[1] = { ...method, exclusive_with: ['data-package'] };
  await assert.rejects(app.call('chat.create', req), /不能/);
  rows[1] = { ...method, definition_digest: 'changed' };
  await assert.rejects(app.call('copy', req), /变化/);
  for (const method of ['writeObject', 'previewAbilityPackage', 'downloadAbilityPackage', 'unknown'])
    await assert.rejects(app.call(method, {}), { code: 'ASSET_METHOD_UNKNOWN' });
  assert.equal(calls, 1);
});

test('单项和组合共用能力引用，复制与召唤不受图谱主题开关影响', async () => {
  const { invocation } = await import('../model.js');
  const catalog = [partner, method, data];
  const submissions = [];
  const app = activate({ services: { call: async (service, action, [p]) => {
    if (action === 'readObject') {
      const n = catalog.find(item => p.ref === item.id + '@' + item.version);
      return { errors: [], data: { object: { ...n, metadata: { name: n.name, status: n.status } } } };
    }
    if (action === 'check') return { available: true, projectlessCreate: true };
    if (action === 'create') { submissions.push(p); return p; }
    throw Error(service + action);
  } } });
  await assert.rejects(app.call('prepare', invocation(catalog, '', '')), /更新 Core/);
  await app.call('chat.check');
  for (const group of [[partner], catalog]) {
    for (const project of ['', '演示']) {
      const req = invocation(group, '请判断', project);
      assert.equal(req.members.length, group.length);
      assert.ok(req.members.every(n => n.definition_digest && !('name' in n)));
      const text = await app.call('copy', req);
      for (const n of group) {
        assert.ok(text.includes(n.name));
        assert.ok(!text.includes(n.id));
      }
      assert.ok(text.includes('请判断'));
      assert.equal(text.includes('「演示」项目'), !!project);
      if (!project) assert.doesNotMatch(text, /项目/);
      req.text = await app.call('prepare', req);
      assert.equal(req.text, text);
      if (!project) {
        assert.match(req.text, /^请调用/);
        await assert.rejects(app.call('chat.create', {...req, project: undefined}), /变化/);
      }
      const result = await app.call('chat.create', { ...req, operationId: 'trial-' + submissions.length });
      assert.deepEqual(result.project, project ? {name: project, scope: 'current'} : null);
      assert.equal(result.includeProjectContext, project ? undefined : false);
      assert.equal(result.text, req.text);
    }
  }
  assert.equal(submissions.length, 4);
});

test('复制时不生成空问题、追问、技术字段或隐含项目', () => {
  const solo = { ...partner, exclusive_with: ['partner'] };
  for (const blank of [undefined, null, '', '  \n\t　']) {
    for (const group of [[solo], [solo, method, data]]) {
      const text = prompt(group, blank);
      assert.doesNotMatch(text, /问题|问我|填写|上文|【|项目|exclusive_with|排斥|Agent|精确能力/);
      assert.equal(text, text.trim());
      assert.doesNotMatch(text, /partner\.demo|1\.0\.0|来源|指定版本|冲突/);
    }
  }
  assert.match(prompt([solo], ''), /^请调用搭档「产品搭档」。/);
  assert.match(prompt([method], ''), /^请调用基本功「需求洞察」。/);
  assert.match(prompt([node('assistant','学习助理')], ''), /^请调用助理「学习助理」。/);
  assert.throws(() => prompt([{ ...solo, exclusive_with: 'bad' }], ''), /限制格式/);
});

test('复制只使用本次选中的项目与填写的原文，切换、清空项目后不串用', async () => {
  const { invocation } = await import('../model.js');
  const catalog = [method, partner, data];
  const app = activate({ services: { call: async (service, action, [p]) => {
    assert.equal(action, 'readObject');
    const n = catalog.find(item => p.ref === item.id + '@' + item.version);
    return { errors: [], data: { object: { ...n, metadata: n } } };
  } } });
  const question = '请核对访谈。\n  保留原话和缩进。';
  for (const items of [[partner], catalog]) {
    for (const project of ['AI大航海', '另一个项目', '']) {
      for (const input of [question, '  \n']) {
        const text = await app.call('copy', invocation(items, input, project));
        const start = { AI大航海: '我要推进「AI大航海」项目。\n', 另一个项目: '我要推进「另一个项目」。\n' }[project] ?? '';
        const action = items.length === 1 ? '请调用搭档「产品搭档」。'
          : '请调用搭档「产品搭档」、基本功「需求洞察」和数据包「notes」。';
        assert.equal(text.split('\n\n')[0], start + action);
        assert.equal(text.includes('AI大航海'), project === 'AI大航海');
        assert.equal(text.includes(question), !!input.trim());
        assert.doesNotMatch(text, /我的问题|问我|不关联项目|填写/);
      }
    }
  }
});

test('目录首屏仅请求一次四类能力，保持类型顺序、错误与跨类引用，刷新重读', async () => {
  let calls = 0;
  const app = activate({ services: { call: async (service, action, [p]) => {
    assert.equal(service, 'assets');
    assert.equal(action, 'listObjects');
    assert.deepEqual(p, { type: 'assistant', source: 'effective', includeRelations: true, includeAllTypes: true });
    calls++;
    return { data: { allTypes: true, objects: [
      { ...data, references: [] }, { ...method, references: [] },
      { ...partner, references: calls === 1 ? [method] : [] },
    ] }, errors: [{ message: '来源未读全' }] };
  } } });
  const { rows, issues } = await app.call('directory');
  assert.equal(calls, 1);
  assert.deepEqual(rows.map(n => n.type), ['partner', 'competency', 'data-package']);
  assert.deepEqual(issues, ['来源未读全']);
  assert.deepEqual(graph(rows).edges, [{ source: identity(partner), target: identity(method) }]);
  assert.deepEqual(graph((await app.call('directory')).rows).edges, []);
  assert.equal(calls, 2);
});

test('旧宿主忽略批量参数，复用首个结果，按类型补齐后沿用引用查询', async () => {
  const seen = [];
  const app = activate({ services: { call: async (service, action, [p]) => {
    if (action === 'checkObject') return { data: { references: [method] } };
    assert.equal(action, 'listObjects');
    assert.equal(p.includeAllTypes, seen.length === 0);
    seen.push(p.type);
    return { data: { objects: [node(p.type, 'legacy')] } };
  } } });
  const { rows } = await app.call('directory');
  assert.deepEqual(seen, Object.keys(types));
  assert.deepEqual(rows.map(n => n.type), seen);
  assert.equal(rows[0].references, undefined);
  assert.deepEqual((await app.call('relations', {items: [rows[0]]}))[0].references, [method]);
});

test('复制与召唤以推进项目为目标，按类型归组，不重复成员或猜测角色', () => {
  const assistant = node('assistant', 'research', { name: '研究员' });
  const second = node('competency', 'map', { name: '图示表达' });
  const notes = { ...data, name: '访谈记录' };
  const text = prompt([notes, method, assistant, second, method], '整理结论', { name: 'AI大航海' });
  assert.equal(text.split('\n\n')[0],
    '我要推进「AI大航海」项目。\n请调用助理「研究员」、基本功「需求洞察」、「图示表达」和数据包「访谈记录」。');
  assert.doesNotMatch(text, /项目中|搭档/);
  assert.equal(text.split(method.name).length, 2);
  assert.equal(text.split('\n\n')[1], '整理结论');
  assert.match(prompt([notes, method], ''), /^请调用基本功「需求洞察」和数据包「访谈记录」。/);
  assert.throws(() => prompt([node('unknown', 'unknown')], ''), /能力类型/);
});

test('空白时先准备上下文、按需问候并等待，有具体问题时直接处理', () => {
  const ready = '请先准备好上下文。如果所选能力要求开场问候，请先和我打个招呼。然后等我的下一步指令。';
  for (const members of [[partner], [partner, method, data], [data]]) {
    for (const project of [null, { name: 'AI大航海' }]) {
      for (const empty of [undefined, '', '  \n　']) {
        const text = prompt(members, empty, project);
        assert.equal(text.split('\n\n')[1], ready);
        assert.equal(text.split(ready).length, 2);
        assert.doesNotMatch(text, /请先问我|填写问题|我的问题/);
      }
      const task = '整理访谈。\n请给出依据。';
      const text = prompt(members, task, project);
      assert.equal(text.split('\n\n')[1], task);
      assert.doesNotMatch(text, /下一步指令|打个招呼|准备好上下文/);
    }
  }
});

test('复制、预览和新建对话四种场景的完整提示词一致，不附加技术信息', async () => {
  const { invocation } = await import('../model.js');
  const catalog = [partner, method, data];
  const app = activate({ services: { call: async (service, action, [p]) => {
    if (action === 'readObject') {
      const n = catalog.find(item => p.ref === item.id + '@' + item.version && p.source === item.source);
      return { errors: [], data: { object: { ...n, metadata: n } } };
    }
    if (action === 'check') return { available: true, projectlessCreate: true };
    if (action === 'create') return p;
    throw Error(service + action);
  } } });
  await app.call('chat.check');
  const ready = '请先准备好上下文。如果所选能力要求开场问候，请先和我打个招呼。然后等我的下一步指令。';
  for (const project of ['', 'AI大航海']) {
    for (const question of ['', '请核对版本 ID 和来源。']) {
      const request = invocation(catalog, question, project);
      const expected = (project ? '我要推进「AI大航海」项目。\n' : '') +
        '请调用搭档「产品搭档」、基本功「需求洞察」和数据包「notes」。\n\n' + (question || ready);
      assert.equal(await app.call('copy', request), expected);
      const text = await app.call('prepare', request);
      assert.equal(text, expected);
      const created = await app.call('chat.create', { ...request, text, operationId: 'example' });
      assert.equal(created.text, expected);
      assert.deepEqual(created.project, request.project);
    }
  }
});
