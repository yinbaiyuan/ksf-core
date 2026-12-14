import { useLayoutEffect, useRef, useState } from 'react';

// Share one observer and a bounded frame budget per scroll area. Never tear
// down an opened sample on scroll: drafts, focus and gestures belong to it.
function createQueue(root: Element, view: Window & typeof globalThis) {
  const waiting = new Map<Element, () => void>();
  const near = new Map<Element, number>();
  let frame = 0;
  function flush() {
    frame = 0;
    // Keep each instrument row small, even on fast machines. The four
    // simple action buttons at the bottom of the overview share a row.
    const ordered = Array.from(near).sort((a,b) => a[1] - b[1]);
    const actions = ordered[0]?.[0].closest('.record-commands');
    const batch = ordered.slice(0, actions ? 4 : 2);
    for (const [target] of batch) {
      near.delete(target);
      observer.unobserve(target);
      waiting.get(target)?.();
    }
    if (near.size) frame = view.requestAnimationFrame(flush);
  }
  const observer = new view.IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting && waiting.has(entry.target)) near.set(entry.target, entry.boundingClientRect.top);
      else near.delete(entry.target);
    }
    if (near.size && !frame) frame = view.requestAnimationFrame(flush);
  }, { root, rootMargin: '100px 0px 200px' });
  return (target: Element, mount: () => void) => {
    waiting.set(target, mount);
    observer.observe(target);
    return () => {
      observer.unobserve(target);
      waiting.delete(target);
      near.delete(target);
      if (!waiting.size) {
        observer.disconnect();
        view.cancelAnimationFrame(frame);
        queues.delete(root);
      }
    };
  };
}
const queues = new WeakMap<Element, ReturnType<typeof createQueue>>();

export function usePreview<T extends HTMLElement>(immediate: boolean) {
  const ref = useRef<T>(null);
  const [ready, setReady] = useState(immediate);
  useLayoutEffect(() => {
    const target = ref.current;
    if (ready || !target) return;
    const root = target.closest('.component-library-content');
    const view = target.ownerDocument.defaultView;
    if (!root || !view?.IntersectionObserver) {
      setReady(true);
      return;
    }
    let enqueue = queues.get(root);
    if (!enqueue) {
      enqueue = createQueue(root, view);
      queues.set(root, enqueue);
    }
    return enqueue(target, () => setReady(true));
  }, [ready]);
  const activate = ready ? undefined : () => setReady(true);
  return { ready, ref, onFocusCapture: activate, onPointerEnter: activate };
}
