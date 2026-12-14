import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { WindowContextValue } from '../window-context';

/** Ant's 100ms click window, scoped to the owning KSF window and released with the view. */
export function useDialogOrigin(
  enabled: boolean,
  open: boolean,
  source: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLElement | null>,
  host: HTMLElement | null,
  context: WindowContextValue,
) {
  const click = useRef<{ x: number; y: number; trigger?: DOMRect; at: number } | null>(null),
    measured = useRef(false),
    [origin, setOrigin] = useState('50% 50%');
  useLayoutEffect(() => {
    if (!enabled || !context.enabled || !context.active) return;
    const node = source.current,
      owner = context.root?.current ?? node?.closest<HTMLElement>('.ksf-sdk-surface') ?? node?.parentElement;
    if (!owner) return;
    const roots = [
      owner,
      ...(context.overlayHost && !owner.contains(context.overlayHost) ? [context.overlayHost] : []),
    ];
    const capture = (event: MouseEvent) => {
      const target = event
        .composedPath()
        .find(
          (item): item is HTMLElement => item instanceof HTMLElement && item.hasAttribute('data-overlay-owner'),
        );
      if (event.button !== 0 || event.detail === 0 || (target && target.dataset.overlayOwner !== context.id)) {
        click.current = null;
        return;
      }
      const trigger = event
        .composedPath()
        .find(
          (item): item is HTMLElement =>
            item instanceof HTMLElement && item.matches('button,[role=button],a[href]'),
        )
        ?.getBoundingClientRect();
      click.current = { x: event.clientX, y: event.clientY, trigger, at: Date.now() };
    };
    const keyboard = () => {
      click.current = null;
    };
    for (const root of roots) {
      root.addEventListener('click', capture, true);
      root.addEventListener('keydown', keyboard, true);
    }
    return () => {
      for (const root of roots) {
        root.removeEventListener('click', capture, true);
        root.removeEventListener('keydown', keyboard, true);
      }
      click.current = null;
    };
  }, [enabled, context.id, context.root, context.overlayHost, context.enabled, context.active, source]);
  useLayoutEffect(() => {
    if (!enabled || !open) {
      measured.current = false;
      return;
    }
    const node = panel.current;
    if (!node || measured.current) return;
    measured.current = true;
    const sample = click.current;
    click.current = null;
    for (const axis of ['x', 'y', 'dx', 'dy']) node.style.removeProperty('--ksf-launch-' + axis);
    if (!sample || Date.now() - sample.at >= 100) {
      setOrigin('50% 50%');
      return;
    }
    // The first CSS animation frame already scales the bounding rect. Measure before
    // that transform, in the same layout commit, without painting an unscaled panel.
    const animation = node.style.getPropertyValue('animation-name'),
      priority = node.style.getPropertyPriority('animation-name');
    let rect: DOMRect;
    try {
      node.style.setProperty('animation-name', 'none', 'important');
      rect = node.getBoundingClientRect();
    } finally {
      if (animation) node.style.setProperty('animation-name', animation, priority);
      else node.style.removeProperty('animation-name');
    }
    const key = sample.trigger;
    if (key?.width && key.height) {
      const x = key.left + key.width / 2 - rect.left - rect.width / 2,
        y = key.top + key.height / 2 - rect.top - rect.height / 2;
      const dx = Math.max(0, (rect.width - key.width) / 2),
        dy = Math.max(0, (rect.height - key.height) / 2);
      for (const [name, value] of Object.entries({ x, y, dx, dy }))
        node.style.setProperty('--ksf-launch-' + name, value + 'px');
    }
    setOrigin(`${sample.x - rect.left}px ${sample.y - rect.top}px`);
  }, [enabled, open, host, panel]);
  return origin;
}
