import assert from 'node:assert/strict';
import test from 'node:test';
import { dayPainter } from '../src/controls/day-switch-art.ts';

// Record actual drawing commands. Checking aria-checked or the number of
// canvases alone misses a static icon travelling with the cap.
function fixture() {
  const style = () => ({
    getPropertyValue(k) {
      return this[k];
    },
    setProperty(k, v) {
      this[k] = v;
    },
  });
  const dots = [],
    trail = [];
  const face = {
    setTransform() {},
    clearRect() {
      dots.length = 0;
    },
    save() {},
    restore() {},
    rotate() {},
    translate(x, y) {
      if (Math.round(this.globalAlpha * 255)) dots.push([x, y]);
    },
    beginPath() {},
    roundRect() {},
    fill() {},
  };
  const ink = {
    setTransform() {},
    clearRect() {
      trail.length = 0;
    },
    beginPath() {},
    fill() {},
    arc(x, y, r) {
      trail.push([x, y, r]);
    },
  };
  const tile = { style: style(), querySelector: () => ({ getContext: () => face }) };
  const frame = {
    style: style(),
    dataset: {},
    querySelector(selector) {
      if (selector === '.ksf-day-trail') return { getContext: () => ink };
      if (selector === '.ksf-day-tile') return tile;
      return { style: style() };
    },
  };
  const draw = dayPainter(frame);
  return (p, q = p, hover = 0) => {
    draw({ p, q, hover, press: 0, velocity: 0, impact: 0, ax: 0, ay: 0, gazeX: 0, gazeY: 0 });
    return {
      dots: dots.slice(),
      trail: trail.slice(),
      sky: frame.dataset.sky,
      angle: frame.style['--angle'],
    };
  };
}
test('ThemeToggle draws the reference sun, eclipse and moon from a shared matrix', () => {
  const paint = fixture(),
    sun = paint(1),
    ring = paint(0.5),
    moon = paint(0);
  assert.deepEqual([sun.sky, moon.sky], ['light', 'dark']);
  assert.deepEqual([sun.dots.length, ring.dots.length, moon.dots.length], [65, 67, 67]);
  const radii = ring.dots.map(([x, y]) => Math.hypot(x, y).toFixed(1));
  assert.equal(radii.filter((r) => r === '20.5').length, 34);
  assert.equal(radii.filter((r) => r === '15.8').length, 33);
  for (const [x, y] of [
    [3, -4],
    [6, 0],
    [0, -7],
  ])
    assert(moon.dots.some(([a, b]) => a === x * 3.49 && b === y * 3.49));
  assert.deepEqual(paint(1), sun);
});
test('ThemeToggle redirects its points, highlight and stippled track at the same cap position', () => {
  const paint = fixture(),
    left = paint(0.5, 0.69),
    right = paint(0.5, 0.31);
  assert.notDeepEqual(left.dots, right.dots);
  assert.notEqual(left.angle, right.angle);
  assert(left.trail.length > 0);
  assert.notDeepEqual(left.trail, right.trail);
  assert.notDeepEqual(paint(1).trail, paint(1, 1, 1).trail);
});
