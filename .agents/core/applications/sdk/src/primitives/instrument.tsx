import { useRef, useLayoutEffect, type CSSProperties } from 'react';
import { useWindowContext } from '../window-context';
import './instrument.css';

// Keep the numeric value synchronous. Animate only the drums which changed.
export function Reading({ text }: { text: string }) {
  const node = useRef<HTMLSpanElement>(null),
    last = useRef(text),
    context = useWindowContext();
  useLayoutEffect(() => {
    const previous = last.current;
    last.current = text;
    const host = node.current;
    if (!host || previous === text) return;
    const view = host.ownerDocument.defaultView;
    if (
      !context.active ||
      !context.enabled ||
      !view ||
      view.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const direction = parseFloat(previous) > parseFloat(text) ? -1 : 1;
    Array.from(host.children).forEach((digit, i) => {
      if (previous[previous.length - text.length + i] === text[i]) return;
      digit.getAnimations().forEach((a) => a.cancel());
      digit.animate(
        [
          { transform: 'translateY(' + direction * 37 + '%)', opacity: 0.46 },
          { transform: 'translateY(' + -direction * 4 + '%)', opacity: 1, offset: 0.68 },
          { transform: 'translateY(0)' },
        ],
        { duration: 245, easing: 'cubic-bezier(.22,.79,.25,1)' },
      );
    });
  }, [text, context.active, context.enabled]);
  return (
    <span ref={node} className="ksf-reading" aria-hidden="true">
      {Array.from(text, (part, i) => (
        <span key={text.length - i}>{part}</span>
      ))}
    </span>
  );
}

const shapes = {
  save: [
    '    #    ',
    '    #    ',
    ' #  #  # ',
    '  # # #  ',
    '   ###   ',
    '    #    ',
    '         ',
    '#########',
  ],
  check: [
    '         ',
    '        #',
    '       # ',
    '      #  ',
    '#    #   ',
    ' #  #    ',
    '  ##     ',
    '         ',
  ],
  send: [
    '    #    ',
    '   ###   ',
    '  # # #  ',
    ' #  #  # ',
    '    #    ',
    '    #    ',
    '    #    ',
    '    #    ',
  ],
  play: ['#      ', '###    ', '#####  ', '#######', '#####  ', '###    ', '#      '],
  pause: ['##   ##', '##   ##', '##   ##', '##   ##', '##   ##', '##   ##', '##   ##'],
  next: ['   #    ', '    #   ', '     #  ', '#  #  # ', '     #  ', '    #   ', '   #    '],
  stop: ['#######', '#######', '#######', '#######', '#######', '#######', '#######'],
};
export type MatrixSymbol = keyof typeof shapes;
export function DotMark({ symbol }: { symbol: MatrixSymbol }) {
  const pattern = shapes[symbol],
    x = (11 - pattern[0].length) / 2,
    y = (11 - pattern.length) / 2;
  return (
    <svg aria-hidden="true" className="ksf-dot-mark" viewBox="0 0 11 11" width="22" height="22">
      <g key={symbol}>
        {pattern.map((row, i) => (
          <path
            key={i}
            style={{ '--row': i } as CSSProperties}
            d={Array.from(row, (dot, j) =>
              dot === '#' ? 'M' + (x + j) + ' ' + (y + i) + 'h.76v.76h-.76z' : '',
            ).join('')}
          />
        ))}
      </g>
    </svg>
  );
}

// No listeners, canvases or idle loops per tick. Only changed ticks have a transition.
export function Graduations({ fraction, count = 40 }: { fraction: number; count?: number }) {
  return (
    <span aria-hidden="true" className="ksf-graduations">
      {Array.from({ length: count + 1 }, (_, i) => (
        <i
          key={i}
          data-on={i <= fraction * count || undefined}
          data-cursor={i === Math.round(fraction * count) || undefined}
        />
      ))}
    </span>
  );
}
