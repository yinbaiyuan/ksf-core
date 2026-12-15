import { forceSimulation, forceLink, forceManyBody, forceX, forceY, forceCollide } from 'd3-force-3d';
import { types } from './model.js';
const order = Object.keys(types);
const TAU = Math.PI * 2;
const rng =
  (s = 37) =>
  () =>
    (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;

// Force Graph mutates its input. Never expose catalog objects or selection history to it.
export function starData(rows) {
  const nodes = rows.map((row, id) => ({
    id,
    key: row.key,
    name: row.name,
    t: order.indexOf(row.type),
    missing: !!row.unresolved.length,
    near: new Set(),
    peers: [],
  }));
  const byKey = new Map(nodes.map((n) => [n.key, n])),
    links = [];
  for (const row of rows) {
    const a = byKey.get(row.key);
    for (const target of row.out) {
      const b = byKey.get(target);
      if (!b) continue;
      if (a !== b) {
        a.near.add(b.id);
        b.near.add(a.id);
      }
      links.push({ source: a.id, target: b.id, a, b, i: links.length });
    }
  }
  for (const n of nodes) {
    n.peers = [...n.near].map((i) => nodes[i]);
    n.deg = n.peers.length;
    n.base = (n.t === 0 ? 9 : n.t === 1 ? 6.6 : 4.1) + Math.sqrt(n.deg) * 1.65;
  }
  return { nodes, links, byKey };
}

// Keep layout forces independent of artwork and use the same radius for picking and rendering.
export function iconRadius(base, width, height, count) {
  const room = Math.sqrt(Math.max(1, width * height) / Math.max(1, count));
  const density = Math.min(1.24, Math.max(0.66, room / 62));
  return Math.min(19, (7.3 + Math.min(14, base) * 0.48) * density);
}

export function faceRadius(node) {
  return node.size * (1 + 0.18 * node.heat);
}

// Layered scenes already contain only the current direction, depth and page.
// The overview keeps the entire graph while focusing its first neighbourhood.
export function isGraphTarget(node, byKey, center, layered) {
  return !!node && byKey.get(node.key) === node &&
    (!center || !!layered || node === center || center.near.has(node.id));
}

// The renderer paints this list in reverse. Prefer visible pixels over
// neighbouring hit padding and the top face over a faded node behind it.
export function faceAt(frontToBack, x, y) {
  let padded = null;
  for (const n of frontToBack) {
    if (n.appear <= 0.2) continue;
    const distance = Math.hypot(x - n.u, y - n.v);
    const radius = faceRadius(n);
    if (distance <= radius) return n;
    if (!padded && distance <= Math.max(10, radius + 3)) padded = n;
  }
  return padded;
}

// Project the 100px SVG light layer onto exactly the same screen-space face
// as the canvas. Hidden nodes and nodes behind the 3D camera have no overlay.
export function hoverProjection(node) {
  if (!node || !Number.isFinite(node.u + node.v) || node.fade < 0.3) return null;
  const r = faceRadius(node);
  return `translate(${node.u - r}px, ${node.v - r}px) scale(${r / 50})`;
}

export function positionStars({ nodes, links }, W, H, space, paused) {
  if (!nodes.length) return;
  W = Math.max(170, W);
  H = Math.max(125, H);
  const r = rng();
  const u = Math.min(1.65, Math.sqrt((W * H) / (Math.max(25, nodes.length) * 9300)));
  const spacing = !space && nodes.length > 70 ? Math.min(1, Math.max(0.72, W / 1330)) : 1;
  // Arrange connected components around their largest hub, then relax the layout.
  const seen = new Set(),
    groups = [];
  for (const root of nodes)
    if (!seen.has(root)) {
      const q = [root];
      seen.add(root);
      for (const n of q)
        for (const m of n.peers)
          if (!seen.has(m)) {
            seen.add(m);
            q.push(m);
          }
      groups.push(q.sort((a, b) => b.deg - a.deg));
    }
  groups.sort((a, b) => b.length - a.length);
  groups.forEach((g, i) => {
    const angle = i * 2.39996 + 0.42,
      dist = i ? Math.sqrt(nodes.length) * 48 * (0.45 + 0.54 * Math.sqrt(i / groups.length)) : 0;
    const cx = dist * Math.cos(angle),
      cy = dist * Math.sin(angle);
    for (const n of g) {
      n.x = cx + (r() - 0.5) * Math.sqrt(g.length) * 69;
      n.y = cy + (r() - 0.5) * Math.sqrt(g.length) * 69;
      n.cx = cx;
      n.cy = cy;
    }
  });
  const temp = links.map((l) => ({ source: l.a, target: l.b }));
  const sim = forceSimulation(nodes)
    .stop()
    .force(
      'link',
      forceLink(temp)
        .distance((e) => 76 + 5 * (e.source.deg + e.target.deg))
        .strength(0.61),
    )
    .force('repel', forceManyBody().strength(-350).distanceMax(310))
    .force('x', forceX((n) => n.cx).strength(0.047))
    .force('y', forceY((n) => n.cy).strength(0.047))
    .force('gap', forceCollide((n) => 35 + n.base * spacing * 1.45).iterations(3));
  sim.tick(nodes.length > 400 ? 48 : 150);
  const minx = Math.min(...nodes.map((n) => n.x)),
    maxx = Math.max(...nodes.map((n) => n.x)),
    miny = Math.min(...nodes.map((n) => n.y)),
    maxy = Math.max(...nodes.map((n) => n.y));
  const kx = Math.min((W - 125) / Math.max(1, maxx - minx), u * 1.9),
    ky = Math.min((H - 95) / Math.max(1, maxy - miny), u * 1.42);
  for (const n of nodes) {
    n.ax = (n.x - (minx + maxx) / 2) * kx;
    n.ay = (n.y - (miny + maxy) / 2) * ky;
    n.az = space ? (0.5 - r()) * H * 0.4 : 0;
  }
  // Preserve local order while opening room for text in the crowded centre.
  if (!space && nodes.length > 24) {
    for (const n of nodes) {
      const x = (n.ax * 2) / (W - 125),
        y = (n.ay * 2) / (H - 95),
        rr = Math.hypot(x, y);
      const gain = 1 + 0.47 * (1 - Math.min(1, rr)) ** 1.1;
      n.ax *= gain;
      n.ay *= gain;
    }
  }
  // Home positions are elastic anchors, not pins. The engine remains interactive.
  for (const n of nodes) {
    n.r = iconRadius(n.base, W, H, nodes.length);
    n.x = n.ax * (paused ? 1 : 0.64);
    n.y = n.ay * (paused ? 1 : 0.64);
    n.z = n.az;
    n.vx = n.vy = n.vz = 0;
    n.tx = n.ax;
    n.ty = n.ay;
  }
  for (const l of links) l.len = Math.hypot(l.a.ax - l.b.ax, l.a.ay - l.b.ay, l.a.az - l.b.az);
}

export function spread(nodes, n, W, H) {
  for (const m of nodes) {
    m.tx = m.ax;
    m.ty = m.ay;
  }
  if (!n) return;
  const rx = Math.max(54, Math.min(130, (W - 160) * 0.45)),
    ry = Math.max(44, Math.min(112, (H - 124) * 0.42));
  const others = n.peers
    .slice()
    .sort((a, b) => Math.atan2(a.ay - n.ay, a.ax - n.ax) - Math.atan2(b.ay - n.ay, b.ax - n.ax));
  const step = TAU / Math.max(1, others.length);
  let c = 0,
    s = 0;
  others.forEach((m, i) => {
    const a = Math.atan2(m.ay - n.ay, m.ax - n.ax) - i * step;
    c += Math.cos(a);
    s += Math.sin(a);
  });
  const offset = Math.atan2(s, c);
  others.forEach((m, i) => {
    m.tx = n.ax + Math.cos(offset + i * step) * rx;
    m.ty = n.ay + Math.sin(offset + i * step) * ry;
  });
}

// Keep the first three rings in place for the common 1 ⇄ 2 ⇄ 3 steps.
// For deeper graphs only the radius changes. Each sibling group occupies
// a sector around its parent, with extra space taken from sparse sectors.
export function positionLayers({ nodes, links, byKey }, layers, width, height, space, paused, tree) {
  const rx = Math.max(36, width / 2 - 70);
  const ry = Math.max(32, height / 2 - 56);
  const depth = Math.max(3, layers.length - 1);
  const first = Math.min(0.38, 1.5 / depth);
  const gap = (1 - first) / (depth - 1);
  for (const [level, keys] of layers.entries()) {
    const radius = level ? first + gap * (level - 1) : 0;
    const group = keys.map((key) => byKey.get(key));
    const step = TAU / group.length;
    const start = tree?.direction === 'out' ? 0 : Math.PI;
    if (level) {
      for (const n of group) {
        n.parent = tree ? byKey.get(tree.parent.get(n.key)) : n.peers.find((p) => p.level === level - 1);
      }
    }
    if (level > 1) {
      // Project the desired angles onto an ordered circle with a minimum
      // gap. This prevents long spokes crossing the centre for a lone child.
      group.sort((a, b) => a.parent.angle - b.parent.angle);
      const separation = Math.min(step * 0.94, Math.max(0.26, 88 / (radius * Math.min(rx, ry))));
      let firstIndex = 0, largest = -1;
      for (let i = 0; i < group.length; i++) {
        const prev = i ? group[i - 1].parent.angle : group.at(-1).parent.angle - TAU;
        const delta = group[i].parent.angle - prev;
        if (delta > largest) {
          firstIndex = i;
          largest = delta;
        }
      }
      const ordered = group.slice(firstIndex).concat(group.slice(0, firstIndex));
      const blocks = [];
      for (const [i, n] of ordered.entries()) {
        const angle = n.parent.angle + (i + firstIndex >= group.length ? TAU : 0);
        blocks.push({ start: i, mean: angle - i * separation, count: 1 });
        while (blocks.length > 1 && blocks.at(-2).mean > blocks.at(-1).mean) {
          const b = blocks.pop(), a = blocks.at(-1);
          a.mean = (a.mean * a.count + b.mean * b.count) / (a.count + b.count);
          a.count += b.count;
        }
      }
      const slack = (TAU - separation * group.length) / 2;
      const mid = (blocks[0].mean + blocks.at(-1).mean) / 2;
      for (const block of blocks) {
        const base = Math.max(mid - slack, Math.min(mid + slack, block.mean));
        for (let i = block.start; i < block.start + block.count; i++) {
          ordered[i].angle = (base + i * separation) % TAU;
        }
      }
    }
    for (const [i, n] of group.entries()) {
      n.level = level;
      if (level < 2) n.angle = start + i * step;
      n.ax = n.tx = Math.cos(n.angle) * rx * radius;
      n.ay = n.ty = Math.sin(n.angle) * ry * radius * (space ? -1 : 1);
      n.az = space && level ? Math.sin(n.angle * 2 + level) * Math.min(rx, ry) * 0.24 : 0;
      n.x = n.ax;
      n.y = n.ay;
      n.z = n.az;
      n.vx = n.vy = n.vz = 0;
      const limit = Math.min(rx, ry) * Math.min(gap, radius * step) / 2.35;
      n.r = level === 0 ? 19 : Math.min(iconRadius(n.base, width, height, nodes.length), Math.max(7, limit));
    }
  }
  for (const l of links) l.len = Math.hypot(l.a.ax - l.b.ax, l.a.ay - l.b.ay, l.a.az - l.b.az);
}
