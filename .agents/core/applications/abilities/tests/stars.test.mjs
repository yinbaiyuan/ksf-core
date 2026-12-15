import test from 'node:test';
import assert from 'node:assert/strict';
import { types } from '../model.js';
import { readFileSync } from 'node:fs';
import { icons, silhouettes, starColors, focusRing } from '../starSymbols.js';
import { starData, positionStars, spread, iconRadius, faceAt, isGraphTarget, hoverProjection } from '../starLayout.js';

test('重叠图标按绘制顺序命中前景，点击容差不会抢走可见图标', () => {
  const front = { u: 20, v: 20, heat: 0, size: 10, appear: 1 };
  const back = { ...front, u: 14, fade: 0.1 };
  const shown = [front, back];
  assert.equal(faceAt(shown, 20, 20), front);
  assert.equal(faceAt(shown, 8, 20), back);
  assert.equal(faceAt(shown, 32, 20), front);
  assert.equal(faceAt(shown, 34, 20), null);
  assert.equal(faceAt([{ ...front, appear: 0 }, back], 20, 20), back);
});

const make = (key, out = []) =>
  Object.freeze({ key, name: '同名能力', type: 'partner', out: Object.freeze(out), unresolved: [] });
const rows = [make('one', ['two', 'missing', 'one']), make('two', ['one']), make('alone')];

test('在全图聚焦时只接受中心、引用与被引用，淡化动画和查看邻居不扩大范围', () => {
  const data = starData([make('p', ['a']), make('in', ['p']), make('a', ['far']), make('far'), make('other')]);
  const { nodes, byKey } = data;
  const center = byKey.get('p');
  const targets = (main) => nodes.filter(n => isGraphTarget(n, byKey, main, null)).map(n => n.key);
  assert.deepEqual(targets(center), ['p', 'in', 'a']);
  byKey.get('far').fade = 1;
  byKey.get('a').fade = 0.1;
  assert.deepEqual(targets(center), ['p', 'in', 'a']);
  assert.deepEqual(targets(byKey.get('other')), ['other']);
  assert.deepEqual(targets(null), ['p', 'in', 'a', 'far', 'other']);
});

test('分层图允许间接关联，缩层或翻页后拒绝旧引擎回调和已退出节点', () => {
  const all = starData([make('a', ['b']), make('b', ['c']), make('c')]);
  const next = starData([make('a', ['b']), make('b')]);
  const allowed = (data, n) => isGraphTarget(n, data.byKey, data.nodes[0], true);
  assert.equal(allowed(all, all.nodes[2]), true);
  assert.equal(allowed(next, all.nodes[2]), false);
  assert.equal(allowed(next, all.nodes[1]), false);
  assert.equal(allowed(next, next.nodes[1]), true);
  assert.equal(allowed(next, null), false);
});

test('星图只在可见目录中连线，同名能力保持各自身份，双向关系占一个邻居位', () => {
  const { links, nodes, byKey } = starData(rows);
  assert.equal(links.length, 3);
  assert.deepEqual(byKey.get('one').peers, [byKey.get('two')]);
  assert.equal(nodes[2].deg, 0);
  assert.equal(starData([rows[1]]).links.length, 0);
  assert.notEqual(nodes[0], rows[0]);
});
test('空图、孤点和自引用在两种视角及窄窗内都有稳定的有限坐标', () => {
  for (const space of [true, false])
    for (const input of [[], rows.slice(0, 1), rows]) {
      const a = starData(input),
        b = starData(input);
      for (const d of [a, b]) positionStars(d, 125, 95, space, false);
      for (const [i, n] of a.nodes.entries()) {
        for (const field of ['x', 'y', 'z', 'ax', 'ay', 'az', 'r']) {
          assert.ok(Number.isFinite(n[field]));
          assert.equal(n[field], b.nodes[i][field]);
        }
      }
    }
});
test('切换中心沿真实直接引用展开，返回全图恢复锚点，不写回能力对象', () => {
  const data = starData([
    make('p', ['a', 'b', 'c']),
    make('x', ['p']),
    ...['a', 'b', 'c', 'other'].map((k) => make(k)),
  ]);
  positionStars(data, 1000, 680, false, true);
  const { nodes, byKey } = data;
  const center = byKey.get('p');
  spread(nodes, center, 1000, 680);
  assert.equal(new Set(center.peers.map((n) => [n.tx, n.ty].join(','))).size, 4);
  assert.equal(byKey.get('other').tx, byKey.get('other').ax);
  spread(nodes, null, 1000, 680);
  for (const n of nodes) assert.deepEqual([n.tx, n.ty], [n.ax, n.ay]);
});

test('图例和画布的四个裁切轮廓与对应原图尺寸一致', () => {
  assert.deepEqual(Object.keys(icons), Object.keys(types));
  const images = new Set();
  for (const [type, url] of Object.entries(icons)) {
    const png = readFileSync(new URL(url));
    assert.ok(url.endsWith('/art/' + type + '.png'));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
    assert.ok(png.readUInt32BE(16) >= 300);
    assert.equal(silhouettes[type].size, png.readUInt32BE(16));
    assert.match(silhouettes[type].path, /^M.+Z$/);
    images.add(png.toString('base64'));
  }
  assert.equal(images.size, Object.keys(types).length);
});

test('切换明暗时保留类型和关系区分', () => {
  for (const light of [true, false]) {
    const { node, incoming, outgoing } = starColors(light);
    assert.deepEqual(Object.keys(node), Object.keys(types));
    assert.notEqual(incoming, outgoing);
    assert.equal(new Set(Object.values(node)).size, Object.keys(types).length);
    for (const key of Object.keys(types)) {
      assert.match(node[key], /^#[0-9a-f]{6}$/i);
      assert.notEqual(node[key], starColors(!light).node[key]);
    }
  }
});

test('节点半径随显示空间调整，疏图中的图标放大，布局锚点保持不变', () => {
  const compact = iconRadius(4.1, 770, 550, 121);
  assert.ok(compact >= 8);
  assert.ok(iconRadius(4.1, 770, 550, 40) > compact);
  assert.ok(iconRadius(8, 770, 550, 121) > compact);
  assert.ok(iconRadius(21, 1600, 900, 1) <= 19);
});

test('悬浮光效与图标同心，随节点位移、缩放与热度更新', () => {
  const node = { u: 90, v: 120, size: 25, heat: 0, fade: 1 };
  assert.equal(hoverProjection(node), 'translate(65px, 95px) scale(0.5)');
  Object.assign(node, { u: 80, v: 100, heat: 1, size: 50 });
  assert.equal(hoverProjection(node), 'translate(21px, 41px) scale(1.18)');
});

test('移出、退隐及位于三维相机后方的节点不显示悬浮光效', () => {
  const node = { u: 40, v: 80, size: 18, heat: 0, fade: 1 };
  assert.equal(hoverProjection(null), null);
  assert.equal(hoverProjection({ ...node, fade: 0.1 }), null);
  assert.equal(hoverProjection({ ...node, u: NaN }), null);
});

test('搭档悬浮无外圈，选中时只有静态圈，其他类型维持原有反馈', () => {
  for (const paused of [false, true]) {
    assert.equal(focusRing('partner', paused, false), 'none');
    assert.equal(focusRing('partner', paused, true), 'still');
    for (const type of ['assistant', 'competency', 'data-package']) {
      assert.equal(focusRing(type, paused, false), paused ? 'still' : 'orbit');
    }
  }
});
