import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  atRest,
  advanceKey,
  enterMs,
  windowKeyFrame,
  type KeyPhase,
  type WindowMark,
} from './window-key-motion';

function useKeyStroke(ref: RefObject<HTMLButtonElement | null>, action: WindowMark, animate: boolean) {
  const [phase, setPhase] = useState(atRest);
  useLayoutEffect(() => {
    const key = ref.current;
    setPhase(atRest);
    if (!key || !animate) return;
    const view = key.ownerDocument.defaultView;
    if (!view) return;
    const controller = new AbortController(),
      options = { signal: controller.signal };
    let frame = 0,
      over = false,
      focused = false,
      showing = false;
    let side: 1 | -1 = 1,
      current = atRest;
    const display = (value: KeyPhase) => {
      current = value;
      setPhase(value);
    };
    const stop = () => {
      view.cancelAnimationFrame(frame);
      frame = 0;
    };
    const reset = () => {
      stop();
      over = focused = showing = false;
      display(atRest);
    };
    const update = () => {
      const active = over || focused;
      if (active === showing) return;
      showing = active;
      stop();
      const start = view.performance.now(),
        from = current,
        entry = side;
      const tick = (now: number) => {
        const next = advanceKey(from, active, entry, Math.max(0, now - start));
        display(next);
        if (active ? next.elapsed < enterMs || next.strength < 1 : next.strength > 0)
          frame = view.requestAnimationFrame(tick);
      };
      tick(start);
    };
    key.addEventListener(
      'pointerenter',
      (event) => {
        if (event.pointerType === 'touch') return;
        const bounds = key.getBoundingClientRect();
        side = event.clientX > bounds.left + bounds.width / 2 ? -1 : 1;
        over = true;
        update();
      },
      options,
    );
    key.addEventListener(
      'pointerleave',
      (event) => {
        if (event.pointerType !== 'touch') {
          over = false;
          update();
        }
      },
      options,
    );
    key.addEventListener('pointercancel', reset, options);
    key.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType === 'touch' || !showing) return;
        stop();
        display({ elapsed: enterMs, strength: 1, side });
      },
      options,
    );
    key.addEventListener(
      'focus',
      () => {
        focused = key.matches(':focus-visible');
        if (!over) side = 1;
        update();
      },
      options,
    );
    key.addEventListener(
      'blur',
      () => {
        focused = false;
        update();
      },
      options,
    );
    view.addEventListener('blur', reset, options);
    return () => {
      stop();
      controller.abort();
    };
  }, [ref, action, animate]);
  return windowKeyFrame(action, animate ? phase : atRest);
}

interface KeyProps {
  mark: WindowMark;
  label: string;
  animate: boolean;
  disabled?: boolean;
  onPress: () => void;
}
function WindowKey({ mark, label, animate, disabled = false, onPress }: KeyProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const { rim, strokes, gleams, rimOpacity, glintOpacity } = useKeyStroke(ref, mark, animate && !disabled);
  return (
    <button
      ref={ref}
      type="button"
      className={'light-' + (mark === 'restore' ? 'max' : mark)}
      aria-label={label}
      disabled={disabled}
      onClick={onPress}
    >
      <svg
        data-window-mark={mark}
        aria-hidden="true"
        focusable="false"
        viewBox="-14 -14 28 28"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g opacity={rimOpacity} stroke="var(--key-tint)">
          {rim.map((path, i) => (
            <path key={i} pathLength={100} {...path} />
          ))}
        </g>
        <g transform="translate(0 -.22)">
          {strokes.map((path, i) => (
            <path key={i} pathLength={100} {...path} />
          ))}
        </g>
        <g opacity={glintOpacity} stroke="var(--key-glint)" transform="translate(0 -.22)">
          {gleams.map((path, i) => (
            <path key={i} pathLength={100} {...path} />
          ))}
        </g>
      </svg>
    </button>
  );
}

interface WindowControlsProps {
  className?: string;
  animate: boolean;
  maximized: boolean;
  closePending: boolean;
  onCloseIntent: () => void;
  onMinimizeIntent: () => void;
  onMaximizeIntent: () => void;
}

/** A single standard key for modal windows that have no minimize or maximize. */
export function WindowCloseControl({ animate, label, onCloseIntent }: Pick<WindowControlsProps, 'animate' | 'onCloseIntent'> & { label: string }) {
  return (
    <div className="ksf-window-controls" data-motion={animate ? 'full' : 'reduced'} style={{width:'var(--key-height)'}}>
      <WindowKey mark="close" animate={animate} label={label} onPress={onCloseIntent} />
    </div>
  );
}

/** Mounted once by WindowFrame. The workbench owns the window and negotiates close. */
export function WindowControls({
  className = '',
  animate,
  maximized,
  closePending,
  onCloseIntent,
  onMinimizeIntent,
  onMaximizeIntent,
}: WindowControlsProps) {
  return (
    <div className={('ksf-window-controls ' + className).trim()} data-motion={animate ? 'full' : 'reduced'}>
      <WindowKey
        mark="close"
        animate={animate}
        disabled={closePending}
        label={closePending ? '正在协商关闭' : '关闭窗口'}
        onPress={onCloseIntent}
      />
      <WindowKey mark="min" animate={animate} label="最小化窗口" onPress={onMinimizeIntent} />
      <WindowKey
        mark={maximized ? 'restore' : 'max'}
        animate={animate}
        label={maximized ? '还原窗口' : '最大化窗口'}
        onPress={onMaximizeIntent}
      />
    </div>
  );
}
