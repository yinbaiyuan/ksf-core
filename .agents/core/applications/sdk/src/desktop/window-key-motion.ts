/** Window key paths from the accepted 28-unit KSF design. One clock drives
 * the enamel reflection and the engraved strokes. No timers run at rest. */
export type WindowMark = 'close' | 'min' | 'max' | 'restore';
export const enterMs = 480,
  returnMs = 124;
const round = (value: number) => Math.round(value * 100) / 100;
const pair = (x: number, y: number) => `${round(x)} ${round(y)}`;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const rise = (time: number, start: number, end: number) => {
  const t = clamp((time - start) / (end - start));
  return t * t * (3 - 2 * t);
};
const pulse = (time: number, start: number, apex: number, end: number) =>
  rise(time, start, apex) * (1 - rise(time, apex, end));
export interface KeyPhase {
  elapsed: number;
  strength: number;
  side: 1 | -1;
}
export const atRest: KeyPhase = { elapsed: 0, strength: 0, side: 1 };

/** A reversal fades the existing stroke before starting from a different edge. */
export function advanceKey(from: KeyPhase, active: boolean, side: 1 | -1, age: number): KeyPhase {
  const bridge =
    active && from.strength > 0 ? Math.max(1, Math.min(63, from.strength * 63, from.elapsed * 0.39)) : 0;
  if (!active || age < bridge) {
    const strength = from.strength * (1 - rise(age, 0, active ? bridge : returnMs));
    return strength > 0 ? { ...from, strength } : atRest;
  }
  return { elapsed: clamp((age - bridge) / enterMs) * enterMs, strength: 1, side };
}
interface Stroke {
  d: string;
  strokeWidth: number;
  strokeDashoffset?: number;
  strokeDasharray?: string;
  opacity?: number;
  fill?: string;
  transform?: string;
}
const stroke = (d: string, width: number, offset = 0, length = 100, opacity = 1): Stroke => ({
  d,
  strokeWidth: round(width),
  opacity: round(opacity),
  ...(length < 100 ? { strokeDasharray: round(length) + ' 112', strokeDashoffset: round(-offset) } : {}),
});
const rails = [
  'M-12.55 .15V-5.5Q-12.55 -11.88 -6.1 -11.88H6Q12.55 -11.88 12.55 -5.55',
  'M-12.55 .15V5Q-12.55 11.4 -6.1 11.4H6Q12.55 11.4 12.55 5.1',
];

export function windowKeyFrame(action: WindowMark, phase: KeyPhase) {
  const rim: Stroke[] = [],
    strokes: Stroke[] = [],
    gleams: Stroke[] = [];
  const t = clamp(phase.elapsed / enterMs),
    a = phase.strength,
    s = phase.side;
  const tap = a * (1 - Math.pow(1 - clamp(t / 0.51), 3)),
    land = a * pulse(t, 0.41, 0.685, 0.99);
  const shine = a * pulse(t, 0, 0.3, 0.885);
  const engrave = (d: string, width: number, offset: number, length: number, head: number) => {
    strokes.push(stroke(d, width, offset, length));
    if (shine) gleams.push(stroke(d, width * 0.53, head, 14, 0.7));
  };
  // Two short reflections travel in opposite directions around the inner bevel.
  const tone = a * pulse(t, 0, 0.208, 0.753),
    front = rise(t, -0.065, 0.85);
  if (tone)
    for (let i = 0; i < 4; i++) {
      const thick = i % 2 === 0,
        tail = thick ? 31 : 10;
      const end = front * (i < 2 ? 98 : 73) + 14;
      rim.push({
        ...stroke(
          rails[i < 2 ? 0 : 1],
          thick ? 1.33 : 0.79,
          end - tail,
          tail,
          (i < 2 ? 1 : 0.68) * (thick ? 0.32 : 0.84),
        ),
        transform: 'scale(' + s + ' 1)',
      });
    }
  if (action === 'close') {
    // Keep the intersection readable. A curved nib catches up with the first stroke 68 ms later.
    for (let i = 0; i < 2; i++) {
      const q = t - i * 0.142,
        sign = i === 0 ? -1 : 1;
      const pull = a * pulse(q, 0, 0.177, 0.485),
        pivot = a * pulse(q, 0.013, 0.235, 0.615);
      const sweep = rise(q, 0.076, 0.584),
        follow = a * pulse(q, 0.196, 0.423, 0.758);
      const r = 3.91 + 1.06 * tap + 0.65 * follow - 0.22 * land;
      const x = round(s * r),
        y = round(sign * r),
        k = round(sign * (2.65 * pivot - 1.89 * follow));
      const lead = pair(-0.48 * x + s * k * sign * 0.52, 0.48 * y + k * 0.77);
      const trail = pair(0.48 * x + s * k * sign * 0.78, -0.48 * y + k);
      const d = `M${-x} ${y}Q${lead} 0 0Q${trail} ${x} ${-y}`;
      const begin = 12 * pull,
        end = 100 - 21 * pull;
      engrave(
        d,
        1.88 + 0.16 * tap - 0.32 * pull + 0.19 * follow,
        begin,
        end - begin,
        begin + (end - begin - 14) * sweep,
      );
    }
  } else if (action === 'min') {
    // Calculate both sides of a calligraphic stroke from its tangent, with rounded terminals.
    const peak = a * pulse(t, 0.004, 0.33, 0.816);
    if (t === 0 || t === 1) {
      const width = round(4.7 + 1.49 * tap);
      strokes.push(stroke('M' + -width + ' 0H' + width, 2.02 + 0.05 * tap));
      return { rim, strokes, gleams, rimOpacity: round(tone), glintOpacity: round(shine) };
    }
    const travel = rise(t, -0.075, 0.83);
    const r = 4.7 + 1.49 * tap + 0.69 * peak - 0.32 * land;
    const center = -r + 2 * r * travel,
      edge = 2.02 + 0.05 * tap;
    const point = (u: number) => {
      const x = (2 * u - 1) * r,
        k = (x - center) / 2.62;
      const y =
        peak *
          (1.95 * Math.exp(-((k - 1.01) ** 2)) - 3.67 * Math.exp(-((k + 0.58) ** 2))) *
          Math.sin(Math.PI * clamp(u)) +
        0.28 * land;
      return [s * x, y];
    };
    const outline = [],
      back = [],
      middle = [];
    let head = '',
      end = '';
    for (let i = 0; i <= 36; i++) {
      const u = i / 36,
        [x, y] = point(u),
        [l, m] = point(u - 0.001),
        [p, q] = point(u + 0.001);
      const angle = Math.atan2(q - m, p - l),
        n = Math.sin(angle),
        b = Math.cos(angle);
      const v =
        edge * 0.5 +
        peak * (0.18 * Math.cos(8 * (u - travel + 0.12)) - 0.21 * Math.exp(-(((u - travel - 0.12) * 10) ** 2)));
      outline.push(pair(x + n * v, y - b * v));
      back.unshift(pair(x - n * v, y + b * v));
      middle.push(pair(x, y));
      if (i === 0)
        head =
          pair(x - b * 1.225 * v - n * v, y - n * 1.225 * v + b * v) +
          ' ' +
          pair(x - b * 1.225 * v + n * v, y - n * 1.225 * v - b * v);
      if (i === 36)
        end =
          pair(x + b * 1.225 * v + n * v, y + n * 1.225 * v - b * v) +
          ' ' +
          pair(x + b * 1.225 * v - n * v, y + n * 1.225 * v + b * v);
    }
    strokes.push({
      ...stroke(
        'M' + outline.join('L') + 'C' + end + ' ' + back.join('L') + 'C' + head + ' ' + outline[0] + 'Z',
        0,
      ),
      fill: 'currentColor',
    });
    if (shine) gleams.push(stroke('M' + middle.join('L'), 0.81, travel * 94 - 7, 14, 0.8));
  } else {
    const restoring = action === 'restore';
    // Corners travel on individual arcs. Offset starts across diagonals and settle together.
    for (let i = 0; i < 4; i++) {
      const sx = i === 0 || i === 3 ? -1 : 1,
        sy = i < 2 ? -1 : 1;
      const q = t - ((sx === s ? 1 : 0) + (sy === 1 ? 1 : 0)) * 0.064;
      const wind = a * pulse(q, 0.001, 0.159, 0.409),
        cast = a * pulse(q, 0.104, 0.367, 0.776),
        tail = a * pulse(q, 0.273, 0.47, 0.85);
      const delta = (restoring ? -1 : 1) * (-0.93 * wind + 1.46 * cast - 0.24 * land);
      const r = 5.03 + 1.01 * tap + delta;
      const arm = restoring
        ? Math.min(r - 1.28, 2.85 + 0.55 * tap + 0.25 * tail - 0.44 * wind)
        : 2.85 + 0.55 * tap + 2.93 * tail - 0.44 * wind;
      const dir = restoring ? 1 : -1,
        corner = restoring ? r - arm : r;
      const x = round(sx * corner),
        y = round(sy * corner);
      const bend = Math.min(arm * 0.91, 1.56 + 1.22 * cast - 0.45 * wind),
        swirl = sx * sy * s * (cast + wind * 0.22) * (restoring ? 0.28 : 1);
      const reachX = Math.min(r - 0.99, arm * (1 + swirl * 0.38)),
        reachY = Math.min(r - 0.99, arm * (1 - swirl * 0.38));
      const across = round(x + sx * dir * reachX),
        up = round(y + sy * dir * reachY);
      const startY = round(y - sy * dir * (0.37 * cast + 0.24 * swirl)),
        endX = round(x - sx * dir * (0.37 * cast - 0.24 * swirl));
      const d = [
        `M${across} ${startY}`,
        `Q${pair(x + sx * dir * reachX * 0.82, y)} ${pair(x + sx * dir * bend, y)}`,
        `Q${x} ${y} ${pair(x, y + sy * dir * bend)}`,
        `Q${pair(x, y + sy * dir * reachY * 0.82)} ${endX} ${up}`,
      ].join('');
      engrave(
        d,
        1.69 + 0.1 * tap - 0.17 * wind + 0.06 * cast,
        0,
        100,
        86 * (sx * sy * s > 0 ? rise(q, 0.03, 0.67) : 1 - rise(q, 0.03, 0.67)),
      );
    }
  }

  return { rim, strokes, gleams, rimOpacity: round(tone), glintOpacity: round(shine) };
}
