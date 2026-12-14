import './edge-light.css';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useWindowContext } from '../window-context';

// Each document owns a single text measurer. It never enters the DOM.
// The moving edge follows the insertion point without changing selection.
const pens = new WeakMap<Document, CanvasRenderingContext2D>();
export function useEditingEdge(
  input: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  selector: string,
) {
  const context = useWindowContext();
  useLayoutEffect(() => {
    const el = input.current,
      body = el?.closest<HTMLElement>(selector),
      win = el?.ownerDocument.defaultView;
    if (!el || !body || !win || !context.active || !context.enabled || el.type === 'password') return;
    const media = win.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const show = () => {
      frame = 0;
      const doc = el.ownerDocument;
      if (media.matches || doc.activeElement !== el || doc.hidden || el.selectionStart === null) return;
      let pen = pens.get(doc);
      if (!pen) {
        try {
          pen = doc.createElement('canvas').getContext('2d') ?? undefined;
        } catch {
          return;
        }
        if (!pen) return;
        pens.set(doc, pen);
      }
      const css = win.getComputedStyle(el);
      pen.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
      const start = el.selectionStart,
        at = el.value.lastIndexOf('\n', start - 1);
      const width = pen.measureText(el.value.slice(Math.max(start - 700, at + 1), start)).width;
      const inner = el.getBoundingClientRect(),
        outer = body.getBoundingClientRect();
      const x =
        css.direction === 'rtl'
          ? inner.right - outer.left - parseFloat(css.paddingRight) - width
          : inner.left - outer.left + parseFloat(css.paddingLeft) + width;
      body.style.setProperty('--ksf-caret', Math.max(0, Math.min(outer.width, x - el.scrollLeft)) + 'px');
    };
    const plan = () => {
      if (!frame && !media.matches) frame = win.requestAnimationFrame(show);
    };
    const stop = () => {
      if (frame) win.cancelAnimationFrame(frame);
      frame = 0;
      body.style.removeProperty('--ksf-caret');
    };
    const events = ['focus', 'input', 'selectionchange', 'scroll', 'pointerup', 'keyup'];
    events.forEach((event) => el.addEventListener(event, plan));
    el.addEventListener('blur', stop);
    if (el.ownerDocument.activeElement === el) plan();
    return () => {
      stop();
      el.removeEventListener('blur', stop);
      events.forEach((event) => el.removeEventListener(event, plan));
    };
  }, [context.enabled, context.active, selector, input]);
}

export function useNumberStep(input: RefObject<HTMLInputElement | null>, value: number | null) {
  const last = useRef(value),
    ctx = useWindowContext();
  useLayoutEffect(() => {
    const before = last.current;
    last.current = value;
    const el = input.current;
    if (
      before === null ||
      value === null ||
      before === value ||
      !ctx.active ||
      !ctx.enabled ||
      !el?.animate ||
      el.ownerDocument.hidden ||
      el.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const travel = value > before ? 1 : -1;
    if (el.matches(':focus') && !el.parentElement?.querySelector('button:active')) return;
    const flight = el.animate(
      [
        { translate: '0 ' + travel * 4 + 'px', opacity: 0.55 },
        { translate: '0 ' + -travel * 0.72 + 'px', opacity: 1, offset: 0.66 },
        { translate: '0 0' },
      ],
      { duration: 230, easing: 'cubic-bezier(.21,.8,.28,1)' },
    );
    return () => flight.cancel();
  }, [value, input, ctx.enabled, ctx.active]);
}
