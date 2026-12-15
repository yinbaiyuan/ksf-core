import test from 'node:test';
import assert from 'node:assert/strict';
import { graphClicks } from '../graphClicks.js';

function graph() {
  const calls = [];
  const timers = new Set();
  const actions = graphClicks({
    choose: (key) => calls.push(['detail', key]),
    refocus: (key) => calls.push(['focus', key]),
  }, {
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  return { ...actions, calls, flush() {
    for (const fn of timers) fn();
    timers.clear();
  }};
}

test('聚焦后双击同一能力仅切换一次中心，不先打开详情', () => {
  const g = graph();
  g.click('a', true);
  assert.deepEqual(g.calls, []);
  g.click('a', true);
  g.flush();
  assert.deepEqual(g.calls, [['focus', 'a']]);
});

test('全图单击即时选择，聚焦图单击仍查详情，分开的单击不切换中心', () => {
  const g = graph();
  g.click('a', false);
  assert.deepEqual(g.calls, [['detail', 'a']]);
  g.click('b', true);
  g.flush();
  g.click('b', true);
  g.flush();
  assert.deepEqual(g.calls, [['detail','a'], ['detail','b'], ['detail','b']]);
});

test('连续点击不同节点、点击空白与撤销等待均不触发聚焦', () => {
  const g = graph();
  g.click('a', true);
  g.click('b', true);
  g.flush();
  g.click('c', true);
  g.click(null, true);
  g.click('d', true);
  g.cancel();
  g.flush();
  assert.deepEqual(g.calls, [['detail','b'], ['detail',null]]);
});

test('聚焦时默认标记中心，按下、等待双击、详情打开时标记连续', () => {
  const g = graph();
  assert.equal(g.feedbackKey(null, 'a', 'a'), 'a');
  assert.equal(g.feedbackKey('b', 'a', 'a'), 'b');
  g.click('b', true);
  assert.equal(g.feedbackKey(null, 'a', 'a'), 'b');
  assert.deepEqual(g.calls, []);
  g.flush();
  assert.equal(g.feedbackKey(null, 'b', 'a'), 'b');
  assert.equal(g.feedbackKey(null, null, 'a'), 'a');
  assert.equal(g.feedbackKey(null, 'b', null), null);
});

test('从邻居单击回中心，判定结束后仍标记中心，收起详情时也保留', () => {
  const g = graph();
  assert.equal(g.feedbackKey(null, 'b', 'a'), 'b');
  assert.equal(g.feedbackKey('a', 'b', 'a'), 'a');
  g.click('a', true);
  assert.equal(g.feedbackKey(null, 'b', 'a'), 'a');
  g.flush();
  assert.deepEqual(g.calls, [['detail', 'a']]);
  assert.equal(g.feedbackKey(null, g.calls[0][1], 'a'), 'a');
  assert.equal(g.feedbackKey(null, null, 'a'), 'a');
  assert.equal(g.feedbackKey(null, null, null), null);
});

test('快速换点、撤销、双击后不残留错误的查看标记', () => {
  const g = graph();
  g.click('b', true);
  g.click('c', true);
  assert.equal(g.feedbackKey(null, 'd', 'a'), 'c');
  g.cancel();
  assert.equal(g.feedbackKey(null, 'd', 'a'), 'd');
  g.click('c', true);
  g.click('c', true);
  assert.equal(g.feedbackKey(null, 'c', 'c'), 'c');
  g.flush();
  assert.deepEqual(g.calls, [['focus','c']]);
});
