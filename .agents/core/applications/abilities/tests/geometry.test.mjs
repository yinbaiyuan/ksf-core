import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, overview, neighbourhood, captions, curve } from '../geometry.js';
const center = {
  key: 'main',
  inc: ['a', 'main'],
  out: ['a', ...Array.from({ length: 14 }, (_, i) => String(i))],
};
test('高连接节点逐组可达，双向引用只出现一次，中心不重复', () => {
  for (const h of [250, 410, 550, 840]) {
    const page = neighbourhood(center, h);
    const seen = new Set();
    for (let i = 0; i < page.pages; i++) {
      const next = neighbourhood(center, h, page.pageKey(i));
      assert.equal(next.index, i);
      assert.equal(next.keys.length, new Set(next.keys).size);
      for (const k of next.keys) seen.add(k);
      const pts = layout(
        next.keys.map((key) => ({ key, inc: [], out: [], ...(key === 'main' ? center : {}) })),
        [],
        540,
        h,
        'main',
      );
      assert.ok(pts.get('a').x < 0);
      for (const [key, p] of pts) {
        if (!['a', 'main'].includes(key)) assert.ok(p.x > 0);
        assert.ok(Math.abs(p.y) < h / 2);
      }
    }
    assert.deepEqual(seen, new Set([...center.inc, ...center.out]));
  }
});
test('全图稳定、无向量溢出，布局不改写引用，反向和自环可区分', () => {
  const nodes = Array.from({ length: 121 }, (_, i) => ({ key: String(i), inc: [], out: [] }));
  const edges = nodes.slice(1).map((n) => ({ source: String(Number(n.key) - 1), target: n.key }));
  const graph = layout(nodes, edges, 980, 625);
  assert.deepEqual(layout(nodes, edges, 980, 625), graph);
  assert.ok([...graph.values()].every((p) => Math.abs(p.x) <= 435 && Math.abs(p.y) <= 255));
  assert.equal(edges[0].source, '0');
  const a = { x: 100, y: 100, r: 15 },
    b = { x: 225, y: 180, r: 15 };
  assert.notEqual(curve(a, b, true, true), curve(b, a, true, true));
  for (const path of [curve(a, a, false, false), curve(a, b, true, false)])
    assert.doesNotMatch(path, /NaN|Infinity/);
});
test('高亮关联时保留其他可读名称', () => {
  const pts = ['中心', '邻居', '其余'].map((name, i) => ({
    x: 125 + i * 110,
    y: 110,
    r: 18,
    n: { key: name, name },
    priority: [100, 60, 1][i],
  }));
  assert.deepEqual(
    captions(pts, 500, 300, '中心', null, 1).map((p) => p.name),
    ['中心', '邻居', '其余'],
  );
});

test('悬停时固定鼠标下的标签，移开后重新避让', () => {
  const point = { n: { key: 'a', name: '产品搭档' }, x: 150, y: 120, priority: 3, r: 12 };
  const block = { n: { key: 'b', name: '邻居' }, x: 150, y: 152, priority: 1, r: 12 };
  const pinned = captions([point, block], 500, 350, null, null, 1)[0];
  const lit = { ...point, priority: 100, r: 20 };
  const [held] = captions([lit], 500, 350, 'a', null, 1, pinned);
  assert.deepEqual([held.cx, held.cy], [pinned.cx, pinned.cy]);
  assert.notEqual(captions([lit], 500, 350, 'a', null, 1)[0].cy, pinned.cy);
});

test('全图为图标和名称共同留位，121 个节点无标签碰撞，悬停不挪位', () => {
  const nodes = Array.from({ length: 121 }, (_, i) => ({
    key: String(i),
    name: i % 3 ? '项目方案' : '需求分析·天花板测算专家',
    inc: i ? [String(i - 1)] : [],
    out: i < 120 ? [String(i + 1)] : [],
  }));
  const world = layout(nodes, [], 980, 625);
  for (const [w, h] of [
    [978, 500],
    [978, 570],
    [1438, 720],
    [1600, 840],
    [478, 282],
  ]) {
    const slots = overview(nodes, world, w, h);
    assert.equal(slots.size, nodes.length);
    const pts = nodes.map((n) => {
      const p = slots.get(n.key);
      return { ...p, n, x: p.x + w / 2, y: p.y + h / 2, priority: n.inc.length + n.out.length };
    });
    const labels = captions(pts, w, h, null, null, 1);
    if (w >= 978) assert.equal(labels.length, nodes.length);
    else assert.ok(labels.length >= 20 && labels.length < nodes.length);
    for (const [i, l] of labels.entries()) {
      assert.ok(l.cx >= l.width / 2 && l.cx + l.width / 2 <= w && l.cy > 0 && l.cy < h);
      assert.ok(
        !labels
          .slice(i + 1)
          .some(
            (b) =>
              Math.abs(l.cx - b.cx) < (l.width + b.width) / 2 &&
              Math.abs(l.cy - b.cy) < (l.font + b.font) / 2,
          ),
      );
      assert.ok(
        !pts.some((b) => Math.abs(l.cx - b.x) < l.width / 2 + b.r && Math.abs(l.cy - b.y) < l.font / 2 + b.r),
      );
    }
    const target = labels.at(-1);
    const hovered = captions(pts, w, h, target.n.key, null, 1, target);
    assert.deepEqual(
      hovered.map((l) => [l.n.key, l.cx, l.cy]).sort(),
      labels.map((l) => [l.n.key, l.cx, l.cy]).sort(),
    );
  }
});
test('同主题名称保留区分信息，放大后展开完整名称', () => {
  const pts = ['时间管理·反馈', '时间管理·匹配'].map((name, i) => ({
    n: { name, key: name },
    space: 70,
    x: 110 + i * 200,
    y: 100,
    r: 12,
    font: 12,
    priority: 1,
  }));
  const names = (z) => captions(pts, 500, 300, null, null, z).map((p) => p.name);
  assert.deepEqual(names(1), ['时间…反馈', '时间…匹配']);
  assert.deepEqual(
    names(2),
    pts.map((p) => p.n.name),
  );
});
