export function mount(motionState) {
  const {
    $$,
    PI,
    abs,
    clamp,
    config,
    cos,
    detent,
    el,
    fit,
    followMotion,
    glyph,
    grip,
    max,
    mix,
    motion,
    on,
    optic,
    press,
    put,
    reduced,
    sin,
    smooth,
    spring,
    stops,
    tint,
    touch,
    watch,
  } = motionState;
  function makeSwitch(el, input, drawState, travel, channels) {
    const cap = el.querySelector('.rail i'),
      rail = el.querySelector('.rail');
    let on = input.checked;
    const head = spring(+on, 27.4, 0.804),
      tail = spring(+on, 17.8, 0.78),
      dent = spring(0, 37, 0.6),
      [hover, pressure] = press(el, input);
    const contactX = spring(0, 32, 0.81),
      contactY = spring(0, 30, 0.84),
      impact = detent(head, dent);
    const extent = 0.96 / travel;
    function set(val, velocity = 0, notify = false) {
      if (on !== !!val) motionState.rock(cap, val ? 3.2 : -3.2, 245, 59);
      on = !!val;
      const v = clamp(velocity / travel, -head.w * 0.58, head.w * 0.58);
      if (v) followMotion(head, v);
      impact.arm(+on, v);
      head.to(+on);
      tail.to(+on);
      if (input.checked !== on) {
        input.checked = on;
        if (notify) {
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
    input.addEventListener('change', () => {
      if (input.checked !== on) set(input.checked);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        set(e.key === 'ArrowRight', 0, true);
      }
    });
    grip(
      el,
      (e) => {
        const initial = on,
          r = rail.getBoundingClientRect(),
          bounds = cap.getBoundingClientRect(),
          target = el.getBoundingClientRect();
        const start = stops(head.x, 1, extent);
        const inRail = e.clientX > r.left - 3 * fit && e.clientX < r.right + 3 * fit;
        const anchor = clamp(((e.clientX - bounds.left) / bounds.width) * 2 - 1, -1, 1);
        contactX.to(inRail ? anchor : 0);
        contactY.to(inRail ? clamp(((e.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1) : 0);
        impact.cancel();
        head.snap(start);
        tail.to(start);
        input.focus({ preventScroll: true });
        let distance = 0;
        const release = () => {
          contactX.to(0);
          contactY.to(0);
        };
        return {
          move(ev, dx, dy, speed) {
            if (!inRail) return;
            distance = max(distance, abs(dx));
            head.snap(stops(start + dx / travel, 1, extent));
            tail.to(head.x);
            contactX.to(clamp(anchor + speed * 0.00052, -1, 1));
            contactY.to(clamp(((ev.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1));
          },
          up(ev, moved, speed) {
            const inside = ev.clientY >= target.top - 8 && ev.clientY <= target.bottom + 8;
            const tap = !inRail || !moved || distance < 1.55;
            release();
            if (!inside || (tap && (ev.clientX < target.left || ev.clientX > target.right)))
              return set(initial);
            const projected = head.x + clamp((speed * 0.046) / travel, -0.23, 0.23);
            set(tap ? !initial : projected > 0.5, tap ? 0 : speed, true);
          },
          cancel() {
            release();
            set(initial);
          },
        };
      },
      0,
    );
    watch([head, tail, dent, hover, pressure, contactX, contactY, ...channels], () => {
      impact.step();
      const d = reduced.matches ? 0 : pressure.x;
      drawState(stops(head.x, 1, extent), tail.x, dent.x, hover.x, d, head.v, contactX.x * d, contactY.x * d);
    });
    return {
      set,
      get value() {
        return on;
      },
    };
  }
  const lines = $$('.switch');
  if (config.labels)
    lines.forEach((line, i) => {
      if (i >= config.labels.length) line.remove();
      else line.firstElementChild.textContent = config.labels[i];
    });
  const toggles = $$('.switch').map((el) => {
    const track = el.querySelector('.rail'),
      thumb = track.firstElementChild;

    const shimmer = optic(thumb, 3, 15),
      reflection = optic(track, 6, 11),
      sign = glyph(thumb, 18);
    const aim = spring(0, 16, 0.74);
    track.onpointermove = (e) => {
      if (reduced.matches) return;
      const r = track.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5,
        y = (e.clientY - r.top) / r.height - 0.5;
      aim.to(clamp(x + 0.56 * y, -0.6, 0.6));
    };
    track.onpointerleave = () => aim.to(0);
    return makeSwitch(
      el,
      el.querySelector('input'),
      (p, q, f, h, d, v, ax, ay) => {
        const drift = clamp(p - q, -0.57, 0.57),
          s = clamp(p * 0.6 + q * 0.4);
        const k = abs(drift),
          hot = 0.11 + 0.35 * s + h * 0.58 + k * 1.78 + d * 0.45 + abs(f) * 0.64;
        touch(thumb, d * 0.92 + f * 0.53 - h * 0.11);
        put(thumb, '--bias', (ax + drift * 0.47).toFixed(3));
        shimmer(
          0.615 - 0.485 * s + 0.3 * drift + 0.048 * f + (0.23 * s - 0.115) * aim.x - ax * 0.069,
          hot,
          24,
          24,
          1 + k * 0.72,
        );
        reflection(
          0.59 - 0.18 * q + 0.04 * f,
          clamp(k * 2.34 + abs(f) * 0.64 + 0.12 * h),
          56,
          30,
          1 + k * 0.75,
        );
        put(track, '--on', s);
        put(track, '--spark', clamp(0.17 * s + k * 1.35 + 0.5 * d));
        put(track, '--lightX', clamp(0.42 + 0.24 * s - 0.26 * ax + 0.58 * drift) * 100 + '%');
        // Compression follows the load. The tiny mark trails the real thumb.
        const speed = Math.tanh(v * 0.14);
        // Keep the outside edge against its stop while the trailing edge catches up.
        const edge = smooth(0.67, 0.985, abs(2 * p - 1)),
          end = p > 0.5 ? 1 : -1;
        const drag = clamp(k * 1.8 + 0.31 * abs(speed));
        const w = 1 + 0.076 * drag - 0.018 * d + 0.114 * f;
        const seat = 12 * (w - 1) * edge * end;
        motion(
          thumb,
          26 * p - seat,
          1.1 * d - 0.42 * h + f * 0.37,
          w,
          1 - 0.061 * drag - 0.041 * d - 0.105 * f + h * 0.006,
          drift * 2.09 + ax * 0.94,
        );
        sign.start();
        const col = tint([75, 96, 133], [20, 60, 161], s);
        for (let j = 0; j < 16; j++) {
          const phase = clamp(0.22 * p + 0.78 * q);
          const row = j % 8,
            side = j < 8 ? -1 : 1,
            theta = (PI * (row + 0.5)) / 8;
          const delay = (side < 0 ? 0.095 : 0.01) + abs(row - 3.5) * 0.034;
          const u = smooth(delay, 0.77 + delay, phase),
            fold = sin(u * PI);
          const x = side * mix(sin(theta) * 4.33, 0.76, u) + fold * 1.02 * sin(theta * 2);
          const y = mix(-cos(theta) * 4.33, (row - 3.5) * 1.39, u) + side * fold * 0.58;
          sign.dot(
            x - 4.16 * drift - ax * 0.7 + f * 2.05 * end - 0.87 * speed,
            y * (1 - f * 0.23) - ay * 0.57 + f * 0.53,
            1.36 + f * 0.18,
            col,
            1 - fold * 0.075,
            -fold * 0.41,
          );
        }
      },
      26,
      [aim],
    );
  });
  return { read: () => toggles.map((t) => t.value), write: (v) => toggles.forEach((t, i) => t.set(!!v[i])) };
}
