import {
  Box,
  Files,
  LayoutGrid,
  MousePointer2,
  Sparkles,
  SlidersHorizontal,
  CalendarDays,
  ListChecks,
  Compass,
  Table2,
  Images,
  Bell,
  PanelsTopLeft,
  Route,
  Blocks,
} from 'lucide-react';
import { memo, useId, useMemo } from 'react';

// All illustrations are drawn here, in their destination colour spaces. Most share
// a cool rim, a bevel on the upper left and a short, denser shadow on the lower right.
function Ramp({
  id,
  colors,
  x1 = 0,
  y1 = 0,
  x2 = 0.28,
  y2 = 1,
}: {
  id: string;
  colors: string[];
  x1?: number;
  x2?: number;
  y1?: number;
  y2?: number;
}) {
  return (
    <linearGradient id={id} {...{ x1, y1, x2, y2 }}>
      {colors.map((c, i) => (
        <stop key={i} offset={i / (colors.length - 1)} stopColor={c} />
      ))}
    </linearGradient>
  );
}
const paint = (id: string) => 'url(#' + id + ')';
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);

export function Mark() {
  const id = useId();
  return (
    <svg aria-hidden="true" width="36" height="36" viewBox="0 0 40 40" className="ksf-fold">
      <defs>
        <Ramp id={id + 'a'} colors={['#77eeff', '#328aff', '#1645ed']} x2={0.77} />
        <Ramp id={id + 'b'} colors={['#081ca5', '#1940ee', '#327dff']} x2={0.72} />
        <Ramp id={id + 'c'} colors={['#0c39ec', '#097bff', '#29e0ff']} x2={0.7} y1={0.8} y2={0} />
      </defs>
      <path
        fill={paint(id + 'b')}
        d="M5 24 13 14l8 3.5 16 17.9q.6 1.2-1 1.2h-7.2q-3.3 0-5.5-2.3l-9.8-10.6-4 7Z"
      />
      <path fill={paint(id + 'c')} d="m9 21.8 15-16Q26.2 3.5 30 3.5h6.6q1.4 0 .5 1.4L21.8 21q-2 2.2-5 2.2H9Z" />
      <path
        fill={paint(id + 'a')}
        d="M3 11.5q0-3 2.6-4.3l7.2-3.8q1.2-.6 1.2.7v23.7q0 3.1-3 4.8l-6.8 3.8q-1.2.7-1.2-.9Z"
      />
      <path d="M3.6 33.9l10.2-17.1v10.7q0 3.2-3.3 4.9L4 36Z" fill="#102eda" opacity=".42" />
    </svg>
  );
}

// A ruled ribbon with a half turn, projected onto the sidebar. The two halves
// meet with reversed edges. A shared gradient lets individual filaments catch light.
function ribbon(from: number, to: number, v: number, steps = 75) {
  const s = Math.sin,
    c = Math.cos,
    a = -0.72,
    points = [];
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps,
      q = 0.5 * t - 0.07;
    const r = 107 + 37 * v * c(q);
    const x = r * c(t),
      y = r * 0.585 * s(t) - 44 * v * s(q) + 9 * c(3 * t + 0.65);
    points.push((110 + x * c(a) - y * s(a)).toFixed(1) + ',' + (185 + x * s(a) + y * c(a)).toFixed(1));
  }
  return 'M' + points.join(' ');
}
const Ribbon = memo(function Ribbon({ id, front }: { id: string; front: boolean }) {
  const a = front ? -0.56 : Math.PI - 0.56,
    b = a + Math.PI;
  const d = useMemo(() => ribbon(a, b, -1) + ' L' + ribbon(b, a, 1).slice(1) + ' Z', [a, b]);
  return (
    <>
      <path d={d} fill={paint(id + (front ? 'lit' : 'shade'))} opacity={front ? 0.95 : 0.8} />
      {seq(55).map((i) => (
        <path
          key={i}
          d={ribbon(a, b, i / 27 - 1)}
          stroke={i % 9 === 0 ? '#efffff' : i % 2 === 0 ? '#c0efff' : '#0729bf'}
          opacity={i % 9 === 0 ? 0.69 : i % 2 === 0 ? 0.29 : 0.17}
          strokeWidth={i % 9 === 0 ? 0.84 : 0.53}
        />
      ))}
    </>
  );
});
export const Flywheel = memo(function Flywheel({ phase }: { phase: number }) {
  const id = useId();
  return (
    <svg className="rotor" viewBox="0 0 240 320" fill="none" aria-hidden="true">
      <defs>
        <Ramp
          id={id + 'shade'}
          colors={['#1476ff', '#87c4ff', '#387bff', '#1147f1', '#0016ad']}
          x1={0.9}
          x2={0.32}
        />
        <Ramp
          id={id + 'lit'}
          colors={['#9ceaff', '#328bff', '#0849fc', '#1926e3', '#38aaff', '#d5fdff']}
          x1={0.92}
          x2={0.22}
        />
        <radialGradient id={id + 'orb'} cx=".26" cy=".19" r=".91">
          <stop stopColor="#fff4bb" />
          <stop offset=".36" stopColor="#ffb252" />
          <stop offset=".8" stopColor="#ff6b2d" />
          <stop offset="1" stopColor="#ed4a14" />
        </radialGradient>
        <radialGradient id={id + 'shadow'}>
          <stop stopColor="#1044df" stopOpacity=".27" />
          <stop offset="1" stopColor="#2265e8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse fill={paint(id + 'shadow')} cx="100" cy="276" rx="134" ry="27" transform="rotate(-11 100 276)" />
      <g transform="rotate(-39 110 185)" stroke="currentColor">
        <ellipse cx="110" cy="185" rx="182" ry="98" strokeWidth=".6" opacity=".6" />
        <ellipse cx="110" cy="185" rx="159" ry="109" strokeDasharray="1 5" opacity=".56" />
        <ellipse cx="110" cy="185" rx="138" ry="130" strokeWidth=".6" opacity=".24" />
        <circle cx="110" cy="185" r="79" strokeWidth=".6" opacity=".38" />
        <path d="M-120 185h470" strokeDasharray="2 5" opacity=".35" />
      </g>
      <g className="wheel" style={{ transform: 'rotate(' + ([0, -13, -29, 12, 26][phase] || 0) + 'deg)' }}>
        <Ribbon id={id} front={false} />
        <ellipse
          cx="110"
          cy="185"
          rx="172"
          ry="50"
          transform="rotate(-28 110 185)"
          stroke="currentColor"
          strokeWidth=".7"
        />
        <Ribbon id={id} front />
        <g stroke="#fff" strokeWidth=".6">
          <path d={ribbon(-0.56, Math.PI - 0.56, -1)} />
          <path d={ribbon(-0.56, Math.PI - 0.56, 1)} />
        </g>
      </g>
      <g fill={paint(id + 'orb')} className="satellite" style={{ transform: 'rotate(' + -phase * 28 + 'deg)' }}>
        <circle cx="170" cy="77" r="13.5" />
      </g>
      <path d="M50 65h10m-5-5v10m129 193h10m-5-5v10" stroke="currentColor" strokeWidth="1" opacity=".66" />
    </svg>
  );
});

// The Flywheel drawing belongs to the directory and category index only.
// The SDK control faces are independent of the application identity.
const symbols: Record<string, typeof Box> = {
  overview: LayoutGrid,
  foundation: Box,
  layout: PanelsTopLeft,
  actions: MousePointer2,
  ai: Sparkles,
  inputs: SlidersHorizontal,
  dates: CalendarDays,
  forms: ListChecks,
  navigation: Compass,
  display: Table2,
  media: Images,
  feedback: Bell,
  overlays: Files,
  flows: Route,
  extensions: Blocks,
};
export function CategorySymbol({ group }: { group: string }) {
  const Drawing = symbols[group] ?? Box;
  return <Drawing className="library-group-symbol" aria-hidden="true" strokeWidth={1.75} size={16} />;
}
