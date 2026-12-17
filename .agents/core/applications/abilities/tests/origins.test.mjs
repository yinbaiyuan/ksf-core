import test from 'node:test';
import assert from 'node:assert/strict';
import { graph, identity, originOptions, originGraph, search, sourceLabel } from '../model.js';

const make = (source, name, type = 'partner') => ({
  source,
  name,
  type,
  id: type + '.demo.common',
  version: '1.0.0',
});
const personal = make('user', '个人搭档');
const system = make('system', '系统搭档');
const shared = make('team-a', '项目管理搭档');
const extra = make('external', '项目知识', 'data-package');
const g = graph([
  personal,
  system,
  { ...shared, references: [personal, extra, { error: { message: '无效' } }] },
  extra,
]);

test('来源选项按有效身份计数，汇总键与真实源 ID 不冲突', () => {
  const opts = originOptions([...g.nodes.values()], 'all');
  assert.deepEqual(
    opts.map((o) => o.label),
    ['全部来源 · 4', '系统能力 · 1', '能力源能力 · 2', '个人能力 · 1', 'external · 1', 'team-a · 1'],
  );
  assert.equal(sourceLabel('team-a'), 'team-a');
  assert.equal(originGraph(g, 'all'), g);
  for (const [origin, n] of [
    ['user', personal],
    ['system', system],
    ['source:team-a', shared],
    ['source:external', extra],
  ]) {
    assert.deepEqual([...originGraph(g, origin).nodes.keys()], [identity(n)]);
  }
});

test('来源边界同时约束邻接、引用、搜索与类型，不让过滤掉的关系变成错误', () => {
  const subset = originGraph(g, 'external');
  assert.equal(subset.edges.length, 1);
  assert.deepEqual(subset.nodes.get(identity(shared)).out, [identity(extra)]);
  assert.deepEqual(subset.nodes.get(identity(extra)).inc, [identity(shared)]);
  assert.equal(subset.nodes.get(identity(shared)).unresolved.length, 1);
  const rows = search([...subset.nodes.values()], '项');
  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.filter((n) => n.type === 'partner').map((n) => n.name),
    ['项目管理搭档'],
  );
  assert.equal(search([...subset.nodes.values()], '个人').length, 0);
  assert.equal(originGraph(g, 'user').nodes.get(identity(personal)).inc.length, 0);
  assert.equal(g.nodes.get(identity(shared)).out.length, 2);
  assert.equal(g.edges.length, 2);
});
test('刷新后源已移除时保持原范围并可清除', () => {
  const key = 'source:removed';
  assert.equal(originOptions([personal], key).find((o) => o.value === key).label, 'removed · 0');
  assert.equal(originGraph(g, key).nodes.size, 0);
});

test('来源数量随搜索和类型联动，保留零项及能力源汇总', () => {
  const nodes = [...g.nodes.values()];
  const matches = search(nodes, '项目').filter((n) => n.type === 'partner');
  const options = originOptions(nodes, 'user', matches);
  assert.deepEqual(Object.fromEntries(options.map(({ value, count }) => [value, count])), {
    all: 1,
    system: 0,
    user: 0,
    external: 1,
    'source:team-a': 1,
    'source:external': 0,
  });
  assert.ok(originOptions(nodes, 'all', []).every((o) => o.count === 0));
});
