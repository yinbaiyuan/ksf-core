import { forceSimulation, forceX, forceY, forceCollide, forceManyBody, forceLink } from 'd3-force';

const degree = (n) => n.inc.length + n.out.length;
export function layout(nodes, edges, w, h, focus) {
  if (!nodes.length) return new Map();
  const center = nodes.find((n) => n.key === focus);
  if (center) {
    const coords = new Map([[focus, { x: 0, y: 0 }]]);
    const other = nodes.filter((n) => n !== center);
    for (const sign of [-1, 1]) {
      const group = other.filter((n) => center.inc.includes(n.key) === (sign === -1));
      group.forEach((n, i) => {
        const t = i - (group.length - 1) / 2;
        const step = Math.min(h * 0.37, (h - 176) / Math.max(1, group.length - 1));
        coords.set(n.key, {
          x: sign * (w * 0.321 - Math.abs(t) * Math.min(14, w * 0.019)),
          y: t * Math.max(74, step),
        });
      });
    }
    return coords;
  }
  const count = nodes.length,
    width = Math.max(w - 112, 140),
    height = Math.max(h - 118, 112);
  const scale = Math.min(1, Math.sqrt((width * height) / (count * 4200)));
  const tx = width / scale,
    ty = height / scale;
  const pts = nodes.map((n, i) => ({
    key: n.key,
    degree: degree(n),
    x: Math.cos(i * 2.4) * Math.sqrt((i + 0.5) / count) * tx * 0.47,
    y: Math.sin(i * 2.4) * Math.sqrt((i + 0.5) / count) * ty * 0.47,
  }));
  const links = edges.map((e) => ({ ...e }));
  const collide = forceCollide((p) => 23 + Math.min(14, p.degree * 2)).iterations(2);
  const sim = forceSimulation(pts)
    .stop()
    .force(
      'links',
      forceLink(links)
        .id((p) => p.key)
        .strength(0.84)
        .distance((e) => Math.min(135, 65 + Math.max(e.source.degree, e.target.degree) * 6)),
    )
    .force('x', forceX().strength((0.032 * ty) / tx))
    .force('y', forceY().strength((0.032 * tx) / ty))
    .force('charge', forceManyBody().strength(-335).distanceMax(310))
    .force('collide', collide);
  sim.tick(count > 300 ? 48 : 128);
  for (const [axis, extent] of [
    ['x', tx],
    ['y', ty],
  ]) {
    const values = pts.map((p) => p[axis]),
      min = Math.min(...values),
      max = Math.max(...values);
    for (const p of pts) p[axis] = (p[axis] - (max + min) / 2) * Math.min(1.9, extent / (max - min || 1));
  }
  // Relax collisions again after fitting the network into a rectangular window.
  sim.alpha(0.11).force('charge', null).force('x', null).force('y', null);
  for (let i = 0; i < 22; i++) {
    sim.tick();
    for (const p of pts) {
      p.x = Math.min(tx / 2, Math.max(-tx / 2, p.x));
      p.y = Math.min(ty / 2, Math.max(-ty / 2, p.y));
    }
  }
  return new Map(pts.map((p) => [p.key, { x: p.x * scale, y: p.y * scale }]));
}
export function curve(a, b, focused, reverse) {
  if (a === b)
    return 'M' + (a.x - a.r * 0.6) + ' ' + (a.y - a.r * 0.8) + 'c-48 -55 48 -55 ' + a.r * 1.2 + ' 0';
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const bend = reverse ? 0.21 : 0.068;
  const side = focused && !reverse;
  const c1 = side ? [dx * 0.48, 0] : [dx * 0.32 - dy * bend, dy * 0.32 + dx * bend];
  const c2 = side ? [-dx * 0.48, 0] : [-dx * 0.32 - dy * bend, -dy * 0.32 + dx * bend];
  const step = (p, c, dist) => {
    const k = dist / (Math.hypot(...c) || 1);
    return [p.x + c[0] * k, p.y + c[1] * k].join(' ');
  };
  return (
    'M' +
    step(a, c1, a.r + 2) +
    ' C' +
    step(a, c1, Math.max(a.r + 6, Math.hypot(...c1))) +
    ' ' +
    step(b, c2, Math.max(b.r + 6, Math.hypot(...c2))) +
    ' ' +
    step(b, c2, b.r + 4)
  );
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const units = (c) => (c.charCodeAt(0) >= 128 ? 1.03 : /[A-ZMW]/.test(c) ? 0.86 : 0.64);
const measure = (s, font) => Math.ceil(Array.from(s).reduce((v, c) => v + units(c), 0) * font);

function fitName(name, space, font, shared) {
  if (measure(name, font) <= space) return name;
  const [topic, role] = name.split(/[：·]/);
  if (role && name.includes('：') && measure(topic, font) <= space) return topic;
  if (role && measure(topic, font) <= space && !shared.has(topic)) return topic;
  if (role && name.includes('·') && shared.has(topic)) {
    const prefix = Array.from(topic).slice(0, 2).join('') + '…';
    if (measure(prefix + role, font) <= space) return prefix + role;
    if (measure('…' + role, font) <= space) return '…' + role;
    if (measure(role, font) <= space) return role;
    name = role;
  }
  if (name.endsWith('管理搭档') && measure(name.slice(0, -2), font) <= space) return name.slice(0, -2);
  let result = '',
    left = space / font - 1.04;
  for (const c of name) {
    left -= units(c);
    if (left < 0) break;
    result += c;
  }
  return result.replace(/[·、： ]+$/, '') + '…';
}

// Keep the D3 neighbourhood order, then allocate screen space to symbol + name together.
// Bands are balanced by text width rather than node count. Spare room keeps the
// original force-directed offsets instead of snapping every node to a grid.
export function overview(nodes, world, w, h) {
  const count = nodes.length,
    area = (w * h) / count;
  if (count < 12 || area < 810 || w < 300 || h < 130) return null;
  const font = area >= 10400 ? 14 : area >= 5600 ? 13 : 12;
  const tight = area < 2450;
  const rows = clamp(
    Math.round(Math.sqrt((count * h * 1.87) / w)),
    1,
    Math.min(count, Math.floor((h - 8) / (tight ? 36 : 42))),
  );
  const step = (h - 8) / rows;
  const items = nodes
    .map((n) => {
      const weight = clamp(measure(n.name, font) + 12, 62, Math.min(162, Math.sqrt(area * 1.95)));
      return { n, ...world.get(n.key), weight };
    })
    .sort((a, b) => a.y - b.y);
  const result = new Map(),
    bands = [];
  let total = items.reduce((s, p) => s + p.weight, 0),
    start = 0;
  for (let i = 0; i < rows; i++) {
    const target = total / (rows - i);
    let used = 0,
      end = start;
    while (
      end <= count - (rows - i) &&
      (i === rows - 1 || end === start || used + items[end].weight / 2 <= target)
    ) {
      used += items[end++].weight;
    }
    const band = items.slice(start, end).sort((a, b) => a.x - b.x);
    total -= used;
    start = end;
    bands.push(band);
  }
  shortenLinks(bands, w, step);
  for (const [i, band] of bands.entries()) {
    const available = w - 16;
    const budget = available / band.length;
    if (budget < 15) return null;
    // At minimum window size leave a clickable dot for every capability.
    // Spend remaining width on connected names first. Zoom reveals the rest.
    const compact = budget < 49;
    const named = compact
      ? new Set(
          [...band]
            .sort((a, b) => degree(b.n) - degree(a.n))
            .slice(0, Math.floor((available - 15 * band.length) / 42)),
        )
      : null;
    const widths = band.map((p) =>
      named && !named.has(p) ? 15 : Math.max(50, measure(p.n.name, font) + 12),
    );
    // Share excess width from short titles among the longer ones.
    let cap = budget;
    for (const [index, value] of [...widths]
      .sort((a, b) => a - b)
      .slice(0, -1)
      .entries()) {
      if (value >= cap) break;
      cap += (cap - value) / (band.length - index - 1);
    }
    const slots = widths.map((size) => Math.min(size, cap));
    const slack = Math.max(0, available - slots.reduce((a, b) => a + b, 0));
    let edge = -available / 2;
    band.forEach((p, j) => {
      const fraction = (j + 0.5) / band.length;
      const x = edge + slots[j] / 2 + slack * fraction;
      edge += slots[j];
      const maxR = widths[j] === 15 ? 5 : Math.min(23, (step - font - 9) / 2);
      const r = Math.min(maxR, clamp(step * 0.18, 9, 13) + Math.min(10, degree(p.n) * 1.35));
      const middle = (i + 0.5 - rows / 2) * step;
      const freedom = Math.max(0, (step - 2 * r - font - 9) / 2);
      const drift = Math.sin(p.y * 0.074 + p.x * 0.011);
      const y =
        widths[j] === 15 ? middle + (step / 2 - 9) * drift : middle - (font + 4) / 2 + freedom * drift;
      result.set(p.n.key, {
        x,
        y,
        r,
        font,
        space: slots[j] - 10 + slack / band.length,
        dot: widths[j] === 15,
      });
    });
  }
  return result;
}

// A local swap can restore links stretched by a row break. Evaluate only
// nearby slots and penalise drifting away from the D3 placement.
function shortenLinks(bands, w, step) {
  const slots = bands.flatMap((band, i) =>
    band.map((item, j) => ({
      x: ((j + 0.5) * w) / band.length,
      y: i * step,
      band,
      j,
      item,
    })),
  );
  const at = new Map(slots.map((s) => [s.item.n.key, s]));
  const distance = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  for (const s of slots) {
    s.item.home = s;
    s.item.links = [...s.item.n.inc, ...s.item.n.out].filter((k) => k !== s.item.n.key && at.has(k));
  }
  function cost(item, dest, other) {
    let value = 0.32 * distance(item.home, dest);
    for (const k of item.links) if (k !== other.n.key) value += distance(dest, at.get(k));
    return value;
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < slots.length; i++) {
      const a = slots[i];
      for (let j = i + 1; j < slots.length; j++) {
        const b = slots[j];
        if (b.y - a.y > 2.1 * step) break;
        if (Math.abs(a.x - b.x) > step * 3) continue;
        const u = a.item,
          v = b.item;
        if (cost(u, b, v) + cost(v, a, u) >= cost(u, a, v) + cost(v, b, u)) continue;
        a.item = a.band[a.j] = v;
        b.item = b.band[b.j] = u;
        at.set(u.n.key, b);
        at.set(v.n.key, a);
      }
    }
  }
}

export function captions(points, w, h, active, focus, z, pinned = null) {
  const seen = new Set(),
    shared = new Set();
  for (const { n } of points) {
    const topic = n.name.split(/[：·]/)[0];
    if (seen.has(topic)) shared.add(topic);
    seen.add(topic);
  }
  const counts = new Map();
  const names = points.map((p) => {
    const n = p.n;
    const font = p.font
      ? clamp(p.font + Math.round((z - 1) * 2), 12, 15)
      : focus
        ? n.key === focus
          ? 16
          : 14
        : points.length > 65
          ? 12
          : 13;
    const space = Math.max(
      3.3 * font,
      p.dot
        ? Math.max(4.3 * font, 32 * z)
        : p.space
          ? p.space * z
          : !focus && points.length > 65
            ? clamp(Math.sqrt((w * h) / points.length) * 1.6 * z, 4.3 * font, 15 * font)
            : Math.min(15 * font, w / (focus ? 3.2 : 3)),
    );
    const name = fitName(n.name, space, font, shared);
    counts.set(name, (counts.get(name) ?? 0) + 1);
    return { p, name, font, space };
  });
  const labels = [],
    occupied = points.map(({ x, y, r }) => [x - r - 1, y - r - 1, x + r + 1, y + r + 1]);
  if (
    pinned &&
    (pinned.n.key === active || focus) &&
    points.some((p) => p.n.key === pinned.n.key && p.x === pinned.x && p.y === pinned.y)
  ) {
    const { cx, cy, width } = pinned;
    labels.push({ ...pinned, priority: 100 });
    occupied.push([cx - width / 2, cy - pinned.font / 2 - 2, cx + width / 2, cy + pinned.font / 2 + 2]);
  }
  const fixedKey = labels[0]?.n.key;
  for (let { p, name, font, space } of names) {
    const { x, y, r, n, priority } = p;
    if (n.key === fixedKey || (p.dot && z < 1.25 && priority < 60)) continue;

    if (x < 0 || x > w || y < 0 || y > h) continue;
    // Identical prefixes such as Core发行 / Core贡献 need a distinguishing suffix.
    if (counts.get(name) > 1 && name !== n.name && n.name.endsWith('管理搭档') && n.name.length > 4) {
      name = fitName(n.name.slice(0, -4), space, font, shared);
    } else if (counts.get(name) > 1 && name !== n.name) {
      let suffix = '';
      for (const c of Array.from(n.name).reverse()) {
        if (measure('…' + c + suffix, font) > space) break;
        suffix = c + suffix;
      }
      if (suffix) name = '…' + suffix.replace(/^[·：、]/, '');
    }
    const width = measure(name, font) + 6;
    const half = width / 2,
      right = r + half + 4,
      dy = r + font / 2 + 5;
    const positions = [
      [0, dy],
      [0, -dy],
      [right, 0],
      [-right, 0],
      [half * 0.72, dy],
      [-half * 0.72, dy],
      [half * 0.72, -dy],
      [-half * 0.72, -dy],
    ];
    for (const [dx, offset] of positions) {
      const cx = Math.max(half + 4, Math.min(w - half - 4, x + dx)),
        cy = y + offset;
      if (cy < 10 || cy > h - 10) continue;
      const box = [cx - half, cy - font / 2 - 2, cx + half, cy + font / 2 + 2];
      if (occupied.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      occupied.push(box);
      labels.push({ ...p, cx, cy, name, font, width });
      break;
    }
  }
  return labels;
}

// Filter the centre out of self references. Bidirectional neighbours have one slot.
export function neighbourhood(main, height, anchor) {
  const capacity = Math.max(2, Math.min(6, Math.floor((height - 176) / 86) + 1));
  const left = main.inc.filter((k) => k !== main.key),
    right = main.out.filter((k) => k !== main.key && !left.includes(k));
  const groups = [left, right],
    pages = Math.max(1, ...groups.map((g) => Math.ceil(g.length / capacity)));
  const index = Math.max(0, ...groups.map((g) => Math.floor(g.indexOf(anchor) / capacity)));
  const slice = (g, i) => {
    const start = Math.min(i, Math.max(0, Math.ceil(g.length / capacity) - 1)) * capacity;
    return g.slice(start, start + capacity);
  };
  const pageKey = (i) => groups.reduce((a, b) => (a.length > b.length ? a : b))[i * capacity];
  return { keys: [main.key, ...groups.flatMap((g) => slice(g, index))], pages, index, pageKey };
}
