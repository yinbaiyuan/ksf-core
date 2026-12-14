import { forwardRef, useLayoutEffect, useRef, type PointerEvent } from 'react';
import type { ThemeToggleProps } from '../theme-toggle';
import { useElementRef } from '../primitives/state';
import { useWindowContext } from '../window-context';
import { useMotionActivity } from '../motion-activity';
import { clamp, smooth } from './day-switch-art';
import { dayMotion } from './day-switch-motion';
import './day-switch.css';

type Grip = {
  id: number;
  start: number;
  origin: number;
  scale: number;
  anchor: number;
  tile: DOMRect;
  track: DOMRect;
  last: number;
  at: number;
  speed: number;
  ratio: number;
  moved: boolean;
};

export const DaySwitch = forwardRef<HTMLButtonElement, ThemeToggleProps>(function DaySwitch(
  { theme, onThemeChange, size = 'medium', showLabel, appearance, className = '', disabled, ...props },
  ref,
) {
  const [key, assign] = useElementRef(ref),
    context = useWindowContext();
  const enabled = !disabled && context.enabled && context.active,
    light = theme === 'light';
  const { ref: frame, active } = useMotionActivity<HTMLSpanElement>({ enabled });
  const drag = useRef<Grip | null>(null);
  const motion = useRef<ReturnType<typeof dayMotion> | null>(null);
  const result = useRef<boolean | 'cancel' | null>(null);

  useLayoutEffect(() => {
    const button = key.current!,
      scene = frame.current!,
      win = button.ownerDocument.defaultView!;
    const renderer = dayMotion(scene, light);
    motion.current = renderer;
    const resize = new win.ResizeObserver(([entry]) => {
      if (entry.contentRect.width) scene.style.transform = 'scale(' + entry.contentRect.width / 224 + ')';
    });
    resize.observe(button);
    return () => {
      resize.disconnect();
      renderer.dispose();
      motion.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    motion.current?.sync(active, light);
  }, [active, light]);
  useLayoutEffect(() => {
    if (drag.current) finish(true);
    if (!enabled) return;
    const button = key.current!,
      win = button.ownerDocument.defaultView!;
    const cancel = () => finish(true);
    const escape = (e: KeyboardEvent) => {
      if (drag.current && e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    };
    win.addEventListener('keydown', escape);
    win.addEventListener('blur', cancel);
    button.ownerDocument.addEventListener('visibilitychange', cancel);
    return () => {
      win.removeEventListener('keydown', escape);
      win.removeEventListener('blur', cancel);
      button.ownerDocument.removeEventListener('visibilitychange', cancel);
    };
  }, [enabled, light]);

  function move(e: PointerEvent<HTMLButtonElement>) {
    const g = drag.current;
    if (g && g.id !== e.pointerId) return;
    const r = g?.track ?? e.currentTarget.getBoundingClientRect();
    motion.current?.gaze((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (!g) return;
    const dx = (e.clientX - g.start) / g.scale;
    if (!g.moved && Math.abs(dx) < 1.55) return;
    g.moved = true;
    const dt = e.timeStamp - g.at;
    const rate = clamp(((e.clientX - g.last) * 1000) / g.scale / Math.max(dt, 4), -1850, 1850);
    g.speed += (rate - g.speed) * (rate * g.speed < 0 ? 0.85 : 1 - Math.exp(-Math.max(dt, 5) / 23));
    g.at = e.timeStamp;
    g.last = e.clientX;
    g.ratio = g.origin + dx / 118;
    motion.current?.pull(
      g.ratio,
      g.anchor + g.speed * 0.00052,
      (2 * (e.clientY - g.tile.top)) / g.tile.height - 1,
    );
  }

  function finish(cancelled: boolean, time = 0) {
    const b = key.current,
      g = drag.current;
    if (!b || !g) return;
    // Click proposes a change only once. A controlled parent may veto it or
    // write back later. Visual momentum never changes the proposed value.
    result.current = cancelled ? 'cancel' : g.moved ? g.ratio >= 0.5 : null;
    drag.current = null;
    const velocity = g.moved ? g.speed * (1 - smooth(12, 86, time - g.at)) : 0;
    motion.current?.finish(light, velocity, cancelled);
    if (b.hasPointerCapture(g.id)) b.releasePointerCapture(g.id);
  }

  return (
    <button
      type="button"
      role="switch"
      disabled={disabled}
      aria-checked={light}
      aria-label="浅色主题"
      {...props}
      ref={assign}
      className={'ksf-day-switch ' + className}
      data-size={size}
      data-ksf-theme={theme}
      onPointerEnter={(e) => {
        props.onPointerEnter?.(e);
        if (e.pointerType !== 'touch') motion.current?.hover(true);
      }}
      onPointerLeave={(e) => {
        props.onPointerLeave?.(e);
        motion.current?.hover(false);
      }}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        if (!enabled || e.defaultPrevented || !e.isPrimary || e.button || drag.current || !motion.current)
          return;
        const b = e.currentTarget,
          track = b.getBoundingClientRect();
        const tile = b.querySelector('.ksf-day-tile')!.getBoundingClientRect();
        const anchor = clamp((2 * (e.clientX - tile.left)) / tile.width - 1, -1, 1);
        const y = clamp((2 * (e.clientY - tile.top)) / tile.height - 1, -1, 1);
        result.current = null;
        b.setPointerCapture(e.pointerId);
        drag.current = {
          id: e.pointerId,
          start: e.clientX,
          scale: track.width / 224,
          anchor,
          tile,
          track,
          origin: motion.current.grab(anchor, y),
          last: e.clientX,
          at: e.timeStamp,
          speed: 0,
          ratio: +light,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        props.onPointerMove?.(e);
        if (!e.defaultPrevented && enabled) move(e);
      }}
      onPointerUp={(e) => {
        props.onPointerUp?.(e);
        const g = drag.current;
        if (!g || g.id !== e.pointerId) return;
        if (e.clientX !== g.last) move(e);
        const outside =
          e.clientY < g.track.top - 8 ||
          e.clientY > g.track.bottom + 8 ||
          (!g.moved && (e.clientX < g.track.left || e.clientX > g.track.right));
        finish(e.defaultPrevented || outside, e.timeStamp);
      }}
      onLostPointerCapture={(e) => {
        props.onLostPointerCapture?.(e);
        if (e.pointerId === drag.current?.id) finish(true);
      }}
      onPointerCancel={(e) => {
        props.onPointerCancel?.(e);
        if (e.pointerId === drag.current?.id) finish(true);
      }}
      onKeyDown={(e) => {
        props.onKeyDown?.(e);
        if (!e.defaultPrevented && !e.repeat && (e.key === 'Enter' || e.key === ' ')) motion.current?.press();
      }}
      onKeyUp={(e) => {
        props.onKeyUp?.(e);
        if (e.key === 'Enter' || e.key === ' ') motion.current?.release(true);
      }}
      onBlur={(e) => {
        props.onBlur?.(e);
        finish(true);
        motion.current?.release(false);
      }}
      onClick={(e) => {
        props.onClick?.(e);
        const next = e.detail ? result.current : null;
        result.current = null;
        if (!e.defaultPrevented && enabled && next !== 'cancel' && next !== light)
          onThemeChange((next ?? !light) ? 'light' : 'dark');
      }}
    >
      <span className="ksf-day-frame" ref={frame} aria-hidden="true">
        <canvas className="ksf-day-trail" width={448} height={212} />
        <span className="ksf-day-aura" />
        <span className="ksf-day-tile">
          <span className="ksf-day-rim" />
          <span className="ksf-day-light" />
          <canvas width={198} height={198} />
        </span>
      </span>
    </button>
  );
});
