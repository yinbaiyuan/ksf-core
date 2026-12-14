import { useLayoutEffect, useRef, type RefObject } from 'react';

const clamp = (x: number) => Math.max(0, Math.min(x, 1));
import { spring, integrate as step } from '../primitives/contact';

// Each half of the ring folds inwards, with the outside pixels arriving last.
function matrix(p: number, q: number, speed: number, impact: number) {
  let path = '';
  const phase = clamp(0.22 * p + 0.78 * q);
  for (let j = 0; j < 16; j++) {
    const row = j % 8,
      side = j < 8 ? -1 : 1,
      theta = (Math.PI * (row + 0.5)) / 8;
    const delay = (side < 0 ? 0.095 : 0.01) + Math.abs(row - 3.5) * 0.034;
    const t = clamp((phase - delay) / 0.77),
      u = t * t * (3 - 2 * t),
      fold = Math.sin(u * Math.PI);
    const x = side * ((1 - u) * Math.sin(theta) * 4.33 + 0.76 * u) + fold * 1.02 * Math.sin(theta * 2);
    const y = -Math.cos(theta) * 4.33 * (1 - u) + (row - 3.5) * 1.39 * u + side * fold * 0.58;
    const left = x - 4.16 * (p - q) + impact * 2.05 * (p > 0.5 ? 1 : -1) - 0.87 * speed + 8.32;
    const top = y * (1 - impact * 0.23) + impact * 0.53 + 8.32;
    path += 'M' + left.toFixed(2) + ' ' + top.toFixed(2) + 'h1.36v1.36h-1.36z';
  }
  return path;
}

// Only a gesture can propose a destination. The native click still has the
// last word (preventDefault, controlled updates, keyboard and form semantics).
export function useSwitchMotion(
  ref: RefObject<HTMLButtonElement | null>,
  checked: boolean,
  enabled: boolean,
  drag: boolean,
  small: boolean,
) {
  const update = useRef<((on: boolean) => void) | null>(null);
  const proposal = useRef<boolean | 'cancel' | null>(null);
  useLayoutEffect(() => {
    const key = ref.current,
      view = key?.ownerDocument.defaultView;
    if (!key || !view || !enabled) return;
    const reduce = view.matchMedia('(prefers-reduced-motion: reduce)');
    let end = +(key.getAttribute('aria-checked') === 'true'),
      target = end;
    const dots = key.querySelector('.ksf-switch-pixels path');
    const impact = spring(0),
      hover = spring(0),
      aim = spring(0);
    let hot = 0,
      aimAt = 0,
      armed = false,
      bounds: DOMRect | undefined;
    const head = spring(end),
      tail = spring(end),
      load = spring(0);
    let travel = small ? 12 : 22,
      frame = 0,
      previous = 0;
    let hand: { id: number; start: number; origin: number; dragging: boolean } | undefined;
    const paint = () => {
      const p = clamp(head.x),
        q = clamp(tail.x),
        drift = p - q,
        force = load.x;
      const speed = Math.tanh(head.v * 0.14),
        k = Math.abs(drift),
        f = impact.x;
      const tension = clamp(k * 1.8 + 0.31 * Math.abs(speed));
      const stretch = 0.076 * tension - 0.018 * force + 0.114 * f;
      const edge = clamp((Math.abs(2 * p - 1) - 0.67) / 0.315);
      const offset =
        p * travel - (small ? 6 : 9) * stretch * edge * edge * (3 - 2 * edge) * (p > 0.5 ? 1 : -1);
      key.style.setProperty('--switch-travel', offset.toFixed(2) + 'px');
      key.style.setProperty(
        '--switch-squash',
        (1 + stretch).toFixed(3) +
          ' ' +
          (1 - 0.061 * tension - 0.041 * force - 0.105 * f + hover.x * 0.006).toFixed(3),
      );
      key.style.setProperty('--switch-load', (1.1 * force - 0.42 * hover.x + f * 0.37).toFixed(2) + 'px');
      key.style.setProperty(
        '--switch-light',
        (clamp(0.42 + 0.24 * p - 0.26 * aim.x + 0.58 * drift) * 100).toFixed(1) + '%',
      );
      key.style.setProperty(
        '--switch-spark',
        clamp(0.17 * p + 1.35 * k + 0.5 * force + 0.19 * hover.x).toFixed(3),
      );
      key.style.setProperty('--switch-on', (0.6 * p + 0.4 * q).toFixed(3));
      key.style.setProperty('--switch-rotate', (drift * 2.09 + aim.x * 0.94 * force).toFixed(2) + 'deg');
      if (dots) dots.setAttribute('d', matrix(p, q, speed, f));
    };
    paint();
    const tick = (now: number) => {
      frame = 0;
      let dt = Math.min(0.05, (now - previous) / 1000 || 0.016),
        moving = false;
      previous = now;
      while (dt > 0) {
        const h = Math.min(dt, 1 / 160);
        const a = step(head, target, hand?.dragging ? 72 : 27.4, 0.804, h);
        const b = step(tail, target, 17.8, 0.78, h);
        const c = step(load, hand ? 1 : 0, 34, 0.74, h);
        if (armed && !hand && Math.abs(head.x - target) < 0.05) {
          impact.v = Math.min(8, Math.abs(head.v) * 2.6);
          armed = false;
        }
        const f = step(impact, 0, 32, 0.64, h),
          g = step(hover, hot, 24, 0.77, h),
          j = step(aim, aimAt, 16, 0.74, h);
        moving = a || b || c || f || g || j;
        dt -= h;
      }
      paint();
      if (moving) frame = view.requestAnimationFrame(tick);
    };
    const run = () => {
      if (reduce.matches || key.ownerDocument.hidden) {
        view.cancelAnimationFrame(frame);
        frame = 0;
        Object.assign(head, spring(target));
        Object.assign(tail, spring(target));
        Object.assign(load, spring(0));
        Object.assign(impact, spring(0));
        Object.assign(aim, spring(0));
        Object.assign(hover, spring(0));
        armed = false;
        paint();
      } else if (!frame) {
        previous = view.performance.now();
        frame = view.requestAnimationFrame(tick);
      }
    };
    let pendingTap = 0;
    let handledTouch = false;
    // A touch drag can finish without a compatibility click. Give a native
    // click first refusal, then follow the same cancelable activation path.
    const ignoreDuplicate = (e: MouseEvent) => {
      if (!handledTouch || !e.detail) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || key.disabled) return;
      view.clearTimeout(pendingTap);
      handledTouch = false;
      proposal.current = null;
      travel = Math.max(1, key.offsetWidth - (small ? 16 : 22));
      hand = { id: e.pointerId, start: e.clientX, origin: head.x, dragging: false };
      if (drag) {
        key.setPointerCapture(e.pointerId);
        view.addEventListener('keydown', escape, true);
      }
      run();
    };
    const move = (e: PointerEvent) => {
      if (e.type === 'pointermove' && !reduce.matches) {
        bounds ??= key.getBoundingClientRect();
        hot = e.pointerType === 'touch' ? 0 : 1;
        aimAt =
          clamp(
            (e.clientX - bounds.left) / (bounds.width || 1) +
              0.56 * ((e.clientY - bounds.top) / (bounds.height || 1) - 0.5),
          ) - 0.5;
        run();
      }
      if (!drag || !hand || hand.id !== e.pointerId) return;
      const distance = e.clientX - hand.start;
      if (!hand.dragging && Math.abs(distance) < 3) return;
      hand.dragging = true;
      target = clamp(hand.origin + distance / travel);
      head.v = 0;
      head.x = target;
      run();
    };
    const cancel = () => {
      if (!hand) return;
      proposal.current = 'cancel';
      view.removeEventListener('keydown', escape, true);
      hand = undefined;
      target = end;
      run();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    const up = (e: PointerEvent) => {
      if (!hand || hand.id !== e.pointerId) return;
      move(e);
      if (hand.dragging) {
        proposal.current = target >= 0.5;
        if (e.pointerType === 'touch') {
          pendingTap = view.setTimeout(() => {
            if (proposal.current === null || proposal.current === 'cancel') return;
            if (e.defaultPrevented || !key.isConnected || key.disabled) {
              proposal.current = null;
              return;
            }
            key.dispatchEvent(
              new view.MouseEvent('click', {
                bubbles: true,
                cancelable: true,
                composed: true,
                detail: 1,
                view,
                clientX: e.clientX,
                clientY: e.clientY,
              }),
            );
            handledTouch = true;
          }, 0);
        }
      }
      view.removeEventListener('keydown', escape, true);
      hand = undefined;
      target = end;
      run();
    };
    const leave = () => {
      bounds = undefined;
      hot = 0;
      aimAt = 0;
      run();
      if (!drag && hand) {
        hand = undefined;
        target = end;
        run();
      }
    };
    update.current = (on) => {
      if (end === +on) return;
      end = +on;
      armed = true;
      if (!hand?.dragging) {
        target = end;
        paint();
        run();
      }
    };
    key.addEventListener('click', ignoreDuplicate, true);
    key.addEventListener('pointerdown', down);
    key.addEventListener('pointermove', move);
    key.addEventListener('pointerup', up);
    key.addEventListener('pointercancel', cancel);
    key.addEventListener('lostpointercapture', cancel);
    key.addEventListener('pointerleave', leave);
    key.addEventListener('blur', cancel);
    reduce.addEventListener('change', run);
    return () => {
      view.cancelAnimationFrame(frame);
      update.current = null;
      dots?.removeAttribute('d');
      proposal.current = null;
      view.clearTimeout(pendingTap);
      key.removeEventListener('click', ignoreDuplicate, true);
      key.removeEventListener('pointerdown', down);
      key.removeEventListener('pointermove', move);
      key.removeEventListener('pointerup', up);
      key.removeEventListener('pointercancel', cancel);
      key.removeEventListener('lostpointercapture', cancel);
      key.removeEventListener('pointerleave', leave);
      view.removeEventListener('keydown', escape, true);
      key.removeEventListener('blur', cancel);
      reduce.removeEventListener('change', run);
      for (const name of ['travel', 'squash', 'load', 'light', 'on', 'rotate', 'spark'])
        key.style.removeProperty('--switch-' + name);
    };
  }, [ref, enabled, drag, small]);
  useLayoutEffect(() => {
    update.current?.(checked);
  }, [checked]);
  return (keyboard: boolean) => {
    const result = keyboard ? null : proposal.current;
    proposal.current = null;
    return result === 'cancel' ? checked : (result ?? !checked);
  };
}
