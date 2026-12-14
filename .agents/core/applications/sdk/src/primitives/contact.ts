import type { PointerEvent } from 'react';

export const spring = (x: number) => ({ x, v: 0 });
export function integrate(s: ReturnType<typeof spring>, target: number, w: number, z: number, dt: number) {
  s.v += ((target - s.x) * w * w - 2 * z * w * s.v) * dt;
  s.x += s.v * dt;
  if (Math.abs(s.x - target) < 0.0008 && Math.abs(s.v) < 0.014) {
    s.x = target;
    s.v = 0;
  }
  return s.x !== target || s.v !== 0;
}

function track(key: HTMLElement, win: Window) {
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
  const x = spring(0),
    y = spring(0),
    hover = spring(0),
    load = spring(0);
  let box = key.getBoundingClientRect(),
    px = 0,
    py = 0,
    over = false,
    down = false,
    frame = 0,
    previous = 0;
  const style = key.style;
  function paint(now: number) {
    frame = 0;
    if (
      !key.isConnected ||
      reduce.matches ||
      key.ownerDocument.hidden ||
      (!key.hasAttribute('data-contact') && !key.matches('.ksf-checkbox-label,.ksf-select-wrap'))
    ) {
      dispose();
      return;
    }
    let dt = Math.min(0.05, (now - previous) / 1000 || 0.016),
      moving = false;
    previous = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 160);
      const a = integrate(x, px, 28, 0.82, h),
        b = integrate(y, py, 28, 0.82, h);
      const c = integrate(hover, +over, 23, 0.77, h),
        d = integrate(load, +down, down ? 45 : 32, down ? 0.85 : 0.62, h);
      moving = a || b || c || d;
      dt -= h;
    }
    if (!over && !down && !moving) {
      dispose();
      return;
    }
    // Fold 08. The lower contact edge, the centre of the cap and the light
    // respond to different signals. Reversals preserve velocity.
    const wide = box.width > 104,
      light = hover.x,
      force = load.x,
      bias = force * x.x;
    const set = (name: string, n: number, unit = '') => style.setProperty('--ksf-' + name, n.toFixed(3) + unit);
    if (!key.hasAttribute('data-pressing')) key.setAttribute('data-pressing', '');
    set('light-x', 50 + x.x * 44, '%');
    set('light-y', 50 + y.x * 45, '%');
    set('spot-x', 35 + x.x * 32, '%');
    set('spot-y', y.x * 34, '%');
    set('tilt-x', -y.x * (0.62 * light + 2.9 * force), 'deg');
    set('tilt-y', x.x * (0.23 * light + (wide ? 1.8 : 2.65) * force), 'deg');
    set('roll', bias * (wide ? 0.54 : 1.3), 'deg');
    set('load', force);
    set('rise', -0.57 * light + 1.88 * force, 'px');
    set('bias', -0.3 * bias, 'px');
    set('shine', Math.min(0.95, 0.16 + light * 0.55 + Math.abs(load.v) * 0.014));
    if (moving) frame = win.requestAnimationFrame(paint);
  }
  function dispose() {
    win.cancelAnimationFrame(frame);
    for (const name of [
      'light-x',
      'light-y',
      'spot-x',
      'spot-y',
      'tilt-x',
      'tilt-y',
      'roll',
      'load',
      'rise',
      'bias',
      'shine',
    ])
      style.removeProperty('--ksf-' + name);
    key.removeAttribute('data-pressing');
    tracks.delete(key);
  }
  function feed(e: PointerEvent<HTMLElement>) {
    if (reduce.matches) {
      dispose();
      return;
    }
    if (e.type === 'pointerenter' || e.type === 'pointerdown') box = key.getBoundingClientRect();
    over = !['pointerleave', 'pointercancel'].includes(e.type);
    if (e.type === 'pointerdown') down = true;
    if (e.type === 'pointerup' || !over || !e.buttons) down = false;
    const unit = (n: number) => Math.min(1, Math.max(-1, 2 * n - 1));
    px = over ? unit((e.clientX - box.left) / (box.width || 1)) : 0;
    py = over ? unit((e.clientY - box.top) / (box.height || 1)) : 0;
    if (!frame) {
      previous = win.performance.now();
      frame = win.requestAnimationFrame(paint);
    }
  }
  return { feed, dispose };
}
const tracks = new WeakMap<HTMLElement, ReturnType<typeof track>>();
export function contact(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget,
    win = el.ownerDocument.defaultView;
  if (!win || !e.isPrimary || el.matches(':disabled,[aria-disabled=true]')) return;
  let current = tracks.get(el);
  if (!current) {
    if (e.defaultPrevented || e.type === 'pointerleave' || e.type === 'pointercancel' || e.type === 'pointerup')
      return;
    current = track(el, win);
    tracks.set(el, current);
  }
  current.feed(e);
}
export const contactEvents = {
  onPointerEnter: contact,
  onPointerDown: contact,
  onPointerMove: contact,
  onPointerUp: contact,
  onPointerCancel: contact,
  onPointerLeave: contact,
};
