// M14 · 折光八版. The 224 × 106 track and 66 × 66 face share the
// prototype's logical units. Never resample the particle map on resize.
const { PI, abs, min, max, hypot, cos, sin, exp, round } = Math;
const TAU = 2 * PI;
export const clamp = (t: number, a = 0, b = 1) => min(b, max(t, a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const bell = (x: number, q: number) => exp((-x * x) / (q * q));
function put(el: HTMLElement, k: string, value: number | string) {
  const next = String(value);
  if (el.style.getPropertyValue(k) !== next) el.style.setProperty(k, next);
}
function tint(a: number[], b: number[], t: number) {
  return 'rgb(' + a.map((v, i) => round(mix(v, b[i], clamp(t)))).join(',') + ')';
}
function noise(i: number) {
  const v = sin(31.51 * i + 3.4) * 47084.3;
  return v - Math.floor(v);
}
type Point = [number, number];
// Pair by polar angle. Two moon particles disappear at the sun end;
// they still take their own paths through the two rotating rings.
function matrix() {
  const moon: Point[] = [],
    sun: Point[] = [];
  for (let x = -8; x <= 8; x++)
    for (let y = -8; y <= 8; y++) {
      const r = hypot(x, y);
      if (
        r < 4.05 ||
        (r >= 5.72 && r <= 7.1 && (x === 0 || y === 0)) ||
        (abs(x) === abs(y) && r >= 5 && r < 7.5)
      )
        sun.push([x, y]);
      if (hypot(x + 1, y - 1) < 6.29 && hypot(x - 1.6, y + 1.85) > 5.32) moon.push([x, y]);
    }
  moon.push([3, -5], [3, -4], [3, -3], [2, -4], [4, -4], [6, 0], [0, -7]);
  const polar = ([x, y]: Point) => Math.atan2(y, x) + hypot(x, y) * 0.018;
  for (const a of [sun, moon]) a.sort((a, b) => polar(a) - polar(b));
  const n = max(sun.length, moon.length);
  return Array.from({ length: n }, (_, i) => {
    const sample = (a: Point[]) => {
      const j = Math.floor((i * a.length) / n);
      return [...a[j], Math.floor(((i - 1) * a.length) / n) !== j ? 1 : 0];
    };
    const phase = noise(i + 9);
    return {
      from: sample(moon),
      to: sample(sun),
      delay: phase * 0.225,
      twist: (noise(i + 298) - 0.5) * 3.5,
    };
  });
}
const points = matrix();
function dot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
  angle: number,
) {
  if (r < 0.05 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-r / 2, -r / 2, r, r, 0.19 * r);
  ctx.fill();
  ctx.restore();
}
export interface DayFrame {
  p: number;
  q: number;
  impact: number;
  hover: number;
  press: number;
  velocity: number;
  ax: number;
  ay: number;
  gazeX: number;
  gazeY: number;
}
export function dayPainter(frame: HTMLElement) {
  const tile = frame.querySelector<HTMLElement>('.ksf-day-tile')!,
    aura = frame.querySelector<HTMLElement>('.ksf-day-aura')!,
    ctx = tile.querySelector('canvas')!.getContext('2d'),
    trail = frame.querySelector<HTMLCanvasElement>('.ksf-day-trail')!.getContext('2d');
  // setTransform is idempotent if React re-attaches effects to the same canvases.
  ctx?.setTransform(3, 0, 0, 3, 99, 99);
  trail?.setTransform(2, 0, 0, 2, 0, 0);
  let daylight: boolean | undefined;
  let trailStamp = '';
  function slot(p: number, q: number, h: number, d: number, impact: number) {
    if (!trail) return;
    const ink = trail;
    const slip = p - q,
      charge = clamp(abs(slip) * 2.95 + 0.46 * h + 0.56 * d + abs(impact) * 0.6);
    const stamp = [round(p * 190), round(q * 190), round(charge * 90), round(impact * 34), daylight].join();
    if (stamp === trailStamp) return;
    trailStamp = stamp;
    ink.clearRect(0, 0, 224, 106);
    const centre = 53 + 118 * p,
      after = 53 + 118 * q;
    const bright = p * 0.6 + q * 0.4 > 0.645;
    for (let i = 0; i < 37; i++) {
      const x = 22 + i * 5;
      const dist = abs(centre - x);
      const alpha = smooth(46, 61, dist) * smooth(14, 40, min(x, 224 - x));
      if (alpha < 0.01) continue;
      const swell = bell(abs(x - after) - 47, 19) * charge;
      const level = bell(dist - 114, 32);
      for (let j = -3; j <= 3; j++) {
        const focus = bell(j, 1.4 + 0.5 * swell);
        const weight = alpha * (0.11 + focus * 0.89) * (0.19 + 0.36 * level + 0.3 * charge);
        const trace = charge * swell * focus;
        const r = 0.69 + 0.32 * focus + trace * 0.44;
        const y = 53 + j * (5 + swell * 0.65) + sin(i * 0.48) * swell * 1.65;
        ink.fillStyle = bright ? '#fff' : '#050913';
        ink.globalAlpha = weight * 0.94;
        ink.beginPath();
        ink.arc(x, y + 0.88, r, 0, TAU);
        ink.fill();
        ink.fillStyle = bright
          ? trace > 0.24
            ? '#396cd9'
            : '#536b90'
          : trace > 0.24
            ? '#a3cdff'
            : '#8ba7d8';
        ink.globalAlpha = weight * (0.38 + charge * 0.55);
        ink.beginPath();
        ink.arc(x, y, r, 0, TAU);
        ink.fill();
      }
    }
  }
  return function draw({ p, q, impact, hover, press, velocity, ax, ay, gazeX, gazeY }: DayFrame) {
    const x = p,
      s = clamp(0.59 * p + 0.41 * q),
      slip = clamp(p - q, -0.55, 0.55),
      transition = sin(PI * s);
    const light = round(1000 * smooth(0.13, 0.995, s) ** 2.12) / 10;
    const lit = light > (daylight ? 39 : 55);
    if (lit !== daylight) {
      daylight = lit;
      frame.dataset.sky = lit ? 'light' : 'dark';
    }
    put(frame, '--day', light + '%');
    slot(p, q, hover, press, impact);
    const lean = clamp(velocity / 5, -1, 1);
    const drift = abs(slip) * 0.041 + abs(lean) * 0.006;
    put(tile, '--contact', clamp(0.94 * press + 0.54 * impact - 0.12 * hover, -0.12, 1).toFixed(3));
    put(tile, '--bias', ax.toFixed(3));
    const sx = 1 + drift - 0.007 * press + 0.022 * impact,
      sy = 1 - 0.42 * drift - 0.011 * press - 0.042 * impact;
    tile.style.transform =
      'translate3d(' +
      118 * x +
      'px,' +
      (press * 2.35 - hover * 0.69 + 0.86 * impact) +
      'px,0) perspective(580px) rotateX(' +
      -ay * 2.5 +
      'deg) rotateY(' +
      (2.45 * ax + 2.6 * slip) +
      'deg) rotateZ(' +
      (ax * 0.52 + slip * 1.15) +
      'deg) scale(' +
      sx +
      ',' +
      sy +
      ')';
    const theta = mix(226, 19, s) + slip * 63 + impact * 7 + gazeX * 31 + gazeY * 11 - ax * 13 + ay * 9;
    const dx = sin((theta * PI) / 180),
      dy = -cos((theta * PI) / 180);
    aura.style.transform =
      'translate3d(' + (118 * x + dx * 35) + 'px,' + dy * 36 + 'px,0) scale(' + (1 + hover * 0.12) + ')';
    put(frame, '--angle', theta - 57 + 'deg');
    put(frame, '--lightX', 50 + dx * 57 + '%');
    put(frame, '--lightY', 50 + dy * 53 + '%');
    put(frame, '--hot', clamp(0.73 + hover * 0.12 + press * 0.08 + transition * 0.07));
    put(frame, '--ambient', clamp(0.28 + hover * 0.14 + press * 0.14 + transition * 0.14));
    put(
      frame,
      '--fire',
      s < 0.5
        ? tint([106, 140, 255], [255, 193, 162], s * 2)
        : tint([255, 193, 162], [255, 167, 45], s * 2 - 1),
    );
    put(frame, '--core', tint([194, 226, 255], [255, 253, 187], s));
    put(frame, '--scatter', 'rgba(191,219,255,' + (1 - s) * 0.65 + ')');
    const color = light <= 45 ? '#f6fbff' : '#30312b';
    // The sun and moon share their pixels. Mid-travel they line up into an
    // eclipse, so the shape stays intentional even if the user holds it there.
    const time = clamp(0.39 * p + 0.61 * q),
      ring = sin(PI * time) ** 4;
    if (!ctx) return;
    ctx.clearRect(-33, -33, 66, 66);
    for (const [i, b] of points.entries()) {
      const u = smooth(b.delay, 0.775 + b.delay, time);
      const flight = mix(smooth(0.02, 0.44, u) * (1 - smooth(0.56, 0.98, u)), 1, ring);
      const outer = i % 2 === 0,
        slotIndex = Math.floor(i / 2),
        n = Math.floor((points.length + (outer ? 1 : 0)) / 2);
      const angle = (TAU * slotIndex) / n + (outer ? 1 : -1) * ((time - 0.5) * 3.2 + slip * 0.8) + 0.32;
      const peak = smooth(-0.72, 0.96, cos(angle - 0.85));
      const radius = outer ? 20.5 : 15.8;
      const orbit = flight * radius;
      const bend = sin(TAU * u) * b.twist * 4.5 * (1 - ring);
      const X =
        mix(b.from[0], b.to[0], u) * 3.49 * (1 - flight) +
        orbit * cos(angle) -
        bend * sin(angle) -
        8 * slip -
        ax * 1.7 +
        gazeX * hover * 1.66;
      const Y =
        mix(b.from[1], b.to[1], u) * 3.49 * (1 - flight) +
        orbit * sin(angle) +
        bend * cos(angle) +
        1.9 * impact -
        ay * 1.7 +
        gazeY * hover * 1.66;
      const opacity = mix(
        mix(b.from[2], b.to[2], u),
        outer ? 0.43 + 0.55 * peak : 0.19 + 0.71 * (1 - peak),
        flight,
      );
      const settle = impact * bell(X * (p > 0.5 ? 1 : -1) - 9, 16);
      const warm = outer ? smooth(0.61, 1, peak) * smooth(0.46, 0.98, flight) : 0;
      const tone =
        warm === 0
          ? color
          : light <= 45
            ? tint([246, 251, 255], [255, 205, 125], warm)
            : tint([48, 49, 43], [152, 83, 13], warm);
      dot(
        ctx,
        X * (1 - press * 0.046 + settle * 0.15),
        Y * (1 - press * 0.046 - settle * 0.11),
        2.92 - flight * (outer ? 0.67 : 1.03) + settle * 0.37,
        tone,
        opacity,
        flight * angle,
      );
    }
  };
}
