// Components own their clock and DOM. No document-wide lookups or mutation of a host theme.
export function createMotion(stage, config, publish) {
  const root = stage,
    document = stage.ownerDocument,
    view = document.defaultView;
  const uid = stage.dataset.instance;
  const cleanups = [],
    timers = new Set();
  const controller = new view.AbortController();
  const on = (node, type, listener, capture = false) =>
    node.addEventListener(type, listener, { capture, signal: controller.signal });
  const listen = (type, fn, capture) => on(document, type, fn, capture);
  const setTimeout = (fn, delay) => {
    const id = view.setTimeout(() => {
      timers.delete(id);
      fn();
      publish();
    }, delay);
    timers.add(id);
    return id;
  };
  const clearTimeout = (id) => {
    view.clearTimeout(id);
    timers.delete(id);
  };
  const requestAnimationFrame = (fn) => view.requestAnimationFrame(fn);
  const cancelAnimationFrame = (id) => view.cancelAnimationFrame(id);
  const getComputedStyle = (node) => view.getComputedStyle(node);
  const part = (selector) => selector.replace(/#([a-zA-Z][\w-]*)/g, '[data-rf-id="$1"]');
  const $ = (selector) => stage.querySelector(part(selector));
  const $$ = (selector) => Array.from(stage.querySelectorAll(part(selector)));
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  const motionOK = () => !reduced.matches;
  const feedback = $('.sr');
  const hint = (_, text) => {
    if (text) feedback.textContent = text;
  };
  const measure = document.createElement('canvas').getContext('2d');
  const fit = 1;
  let clock = 0,
    frame = 0,
    previousTime = 0,
    extra = false,
    captured = null,
    lastLight = 100;
  let paused = false;
  on(stage, 'pointerdown', () => stage.classList.add('pointer'), true);
  on(
    stage,
    'keydown',
    (e) => {
      stage.classList.remove('pointer');
      if (e.key === 'Escape' && captured) {
        e.preventDefault();
        e.stopPropagation();
        captured();
      }
    },
    true,
  );
  on(view, 'blur', () => {
    captured?.();
    publish();
  });
  function assignId(el, key) {
    el.dataset.rfId = key;
    el.id = uid + '-' + key;
  }
  function prepare(node) {
    for (const el of node.querySelectorAll('[id]')) assignId(el, el.id);
    for (const el of node.querySelectorAll('button:not([type])')) el.type = 'button';
    for (const k of ['aria-labelledby', 'aria-controls', 'for', 'aria-describedby']) {
      for (const el of node.querySelectorAll('[' + k + ']')) {
        el.setAttribute(
          k,
          el
            .getAttribute(k)
            .split(' ')
            .map((id) => uid + '-' + id)
            .join(' '),
        );
      }
    }
  }
  prepare(stage);
  function updateLighting(dark) {
    lastLight = dark ? 0 : 100;
    put(stage, '--day', lastLight + '%');
    put(stage, '--contrast', lastLight + '%');
    wake();
  }
  function setPaused(value) {
    paused = value;
    if (paused) {
      captured?.();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    } else wake();
  }
  function destroy() {
    controller.abort();
    paused = true;
    for (const dispose of cleanups) dispose();
    for (const timer of timers) clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
    stage.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  }
  on(reduced, 'change', () => {
    if (reduced.matches)
      for (const a of stage.getAnimations({ subtree: true })) {
        if (a.effect?.getTiming().iterations !== Infinity) a.finish();
      }
    wake();
  });

  const { PI, abs, sqrt, min, max, hypot, cos, sin, exp, round } = Math;
  const TAU = 2 * PI,
    clamp = (t, a = 0, b = 1) => min(b, max(t, a)),
    mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, t) => {
      const k = clamp((t - a) / (b - a));
      return k * k * (3 - 2 * k);
    },
    bell = (x, q = 1) => exp((-x * x) / (q * q));
  const put = (el, k, v) => {
    if (el.style.getPropertyValue(k) !== String(v)) el.style.setProperty(k, v);
  };
  const motion = (el, x = 0, y = 0, sx = 1, sy = sx, angle = 0) => {
    el.style.transform =
      'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'deg) scale(' + sx + ',' + sy + ')';
  };
  const setAttr = (el, key, val) => {
    const prop = 'aria-' + key;
    if (el.getAttribute(prop) !== String(val)) el.setAttribute(prop, val);
  };
  function scaleOf(el) {
    const holder = el.closest('[data-zoom]');
    return holder ? holder.getBoundingClientRect().width / holder.offsetWidth : fit;
  }
  const pressureFor = new WeakMap();
  const painters = [],
    springs = [],
    inFlight = new Set();
  // Resting channels leave the integrator. A direct manipulation schedules
  // one paint, not a spring that tries to catch up with the pointer.
  const followMotion = (s, v) => {
    s.v = reduced.matches ? 0 : v;
    inFlight.add(s);
    wake();
  };
  function wake() {
    if (!paused && !frame && !document.hidden) {
      previousTime = performance.now();
      frame = requestAnimationFrame(paint);
    }
  }
  listen('visibilitychange', () => {
    if (document.hidden) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    } else wake();
  });
  function draw(fn) {
    painters.push(fn);
    return fn;
  }
  // Repaint a group only when one of its channels has changed. In particular,
  // moving a slider never redraws an idle matrix or any inactive check marks.
  function watch(channels, paintGroup) {
    // Every group has one invalidation flag regardless of how many stops it has.
    // Keep render order deterministic when a parent changes a dependent spring.
    let prevLight = -2,
      prevPref,
      changed = true;
    const invalidate = () => {
      changed = true;
    };
    for (const s of channels) (s.consumers ??= []).push(invalidate);
    draw((dt) => {
      if (!changed && prevLight === lastLight && prevPref === reduced.matches) return;
      prevLight = lastLight;
      prevPref = reduced.matches;
      changed = false;
      paintGroup(dt);
    });
  }
  function spring(x, w, z) {
    return new Spring(x, w, z);
  }
  class Spring {
    constructor(x, omega = 22, z = 0.67) {
      this.x = this.t = x;
      this.v = 0;
      this.w = omega;
      this.z = z;
      this.epsilon = 0.0008;
      springs.push(this);
    }
    invalidate() {
      if (this.consumers) for (const inform of this.consumers) inform();
    }
    snap(x) {
      inFlight.delete(this);
      wake();
      if (this.x !== x || this.v) this.invalidate();
      this.x = this.t = x;
      this.v = 0;
    }
    to(x) {
      if (this.t === x && this.x === x && !this.v) return;
      this.t = x;
      inFlight.add(this);
      wake();
    }
    kick(v) {
      if (!reduced.matches && v) followMotion(this, this.v + v);
    }
    step(dt) {
      if (this.x === this.t && !this.v) {
        inFlight.delete(this);
        return;
      }
      if (reduced.matches) {
        this.snap(this.t);
        return;
      }
      this.invalidate();
      const a = this.x - this.t,
        b = this.w * this.z,
        q = this.w * sqrt(1 - this.z * this.z),
        s = sin(q * dt) / q,
        m = cos(q * dt),
        k = exp(-b * dt);
      this.x = this.t + k * (a * m + (this.v + b * a) * s);
      this.v = k * (this.v * m - (b * this.v + this.w * this.w * a) * s);
      if (abs(this.v) < this.epsilon * 10 && abs(this.x - this.t) < this.epsilon) this.snap(this.t);
    }
  }

  function paint(now) {
    const dt = clamp((now - previousTime) / 1000, 0, 0.05);
    previousTime = now;
    clock += dt;
    extra = false;
    for (const s of inFlight) s.step(dt);
    for (const fn of painters) fn(dt);
    frame = extra || inFlight.size ? requestAnimationFrame(paint) : 0;
  }
  // A sharp tap and a prolonged press share the same travel.
  // Even when down and up arrive between paints, the contact gets a short impulse.
  function press(el, keyboard = el) {
    const h = spring(0, 27, 0.86),
      d = spring(0, 52, 0.87);
    let held = false;
    function down() {
      if (held) return;
      held = true;
      d.w = 56;
      d.z = 0.88;
      d.to(1);
      d.kick(max(0, 16 - d.v));
    }
    function up(tap = false) {
      if (!held) return;
      held = false;
      d.w = 37;
      d.z = 0.66;
      d.to(0);
      if (tap && d.x < 0.56) d.kick(max(0, 61 * (1 - d.x) - d.v));
      else if (d.x > 0.5) d.kick(-4 * d.x);
    }
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') h.to(1);
    });
    el.addEventListener('pointerleave', () => {
      h.to(0);
      up();
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.isPrimary && !e.button) down();
    });
    el.addEventListener('pointerup', () => up(true));
    for (const key of ['pointercancel', 'lostpointercapture']) el.addEventListener(key, () => up());
    keyboard.addEventListener('keydown', (e) => {
      if (!e.repeat && ['Enter', ' '].includes(e.key)) down();
    });
    keyboard.addEventListener('keyup', (e) => {
      if (['Enter', ' '].includes(e.key)) up(true);
    });
    keyboard.addEventListener('blur', () => up());
    on(view, 'blur', () => {
      h.to(0);
      up();
    });
    pressureFor.set(el, d);
    return [h, d];
  }
  // Capture once. Preserve the actual grab point, including across a reversal.
  // Estimate velocity from recent horizontal samples in stage pixels/second.
  function grip(el, begin, threshold = 3) {
    let guard = false;
    el.addEventListener(
      'click',
      (e) => {
        if (guard && e.detail) {
          e.stopImmediatePropagation();
          e.preventDefault();
          guard = false;
        }
      },
      true,
    );
    el.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || captured) return;
      const { pointerId: id, clientX: x, clientY: y } = e;
      const scaleAtPress = scaleOf(el);
      const g = begin(e);
      if (!g) return;
      guard = false;
      e.preventDefault();
      el.setPointerCapture(id);
      let moved = false,
        last = x,
        lastY = y,
        at = e.timeStamp,
        speed = 0,
        speedY = 0;
      function move(ev) {
        if (ev.pointerId !== id) return;
        const dx = (ev.clientX - x) / scaleAtPress,
          dy = (ev.clientY - y) / scaleAtPress;
        if (hypot(dx, dy) > threshold) moved = true;
        const dt = ev.timeStamp - at;
        if (ev.clientX !== last || ev.clientY !== lastY || dt > 12) {
          const rate = clamp(((ev.clientX - last) * 1000) / scaleAtPress / max(4, dt), -1850, 1850);
          const response = rate * speed < 0 ? 0.85 : 1 - exp(-max(5, dt) / 23);
          const vertical = clamp(((ev.clientY - lastY) * 1000) / scaleAtPress / max(4, dt), -1950, 1950);
          speedY = mix(speedY, vertical, vertical * speedY < 0 ? 0.86 : 1 - exp(-max(5, dt) / 22));
          speed = mix(speed, rate, response);
          last = ev.clientX;
          at = ev.timeStamp;
        }
        lastY = ev.clientY;
        if (moved) g.move?.(ev, dx, dy, speed, speedY);
      }
      function end(ev) {
        if (ev && ev.pointerId !== id) return;
        if (ev && (ev.clientX !== last || ev.clientY !== lastY)) move(ev);
        captured = null;
        guard = true;
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('lostpointercapture', cancel);
        el.removeEventListener('pointercancel', cancel);
        if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
        if (!ev) g.cancel?.();
        else {
          const decay = 1 - smooth(12, 86, ev.timeStamp - at);
          g.up?.(ev, moved, speed * decay, speedY * decay);
        }
      }
      const cancel = () => end();
      captured = cancel;
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', cancel);
      el.addEventListener('lostpointercapture', cancel);
    });
  }
  // Rubber stops have continuous slope at the limit. The interior follows 1:1.
  function stops(x, end, extension) {
    if (x < 0) return extension * Math.tanh(x / extension);
    if (x > end) return end + extension * Math.tanh((x - end) / extension);
    return x;
  }
  // A detent reacts to reaching the destination, never just to release.
  function detent(body, hit) {
    let pending = false,
      distance = 0,
      direction = 0;
    return {
      arm(goal, velocity = 0) {
        distance = abs(goal - body.x);
        direction = Math.sign(goal - body.x);
        pending = !reduced.matches && (distance > 0.0015 || abs(velocity) > 0.18);
      },
      cancel() {
        pending = false;
      },
      step() {
        if (!pending) return;
        const left = (body.t - body.x) * direction;
        if (left > max(0.001, min(0.025, 0.055 * distance))) return;
        pending = false;
        if (!reduced.matches) hit.kick(clamp(2.3 + sqrt(distance) * 5 + abs(body.v) * 1.2, 2, 13));
      },
    };
  }
  function rowKeys(items, current, change, wrap = true) {
    items.forEach((el) =>
      el.addEventListener('keydown', (e) => {
        const n = items.length,
          i = current(),
          to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        const index = wrap ? (to + n) % n : clamp(to, 0, n - 1);
        change(index);
        items[index].focus({ preventScroll: true });
      }),
    );
  }
  // A soft face changes its contact shadow by a fraction of a pixel.
  // Pointer coordinates are measured during input, never in the paint pass.
  function touch(el, depth) {
    put(el, '--contact', clamp(depth, -0.12, 1).toFixed(3));
  }
  // The contact edge drops on the pressed side. Only the cap moves.
  function tilt(el, d, h, x, y, travel = 1, settle = 0, wide = false) {
    if (reduced.matches || (!d && !h && !settle)) {
      el.style.transform = 'none';
      touch(el, 0);
      put(el, '--bias', '0');
      return;
    }
    const force = clamp(d, -0.14, 1.04),
      px = clamp(2 * x, -1, 1),
      py = clamp(2 * y, -1, 1);
    const load = force * travel;
    const light = clamp(h) * travel;
    const bias = load * px;
    touch(el, load - 0.12 * light + abs(settle) * 0.38);
    put(el, '--bias', bias.toFixed(3));
    const rise = -0.57 * light + 1.88 * load + settle * 0.72;
    const rotX = -py * (0.62 * light + 2.9 * load);
    const rotY = px * (0.23 * light + (wide ? 1.8 : 2.65) * load);
    const roll = bias * (wide ? 0.54 : 1.3);
    el.style.transform =
      'perspective(640px) translate3d(' +
      -bias * 0.3 +
      'px,' +
      rise +
      'px,0) rotateZ(' +
      roll +
      'deg) rotateX(' +
      rotX +
      'deg) rotateY(' +
      rotY +
      'deg) scale(' +
      (1 - 0.005 * load + settle * 0.025) +
      ',' +
      (1 - 0.021 * load - settle * 0.042) +
      ')';
  }
  function surface(el, travel = 0.78) {
    const [hover, pressure] = press(el),
      x = spring(0, 28, 0.82),
      y = spring(0, 28, 0.82);
    function aim(e) {
      if (reduced.matches) return;
      const r = el.getBoundingClientRect();
      x.to(clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5));
      y.to(clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5));
    }
    el.addEventListener('pointerenter', aim);
    el.addEventListener('pointermove', aim);
    el.addEventListener('pointerdown', aim);
    el.addEventListener('pointerleave', () => {
      x.to(0);
      y.to(0);
    });
    const base = el.classList.contains('glass') ? 35 : 31;
    watch([x, y, hover, pressure], () => {
      const d = clamp(pressure.x, -0.13, 1),
        h = clamp(hover.x);
      put(el, '--rx', (base + 10 * h + 66 * x.x - 17 * d * x.x).toFixed(1) + '%');
      put(el, '--ry', (-25 + 20 * h + 34 * y.x + 14 * d).toFixed(1) + '%');
      if (travel) tilt(el, d, h, x.x, y.x, travel, 0, el.dataset.rfId === 'select');
    });
    return [hover, pressure, x, y];
  }
  function animate(el, keyframes, ms = 350, easing = 'cubic-bezier(.23,.85,.27,1)') {
    if (reduced.matches) return;
    return el.animate(keyframes, { duration: ms, easing });
  }

  // A perimeter measured in CSS pixels. Equal increments move the highlight
  // equal distances on straights and bends, even when the key changes width.
  function optic(el, radius, reach = 0) {
    const canvas = document.createElement('canvas');
    canvas.className = 'trace';
    canvas.setAttribute('aria-hidden', 'true');
    el.append(canvas);
    const pen = canvas.getContext('2d'),
      pad = 11,
      res = 2;
    let key = '',
      lastW,
      lastH;
    // Controls that change size pass their live dimensions directly.
    function render(phase, power, sizeW, sizeH, spread = 1) {
      // Most reflected light lives inside the lens. The narrow catchlight
      // becomes clearer under contact, while the outer falloff stays very short.
      const energy = clamp(power, 0, 1.6);
      const strength = 0.58 * energy + 0.1 * smooth(0.38, 1.28, energy);
      if (strength < 0.016) {
        if (key) {
          canvas.hidden = true;
          key = '';
        }
        return;
      }
      const w = sizeW ?? (lastW ? lastW - 2 * pad : el.offsetWidth),
        h = sizeH ?? (lastH ? lastH - 2 * pad : el.offsetHeight);
      if (!w || !h) return;
      const r = min(radius, h / 2, w / 2),
        a = w / 2 - r,
        b = h / 2 - r,
        q = 0.5 * PI * r,
        half = 2 * (a + b + q),
        len = half * 2;
      const point = (((phase % 1) + 1) % 1) * len;
      const stamp = [
        round(point * 4),
        round(strength * 80),
        round(w * 2),
        round(h * 2),
        round(spread * 24),
        round(lastLight * 0.1),
      ].join();
      if (key === stamp) return;
      key = stamp;
      canvas.hidden = false;
      const cw = Math.ceil(w + 2 * pad),
        ch = Math.ceil(h + 2 * pad);
      if (cw !== lastW || ch !== lastH) {
        canvas.width = res * cw;
        canvas.height = res * ch;
        Object.assign(canvas.style, {
          left: -pad + 'px',
          top: -pad + 'px',
          width: cw + 'px',
          height: ch + 'px',
        });
        lastW = cw;
        lastH = ch;
      }
      pen.setTransform(res, 0, 0, res, pad * res, pad * res);
      pen.clearRect(-pad, -pad, cw, ch);
      pen.lineCap = 'round';
      pen.lineJoin = 'round';
      function at(d, inset = 0) {
        let u = ((d % len) + len) % len,
          flip = u >= half;
        if (flip) u -= half;
        let x, y, angle;
        if (u < a) {
          x = w * 0.5 + u;
          y = inset;
          angle = 0;
        } else if (u < a + q) {
          angle = (u - a) / r;
          x = w - r + (r - inset) * sin(angle);
          y = r - (r - inset) * cos(angle);
        } else if (u < a + q + 2 * b) {
          x = w - inset;
          y = r + u - a - q;
          angle = PI / 2;
        } else if (u < a + 2 * q + 2 * b) {
          angle = PI * 0.5 + (u - a - q - 2 * b) / r;
          x = w - r + (r - inset) * sin(angle);
          y = h - r - (r - inset) * cos(angle);
        } else {
          x = w - r - (u - a - 2 * q - 2 * b);
          y = h - inset;
          angle = PI;
        }
        return flip ? [w - x, h - y, angle + PI] : [x, y, angle];
      }
      const [x, y, theta] = at(point);
      const span = min(len * 0.205, (reach || max(7, min(32, h * 0.6))) * (0.83 + 0.1 * strength) * spread);
      const night = 1 - lastLight / 100;
      // Keep soft spill inside its local buffer, including on tight corners.
      const along = cos(theta),
        up = sin(theta);
      const roomX = (min(x, w - x) + pad - 2) / (abs(along) + 0.00001);
      const roomY = (min(y, h - y) + pad - 2) / (abs(up) + 0.00001);
      function pool(offset, rx, ry, opacity, cold) {
        rx = min(rx, roomX * 0.91, roomY * 0.91);
        pen.save();
        pen.translate(x, y);
        pen.rotate(theta);
        pen.translate(0, offset);
        pen.scale(rx, ry);
        const g = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, cold ? '#c3faff' : '#3580ff');
        g.addColorStop(0.34, cold ? '#65c6ff98' : '#255dff8f');
        g.addColorStop(0.73, cold ? '#54aaff24' : '#654aff1c');
        g.addColorStop(1, '#2364fe00');
        pen.fillStyle = g;
        pen.globalAlpha = clamp(opacity * strength);
        pen.fillRect(-1, -1, 2, 2);
        pen.restore();
      }
      if (strength > 0.44) pool(0, span * 0.94, min(3, h * 0.12 + 1), 0.105, false);
      pen.save();
      pen.beginPath();
      pen.roundRect(0, 0, w, h, r);
      pen.clip();
      pool(1.5, span * 1.38, min(h * 0.29 + 3, 14), 0.32 + 0.04 * night, false);
      pool(1, span * 0.94, min(h * 0.36, 8), 0.55, true);
      pen.restore();
      function ray(offset, width, extent, strength, colors) {
        const start = point - extent,
          end = point + extent;
        const p = at(start, offset),
          v = at(end, offset);
        const grad = pen.createLinearGradient(p[0], p[1], v[0], v[1]);
        colors.forEach((col, i) => grad.addColorStop(i / (colors.length - 1), col));
        pen.beginPath();
        const divisions =
          abs(theta % PI) < 1e-6 && min(x, w - x) > extent + r + 1
            ? 1
            : min(32, Math.ceil(max(10, extent * 1.1)));
        for (let j = 0; j <= divisions; j++) {
          const [px, py] = at(mix(start, end, j / divisions), offset);
          if (j === 0) pen.moveTo(px, py);
          else pen.lineTo(px, py);
        }
        pen.globalAlpha = clamp(strength);
        pen.strokeStyle = grad;
        pen.lineWidth = width;
        pen.stroke();
      }
      ray(1.1, 2.5, span * 1.03, 0.37 * strength, [
        '#764fff00',
        '#4f6cff88',
        '#167eff',
        '#74edff',
        '#299cff00',
      ]);
      ray(0.04, 0.96, span, 1.13 * strength, [
        '#479dff00',
        '#618cff',
        '#679cff',
        '#83c5ff',
        '#9ddeff',
        '#459fff00',
      ]);
      ray(0.76, 1.18, span * 0.98, 1.29 * strength, [
        '#80baff00',
        '#abc7ff',
        '#ffffff',
        '#ffffff',
        '#ddffff',
        '#6fdcff',
        '#4889ff00',
      ]);
      if (h >= 12)
        ray(2.05, 0.67, span * 0.8, 0.58 * strength, ['#698aff00', '#fff', '#d7fcff', '#c2ffff00']);
      pen.globalAlpha = 1;
    }
    return render;
  }
  // The moving illumination remembers direction when the pointer reverses.
  // Phase zero is the top centre. Follow the shorter arc on reversal.
  function nearest(phase, old) {
    return phase + round(old - phase);
  }
  function pointerPhase(el, e, held = 0.5) {
    const rect = el.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / rect.width),
      y = clamp((e.clientY - rect.top) / rect.height);
    // Retain the illuminated edge while traversing a key's centre.
    const u = x - 0.5,
      v = y - 0.5;
    if (rect.width > rect.height * 1.55) {
      const share = (0.5 * rect.width) / (rect.width + rect.height);
      if (abs(u) > 0.43 && abs(v) < 0.4) return Math.sign(u) * 0.25 + v * (0.5 - share) * Math.sign(u);
      const below = v > 0.19 || (v >= -0.19 && cos(TAU * held) < 0);
      return below ? 0.5 - u * share : u * share;
    }
    if (u * u + v * v < 0.025) return held;
    return Math.atan2(u, -v) / TAU;
  }
  function tracking(el, r, opts = {}) {
    const source = opts.source || el,
      light = optic(el, r, opts.reach),
      idle = opts.idle ?? 0.58;
    const az = spring(idle, 19, 0.82),
      power = spring(0, 19, 0.81),
      kick = spring(0, 20, 0.69);
    const cleanup = [];
    let liveW, liveH;
    if (opts.live) {
      const observer = new view.ResizeObserver(([entry]) => {
        const box = entry.borderBoxSize[0];
        if (!box?.inlineSize) return;
        liveW = box.inlineSize;
        liveH = box.blockSize;
        wake();
      });
      observer.observe(el);
      cleanups.push(() => observer.disconnect());
      cleanup.push(() => observer.disconnect());
    }
    let inside = false;
    function aim(e) {
      if (reduced.matches) return;
      az.to(nearest(pointerPhase(el, e, az.t), az.x));
    }
    const listen = (type, fn) => {
      source.addEventListener(type, fn);
      cleanup.push(() => source.removeEventListener(type, fn));
    };
    listen('pointerenter', (e) => {
      inside = true;
      aim(e);
      power.to(0.79);
    });
    listen('pointermove', aim);
    listen('pointerleave', () => {
      inside = false;
      power.to(0);
      az.to(nearest(idle, az.x));
    });
    listen('pointerdown', (e) => {
      aim(e);
      power.to(1.08);
      kick.kick(13);
    });
    listen('pointerup', () => {
      power.to(inside ? 0.7 : 0);
      az.kick(clamp(az.v * 0.24, -0.65, 0.65));
      kick.kick(5);
    });
    listen('pointercancel', () => {
      power.to(0);
    });
    listen('focusin', () => {
      if (!root.classList.contains('pointer')) {
        az.to(nearest(0.5, az.x));
        power.to(0.84);
      }
    });
    listen('focusout', () => {
      if (!inside) power.to(0);
    });
    let lastAz, lastPower, lastKick, lastStable, wasLight, wasW, wasH;
    const fn = () => {
      const stable = typeof opts.base === 'function' ? opts.base() : opts.base || 0;
      if (
        lastAz === az.x &&
        lastPower === power.x &&
        lastKick === kick.x &&
        lastStable === stable &&
        wasLight === lastLight &&
        liveW === wasW &&
        liveH === wasH
      )
        return;
      lastAz = az.x;
      lastPower = power.x;
      lastKick = kick.x;
      lastStable = stable;
      wasLight = lastLight;
      wasW = liveW;
      wasH = liveH;
      const energy = stable * 0.8 + power.x * (1 - stable * 0.31) + kick.x * 0.4;
      light(az.x, energy, liveW ?? opts.width?.(), liveH ?? opts.height, 1 + abs(az.v) * 0.09);
      if (opts.response) opts.response(power.x, kick.x, az.x);
    };
    draw(fn);
    return {
      glint() {
        az.kick(1.65);
        kick.kick(15);
      },
      release() {
        for (const off of cleanup) off();
        painters.splice(painters.indexOf(fn), 1);
        for (const s of [az, power, kick]) {
          inFlight.delete(s);
          springs.splice(springs.indexOf(s), 1);
        }
      },
    };
  }
  function glyph(el, scale = 22) {
    const node = document.createElement('canvas');
    node.width = node.height = scale * 3;
    node.className = 'matrix';
    node.setAttribute('aria-hidden', 'true');
    el.append(node);
    return pixels(node);
  }
  function sweepGlyph(pen, shape, u, color, step = 1.7, block = 1.45, phase = 0) {
    pen.start();
    const n = shape.length;
    for (let j = 0; j < n; j++) {
      const [x, y] = shape[j],
        d = smooth((0.3 * j) / n, 0.69 + (0.3 * j) / n, u);
      const fall = 1 - d,
        spin = TAU * noise(j + 3) + phase;
      pen.dot(
        x * step + cos(spin) * fall * 6,
        y * step + sin(spin) * fall * 5,
        block * (0.4 + 0.6 * d),
        color,
        d,
        fall * spin,
      );
    }
  }

  function pixels(canvas) {
    const ctx = canvas.getContext('2d'),
      size = canvas.width;
    // Draw in logical coordinates; the native canvas is used only for this motif.
    const unit = canvas.clientWidth || 22;
    ctx.translate(size / 2, size / 2);
    ctx.scale(size / unit, size / unit);
    return {
      start() {
        ctx.clearRect(-unit / 2, -unit / 2, unit, unit);
      },
      dot(x, y, r, color, alpha = 1, angle = 0) {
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
      },
      stroke(points, width, colour, opacity = 1) {
        if (opacity <= 0) return;
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.strokeStyle = colour;
        ctx.globalAlpha = clamp(opacity);
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
        ctx.stroke();
        ctx.restore();
      },
    };
  }
  function tint(a, b, t) {
    return 'rgb(' + a.map((v, i) => round(mix(v, b[i], clamp(t)))).join(',') + ')';
  }
  function noise(i) {
    let v = sin(31.51 * i + 3.4) * 47084.3;
    return v - Math.floor(v);
  }

  // A one-shot belongs to its target and channel. Replacing it cancels stale
  // completion handlers. Springs own gestures, WAAPI handles short releases.
  const contour = 'cubic-bezier(.31,.05,.22,1)';
  function rock(node, degrees, ms = 295, delay = 0, axis = 'z') {
    if (!node || !motionOK() || !node.getClientRects().length) return;
    const at = (f, offset) => ({ rotate: axis + ' ' + (f * degrees).toFixed(3) + 'deg', offset });
    return cue(
      node,
      'rock',
      [at(0, 0), at(1, 0.23), at(-0.29, 0.59), at(0.065, 0.82), at(0, 1)],
      ms,
      delay,
      contour,
    );
  }
  function seatKey(node, orientation, delay = 0) {
    if (!node || !motionOK() || !node.getClientRects().length) return;
    cue(
      node,
      'padSeat',
      [
        { scale: '1 1' },
        { scale: orientation > 0 ? '1.022 .961' : '.978 1.036', offset: 0.28 },
        { scale: orientation > 0 ? '.994 1.012' : '1.011 .992', offset: 0.63 },
        { scale: '1 1' },
      ],
      238,
      delay,
      contour,
    );
  }

  const cues = new WeakMap();
  const pins = { name: '#clear', query: '.search>i', ask: '#send', add: '.add>span' };
  on(stage, 'input', (e) => {
    const id = e.target.dataset?.rfId;
    if (!e.isComposing && Object.hasOwn(pins, id)) {
      const direction = e.inputType?.startsWith('delete') ? -1 : 1;
      rock($(pins[id]), direction * (id === 'query' ? 8 : 2.8), 198);
    }
  });
  function cue(node, key, frames, ms = 250, delay = 0, ease = 'cubic-bezier(.19,.81,.25,1)') {
    if (!node) return;
    let set = cues.get(node);
    if (!set) {
      set = new Map();
      cues.set(node, set);
    }
    const last = set.get(key);
    if (last) {
      last.onfinish = null;
      last.cancel();
      set.delete(key);
    }
    if (!frames || reduced.matches) return;
    const pace = 1;
    const a = node.animate(frames, {
      duration: ms * pace,
      delay: delay * pace,
      easing: ease,
      fill: 'backwards',
    });
    set.set(key, a);
    const clear = () => {
      if (set.get(key) === a) set.delete(key);
    };
    a.addEventListener('finish', clear, { once: true });
    a.addEventListener('cancel', clear, { once: true });
    return a;
  }
  function imprint(el, axis = 1, amount = 1) {
    return cue(
      el,
      'imprint',
      [
        { translate: '0 0', scale: '1' },
        {
          offset: 0.23,
          translate: '0 ' + 0.83 * amount * axis + 'px',
          scale: 1 + 0.045 * amount + ' ' + (1 - 0.105 * amount),
        },
        {
          offset: 0.64,
          translate: '0 ' + -0.36 * amount * axis + 'px',
          scale: 1 - 0.016 * amount + ' ' + (1 + 0.041 * amount),
        },
        { translate: '0 0', scale: '1' },
      ],
      328,
      0,
      'cubic-bezier(.3,.06,.27,1)',
    );
  }
  // A small label cross slides in the direction of the edit, then rests on its baseline.
  function swapLabel(node, next, direction = 1) {
    const before = node.textContent;
    if (before === next) return;
    node.textContent = next;
    if (!before || !next) return;
    cue(
      node,
      'word',
      [
        { opacity: 0.12, translate: '0 ' + 5 * direction + 'px', filter: 'none' },
        { offset: 0.67, opacity: 1, translate: '0 ' + -0.45 * direction + 'px' },
        { opacity: 1, translate: '0 0' },
      ],
      230,
    );
  }

  // A cap can be held, reversed or caught mid-flight. Changing direction
  // redirects the contents and highlight without restarting their animation.
  // Each column advances only when the lower place crosses its boundary.
  // The repeated zero lets the same strip cross 9/0 in either direction.
  function numberDrums(host) {
    host.classList.add('drums');
    host.setAttribute('aria-hidden', 'true');
    const reels = [100, 10, 1].map((place) => {
      const strip = document.createElement('b');
      strip.setAttribute('aria-hidden', 'true');
      strip.textContent = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0';
      return { place, strip, at: NaN, opacity: -1 };
    });
    host.replaceChildren(...reels.map((reel) => reel.strip));
    const carry = spring(0, 57, 0.92);
    let last = NaN,
      lastChange = -1;
    function render(value) {
      const v = reduced.matches ? round(value) : clamp(value, 0, 100);
      const triple = smooth(99.04, 99.95, v),
        two = smooth(9.06, 9.97, v);
      for (const reel of reels) {
        const { place, strip } = reel;
        const n = Math.floor(v / place),
          progress = v - n * place - (place - 1);
        const part = (n % 10) + smooth(0.21, 0.79, progress);
        const index = place === 1 ? 0 : place === 10 ? 1 : 2;
        const x = 0.52 * (0.5 - index) + 0.26 * (two - 1 + triple);
        const visible = place === 1 ? 1 : place === 10 ? two : triple;
        const key = x.toFixed(3) + ':' + part.toFixed(3);
        if (reel.at !== key) {
          strip.style.transform = 'translate(' + x.toFixed(3) + 'em,' + (-part).toFixed(3) + 'em)';
          reel.at = key;
        }
        if (visible !== reel.opacity) {
          reel.opacity = visible;
          strip.style.opacity = visible;
        }
      }
      if (host.nextElementSibling)
        host.nextElementSibling.style.transform =
          'translateX(' + ((two - 1 + triple) * 0.64).toFixed(3) + 'em)';
    }
    watch([carry], () => render(carry.x));
    return (value) => {
      const v = round(value);
      if (last === v) return;
      const rapid = clock - lastChange < 0.057;
      lastChange = clock;
      if (Number.isNaN(last) || abs(v - carry.x) > 1.12 || rapid || reduced.matches) {
        carry.snap(v);
        render(v);
      } else carry.to(v);
      last = v;
    };
  }
  function deltaDigits(parent, percent = false) {
    const letters = '0123456789+−%',
      slots = percent ? 5 : 4;
    const window = el('span');
    window.className = 'offsetDigits';
    parent.append(window);
    const lanes = Array.from({ length: slots }, () => {
      const strip = el('span', letters.split('').join('\n'));
      window.append(strip);
      return strip;
    });
    let prev = '';
    return (n) => {
      const label = (n > 0 ? '+' : n < 0 ? '−' : '') + abs(n) + (percent ? '%' : '');
      if (label === prev) return;
      const offset = (slots - label.length) * 0.5;
      lanes.forEach((strip, i) => {
        if (prev.length === label.length && prev[i] === label[i]) return;
        const on = i < label.length;
        strip.style.opacity = +on;
        if (on)
          strip.style.transform =
            'translate(' + (i + offset) * 0.72 + 'em,' + -letters.indexOf(label[i]) + 'em)';
      });
      prev = label;
    };
  }
  function buttons(parent, labels, prefix, click) {
    return labels.map((t, i) => {
      const b = el('button');
      b.type = 'button';
      assignId(b, prefix + i);
      b.textContent = t;
      b.onclick = () => click(i);
      parent.append(b);
      return b;
    });
  }
  // One spring owns the outer position. The second carries the reflection.
  function carriage(start, w = 22) {
    const front = spring(start, w, 0.81),
      back = spring(start, w * 0.71, 0.8),
      bounce = spring(0, w + 8, 0.63);
    const stop = detent(front, bounce);
    return {
      front,
      back,
      bounce,
      set(i, direct = false, speed = 0) {
        if (direct) {
          stop.cancel();
          front.snap(i);
        } else {
          stop.arm(i, speed);
          front.to(i);
          if (speed) followMotion(front, clamp(speed, -6.8, 6.8));
        }
        back.to(i);
      },
      step: stop.step,
      get pos() {
        return front.x;
      },
      get stretch() {
        return 0.72 * Math.tanh((front.x - back.x) / 0.72);
      },
    };
  }
  function flyIn(el, side = '0 -5px') {
    el.getAnimations().forEach((a) => a.cancel());
    animate(
      el,
      [
        { opacity: 0, translate: side, scale: '.98' },
        { opacity: 1, translate: '0 0', scale: '1' },
      ],
      216,
    );
  }
  function focusNode(el) {
    el?.focus({ preventScroll: true });
  }
  function changeText(el, text) {
    if (el.textContent !== String(text)) el.textContent = text;
  }
  function setValue(el, value) {
    setAttr(el, 'valuenow', value);
  }
  function rippleText(el, sign = 1) {
    el.getAnimations().forEach((a) => a.cancel());
    animate(
      el,
      [
        { opacity: 0.18, translate: '0 ' + sign * 4 + 'px' },
        { opacity: 1, translate: '0 0' },
      ],
      190,
    );
  }
  function optionsKeys(host, e) {
    const choices = Array.from(host.querySelectorAll('button:not(:disabled)')),
      i = choices.indexOf(stage.getRootNode().activeElement);
    const j = {
      ArrowDown: (i + 1) % choices.length,
      ArrowUp: (i + choices.length - 1) % choices.length,
      Home: 0,
      End: choices.length - 1,
    }[e.key];
    if (j === undefined || !choices.length) return false;
    e.preventDefault();
    choices[j].focus();
    return true;
  }

  // The carrier keeps its velocity when a target changes. The small inner mark
  // has its own response. A press updates both channels, not the surrounding label.
  const parts = [];
  function measureParts() {
    for (const fitPart of parts) fitPart();
  }
  function measurePart(fn) {
    parts.push(fn);
    fn();
  }
  function runAt(el, frames, ms, delay = 0, ease = 'cubic-bezier(.22,.81,.2,1)') {
    const a = animate(el, frames, ms, ease);
    if (a && delay) a.effect.updateTiming({ delay: delay * (false ? 3.125 : 1), fill: 'backwards' });
    return a;
  }
  function foam(el, n = 1) {
    if (!el || reduced.matches) return;
    if (!el._arrival?.playState || el._arrival.playState !== 'running') el._arrival = null;
    const held = el._arrival ? getComputedStyle(el).scale : '1';
    el._arrival?.cancel();
    return (el._arrival = runAt(
      el,
      [
        { scale: held === 'none' ? '1' : held },
        { offset: 0.25, scale: 1 + n * 0.028 + ' ' + (1 - n * 0.063) },
        { offset: 0.62, scale: 1 - n * 0.008 + ' ' + (1 + n * 0.018) },
        { scale: '1' },
      ],
      340,
    ));
  }
  function pointAt(host, e, n) {
    const rect = host.getBoundingClientRect();
    return clamp(((e.clientX - rect.left) * n) / rect.width - 0.5, 0, n - 1);
  }
  function indexGrip(host, items, selected, preview, commit, cancel, release) {
    let active = false;
    const nearest = (e) => round(pointAt(host, e, items.length));
    grip(
      host,
      (e) => {
        const start = selected();
        active = true;
        const id = nearest(e);
        focusNode(items[id]);
        preview(id, true);
        return {
          move(ev) {
            preview(pointAt(host, ev, items.length), false);
          },
          up(ev, moved) {
            const rect = host.getBoundingClientRect();
            active = false;
            if (ev.clientY < rect.top - 22 || ev.clientY > rect.bottom + 22) {
              cancel(start);
              return;
            }
            const at = nearest(ev);
            commit(at, moved);
            focusNode(items[release?.(at) ?? at]);
          },
          cancel() {
            active = false;
            cancel(start);
            focusNode(items[selected()]);
          },
        };
      },
      2,
    );
    return () => active;
  }
  // Dot strokes share a stable identity. Their spacing changes along the path.
  function matrixPath(holder, shapeA, shapeB, unit = 22, shapeC = null) {
    const pen = glyph(holder, unit);
    const pts = (shape) =>
      shape
        .flatMap((row, y) =>
          [...row]
            .map((v, x) => (v === ' ' ? null : [x - (row.length - 1) / 2, y - (shape.length - 1) / 2]))
            .filter(Boolean),
        )
        .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const a = pts(shapeA),
      b = pts(shapeB),
      c = shapeC ? pts(shapeC) : null,
      count = max(a.length, b.length, c?.length || 0);
    return (t, bias = 0, crush = 0, glitter = 0, beat = 0, resolve = 0) => {
      pen.start();
      for (let j = 0; j < count; j++) {
        const d = j / count,
          [ax, ay] = a[Math.floor(d * a.length)];
        let [bx, by] = b[Math.floor(d * b.length)];
        if (c && resolve > 0) {
          const [cx, cy] = c[Math.floor(d * c.length)],
            done = smooth(0.22 * d, 0.76 + 0.24 * d, resolve);
          bx = mix(bx, cx, done);
          by = mix(by, cy, done) - sin(done * PI) * (0.2 + 0.66 * d);
        }
        const z = smooth(d * 0.23, 0.73 + d * 0.26, t),
          f = 4 * z * (1 - z);
        const u = mix(ax, bx, z) + bias * (j % 3) * 0.48;
        const v = mix(ay, by, z) + f * sin(j * 2.6) * 0.91;
        const glint = bell(glitter - d, 0.15);
        const alpha = clamp(
          0.85 +
            0.15 * glint +
            0.1 * cos(j * 2) -
            0.16 * f -
            0.43 * beat * (0.5 + 0.5 * sin(clock * 17 - d * 7)),
        );
        pen.dot(
          u * 2.36,
          v * (2.35 - crush * 0.3),
          1.67 + glint * 0.32 + beat * 0.16,
          holder.dataset.rfId === 'advanceFlag'
            ? lastLight > 50
              ? '#1047b8'
              : '#b1d7ff'
            : glint > 0.55
              ? '#c6ffff'
              : 'white',
          alpha,
          f * 1.4,
        );
      }
    };
  }
  const arrowShape = [
    '  •  •   ',
    '   •  •  ',
    '    •  • ',
    '     •  •',
    '    •  • ',
    '   •  •  ',
    '  •  •   ',
  ];
  const checkShape = [
    '        •',
    '       • ',
    '      •  ',
    '•    •   ',
    ' •  •    ',
    '  ••     ',
    '         ',
  ];

  // A single selection face moves between stable item positions. Correct for
  // both transforms and a scrolled viewport. Text, hit areas and focus stay put.
  function travellingFace(host, kind) {
    const face = el('i');
    face.className = 'traveller ' + kind;
    setAttr(face, 'hidden', true);
    const x = carriage(0, 24),
      y = carriage(0, 24),
      appear = spring(0, 23, 0.81),
      load = spring(0, 32, 0.76);
    for (const s of [x.front, y.front, x.back, y.back]) s.epsilon = 0.032;
    let width = 1,
      height = 1,
      prevView,
      priorSize = 0,
      markers = [],
      lit = null;
    function follow(target, hard = false) {
      if (!host.offsetWidth) {
        prevView = null;
        return;
      }
      if (face.parentNode !== host) host.append(face);
      if (!target) {
        appear.to(0);
        return;
      }
      const f = host.getBoundingClientRect(),
        r = target.getBoundingClientRect();
      const scale = f.width / host.offsetWidth;
      if (!scale) return;
      width = r.width / scale;
      height = r.height / scale;
      const grid = kind === 'dateFace';
      const left = grid ? target.offsetLeft : (r.left - f.left) / scale + host.scrollLeft;
      const top = grid
        ? target.offsetTop
        : kind === 'rowFace'
          ? target.offsetTop + host.querySelector('table').offsetTop
          : (r.top - f.top) / scale + host.scrollTop;
      const layoutChanged = prevView !== stage.dataset.view || abs(priorSize - width) > 0.1;
      const snap = hard || prevView !== stage.dataset.view || !priorSize || !appear.t || reduced.matches;
      prevView = stage.dataset.view;
      priorSize = width;
      face.style.width = width + 'px';
      face.style.height = height + 'px';
      if (snap) {
        x.front.snap(left);
        x.back.snap(left);
        y.front.snap(top);
        y.back.snap(top);
        appear.snap(1);
      } else {
        x.set(left);
        y.set(top);
        appear.to(1);
      }
      if (grid && (layoutChanged || !markers[0]?.[0].isConnected))
        markers = Array.from(host.querySelectorAll('button')).map((btn) => [
          btn,
          btn.offsetLeft,
          btn.offsetTop,
        ]);
      paintFace();
    }
    function paintFace() {
      if (!face.isConnected) return;
      x.step();
      y.step();
      const driftX = Math.tanh((x.front.x - x.back.x) / max(15, width * 0.5));
      const driftY = Math.tanh((y.front.x - y.back.x) / (height * 0.6));
      const impulse = clamp((abs(x.bounce.x) + abs(y.bounce.x)) * 0.78);
      const depth = load.x + 0.36 * impulse;
      const arc = kind === 'dateFace' ? -height * 0.19 * driftX * driftX * (1 - 0.75 * abs(driftY)) : 0;
      face.style.opacity = clamp(appear.x);
      const sx = 1 + 0.16 * abs(driftX) - 0.055 * abs(driftY) - 0.018 * depth;
      const sy = 1 + 0.14 * abs(driftY) - 0.067 * abs(driftX) - 0.065 * depth;
      motion(
        face,
        x.pos,
        y.pos + depth * 0.65 + arc,
        kind === 'dateFace' ? sx + 0.051 * impulse : 1 - 0.0025 * depth,
        sy - 0.083 * impulse,
        kind === 'dateFace' ? driftX * 2.1 : 0,
      );
      put(face, '--follow', driftY.toFixed(3));
      put(face, '--side', driftX.toFixed(3));
      put(face, '--hit', clamp(depth).toFixed(3));
      if (kind === 'dateFace') {
        let found = null,
          best = 0.52 ** 2;
        for (const [btn, cx, cy] of markers) {
          const d = ((cx - x.pos) / width) ** 2 + ((cy - y.pos - arc) / height) ** 2;
          if (d < best && appear.x > 0.49) {
            found = btn;
            best = d;
          }
        }
        if (lit !== found) {
          lit?.classList.remove('lit');
          found?.classList.add('lit');
          lit = found;
        }
      }
    }
    watch([x.front, x.back, x.bounce, y.front, y.back, y.bounce, load, appear], paintFace);
    host.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[aria-selected=true],tr.selected,button[aria-pressed=true]')) load.to(1);
    });
    for (const key of ['pointerup', 'pointerleave', 'pointercancel'])
      host.addEventListener(key, () => load.to(0));
    return {
      follow,
      press() {
        load.kick(14);
      },
      hide() {
        lit?.classList.remove('lit');
        lit = null;
        markers = [];
        appear.snap(0);
        face.style.opacity = 0;
      },
    };
  }

  // Direction, acceleration and detents remain local to each control.
  function el(tag, txt = '') {
    const node = document.createElement(tag);
    if (tag === 'button') node.type = 'button';
    if (txt !== '') node.textContent = txt;
    return node;
  }
  function activeEdge(input, well) {
    const edge = optic(well, 5, 27),
      power = spring(0, 21, 0.8),
      where = spring(0.63, 21, 0.81),
      pulse = spring(0, 20, 0.63);
    let w = 0,
      h = 0;
    const show = () => {
      if (!w) return;
      edge(where.x, 0.035 + 0.54 * power.x + 0.58 * pulse.x, w, h, 1 + abs(where.v) * 0.41);
    };
    measurePart(() => {
      w = well.offsetWidth;
      h = well.offsetHeight;
      show();
    });
    function place() {
      const css = getComputedStyle(input);
      measure.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
      const span = input.value
        .slice(0, input.selectionStart || 0)
        .split('\n')
        .pop();
      const x =
        input.offsetLeft + clamp(measure.measureText(span).width - input.scrollLeft, 0, input.clientWidth);
      where.to(0.5 + (w / 2 - x) / (2 * (w + h) || 1));
    }
    input.addEventListener('focus', () => {
      power.to(1);
      place();
    });
    input.addEventListener('input', () => {
      place();
      pulse.kick(8);
    });
    input.addEventListener('blur', () => power.to(0.04));
    listen('selectionchange', () => {
      if (stage.getRootNode().activeElement === input) place();
    });
    watch([power, where, pulse], show);
  }
  return {
    updateLighting,
    setPaused,
    destroy,
    wake,
    measureParts,
    get clock() {
      return clock;
    },
    get light() {
      return lastLight;
    },
    continueMotion() {
      extra = true;
    },
    $,
    $$,
    PI,
    TAU,
    abs,
    activeEdge,
    animate,
    arrowShape,
    assignId,
    bell,
    buttons,
    carriage,
    changeText,
    checkShape,
    clamp,
    clearTimeout,
    config,
    cos,
    cue,
    rock,
    seatKey,
    deltaDigits,
    detent,
    document,
    draw,
    el,
    feedback,
    fit,
    flyIn,
    foam,
    focusNode,
    followMotion,
    getComputedStyle,
    glyph,
    grip,
    hint,
    hypot,
    imprint,
    indexGrip,
    listen,
    matrixPath,
    max,
    measure,
    measurePart,
    min,
    mix,
    motion,
    motionOK,
    nearest,
    numberDrums,
    on,
    optic,
    optionsKeys,
    pixels,
    pointAt,
    pointerPhase,
    prepare,
    press,
    pressureFor,
    publish,
    put,
    reduced,
    rippleText,
    root,
    round,
    rowKeys,
    runAt,
    scaleOf,
    setAttr,
    setTimeout,
    setValue,
    sin,
    smooth,
    spring,
    sqrt,
    stage,
    stops,
    surface,
    swapLabel,
    sweepGlyph,
    tilt,
    tint,
    touch,
    tracking,
    travellingFace,
    uid,
    view,
    watch,
  };
}
