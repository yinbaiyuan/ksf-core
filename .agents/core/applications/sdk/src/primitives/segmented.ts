import { useLayoutEffect, useRef, type RefObject } from 'react';
import { spring, integrate } from './contact';
import { useWindowContext } from '../window-context';

// Read the label boxes once on layout changes. Motion and ink share exactly
// the same two edge coordinates, including when a disabled stop is crossed.
function bind(root: HTMLElement) {
  const view = root.ownerDocument.defaultView!;
  const reduced = view.matchMedia('(prefers-reduced-motion:reduce)');
  const key = root.querySelector<HTMLElement>('.ksf-segmented-thumb')!;
  const start = spring(0),
    end = spring(0);
  let frame = 0,
    previous = 0,
    hot = false,
    vertical = false,
    lo = 0,
    hi = 0;
  let spans: { el: HTMLElement; offset: number; center: number; icon: number }[] = [];
  const allowed = () => root.dataset.active === 'true' && !reduced.matches && !root.ownerDocument.hidden;
  function paint() {
    const a = start.x,
      b = Math.max(a + 1, end.x);
    key.style.transform = vertical ? 'translateY(' + a + 'px)' : 'translateX(' + a + 'px)';
    key.style[vertical ? 'height' : 'width'] = b - a + 'px';
    for (const { el, offset, center, icon } of spans) {
      el.toggleAttribute('data-covered', center >= a && center < b);
      el.toggleAttribute('data-icon-covered', icon >= a && icon < b);
      el.style.setProperty('--ksf-ink-a', a - offset + 'px');
      el.style.setProperty('--ksf-ink-b', b - offset + 'px');
    }
  }
  function settle() {
    view.cancelAnimationFrame(frame);
    frame = 0;
    start.x = lo;
    end.x = hi;
    start.v = end.v = 0;
    paint();
  }
  function travel(t: number) {
    frame = 0;
    if (!allowed()) return settle();
    let dt = Math.min(0.05, Math.max(0, (t - previous) / 1000)),
      moving = true;
    previous = t;
    while (dt > 0) {
      const h = Math.min(1 / 180, dt),
        outward = lo + hi > start.x + end.x;
      const left = integrate(start, lo, outward ? 26 : 38, 0.81, h);
      const right = integrate(end, hi, outward ? 38 : 26, 0.81, h);
      moving = left || right;
      dt -= h;
    }
    paint();
    if (moving) frame = view.requestAnimationFrame(travel);
  }
  const observed = new Set<HTMLElement>();
  const ro = new view.ResizeObserver(measure);
  ro.observe(root);
  function measure() {
    const labels = Array.from(root.querySelectorAll<HTMLElement>(':scope > label'));
    for (const item of observed)
      if (item.parentElement !== root) {
        ro.unobserve(item);
        observed.delete(item);
      }
    const nextVertical = root.dataset.orientation === 'vertical';
    const snap = !hot || vertical !== nextVertical || !allowed();
    vertical = nextVertical;
    const pos = vertical ? 'offsetTop' : 'offsetLeft',
      size = vertical ? 'offsetHeight' : 'offsetWidth';
    spans = labels.map((el) => {
      if (!observed.has(el)) {
        ro.observe(el);
        observed.add(el);
      }
      const content = el.querySelector<HTMLElement>('.ksf-segment-copy')!;
      const word = content.querySelector<HTMLElement>('.ksf-segment-text')!;
      const offset = el[pos] + content[pos] + word[pos];
      const center = offset + word[size] / 2;
      const glyph = content.querySelector<HTMLElement>('.ksf-segment-glyph');
      const icon = glyph ? el[pos] + content[pos] + glyph[pos] + glyph[size] / 2 : center;
      return { el, offset, center, icon };
    });
    const item = labels.find((n) => n.hasAttribute('data-selected'));
    key.hidden = !item;
    hot = !!item && item[size] > 0;
    if (!hot || !item) {
      lo = hi = -1;
      return settle();
    }
    const from = item[pos],
      to = from + item[size];
    key.style.left = (vertical ? item.offsetLeft : 0) + 'px';
    key.style.top = (vertical ? 0 : item.offsetTop) + 'px';
    key.style[vertical ? 'width' : 'height'] = (vertical ? item.offsetWidth : item.offsetHeight) + 'px';
    const changed = lo !== from || hi !== to;
    lo = from;
    hi = to;
    if (snap) return settle();
    paint();
    if (changed && !frame) {
      previous = view.performance.now();
      frame = view.requestAnimationFrame(travel);
    }
  }
  reduced.addEventListener('change', measure);
  root.ownerDocument.addEventListener('visibilitychange', measure);
  return {
    measure,
    destroy() {
      ro.disconnect();
      view.cancelAnimationFrame(frame);
      reduced.removeEventListener('change', measure);
      root.ownerDocument.removeEventListener('visibilitychange', measure);
    },
  };
}
export function useSegmentedKey(
  root: RefObject<HTMLElement | null>,
  value: string,
  layout: string,
  options: unknown,
) {
  const ref = useRef<ReturnType<typeof bind> | null>(null);
  const { active, enabled } = useWindowContext();
  useLayoutEffect(() => {
    if (!root.current) return;
    const controller = bind(root.current);
    ref.current = controller;
    return () => {
      controller.destroy();
      ref.current = null;
    };
  }, [root]);
  useLayoutEffect(() => ref.current?.measure(), [active, enabled, value, layout, options]);
}
