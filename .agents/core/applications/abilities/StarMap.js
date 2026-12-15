import ForceGraph from './node_modules/.cache/abilities-graph/force-graph.mjs';
import ForceGraph3D from './node_modules/.cache/abilities-graph/3d-force-graph.mjs';
import { graphClicks } from './graphClicks.js';
import { layerProgress, moveProjection } from './focusLayers.js';
import { types } from './model.js';
import { icons, silhouettes, starColors, focusRing } from './starSymbols.js';
import { starData, positionStars, positionLayers, spread, iconRadius, faceRadius, faceAt, isGraphTarget, hoverProjection } from './starLayout.js';

const rng =
  (s = 37) =>
  () =>
    (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const TAU = Math.PI * 2;
const kinds = Object.keys(types);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Clip at native resolution before downsampling, so small nodes do not
// pull the black matte into their edges. Both graph views share the cache.
function nodeSprite(art, type, light, size) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const face = tile.getContext('2d');
  const r = size / 2;
  const tint = starColors(light).node[type];
  const wash = face.createRadialGradient(r * 0.72, r * 0.5, 0, r, r, r);
  wash.addColorStop(0, light ? '#ffffff' : '#111f36');
  wash.addColorStop(1, light ? '#f6f9fe' : '#172842');
  face.arc(r, r, r, 0, TAU);
  face.clip();
  face.fillStyle = wash;
  face.fill();
  const shade = face.createLinearGradient(0, 0, r, size);
  shade.addColorStop(0, tint + '02');
  shade.addColorStop(1, tint + (light ? '2b' : '30'));
  face.fillStyle = shade;
  face.fill();
  face.imageSmoothingQuality = 'high';
  face.drawImage(art, 0, 0, size, size);
  face.strokeStyle = tint + (light ? '4d' : '66');
  face.lineWidth = size * 0.055;
  face.stroke();
  return tile;
}

let sprites;
function nodeSprites() {
  return (sprites ??= kinds.map((type) => {
    const levels = { day: [], night: [] };
    const image = new Image();
    image.onload = () => {
      const { path, size } = silhouettes[type];
      const art = document.createElement('canvas');
      art.width = art.height = size;
      const ctx = art.getContext('2d');
      ctx.clip(new Path2D(path));
      ctx.drawImage(image, 0, 0);
      for (const edge of [32, 64, 192]) {
        levels.day.push(nodeSprite(art, type, true, edge));
        levels.night.push(nodeSprite(art, type, false, edge));
      }
    };
    image.src = icons[type];
    return levels;
  }));
}

// One engine per mounted window. React owns catalog, actions and preferences.
export function mountStars(root, rows, dimensions, options, events) {
  let { width: W, height: H } = dimensions;
  const { space } = options;
  let { layers, tree } = options;
  let transition = null;
  let { light, paused, many, spin } = options;
  let colors = starColors(light);
  const nodeColor = (n) => colors.node[kinds[n.t]];
  const faces = nodeSprites();
  let sceneData = starData(rows),
    { nodes, links, byKey } = sceneData;
  const $ = (name) => root.querySelector('[data-star="' + name + '"]');
  const stage = $('scene'),
    motion = $('motion'),
    ctx = $('labels').getContext('2d'),
    dust = $('dust').getContext('2d');
  const ratio = Math.min(devicePixelRatio, 2),
    abort = new AbortController();
  let G,
    selected = null,
    hover = null,
    drag = null,
    viaText = null,
    zoom = 1,
    clock = 0,
    flight = null,
    frame = 0,
    last = performance.now(),
    focusStart = 0;
  const shown = [];
  let hit = [],
    idleUntil = 0,
    picked = new Set(),
    accent = null,
    alive = true,
    ready = false;
  function listen(name, fn, params = {}) {
    stage.addEventListener(name, fn, { ...params, signal: abort.signal });
  }
  function sizeCanvas() {
    for (const c of [ctx, dust]) {
      const el = c.canvas;
      el.width = W * ratio;
      el.height = H * ratio;
      el.style.width = W + 'px';
      el.style.height = H + 'px';
      c.scale(ratio, ratio);
    }
    stars();
  }
  let resizePending = true;
  function stars() {
    const r = rng();
    dust.clearRect(0, 0, W, H);
    if (light) {
      dust.fillStyle = '#b4c7dd';
      for (let x = (W / 2) % 24; x < W; x += 24)
        for (let y = (H / 2) % 24; y < H; y += 24) {
          dust.beginPath();
          dust.arc(x, y, 0.82, 0, TAU);
          dust.fill();
        }
      return;
    }
    for (let i = 0; i < (W * H) / 605; i++) {
      const x = r() * W,
        y = r() * H,
        intensity = r() ** 3;
      dust.globalAlpha = 0.12 + 0.58 * intensity;
      dust.fillStyle = '#aaccff';
      dust.beginPath();
      dust.arc(x, y, 0.35 + intensity * 0.68, 0, TAU);
      dust.fill();
      if (intensity > 0.94) {
        dust.globalAlpha = 0.35;
        dust.fillRect(x - 3, y - 0.4, 6, 0.8);
        dust.fillRect(x - 0.4, y - 3, 0.8, 6);
      }
    }
    dust.globalAlpha = 1;
  }
  function spring(alpha) {
    for (const n of nodes) {
      const f = 0.092 * Math.min(1, alpha * 6);
      n.vx += (n.tx - n.x) * f;
      n.vy += (n.ty - n.y) * f;
      if (space) n.vz += (n.az - n.z) * f;
    }
  }

  const interactive = (node) => isGraphTarget(node, byKey, selected, layers);
  function focus(n, instant = false) {
    hover = viaText = lastHit = null;
    selected = n;
    focusStart = clock;
    // Layered views start at their final positions. Suppressing the first
    // hover here would lose it until the engine reports a different node.
    idleUntil = layers ? 0 : performance.now() + (instant || paused ? 80 : 700);
    if (n && space && spin) stopOrbit();
    // The 3D engine owns transparent picking spheres, not the painted icons.
    if (space && !layers) G.nodeVisibility(n ? (node) => interactive(node) : true);
    if (!space) {
      G.d3Force('link').strength(n ? 0.001 : 0.119);
      if (!layers) spread(nodes, n, W, H);
      if (paused || instant)
        for (const m of nodes) {
          m.x = m.tx;
          m.y = m.ty;
          m.vx = m.vy = 0;
        }
      G.d3ReheatSimulation();
    }
    fly(n, instant);
    update();
  }
  function fly(n, instant) {
    const time = paused || instant ? 0 : 690;
    if (space) {
      const pos = G.camera().position.clone(),
        ctrl = G.controls(),
        vec = pos.clone().sub(ctrl.target).normalize();
      const target = n ? { x: n.ax, y: n.ay, z: n.az } : { x: 0, y: 0, z: 0 },
        distance = layers ? cameraDist() : n
          ? Math.max(
              425,
              ...n.peers.map(
                (m) => Math.hypot(n.ax - m.ax, n.ay - m.ay, n.az - m.az) * 2.15 * Math.max(1, H / W),
              ),
            )
          : cameraDist();
      const dest = n ? vec.multiplyScalar(distance).add(target) : { x: 0, y: 0, z: distance };
      // A double-click can commit in pointerup capture, before DragControls
      // releases OrbitControls. The engine skips its target update then.
      if (!time) ctrl.target.set(target.x, target.y, target.z);
      G.cameraPosition({ x: dest.x, y: dest.y, z: dest.z }, target, time);
      if (!time) ctrl.update();
    } else {
      flight = {
        a: G.centerAt(),
        start: performance.now(),
        from: G.zoom(),
        to: n && !layers ? clamp(Math.min(W / 455, H / 340), 0.76, 2.6) : 1,
        x: n ? n.ax : 0,
        y: n ? n.ay : 0,
        d: time,
      };
    }
  }
  function cameraDist() {
    return H * 1.32;
  }
  function current() {
    return drag || selected || viaText || hover;
  }
  // Force Graph rechecks the last pointer coordinates on every frame, even after
  // the pointer leaves. Resizing after Escape must not revive a stale preview.
  let inside = false,
    lastHit = null;
  function over(n) {
    if (!interactive(n)) n = null;
    lastHit = n;
    if (n && (!inside || performance.now() < idleUntil)) return;
    hover = n;
    update();
  }

  function update() {
    if (alive) events.preview((drag || viaText || hover)?.key ?? null);
  }
  function orbit() {
    if (space) G.controls().autoRotate = spin && !paused;
  }
  function stopOrbit() {
    if (!spin) return;
    spin = false;
    orbit();
    events.stopOrbit();
  }
  const clicks = graphClicks(events);
  // Both engines replay pointerup on the next frame. Do not dispatch a
  // second click if we already handled the painted icon or label.
  const handledClicks = new WeakSet();
  let detail = options.detail;
  let pressed = null, inspecting = null;
  function choose(n) {
    if (!alive || (n && !interactive(n))) return;
    stage.focus({ preventScroll: true });
    clicks.click(n?.key ?? null, !!selected);
  }
  function scene() {
    if (layers) positionLayers(sceneData, layers, W, H, space, paused, tree);
    else positionStars(sceneData, W, H, space, paused);
    const host = document.createElement('div');
    stage.append(host);
    if (space) {
      try {
        G = new ForceGraph3D(host, {
          controlType: 'orbit',
          rendererConfig: { antialias: true, alpha: true },
        });
        G.showNavInfo(false)
          .backgroundColor('rgba(0,0,0,0)')
          .nodeResolution(32)
          .nodeRelSize(1)
          .nodeVal((n) => n.r ** 3)
          .nodeColor(nodeColor)
          .nodeOpacity(0)
          .linkColor(() => (light ? '#6c86b7' : '#7f9fd8'))
          .linkOpacity(layers ? 0 : 0.48)
          .linkDirectionalParticles(paused || layers ? 0 : 1)
          .linkDirectionalParticleSpeed(0.004)
          .linkDirectionalParticleWidth(1.8)
          .linkDirectionalParticleColor((l) => nodeColor(l.a));
        G.controls().autoRotateSpeed = 0.78;
        G.controls().enableDamping = true;
        G.controls().dampingFactor = 0.13;
        orbit();
        G.renderer().setPixelRatio(Math.min(1.6, ratio));
      } catch (error) {
        G?._destructor();
        stage.replaceChildren();
        throw error;
      }
      listen('webglcontextlost', events.fallback, { capture: true });
    } else {
      G = new ForceGraph(host)
        .minZoom(0.25)
        .maxZoom(16)
        .autoPauseRedraw(false)
        .linkColor((l) => {
          if (layers) return 'transparent';
          const n = current();
          return n
            ? n === l.a || n === l.b
              ? 'transparent'
              : light
                ? '#8098c632'
                : '#7c96cc29'
            : light
              ? '#607eaf90'
              : '#759eda80';
        })
        .linkWidth(1.13)
        .linkCurvature((l) => (l.a === l.b ? 0.5 : 0.075))

        .nodeCanvasObject(() => {})
        .nodePointerAreaPaint((n, color, c, k) => {
          if (!interactive(n)) return;
          c.fillStyle = color;
          c.beginPath();
          c.arc(n.x, n.y, Math.max(10, n.r * Math.sqrt(k) + 4) / k, 0, TAU);
          c.fill();
          if (n.label) {
            let { x, y, w, h } = n.label;
            c.fillRect(n.x + (x - w / 2) / k, n.y + (y - h / 2) / k, w / k, h / k);
          }
        })
        .onZoom((e) => {
          zoom = e.k;
        });
    }
    G.width(W)
      .height(H)
      .nodeLabel(() => null)
      .showPointerCursor(interactive)
      .onNodeHover(over)
      .onNodeClick((n, e) => {
        if (!handledClicks.has(e)) choose(n);
      })
      .onBackgroundClick((e) => {
        if (selected && !handledClicks.has(e)) choose(null);
      })
      .onNodeDrag((n) => {
        if (!interactive(n)) return;
        if (!drag) {
          pressed = null;
          clicks.cancel();
          G.d3ReheatSimulation();
        }
        drag = n;
        flight = null;
        update();
      })
      .onNodeDragEnd(() => {
        drag = null;
        update();
      })
      .d3Force('center', null)
      .d3Force('charge', null)
      .d3Force('anchor', spring)
      .d3VelocityDecay(0.32)
      .d3AlphaDecay(0.044)
      .cooldownTicks(120);
    G.d3Force('link')
      .distance((l) => l.len)
      .strength((l) => (!selected || space ? 0.119 : 0.002));
    G.graphData({ nodes, links });
  }
  // Reuse the canvas when entering focus and moving between centres.
  // Depth and direction changes additionally keep orbit, pan and zoom.
  // Only the new graph is interactive. Retiring faces are drawn separately
  // from their last projection, never added back to the picking surface.
  function replaceScene(next) {
    const previous = byKey;
    const oldDepth = layers ? layers.length - 1 : 0;
    const refocus = !layers || selected?.key !== next.active;
    rows = next.rows;
    layers = next.layers;
    tree = next.tree;
    sceneData = starData(rows);
    ({ nodes, links, byKey } = sceneData);
    hover = viaText = lastHit = drag = flight = null;
    cancelPress();
    hit = [];
    shown.length = 0;
    update();
    selected = byKey.get(next.active) || null;
    transition = null;
    if (space) {
      G.nodeVisibility(true)
        .linkOpacity(layers ? 0 : 0.48)
        .linkDirectionalParticles(next.paused || layers ? 0 : 1);
    }
    if (!layers) {
      positionStars(sceneData, W, H, space, next.paused);
      G.graphData({ nodes, links });
      focus(selected, true);
      return;
    }
    positionLayers(sceneData, layers, W, H, space, true, tree);
    const departing = [];
    let firstNew = layers.length;
    for (const n of nodes) {
      const old = previous.get(n.key);
      if (old) {
        n.focusPos = old.focusPos;
        n.heat = old.heat;
        n.fade = old.fade;
      } else firstNew = Math.min(firstNew, n.level);
    }
    if (!next.paused) {
      for (const n of previous.values()) {
        if (!byKey.has(n.key) && Number.isFinite(n.u + n.v + n.size)) departing.push(n);
      }
      transition = { start: performance.now(), previous, departing, firstNew, oldDepth, refocus };
    }
    G.graphData({ nodes, links });
    // Project against the final camera. Interpolate the screen positions
    // only once; a simultaneous camera flight would move the centre twice.
    if (refocus) focus(selected, true);
  }
  function paintDepartures(elapsed) {
    for (const n of transition.departing) {
      const t = layerProgress(elapsed, transition.oldDepth - (n.level ?? 0));
      if (t >= 1) continue;
      const p = n.parent;
      const v = { ...n, size: n.size * (1 - 0.45 * t), fade: n.fade * (1 - t) };
      if (p && Number.isFinite(p.u + p.v)) {
        v.u += (p.u - n.u) * 0.36 * t;
        v.v += (p.v - n.v) * 0.36 * t;
        ctx.globalAlpha = 0.46 * (1 - t);
        ctx.beginPath();
        ctx.moveTo(p.u, p.v);
        ctx.lineTo(v.u, v.v);
        ctx.strokeStyle = light ? '#6781a7' : '#9dbae4';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      paintNode(v, null);
    }
  }
  function interpolate(n, elapsed) {
    const old = transition.previous.get(n.key);
    const source = old || n.parent;
    const t = layerProgress(elapsed, old ? 0 : n.level - transition.firstNew);
    if (source && Number.isFinite(source.u + source.v)) {
      moveProjection(n, source, old ? t : 0.55 + 0.45 * t, old && transition.refocus);
    }
    if (!old) {
      n.appear = t;
      n.size *= 0.55 + 0.45 * t;
    } else if (Number.isFinite(old.size)) {
      n.size += (old.size - n.size) * (1 - t);
    }
  }
  const glows = {};
  function glow(c, x, y, r, a) {
    if (!glows[c]) {
      const el = document.createElement('canvas');
      el.width = el.height = 128;
      const g = el.getContext('2d');
      const grd = g.createRadialGradient(64, 64, 1, 64, 64, 64);
      grd.addColorStop(0, c);
      grd.addColorStop(0.28, c + '87');
      grd.addColorStop(0.63, c + '29');
      grd.addColorStop(1, c + '00');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
      glows[c] = el;
    }
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.drawImage(glows[c], x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  function circle(x, y, r, c, w = 0) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (w) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.stroke();
    } else {
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
  const arrows = [];
  const trace = new Set();
  function beam(l, on, k, indirect = false) {
    const a = l.a,
      b = l.b,
      x = a.u,
      y = a.v,
      dx = b.u - x,
      dy = b.v - y;
    const incoming = on && b === k && a !== k;
    const color = indirect
      ? (light ? '#6781a7' : '#9dbae4')
      : on ? (incoming ? colors.incoming : colors.outgoing) : nodeColor(a);
    if (a === b) {
      circle(x + a.size, y - a.size, a.size, color, 1.5);
      return;
    }
    const f = space ? 0 : 0.15;
    if (on || indirect) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx / 2 + (dy * f) / 2, y + dy / 2 - (dx * f) / 2, b.u, b.v);
      const tracing = layers && ((a.parent === b && trace.has(a)) || (b.parent === a && trace.has(b)));
      ctx.strokeStyle = tracing && indirect ? (light ? '#2769c9' : '#91d5ff') : color + (indirect ? '8a' : 'ce');
      ctx.lineWidth = tracing ? 2.6 : indirect ? 1.15 : 1.85;
      if (incoming) ctx.setLineDash([5, 3]);
      ctx.stroke();
      if (incoming) ctx.setLineDash([]);
    }
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    // The arrow stays visible at rest. Motion travels underneath it, along the same curve.
    if ((on || indirect || paused || zoom >= 1.45) && len > a.size + b.size + (on ? 10 : 18)) {
      const end = 1 - Math.min(0.48, (b.size * (1 + b.heat * 0.18) + (b === k ? 9 : 4)) / len);
      const ax = x + dx * end + dy * f * end * (1 - end),
        ay = y + dy * end - dx * f * end * (1 - end);
      if (on) arrows.push([ax - 5, ay - 5, ax + 5, ay + 5]);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(Math.atan2(dy - dx * f * (1 - 2 * end), dx + dy * f * (1 - 2 * end)));
      if (!on) ctx.scale(0.64, 0.64);
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.lineTo(-8, -4.5);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-8, 4.5);
      ctx.closePath();
      ctx.fillStyle = on ? color : light ? '#657da8' : '#87a7d0';
      ctx.fill();
      ctx.restore();
    }
    if (paused || indirect) return;
    const t = (clock / (on ? 1650 : 4900) + l.i * 0.618034) % 1;
    const p = x + dx * t + dy * f * t * (1 - t),
      q = y + dy * t - dx * f * t * (1 - t);
    if (on) {
      glow(color, p, q, 10, 0.65);
      circle(p, q, 2.2, color);
      circle(p, q, 1.1, '#ffffff');
    } else {
      circle(p, q, 1, color + 'aa');
    }
  }
  // Follow the projected face without changing its hit area or allocating
  // an overlay per graph node. Selection alone never starts a hover effect.
  function positionLight() {
    const transform = paused || drag ? null : hoverProjection(viaText || hover);
    if (transform) {
      motion.style.transform = transform;
      motion.style.visibility = 'visible';
    } else if (motion.style.visibility) {
      motion.style.visibility = '';
    }
  }
  function paintNode(n, k) {
    const c = nodeColor(n),
      x = n.u,
      y = n.v,
      r = faceRadius(n),
      hot = k === n;
    ctx.globalAlpha = n.fade * (n.appear ?? 1);
    const type = kinds[n.t];
    if (type !== 'partner' && n.heat > 0.01)
      glow(c, x, y, r * 2.25, n.heat * (light ? 0.19 : 0.33));
    if (hot || n === accent || n === (viaText || hover)) {
      const ring = focusRing(type, paused, n === selected || n === accent);
      const radius = r + 4;
      if (ring !== 'none') circle(x, y, radius, ring === 'still' ? c : c + '99', 1.6);
      if (ring === 'orbit') {
        const angle = clock * 0.0016;
        ctx.beginPath();
        ctx.arc(x, y, radius, angle, angle + Math.PI * 0.66);
        ctx.lineWidth = 2;
        ctx.strokeStyle = c;
        ctx.stroke();
      }
    }
    // The WebGL spheres are transparent picking surfaces. Draw the face
    // in screen coordinates so it stays upright while the camera orbits.
    const diameter = 2 * r;
    const pixels = diameter * ratio;
    const levels = light ? faces[n.t].day : faces[n.t].night;
    const face = levels[pixels <= 35 ? 0 : pixels <= 72 ? 1 : 2];
    if (face) ctx.drawImage(face, x - r, y - r, diameter, diameter);
    else circle(x, y, r, c);
    if (n === pressed) {
      circle(x, y, r, '#ffffff40');
      circle(x, y, Math.max(0, r - 1), light ? '#184eba' : '#d6edff', 2);
    }
    if (picked.has(n.key) || n.missing) {
      const badge = (offset, text, color) => {
        circle(x + offset, y - r, 7, color);
        ctx.font = 'bold 11px system-ui';
        ctx.fillStyle = 'white';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + offset, y - r);
      };
      if (picked.has(n.key)) badge(r, '✓', '#2564cd');
      if (n.missing) badge(-r, '?', '#a16207');
    }
    ctx.globalAlpha = 1;
  }
  const sizes = new Map();
  function label(n, k, boxes) {
    const hot = k === n,
      near = k && (k.near.has(n.id) || trace.has(n) || n === inspecting),
      on = hot || near,
      major = n.t < 2 || n.deg >= 4;

    if (!on && !many && !major) return;
    if (!layers && !on && selected && (paused || clock - focusStart > 240)) return;
    const small = W < 1150 && !space && zoom < 1.25;
    const size = hot ? 17 : near ? 14 : small ? (major ? 12 : 11) : major ? 13 : 12;
    const weight = on ? 650 : major ? 600 : 450;
    ctx.font = weight + ' ' + size + 'px system-ui,"PingFang SC",sans-serif';
    let str = n.name;
    if (!on && small && str.length > 6) {
      str = str
        .replace(/^KSF|^小红书|^人生红点[·.]|^高阶调研[·.]|^需求分析[·.]/, '')
        .replace(/[·.](拆解教练|拆解专家|萃取专家|挖掘师|高级助理|访谈专家)$/, '');
    }
    if (!on && str.length > 10 && zoom < 1.26 && !space) {
      const parts = str.split(/[·.：]/);
      if (
        parts.length > 1 &&
        parts.at(-1).length >= 4 &&
        !nodes.some((m) => m !== n && m.name.endsWith(parts.at(-1)))
      )
        str = parts.at(-1);
    }
    if (!str) str = n.name;
    const key = str + size + weight;
    if (!sizes.has(key)) sizes.set(key, Math.ceil(ctx.measureText(str).width) + (small ? 3 : 5));
    const marked = n === inspecting;
    // Reserve space below the text only. The glyphs stay at the same
    // coordinates on press, so a second click still hits the name.
    const w = sizes.get(key),
      h = size + (small ? 3 : 4),
      r = n.size * (1 + 0.18 * n.heat) + (hot ? 9 : small ? 2 : 3);
    const a = r + w / 2,
      b = r + h / 2;
    const options = [
      [0, b],
      [0, -b],
      [a, 0],
      [-a, 0],
      [a * 0.72, b],
      [-a * 0.72, b],
      [a * 0.72, -b],
      [-a * 0.72, -b],
      [a, b * 0.62],
      [-a, -b * 0.62],
      [a, -b * 0.62],
      [-a, b * 0.62],
      [a * 0.36, b],
      [-a * 0.36, b],
      [a * 0.36, -b],
      [-a * 0.36, -b],
      [a, b],
      [-a, b],
      [a, -b],
      [-a, -b],
      [0, b + 5],
      [0, -b - 5],
      [a, b * 0.32],
      [a, -b * 0.32],
      [-a, b * 0.32],
      [-a, -b * 0.32],
      [w / 2, b + 4],
      [-w / 2, b + 4],
      [w / 2, -b - 4],
      [-w / 2, -b - 4],
    ];
    // Longer names can sit a little farther out when several neighbors meet.
    if (on) {
      for (const offset of [12, 24]) {
        options.push([0, b + offset], [0, -b - offset], [a + offset, 0], [-a - offset, 0]);
      }
    }
    const positionKey = k ? 'focusPos' : 'lastPos';
    let best = Infinity,
      p = null;
    for (let i = 0; i < options.length; i++) {
      const [ox, oy] = options[i],
        x = n.u + ox,
        y = n.v + oy,
        x0 = x - w / 2,
        y0 = y - h / 2,
        x1 = x + w / 2,
        y1 = y + h / 2 + (marked ? 5 : 0);
      if (x0 < 2 || x1 > W - 3 || y0 < 2 || y1 > H - 3) continue;
      let score = i - (n[positionKey] === i ? 10 : 0);
      if (on && arrows.some((box) => x0 < box[2] && x1 > box[0] && y0 < box[3] && y1 > box[1])) score += 28;
      for (const box of boxes)
        if (x0 < box[2] && x1 > box[0] && y0 < box[3] && y1 > box[1]) {
          // The corners of a circular node's bounds are free for label text.
          if (box[4]) {
            const r = box[4],
              cx = box[0] + r,
              cy = box[1] + r;
            const dx = cx - clamp(cx, x0, x1),
              dy = cy - clamp(cy, y0, y1);
            if (dx * dx + dy * dy >= r * r) continue;
          }
          // A faded background node is less important than the focused
          // cluster. Never print a neighboring name over an active icon.
          if (on && !box[5]) {
            score = Infinity;
            break;
          }
          score += on ? 14 : 40;
          if (score > best) break;
        }
      if (score < best) {
        best = score;
        p = { i, x, y, x0, y0, x1, y1 };
      }
      if (best < 0) break;
    }
    if (!p || (best >= options.length && !on)) return;
    const { x, y, x0, y0, x1, y1 } = p;
    n[positionKey] = p.i;
    n.label = { x: x - n.u, y: y - n.v, w, h };
    boxes.push([x0, y0, x1, y1]);
    hit.push({ n, x0, y0, x1, y1 });
    ctx.globalAlpha = (on ? 1 : Math.max(0.35, n.fade)) * n.appear;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = light ? '#f6f9ffed' : '#091325ed';
    ctx.lineWidth = 4;
    ctx.strokeText(str, x, y);
    ctx.fillStyle = marked ? nodeColor(n) : on
      ? light
        ? '#102442'
        : '#ffffff'
      : major
        ? light
          ? '#122648'
          : '#eff4ff'
        : light
          ? '#38516d'
          : '#becfe8';
    ctx.fillText(str, x, y);
    if (marked) {
      const tint = nodeColor(n);
      const half = Math.min(w * 0.4, size * 1.65);
      const line = ctx.createLinearGradient(x - half, 0, x + half, 0);
      line.addColorStop(0, tint + '00');
      line.addColorStop(0.32, tint);
      line.addColorStop(0.68, tint);
      line.addColorStop(1, tint + '00');
      ctx.save();
      ctx.fillStyle = line;
      if (!light) {
        ctx.shadowColor = tint;
        ctx.shadowBlur = 5 * ratio;
      }
      ctx.fillRect(x - half, Math.round(y + h / 2 + 1), half * 2, n === pressed ? 3 : 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function render(now) {
    if (!alive) return;
    const dt = Math.min(60, now - last);
    last = now;
    if (!paused) clock += dt;
    frame = requestAnimationFrame(render);
    if (!G || document.hidden) return;
    // Setting canvas.width clears the bitmap. Resize only in the frame
    // that paints the replacement, including when the inspector opens.
    if (resizePending) {
      sizeCanvas();
      resizePending = false;
    }
    reportZoom();
    if (flight) {
      const f = flight,
        p = f.d ? Math.min(1, (now - f.start) / f.d) : 1,
        t = p * p * (3 - 2 * p);
      G.zoom(f.from + (f.to - f.from) * t).centerAt(f.a.x + (f.x - f.a.x) * t, f.a.y + (f.y - f.a.y) * t);
      if (p >= 1) flight = null;
    }
    ctx.clearRect(0, 0, W, H);
    hit = [];
    const elapsed = transition ? now - transition.start : 0;
    inspecting = byKey.get(clicks.feedbackKey(pressed?.key, detail, selected?.key));
    if (paused || elapsed >= 390) transition = null;
    trace.clear();
    if (layers) {
      for (let n = viaText || hover || accent; n; n = n.parent) trace.add(n);
    }
    shown.length = 0;
    const k = current(),
      boxes = [],
      factor = paused ? 1 : 1 - Math.exp(-dt / 88);
    let o;
    if (!space) {
      o = G.graph2ScreenCoords(0, 0);
      zoom = G.zoom();
    }
    for (const n of nodes) {
      n.label = null;

      if (space) {
        n.u = n.v = NaN;
        const cam = G.camera(),
          v = cam.matrixWorldInverse.elements;
        if (n.x * v[2] + n.y * v[6] + n.z * v[10] + v[14] >= -cam.near) continue;
        const p = G.graph2ScreenCoords(n.x, n.y, n.z);
        n.u = p.x;
        n.v = p.y;
        const d = G.camera().position.distanceTo(n);
        n.size = clamp((n.r * H * 0.5) / (Math.tan((G.camera().fov * Math.PI) / 360) * d), 1, 80);
      } else {
        n.u = o.x + n.x * zoom;
        n.v = o.y + n.y * zoom;
        n.size = n.r * Math.sqrt(zoom);
      }
      if (k === n) n.size = Math.max(n.size, 14);
      n.appear = 1;
      if (transition) interpolate(n, elapsed);
      const on = k && (n === k || k.near.has(n.id) || trace.has(n) || n === inspecting);
      const fade = !k || on ? 1 : layers ? Math.max(0.72, 1 - 0.06 * n.level) : selected ? 0.1 : 0.25;
      n.fade = (n.fade ?? 1) + (fade - (n.fade ?? 1)) * factor;
      n.heat = (n.heat ?? 0) + ((k === n ? 1 : on ? 0.52 : 0) - (n.heat ?? 0)) * factor;
      if (!n.appear || n.u < -32 || n.v < -32 || n.u > W + 32 || n.v > H + 32 || !Number.isFinite(n.u)) continue;
      n.rank = n === k ? 1000 : n === inspecting ? 750 : trace.has(n) ? 500 : on ? 100 : n.deg + (n.t < 2 ? 6 : 0);
      const gap = faceRadius(n) + (n === k ? 5 : 1);
      if (layers || !k || on || !selected)
        boxes.push([n.u - gap, n.v - gap, n.u + gap, n.v + gap, gap, !on && !layers]);
      shown.push(n);
    }
    if (space && k) {
      ctx.fillStyle = light ? '#f5f9ffba' : '#060d1cc2';
      ctx.fillRect(0, 0, W, H);
    }
    if (selected) boxes.push([0, 0, 120, 48]); // Keep names clear of the overview button.
    if (transition) paintDepartures(elapsed);
    arrows.length = 0;
    for (const l of links) {
      if (!Number.isFinite(l.a.u + l.b.u)) continue;
      const on = k && (l.a === k || l.b === k);
      if (layers) {
        const branch = l.a.parent === l.b || l.b.parent === l.a;
        const highlight = trace.has(l.a) && trace.has(l.b);
        const opacity = highlight ? 1 : trace.size > 1 ? 0.24 : branch ? 1 : 0.3;
        ctx.globalAlpha = opacity * Math.min(l.a.appear, l.b.appear);
        beam(l, on, k, !on);
        ctx.globalAlpha = 1;
      } else if (on || (!k && (!space || paused))) beam(l, on, k);
    }
    shown.sort((a, b) => b.rank - a.rank || a.id - b.id);
    for (let i = shown.length - 1; i >= 0; i--) {
      paintNode(shown[i], k);
    }
    for (const n of shown) if (n.appear > 0.2) label(n, k, boxes);
    positionLight();
  }
  function magnify(f) {
    flight = null;
    if (!space) return G.zoom(clamp(G.zoom() * f, 0.25, 16), paused ? 0 : 240);
    const t = G.controls().target,
      p = G.camera()
        .position.clone()
        .sub(t)
        .multiplyScalar(1 / f)
        .add(t);
    G.cameraPosition(p, t, paused ? 0 : 280);
  }
  for (const event of ['wheel', 'pointerdown'])
    listen(
      event,
      () => {
        flight = transition = null;
        if (space) {
          stopOrbit();
        }
      },
      { capture: true, passive: true },
    );
  function trackPointer(event) {
    // A pointer already over the stage may move without a new pointerenter.
    inside = true;
    if (down && Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) >= 5)
      cancelPress();
    if (event.buttons) return;
    const target = space || layers ? labelAt(event) : null;
    const label = interactive(target) ? target : null;
    if (viaText !== label) {
      viaText = label;
      update();
    }
    // The engine only notifies us on changes. Recheck a missed hit when
    // the pointer re-enters or moves within the same icon after startup.
    if (hover || !lastHit || label || performance.now() < idleUntil) return;
    const box = stage.getBoundingClientRect();
    if (
      (!layers && !space && labelAt(event) === lastHit) ||
      Math.hypot(event.clientX - box.left - lastHit.u, event.clientY - box.top - lastHit.v) <=
        Math.max(10, lastHit.size + 4)
    )
      over(lastHit);
  }
  listen('pointerenter', trackPointer);
  listen('pointermove', trackPointer);
  listen('pointerleave', () => {
    inside = false;
    pressed = null;
    viaText = hover = null;
    update();
  });
  function labelAt(e) {
    const b = stage.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top;
    return hit.find((s) => x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1)?.n;
  }
  let down, backgroundPress = false;
  listen('pointerdown', (e) => {
    down = e.isPrimary && e.button === 0 ? e : null;
    backgroundPress = false;
    pressed = null;
    if (!down || !selected) return;
    const box = stage.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    const target = labelAt(e) || faceAt(shown, x, y);
    backgroundPress = !!target && !interactive(target);
    if (!backgroundPress) pressed = target;
  }, { capture: true });
  function cancelPress() {
    pressed = down = null;
    backgroundPress = false;
  }
  listen('pointercancel', cancelPress);
  window.addEventListener('blur', cancelPress, { signal: abort.signal });
  listen(
    'pointerup',
    (e) => {
      const start = down, target = pressed;
      // A faded face is inert. Do not let the engine replay this as a
      // click on empty canvas, which would close the current inspector.
      if (backgroundPress && start?.pointerId === e.pointerId) {
        handledClicks.add(e);
        cancelPress();
        return;
      }
      cancelPress();
      if (drag || start?.pointerId !== e.pointerId || e.button !== 0) return;
      if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) >= 5) return;
      // Making room for a highlighted name can move it slightly during a press.
      const m = target || labelAt(e);
      if (!m) return;
      handledClicks.add(e);
      choose(m);
    },
    { capture: true },
  );

  scene();
  let displayedZoom;
  function reportZoom() {
    const value = Math.round(
      (space ? cameraDist() / Math.max(1, G.camera().position.distanceTo(G.controls().target)) : zoom) * 100,
    );
    if (value !== displayedZoom) {
      displayedZoom = value;
      events.zoom(value);
    }
  }
  const startup = setTimeout(() => {
    if (!alive) return;
    if (space) G.cameraPosition({ x: 0, y: 0, z: cameraDist() }, { x: 0, y: 0, z: 0 }, 0);
    else G.zoom(1).centerAt(0, 0);
    ready = true;
    if (selected) focus(selected);
  }, 32);
  let visible = true;
  function resume() {
    cancelAnimationFrame(frame);
    if (!alive) return;
    if (!visible || document.hidden) {
      G.pauseAnimation();
      return;
    }
    G.resumeAnimation();
    frame = requestAnimationFrame(render);
  }
  const observer = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    resume();
  });
  observer.observe(root);
  document.addEventListener('visibilitychange', resume, { signal: abort.signal });
  frame = requestAnimationFrame(render);
  return {
    // Keep the renderer, camera direction and velocities when the inspector opens.
    resize({ width, height }) {
      if (!width || !height || (width === W && height === H)) return;
      const sx = Math.max(45, width - 125) / Math.max(45, W - 125);
      const sy = Math.max(30, height - 95) / Math.max(30, H - 95);
      if (!transition?.refocus) transition = null;
      W = width;
      H = height;
      resizePending = true;
      if (layers) positionLayers(sceneData, layers, W, H, space, true, tree);
      else for (const n of nodes) {
        n.r = iconRadius(n.base, W, H, nodes.length);
        n.ax *= sx;
        n.ay *= sy;
        n.az *= sy;
        n.tx = n.ax;
        n.ty = n.ay;
      }
      for (const l of links) l.len = Math.hypot(l.a.ax - l.b.ax, l.a.ay - l.b.ay, l.a.az - l.b.az);
      G.width(W).height(H);
      if (space) G.nodeVal((n) => n.r ** 3);
      G.d3Force('link').distance((l) => l.len);
      G.d3ReheatSimulation();
      if (ready) focus(selected, !!transition?.refocus);
    },
    setState(next) {
      if (next.rows !== rows || next.detail !== detail || next.active !== selected?.key) clicks.cancel();
      detail = next.detail;
      // Reversing the centre of a pair can leave the exact same row array.
      if (next.rows !== rows || next.tree !== tree) replaceScene(next);
      const node = byKey.get(next.active) || null;
      picked = new Set(next.picked);
      accent = byKey.get(next.accent);
      many = next.many;
      spin = next.spin;
      if (light !== next.light) {
        light = next.light;
        colors = starColors(light);
        stars();
        if (space)
          G.nodeColor((n) => nodeColor(n))
            .linkColor(() => (light ? '#7087b3' : '#8da6cd'))
            .linkDirectionalParticleColor((l) => nodeColor(l.a));
      }
      if (paused !== next.paused) {
        paused = next.paused;
        if (space) G.linkDirectionalParticles(paused || layers ? 0 : 1);
      }
      orbit();
      if (!ready) selected = node;
      else if (selected !== node || (next.locate && !layers)) focus(node);
    },
    magnify,
    fit() {
      focus(selected);
    },
    reset() {
      if (space) fly(selected);
      else magnify(1 / G.zoom());
    },
    dispose() {
      alive = false;
      clicks.cancel();
      motion.style.visibility = '';
      clearTimeout(startup);
      cancelAnimationFrame(frame);
      abort.abort();
      observer.disconnect();
      G._destructor();
      stage.replaceChildren();
      ctx.clearRect(0, 0, W, H);
    },
  };
}
