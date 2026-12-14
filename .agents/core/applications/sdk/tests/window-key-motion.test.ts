import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceKey,
  atRest,
  enterMs,
  returnMs,
  windowKeyFrame,
  type WindowMark,
} from '../src/desktop/window-key-motion.ts';

const sample = (mark: WindowMark, time: number, side: 1 | -1 = 1) =>
  windowKeyFrame(mark, advanceKey(atRest, true, side, time));

test('the window controls draw only while moving and return from the interrupted stroke', () => {
  assert.equal(enterMs, 480);
  assert.equal(returnMs, 124);
  const first = advanceKey(atRest, true, 1, 152);
  const leaving = advanceKey(first, false, 1, 62);
  assert.equal(leaving.elapsed, 152);
  assert.equal(leaving.strength, 0.5);
  assert.deepEqual(advanceKey(leaving, true, -1, 0), leaving);
  assert.equal(advanceKey(leaving, true, -1, 40).side, -1);
  assert.deepEqual(advanceKey(first, false, 1, 124), atRest);
  for (const mark of ['close', 'min', 'max', 'restore'] as const) {
    const held = sample(mark, 480);
    assert.deepEqual(sample(mark, 5000), held);
    assert.equal(held.rim.length + held.gleams.length, 0);
    assert.equal(windowKeyFrame(mark, atRest).rim.length, 0);
    assert.ok(sample(mark, 145).rimOpacity > 0);
    assert.equal(sample(mark, 145, -1).rim[0].transform, 'scale(-1 1)');
  }
});

test('close follows two strokes, minimize curves toward the entry side and then levels out', () => {
  const [first, second] = sample('close', 50).strokes;
  assert.ok(first.strokeDasharray);
  assert.equal(second.strokeDasharray, undefined);
  assert.ok(sample('close', 115).strokes[1].strokeDasharray);
  const wave = sample('min', 160).strokes[0];
  assert.equal(wave.fill, 'currentColor');
  assert.match(wave.d, /^M-6\.84 -0\.89L/);
  // Reversing the pen swaps the two outline edges. Compare the path down the middle.
  const centers = (side: 1 | -1) =>
    sample('min', 160, side)
      .gleams[0].d.slice(1)
      .split('L')
      .map((point) => point.split(' ').map(Number));
  const right = centers(-1);
  centers(1).forEach(([x, y], index) => {
    assert.equal(right[index][0] + x, 0);
    assert.equal(right[index][1], y);
  });
  assert.equal(sample('min', 480).strokes[0].d, 'M-6.19 0H6.19');
});

test('maximize and restore have four independent corners and stay inside the key face', () => {
  assert.match(sample('max', 0).strokes[0].d, /^M-2\.18 -5\.03Q/);
  assert.match(sample('restore', 0).strokes[0].d, /^M-5\.03 -2\.18Q/);
  for (const mark of ['max', 'restore'] as const) {
    for (const side of [1, -1] as const) {
      for (let ms = 0; ms <= 480; ms += 8) {
        const { strokes } = sample(mark, ms, side);
        assert.equal(strokes.length, 4);
        for (const { d, strokeWidth } of strokes) {
          assert.doesNotMatch(d, /NaN|Infinity/);
          for (const match of d.matchAll(/-?\d+(?:\.\d+)?/g))
            assert.ok(Math.abs(Number(match[0])) + strokeWidth / 2 < 14);
        }
      }
    }
  }
});
