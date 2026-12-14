import { useRef, useLayoutEffect } from 'react';
import { spring, integrate } from '../primitives/contact';
import { useWindowContext } from '../window-context';

// Only the paper moves. Keep the month header, focus, and native grid
// in place. The spring retains its velocity when paging reverses.
export function useMonthTurn(month: string) {
  const page = useRef<HTMLTableElement>(null);
  const last = useRef(month);
  const phase = useRef(spring(0));
  const { active, enabled } = useWindowContext();
  useLayoutEffect(() => {
    const old = last.current;
    last.current = month;
    const node = page.current?.tBodies[0],
      view = node?.ownerDocument.defaultView;
    if (!node || !view) return;
    const media = view.matchMedia('(prefers-reduced-motion: reduce)');
    const s = phase.current;
    if (!active || !enabled || media.matches || node.ownerDocument.hidden) {
      s.x = s.v = 0;
      return;
    }
    if (old === month) return;
    let frame = 0,
      prior = view.performance.now();
    const direction = old < month ? 1 : -1;
    s.x = Math.max(-1, Math.min(1, s.x + direction));
    function cancel() {
      view!.cancelAnimationFrame(frame);
      node!.style.removeProperty('transform');
      node!.style.removeProperty('transform-origin');
      media.removeEventListener('change', rest);
    }
    function rest() {
      s.x = s.v = 0;
      cancel();
    }
    function draw() {
      node!.style.transformOrigin = s.x > 0 ? 'left top' : 'right top';
      node!.style.transform = 'perspective(650px) rotateY(' + s.x * -7 + 'deg) translateX(' + s.x * 4 + 'px)';
    }
    function tick(now: number) {
      let moving = true,
        dt = Math.max(0, Math.min(0.05, (now - prior) / 1000));
      prior = now;
      while (dt > 0) {
        const h = Math.min(dt, 1 / 180);
        moving = integrate(s, 0, 27, 0.8, h);
        dt -= h;
      }
      if (!moving || node!.ownerDocument.hidden) return rest();
      draw();
      frame = view!.requestAnimationFrame(tick);
    }
    media.addEventListener('change', rest);
    draw();
    frame = view.requestAnimationFrame(tick);
    return cancel;
  }, [month, active, enabled]);
  return page;
}
