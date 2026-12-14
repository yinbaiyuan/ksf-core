export function mount(motionState) {
  const {
    $,
    abs,
    bell,
    buttons,
    carriage,
    clamp,
    config,
    document,
    grip,
    motion,
    optic,
    press,
    put,
    round,
    rowKeys,
    setAttr,
    spring,
    stops,
    touch,
    watch,
  } = motionState;
  const seg = $('#segment'),
    segBase = $('.segBase'),
    segFront = $('.segFront'),
    pill = $('.seg .pill'),
    band = carriage(1, 20);
  const sweep = optic(pill, 4, 25),
    touchSeg = press(seg),
    toward = spring(0, 18, 0.63);
  seg.addEventListener('pointermove', (e) => {
    const rect = seg.getBoundingClientRect();
    toward.to(clamp((((e.clientX - rect.left) * 338) / rect.width - 169 - (band.pos - 1) * 110) / 56, -1, 1));
  });
  seg.addEventListener('pointerleave', () => toward.to(0));
  let selected = 1;
  const segments = buttons(segBase, config.labels ?? ['列表', '看板', '日历'], 'seg', selectSegment);
  for (const b of segments) {
    const piece = document.createElement('span');
    piece.textContent = b.textContent;
    segFront.append(piece);
  }
  function selectSegment(i, speed = 0) {
    selected = i;
    motionState.seatKey($('#segment .pill'), 1, 87);
    band.set(i, false, speed);
    segments.forEach((b, j) => {
      setAttr(b, 'pressed', i === j);
      b.tabIndex = i === j ? 0 : -1;
    });
  }
  rowKeys(segments, () => selected, selectSegment);
  grip(
    seg,
    (e) => {
      const original = selected,
        box = seg.getBoundingClientRect(),
        bounds = pill.getBoundingClientRect();
      const at = (ev) => (((ev.clientX - box.left) * 338) / box.width - 4) / 110 - 0.5;
      const hit = e.clientX >= bounds.left && e.clientX <= bounds.right;
      const start = hit ? band.pos : clamp(round(at(e)), 0, 2),
        x0 = at(e);
      let following = hit;
      const focus = (i) => segments[i].focus({ preventScroll: true });
      focus(round(start));
      if (hit) band.set(start, true);
      else band.set(start);
      const cancel = () => {
        selectSegment(original);
        focus(original);
        toward.to(0);
      };
      function move(ev) {
        const shift = at(ev) - x0;
        if (!following && abs(shift) * 110 < 2.5) return;
        following = true;
        const atHand = shift + start;
        band.set(stops(atHand, 2, 0.017), true);
      }
      return {
        move,
        up(ev, moved, speed) {
          if (ev.clientY < box.top - 12 || ev.clientY > box.bottom + 12) return cancel();
          const v = moved && following ? speed / 110 : 0;
          const predicted = band.pos + clamp(0.035 * v, -0.155, 0.155);
          const j = clamp(round(moved && following ? predicted : start), 0, 2);
          selectSegment(j, clamp(v, -3.6, 3.6));
          focus(j);
        },
        cancel,
      };
    },
    0,
  );
  selectSegment(1);
  band.bounce.snap(0);
  watch([band.front, band.back, band.bounce, toward, ...touchSeg], () => {
    band.step();
    const d = band.stretch,
      b = band.bounce.x,
      down = touchSeg[1].x;
    const speed = Math.tanh(band.front.v / 8);
    const pull = d * 0.74 + 0.26 * speed;
    const nose = toward.x * down;
    const w = 110 + abs(pull) * 21 - 2.7 * down + b * 2.9,
      h = 36 - abs(pull) * 3 - b * 2.1 - down * 1.05;
    const compression = down * 0.86 + abs(d) * 0.45 + b * 0.66;
    touch(pill, compression);
    const offsetY = 0.97 * compression;
    const x = clamp(59 + stops(band.pos, 2, 0.015) * 110 - w / 2 - 4.5 * pull + 1.35 * nose, 2.5, 335.5 - w);
    sweep(
      0.63 - 0.065 * band.pos - d * 0.42 - b * 0.08 - toward.x * touchSeg[0].x * 0.14,
      0.49 + abs(d) * 1.7 + abs(b) * 0.76 + touchSeg[0].x * 0.43,
      110,
      36,
      1 + abs(d),
    );
    motion(pill, x, offsetY, w / 110, h / 36);
    segFront.style.clipPath =
      'inset(' +
      (offsetY + (44 - h) / 2) +
      'px ' +
      (338 - x - w) +
      'px ' +
      ((44 - h) / 2 - offsetY) +
      'px ' +
      x +
      'px round 4px)';
    for (const [i, label] of Array.from(segFront.children).entries()) {
      const a = bell(i - band.pos, 0.52);
      motion(
        label,
        -a * d * 2.3 + 0.57 * nose * a,
        a * offsetY * 0.8 - 0.75 * a * abs(d),
        1 - 0.012 * a * abs(d),
        1 - 0.023 * down * a,
      );
    }
    put(pill, '--spark', clamp(abs(d) * 1.74 + abs(b) * 0.52 + 0.2 * down));
    put(pill, '--edgeX', 50 + 60 * d + touchSeg[0].x * toward.x * 21 + '%');
  });

  return { read: () => selected, write: (v) => selectSegment(v) };
}
