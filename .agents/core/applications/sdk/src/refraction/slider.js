export function mount(motionState) {
  const {
    $,
    abs,
    bell,
    clamp,
    deltaDigits,
    document,
    grip,
    max,
    measurePart,
    min,
    motion,
    numberDrums,
    optic,
    press,
    put,
    reduced,
    round,
    smooth,
    spring,
    surface,
    touch,
    watch,
  } = motionState;
  surface($('#ruler'), 0);
  const scale = $('.scale'),
    slider = $('#level'),
    handle = $('#handle'),
    readout = $('#readout'),
    [warm, pressed] = press(slider);
  const showReading = numberDrums(readout),
    sliderBar = $('#bar');
  let rulerSpan = 365;
  const value = spring(+slider.value, 21, 0.84),
    lagValue = spring(+slider.value, 19, 0.83),
    pulse = spring(0, 24, 0.62);
  value.epsilon = 0.004;
  lagValue.epsilon = 0.012;
  const tickCache = [];
  const marks = Array.from({ length: 41 }, (_, i) => {
    const tick = document.createElement('i');
    tick.style.left = i * 2.5 + '%';
    $('#ticks').append(tick);
    return tick;
  });
  const ring = optic(handle, 6, 16),
    faceLight = optic($('#ruler'), 11, 35);
  const pass = marks.map(() => spring(0, 25, 0.53));
  let markIndex = round(value.x / 2.5);

  const indicator = handle.querySelector('i'),
    origin = document.createElement('span');
  origin.className = 'origin';
  origin.setAttribute('aria-hidden', 'true');
  scale.querySelector('.track').append(origin);
  const rest = spring(0, 23, 0.74),
    bearing = spring(0, 30, 0.85);
  // No dynamic text measurement during a gesture. The sign and digits occupy
  // short, fixed-height strips, clipped by a small aperture at the readout.
  const difference = document.createElement('b');
  difference.className = 'difference';
  origin.append(difference);
  const sliderDelta = deltaDigits(difference);
  let dragging = false,
    dragStart = +slider.value;
  // Integer values belong to the form. Distances are continuous while held.
  function adjust(v, direct = false) {
    const n = clamp(v, 0, 100);
    if (+slider.value !== round(n)) slider.value = round(n);
    if (direct) value.snap(n);
    else value.to(+slider.value);
    lagValue.to(direct ? n : +slider.value);
  }
  slider.oninput = () => {
    if (!dragging) adjust(+slider.value);
  };
  grip(
    slider,
    (e) => {
      const rect = scale.getBoundingClientRect(),
        start = clamp(value.x, 0, 100);
      const at = (ev) => ((ev.clientX - rect.left) / rect.width) * 100;
      const offset = at(e) - start,
        hit = (abs(offset) * rect.width) / 100 <= (16 * rect.width) / 365;
      dragStart = +slider.value;
      dragging = true;
      slider.focus({ preventScroll: true });
      origin.style.left = dragStart + '%';
      difference.style.left =
        (clamp(dragStart, 7, 93) * rulerSpan) / 100 - (rulerSpan * dragStart) / 100 + 'px';
      rest.to(1);
      bearing.to(hit ? clamp((offset * 365) / (100 * 15), -1, 1) : 0);
      function follow(ev) {
        adjust(at(ev) - (hit ? offset : 0), true);
      }
      function finish(n) {
        dragging = false;
        rest.to(0);
        bearing.to(0);
        adjust(n);
        pulse.kick(6 + 4 * clamp(abs(lagValue.v) / 220));
      }
      follow(e);
      return {
        move: follow,
        up: (ev) => {
          follow(ev);
          finish(+slider.value);
        },
        cancel: () => finish(dragStart),
      };
    },
    0,
  );
  watch([value, lagValue, pulse, rest, bearing, warm, pressed, ...pass], () => {
    const a = clamp(value.x, 0, 100),
      v = reduced.matches ? 0 : Math.tanh((value.x - lagValue.x) / 12),
      force = pulse.x;
    const d = pressed.x,
      h = warm.x;
    sliderBar.style.transform = 'scaleX(' + a / 100 + ')';
    showReading(a);
    const delta = round(a) - dragStart;
    origin.style.opacity = clamp(rest.x) * smooth(2.9, 6, abs(a - dragStart));
    if (rest.x > 0.01) {
      sliderDelta(delta);
      motion(difference, 0, 3 * (1 - clamp(rest.x)), 0.94 + 0.06 * rest.x, 1);
    }
    touch(handle, 0.92 * d + 0.38 * force - 0.14 * h);
    const b = 1 + h * 0.027 - d * 0.022 + force * 0.036;
    ring(0.58 - 0.28 * v - 0.06 * h + 0.1 * bearing.x, 0.55 + h * 0.39 + abs(v) * 0.5 + d * 0.41, 29, 29);
    put(sliderBar, '--tension', clamp(0.58 + d * 0.32 + abs(v)));
    const at = round(a / 2.5);
    if (at !== markIndex) {
      for (let i = min(at, markIndex); i <= max(at, markIndex); i++)
        pass[i].kick(max(0, 11 - abs(pass[i].v)));
      markIndex = at;
    }
    faceLight(
      0.5 + (127 - (365 * a) / 100) / 1274,
      0.08 + h * 0.36 + abs(v) * 0.44 + d * 0.17,
      550,
      106,
      1 + abs(v) * 0.42,
    );
    const scaleY = 1 + 0.009 * abs(v) - 0.014 * force;
    motion(readout, 0, -v * 0.75, 1 / scaleY, scaleY);
    motion(
      handle,
      rulerSpan * a * 0.01,
      -h * 0.61 + 1.43 * d,
      b + abs(v) * 0.046,
      b - 0.045 * abs(v),
      v * 1.25,
    );
    motion(
      indicator,
      -v * 1.98 + bearing.x * d * 0.68,
      -d * 0.36,
      1 - abs(v) * 0.14,
      1 + d * 0.08 - force * 0.2,
      -v * 10 + 3 * d * bearing.x,
    );
    for (const [i, t] of marks.entries()) {
      const dist = 2.5 * i - a;
      const k = clamp(
        bell(dist, 6.1) * (d * 0.64 + h * 0.34 + abs(v) * 0.5 + force * 0.31) + pass[i].x,
        -0.1,
        1.52,
      );
      const rec = round(k * 180) * 3000 + round(v * k * 140) * 4 + (abs(dist) < 1.26 ? 2 : dist < 0 ? 1 : 0);
      if (tickCache[i] === rec) continue;
      tickCache[i] = rec;
      t.style.opacity = clamp((i % 5 === 0 ? 0.91 : 0.55) + k * 0.3);
      motion(
        t,
        i % 10 === 0 ? -0.85 : -0.7 - v * k * 1.57,
        -tall(i) - k * 3.25,
        1,
        1 + k * 0.31,
        -7.5 * v * k,
      );
      t.style.background =
        abs(dist) < 1.26
          ? 'var(--accent)'
          : i % 10 === 0
            ? 'var(--txt)'
            : dist < 0
              ? 'var(--sea)'
              : 'var(--soft)';
    }
  });
  function tall(i) {
    return i % 10 === 0 ? 18 : i % 5 === 0 ? 13 : 8;
  }

  measurePart(() => {
    if (scale.clientWidth) rulerSpan = scale.clientWidth;
  });
  const readGlass = $('#ruler output');
  watch([value, lagValue, pulse], () => {
    const dx = Math.tanh((value.x - lagValue.x) * 0.19);
    const energy = clamp(abs(dx) * 0.92 + 0.57 * abs(pulse.x));
    motionState.put(readGlass, '--parallax', (dx * 32 + (value.x - 50) * 0.29).toFixed(1) + '%');
    motionState.put(readGlass, '--flicker', motionState.motionOK() ? energy.toFixed(2) : 0);
    motionState.put(handle, '--rx', (37 - dx * 32).toFixed(1) + '%');
    motionState.put(handle, '--ry', (-16 + energy * 32).toFixed(1) + '%');
  });

  return { read: () => +slider.value, write: (v) => adjust(v) };
}
