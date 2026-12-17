import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { componentContracts } from '../src/component-catalog.js';
import { createMotion } from '../src/refraction/motion.js';
import { recordData } from '../src/refraction/records.js';

test('the numbered optical controls use public SDK examples without dropping the existing examples', () => {
  const sections =
    'slider switch checkbox radio-group toggle-group text-field select number-field tags-input tabs pagination button dial search-field color-picker time-picker rating otp-input slide-to-confirm steps progress table calendar tree-view accordion ai-prompt dialog drawer popover toast'.split(
      ' ',
    );
  for (const section of sections) {
    const id = section + '.refraction';
    const entry = componentContracts.find((c) => c.showcase.recommended === id);
    assert.ok(entry, id);
    assert.ok(
      entry.examples.some((e) => e.id !== id),
      section,
    );
    const example = entry.examples.find((e) => e.id === id);
    const source = readFileSync(new URL('../' + example.file, import.meta.url), 'utf8');
    assert.match(source, /appearance="refraction"/);
    assert.match(source, /@ksf\/sdk\//);
  }
  assert.ok(
    componentContracts.find((c) => c.id === 'ACT-21')?.examples.some((e) => e.id === 'kokonut.switch-button'),
  );
});

test('record changes in a control do not mutate props or a sibling instance', () => {
  const shared = { records: [{ id: 1, name: '评审', checks: [true, false] }] };
  const a = recordData(shared),
    b = recordData(shared);
  a.records[0].checks[0] = false;
  a.records[0].name = '归档';
  assert.equal(b.records[0].name, '评审');
  assert.deepEqual(shared.records[0].checks, [true, false]);
  assert.deepEqual(b.records[0].checks, [true, false]);
});

function clock(reduce = false) {
  const frames = new Map();
  let id = 0,
    now = performance.now() + 16;
  const view = Object.assign(new EventTarget(), {
    AbortController,
    matchMedia: () => Object.assign(new EventTarget(), { matches: reduce }),
    requestAnimationFrame(fn) {
      frames.set(++id, fn);
      return id;
    },
    cancelAnimationFrame(key) {
      frames.delete(key);
    },
  });
  const ownerDocument = Object.assign(new EventTarget(), {
    defaultView: view,
    createElement: () => ({
      getContext() {
        return {};
      },
    }),
  });
  const stage = Object.assign(new EventTarget(), {
    ownerDocument,
    dataset: { instance: 'test' },
    querySelectorAll: () => [],
    querySelector: () => null,
    getAnimations: () => [],
  });
  const motion = createMotion(stage, {}, () => {});
  const tick = () => {
    const pending = [...frames.values()];
    frames.clear();
    now += 16;
    for (const paint of pending) paint(now);
  };
  return { motion, frames, tick };
}
test('interrupting a spring preserves velocity and idle or disposed instances request no frames', () => {
  const { motion, frames, tick } = clock();
  const s = motion.spring(0);
  s.to(1);
  tick();
  const state = [s.x, s.v];
  assert.ok(s.x > 0 && s.x < 1 && s.v > 0);
  s.to(0);
  assert.deepEqual([s.x, s.v], state);
  assert.equal(frames.size, 1);
  for (let n = 0; n < 150 && frames.size; n++) tick();
  assert.deepEqual([s.x, s.v, frames.size], [0, 0, 0]);
  s.to(1);
  motion.setPaused(true);
  assert.equal(frames.size, 0);
  motion.setPaused(false);
  assert.equal(frames.size, 1);
  motion.destroy();
  assert.equal(frames.size, 0);
});
test('reduced motion keeps the result with no spring tail', () => {
  const { motion, tick, frames } = clock(true);
  const s = motion.spring(0);
  s.to(1);
  s.kick(10);
  tick();
  assert.deepEqual([s.x, s.v, frames.size], [1, 0, 0]);
  motion.destroy();
});

test('ACT-01 waits for confirmation and resets a failed submit without a checkmark', async () => {
  const { mount } = await import('../src/refraction/button.js');
  const noop = () => {};
  const button = { style: {}, addEventListener: noop, querySelector: noop, getAttribute: noop };
  const spring = (x = 0) => ({
    x,
    t: x,
    to(next) {
      this.t = this.x = next;
    },
  });
  const motion = {
    ...Object.fromEntries(['abs', 'sin', 'cos', 'sqrt'].map((k) => [k, Math[k]])),
    PI: Math.PI,
    TAU: 2 * Math.PI,
    clock: 0,
    config: { type: 'submit', label: '保存连接', value: 'idle' },
    $: (selector) => (selector === '#save' ? button : { style: {} }),
    feedback: {},
    reduced: { matches: false },
    stage: { dataset: {} },
    surface: () => Array.from({ length: 4 }, () => spring()),
    spring,
    optic: () => noop,
    detent: () => ({ arm: noop, step: noop }),
    pixels: () => ({ start: noop, dot: noop }),
    setAttr: (node, key, value) => {
      node[key] = value;
    },
    wake: noop,
    continueMotion: noop,
    cue: noop,
    motion: noop,
    put: noop,
    tilt: noop,
    animate: noop,
    clamp: (x) => x,
    smooth: () => 0,
    mix: (a) => a,
  };
  let paint;
  motion.draw = (fn) => {
    paint = fn;
  };
  const action = mount(motion);
  const tick = (seconds) => {
    motion.clock += seconds;
    paint();
    return button.label;
  };
  assert.equal(button.type, 'submit');
  button.onclick();
  assert.equal(tick(0.1), '保存连接'); // Native validation may reject the submit.
  action.write('saving');
  assert.equal(tick(4), '保存中');
  assert.equal(button.disabled, true);
  action.write('idle');
  assert.equal(tick(0.1), '保存连接');
  assert.equal(button.disabled, false);
  assert.equal(motion.feedback.textContent, '');
  action.write('saving');
  assert.equal(tick(5), '保存中');
  action.write('success');
  assert.equal(tick(0.5), '已保存');
  assert.equal(tick(2), '保存连接');
  assert.equal(button.disabled, false);
});
