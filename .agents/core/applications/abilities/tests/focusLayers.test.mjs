import test from 'node:test';
import assert from 'node:assert/strict';
import { graph, identity, originGraph } from '../model.js';
import { focusRange, relationLayers, focusRows, layerProgress, moveProjection } from '../focusLayers.js';
import { starData, positionLayers } from '../starLayout.js';
import { startNavigation, navigation } from '../navigation.js';

const item = (id, source = 'system') => ({ type: 'competency', name: '同名', id, source, version: '1' });
const [a, b, c, d, e, f] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => item(id));
const cross = item('c', 'user');
const g = graph([
  { ...a, references: [a, b, b, { kind: 'file' }, { ...f, error: true }] },
  { ...b, references: [a, d, c] },
  { ...c, references: [a, d, cross] },
  { ...d, references: [e] },
  { ...e, references: [d] },
  f, cross,
]);
const tree = relationLayers(g.nodes, identity(a));

test('换中心沿上帧投影平滑交接，互换节点在中间帧错开，结束时精准落位', () => {
  const left = { u: 100, v: 80 }, right = { u: 220, v: 80 };
  function frame(from, to, elapsed, refocus = true) {
    const node = { ...to };
    moveProjection(node, from, layerProgress(elapsed, 0), refocus);
    return node;
  }
  assert.deepEqual(frame(left, right, 0), left);
  const a = frame(left, right, 120), b = frame(right, left, 120);
  assert.ok(Math.abs(b.v - a.v) > 40);
  assert.deepEqual(frame(a, left, 0), a);
  assert.deepEqual(frame(left, right, 240), right);
  assert.deepEqual(frame(left, right, 120, false), { u: 160, v: 80 });
  assert.deepEqual(frame(left, left, 120), left);
});

test('双向遍历按最短距离归层，去重、自环、互引与多路径不增加层数', () => {
  assert.deepEqual(tree.layers, [[a], [b, c], [d, cross], [e]].map((layer) => layer.map(identity)));
  assert.deepEqual([1, 2, 3, 4].map((n) => focusRange(tree, n).count), [2, 4, 5, 5]);
  assert.equal(focusRange(tree, 0).depth, 1);
  assert.equal(focusRange(tree, 99).depth, 3);
  assert.equal(tree.distance.has(identity(f)), false);
  assert.deepEqual(g.nodes.get(identity(a)).out, [identity(a), identity(b)]);
});

test('层级始终受来源约束，孤立节点和缺失中心不展开', () => {
  const system = originGraph(g, 'system');
  const scoped = relationLayers(system.nodes, identity(a));
  assert.deepEqual(focusRange(scoped, 3).keys, [a,b,c,d,e].map(identity));
  assert.equal(relationLayers(g.nodes, identity(f)).max, 0);
  assert.equal(focusRange(relationLayers(g.nodes, 'missing'), 2).count, 0);
});

test('多层平面和三维围绕同一中心展开，外层路径只包含原始引用', () => {
  const range = focusRange(tree, 2);
  const data = starData(range.keys.map((key) => g.nodes.get(key)));
  const expected = g.edges.filter((edge) => range.keys.includes(edge.source) && range.keys.includes(edge.target));
  assert.deepEqual(data.links.map((l) => [l.a.key, l.b.key]), expected.map((l) => [l.source, l.target]));
  for (const space of [false, true]) for (const [w,h] of [[420,230],[1080,600]]) {
    positionLayers(data, tree.layers.slice(0, 3), w, h, space, true);
    const radii = data.nodes.map((n) => Math.hypot(n.x / (w/2-64), n.y / (h/2-46)));
    assert.equal(radii[0], 0);
    assert.ok(radii[1] > 0 && radii[1] < radii[3]);
    for (const r of radii) assert.ok(r <= 1.001);
    assert.ok(data.links.every((l) => Number.isFinite(l.len)));
    assert.equal(data.nodes.some((n) => n.z !== 0), space);
  }
});

test('深度切换和查看外层详情可分别返回，原中心与深度不丢失', () => {
  let state = startNavigation({ filter: [], focus: 'a', selected: 'a', depth: 1 });
  for (const values of [{ depth: 2 }, { selected: 'd' }, { depth: 3 }]) {
    state = navigation(state, { type: 'visit', values });
  }
  state = navigation(state, { type: 'back' });
  assert.deepEqual(state.view, { filter: [], focus: 'a', selected: 'd', depth: 2 });
  assert.equal(navigation(state, { type: 'forward' }).view.depth, 3);
});

test('长引用链逐层展开，深度由真实连通范围决定', () => {
  const chain = Array.from({length: 1000}, (_,i) => item(i));
  const rows = chain.map((n,i) => ({...n, references: chain.slice(i+1,i+2)}));
  const result = relationLayers(graph(rows).nodes, identity(chain[0]));
  assert.equal(result.max, 999);
  assert.equal(focusRange(result, 5).count, 5);
});

test('单向逐层查找，互引不引入反向边，引用与被引用的最短距离不同', () => {
  const out = relationLayers(g.nodes, identity(a), 'out');
  const inc = relationLayers(g.nodes, identity(a), 'in');
  assert.deepEqual(out.layers, [[a], [b], [d, c], [e, cross]].map((l) => l.map(identity)));
  assert.deepEqual(inc.layers, [[a], [b,c]].map((l) => l.map(identity)));
  for (const dir of [out, inc]) {
    const rows = focusRows(focusRange(dir, 8).keys.map((k) => g.nodes.get(k)), dir);
    const data = starData(rows);
    positionLayers(data, dir.layers, 1060, 680, false, true, dir);
    for (const l of data.links) {
      assert.equal(l.b.level - l.a.level, dir === out ? 1 : -1);
      assert.ok(g.nodes.get(l.a.key).out.includes(l.b.key));
    }
    for (const n of data.nodes.slice(1)) {
      assert.equal(n.parent.key, dir.parent.get(n.key));
      assert.ok(n.peers.includes(n.parent));
    }
  }
  assert.equal(relationLayers(g.nodes, identity(cross), 'out').max, 0);
  assert.equal(relationLayers(g.nodes, identity(cross), 'in').max, 3);
});

test('同一深度切换方向可返回，并保留用户选择的较大层数', () => {
  const view = { filter: [], focus: identity(a), direction: 'both', depth: 3 };
  const next = navigation(startNavigation(view), {type:'visit',values:{direction:'in'}});
  assert.equal(focusRange(relationLayers(g.nodes, view.focus, next.view.direction), next.view.depth).depth, 1);
  const back = navigation(next,{type:'back'});
  assert.equal(back.view.direction, 'both');
  assert.equal(focusRange(tree,back.view.depth).depth, 3);
  assert.equal(navigation(back,{type:'forward'}).view.direction,'in');
});

test('由三层逐层收起时内层位置稳定，外层分批退场，快速跳层延迟有界', () => {
  for (const space of [false,true]) {
    const positions = new Map();
    for (const depth of [3,2,1]) {
      const data = starData(focusRange(tree, depth).keys.map((key) => g.nodes.get(key)));
      positionLayers(data, tree.layers.slice(0,depth+1),1100,620,space,false,tree);
      for (const n of data.nodes) {
        const pos = [n.x,n.y,n.z];
        if (positions.has(n.key)) assert.deepEqual(pos,positions.get(n.key));
        positions.set(n.key,pos);
      }
    }
  }
  assert.equal(layerProgress(0,0),0);
  assert.ok(layerProgress(110,0) > layerProgress(110,1));
  assert.equal(layerProgress(390,999),1);
});
