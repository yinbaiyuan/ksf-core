// Direction applies at every hop. Keep the discovery edge so layout and
// path highlighting cannot silently take a shortcut against the filter.
export function relationLayers(nodes, root, direction = 'both') {
  const layers = [];
  const distance = new Map();
  const parent = new Map();
  if (nodes.has(root)) {
    layers.push([root]);
    distance.set(root, 0);
  }
  for (let i = 0; i < layers.length; i++) {
    const next = [];
    for (const key of layers[i]) {
      const n = nodes.get(key);
      const groups = direction === 'out' ? [n.out] : direction === 'in' ? [n.inc] : [n.inc, n.out];
      for (const group of groups) {
        for (const other of group) {
          if (distance.has(other) || !nodes.has(other)) continue;
          distance.set(other, i + 1);
          parent.set(other, key);
          next.push(other);
        }
      }
    }
    if (next.length) layers.push(next);
  }
  return { layers, distance, parent, direction, max: layers.length - 1 };
}

export function focusRange(tree, requested) {
  const depth = Math.max(1, Math.min(tree.max, Math.trunc(requested) || 1));
  const keys = tree.layers.slice(0, depth + 1).flat();
  return { depth, keys, count: Math.max(0, keys.length - 1) };
}

// One-way views show only edges that advance one hop in that direction.
// Derive the visible counts and the renderer's graph from the same subset.
export function focusRows(rows, tree) {
  if (tree.direction === 'both') return rows;
  const step = tree.direction === 'out' ? 1 : -1;
  return rows.map((n) => {
    const level = tree.distance.get(n.key);
    return {
      ...n,
      out: n.out.filter((key) => tree.distance.get(key) === level + step),
      inc: n.inc.filter((key) => tree.distance.get(key) === level - step),
    };
  });
}

// The outermost layer leaves first. Keep the total delay bounded even
// when a user jumps straight from a long path to one hop.
export function layerProgress(elapsed, index) {
  const t = Math.max(0, Math.min(1, (elapsed - Math.min(index, 3) * 50) / 240));
  return t * t * (3 - 2 * t);
}

// Exchanging the centre with a neighbour along a straight line makes the
// two icons coincide for a frame. Give opposite journeys opposite arcs.
export function moveProjection(node, from, t, refocus) {
  const dx = node.u - from.u, dy = node.v - from.v;
  const bend = refocus ? 4 * t * (1 - t) * Math.min(0.24, 30 / Math.max(1, Math.hypot(dx, dy))) : 0;
  node.u = from.u + dx * t - dy * bend;
  node.v = from.v + dy * t + dx * bend;
}
