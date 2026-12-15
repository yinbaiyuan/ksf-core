import test from 'node:test';
import assert from 'node:assert/strict';
import { toolbarLayout } from '../toolbarLayout.js';
const tools = Object.entries({ orbit: 55, motion: 60, labels: 50, theme: 40, refresh: 80 }).map(
  ([id, priority]) => ({ id, priority }),
);
test('宽窗按显示、刷新分组，优先保留完整工具', () => {
  const { groups, menu, compact } = toolbarLayout(tools, 385);
  assert.deepEqual(
    groups.map((g) => g.map((a) => a.id)),
    [['orbit', 'motion', 'labels', 'theme'], ['refresh']],
  );
  assert.deepEqual(menu, []);
  assert.equal(compact, false);
  assert.equal(toolbarLayout(tools, 310).compact, true);
  assert.equal(toolbarLayout(tools, 310).menu.length, 0);
});
test('扣除固定导航与右侧组件后按剩余空间收纳，操作唯一可达', () => {
  for (let w = 0; w < 800; w++)
    for (const items of [tools, tools.slice(1), tools.slice(-1)]) {
      const { groups, menu, compact } = toolbarLayout(items, w);
      const shown = groups.flat();
      assert.deepEqual([...shown, ...menu].map((a) => a.id).sort(), items.map((a) => a.id).sort());
      if (shown.length) {
        assert.equal(shown.at(-1).id, 'refresh');
        const size =
          shown.length * (compact ? 56 : 66) +
          (shown.length - 1) * (compact ? 4 : 8) +
          (groups.length - 1) * (compact ? 8 : 14) +
          (menu.length ? 38 : 0);
        assert.ok(size <= w);
      }
      if (w < 56) assert.equal(menu.length, items.length);
    }
});
