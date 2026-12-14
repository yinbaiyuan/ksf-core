import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useWindowContext } from '../window-context';

// A selection travels from its *visible* position even if the last motion was
// interrupted. Position is read only on value changes, never on pointermove.
export function useTransfer(
  root: RefObject<HTMLElement | null>,
  value: unknown,
  selector: string,
  mode: 'slide' | 'date' | 'branch' | 'pop',
) {
  const context = useWindowContext(),
    previous = useRef<HTMLElement | null>(null),
    flight = useRef<Animation | null>(null);
  const prior = useRef(value);
  useLayoutEffect(() => {
    const host = root.current;
    if (!host) return;
    const next = host.querySelector<HTMLElement>(selector),
      old = previous.current;
    previous.current = next;
    const changed = prior.current !== value;
    prior.current = value;
    if (
      !context.active ||
      !context.enabled ||
      host.ownerDocument.hidden ||
      host.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      flight.current?.cancel();
      return;
    }
    if (!changed || !next?.animate || !old || old === next) return;
    const a = old.isConnected && host.contains(old) ? old.getBoundingClientRect() : null;
    flight.current?.cancel();
    const b = next.getBoundingClientRect();
    if (!b.width || !b.height) return;
    let dx = a?.width ? a.left - b.left : 0,
      dy = a?.height ? a.top - b.top : 0;
    if (mode === 'date') {
      dx = Math.sign(dx) * Math.min(12, Math.abs(dx) * 0.42);
      dy = Math.sign(dy) * Math.min(8, Math.abs(dy) * 0.38);
    }
    if (mode === 'branch') {
      dx = 0;
      dy = Math.sign(dy) * Math.min(9, Math.abs(dy) * 0.3);
    }
    if (mode === 'pop') {
      dx = Math.sign(dx) * 4;
      dy = 0;
    }
    const span = Math.min(1, Math.hypot(dx, dy) / 160),
      horizontal = Math.abs(dx) > Math.abs(dy);
    const stretch = mode === 'slide' && horizontal;
    flight.current = next.animate(
      [
        { translate: dx + 'px ' + dy + 'px', scale: stretch ? '1 .92' : '.78', opacity: 0.54 },
        { scale: stretch ? 1.05 + span * 0.13 + ' .93' : '1.04 .98', opacity: 1, offset: 0.38 },
        {
          translate:
            -Math.sign(dx) * Math.min(2, Math.abs(dx) * 0.055) +
            'px ' +
            -Math.sign(dy) * Math.min(1.5, Math.abs(dy) * 0.05) +
            'px',
          scale: '.982 1.022',
          offset: 0.78,
        },
        { translate: '0 0', scale: '1 1', opacity: 1 },
      ],
      { duration: 265 + span * 125, easing: 'cubic-bezier(.22,.79,.25,1)' },
    );
  }, [value, selector, mode, root, context.enabled, context.active]);
  useLayoutEffect(() => () => flight.current?.cancel(), []);
}

// Tag removal can wrap remaining items back onto the previous line. Animate
// each surviving DOM node, leaving the actual input and selection untouched.
export function useTagPositions(root: RefObject<HTMLElement | null>, values: readonly string[]) {
  const context = useWindowContext(),
    before = useRef(new Map<HTMLElement, number[]>()),
    flights = useRef(new Map<HTMLElement, Animation>());
  useLayoutEffect(() => {
    const host = root.current;
    if (!host) return;
    const next = new Map<HTMLElement, number[]>(),
      live = flights.current;
    const active =
      context.enabled &&
      context.active &&
      !host.ownerDocument.hidden &&
      !host.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const elements = [...host.querySelectorAll<HTMLElement>('.ksf-input-tag')];
    for (const tag of elements) next.set(tag, [tag.offsetLeft, tag.offsetTop]);
    for (const [tag, animation] of live)
      if (!active || !next.has(tag)) {
        animation.cancel();
        live.delete(tag);
      }
    for (const [tag, [x, y]] of next) {
      const old = before.current.get(tag);
      if (!active || !old || !tag.animate || (old[0] === x && old[1] === y)) continue;
      const dx = old[0] - x,
        dy = old[1] - y;
      live.get(tag)?.cancel();
      const a = tag.animate(
        [
          { translate: (dy ? Math.sign(dx) * 12 : dx) + 'px ' + dy + 'px', opacity: dy ? 0.45 : 1 },
          { translate: '0 0', opacity: 1 },
        ],
        { duration: 290, easing: 'cubic-bezier(.17,1.12,.3,1)' },
      );
      live.set(tag, a);
      a.onfinish = () => {
        if (live.get(tag) === a) live.delete(tag);
      };
    }
    before.current = next;
  }, [root, values, context.active, context.enabled]);
  useLayoutEffect(
    () => () => {
      for (const a of flights.current.values()) a.cancel();
      flights.current.clear();
    },
    [],
  );
}

// The thumb's own position transition handles interrupted navigation. Only
// deform its face. No geometry reads or extra renders while it is moving.
export function useGlide(
  root: RefObject<HTMLElement | null>,
  value: unknown,
  selector: string,
  vertical: boolean,
) {
  const prior = useRef(value),
    context = useWindowContext();
  useLayoutEffect(() => {
    const changed = prior.current !== value;
    prior.current = value;
    if (!changed || !context.enabled || !context.active) return;
    const node = root.current?.querySelector<HTMLElement>(selector);
    if (
      !node ||
      node.ownerDocument.hidden ||
      node.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const scale = (long: number, short: number) => (vertical ? short + ' ' + long : long + ' ' + short);
    const motion = node.animate(
      [
        { scale: '1 1' },
        { scale: scale(1.096, 0.93), offset: 0.24 },
        { scale: scale(0.972, 1.023), offset: 0.65 },
        { scale: scale(1.008, 0.998), offset: 0.83 },
        { scale: '1 1' },
      ],
      { duration: 362, easing: 'cubic-bezier(.25,.58,.3,1)' },
    );
    return () => motion.cancel();
  }, [root, value, selector, vertical, context.active, context.enabled]);
}
