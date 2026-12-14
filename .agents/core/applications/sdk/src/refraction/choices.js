export function mount(motionState) {
  const {
    $,
    PI,
    TAU,
    abs,
    assignId,
    clamp,
    config,
    cos,
    detent,
    document,
    el,
    glyph,
    grip,
    max,
    min,
    mix,
    motion,
    nearest,
    on,
    optic,
    pointerPhase,
    press,
    put,
    reduced,
    sin,
    smooth,
    spring,
    sweepGlyph,
    touch,
    uid,
    watch,
  } = motionState;
  let lastRadio = 1;
  const checks = [],
    radios = [];
  function choices(container, labels, group) {
    const el = $(container);
    return labels.map((title, i) => {
      const row = document.createElement('label'),
        input = document.createElement('input'),
        box = document.createElement('i');
      input.type = group ? 'radio' : 'checkbox';
      assignId(input, (group ? 'rad' : 'ch') + i);
      if (group) input.name = uid + '-priority';
      input.checked = group ? i === 1 : i !== 1;
      row.append(input, box, document.createTextNode(title));
      el.append(row);
      const amount = spring(+input.checked, group ? 24 : 22, 0.8),
        inkFollow = spring(+input.checked, group ? 18 : 16, 0.77);
      const bounce = spring(0, 32, 0.64),
        [h, d] = press(row, input),
        hit = detent(amount, bounce);
      const light = optic(box, group ? 11.5 : 3.5, 13),
        pen = glyph(box),
        aim = spring(0.58, 23, 0.77),
        matrix = box.querySelector('.matrix');
      const transfer = spring(0, 28, 0.83);
      const loadX = spring(0, 31, 0.84),
        loadY = spring(0, 31, 0.84);
      function approach(e) {
        if (reduced.matches) return;
        const r = box.getBoundingClientRect();
        const px = clamp((2 * (e.clientX - r.left)) / r.width - 1, -1, 1),
          py = clamp((2 * (e.clientY - r.top)) / r.height - 1, -1, 1);
        aim.to(nearest(pointerPhase(box, e, aim.t), aim.x));
        loadX.to(px);
        loadY.to(py);
      }
      row.onpointerdown = approach;
      row.onpointermove = approach;
      row.onpointerleave = () => {
        loadX.to(0);
        loadY.to(0);
      };
      watch([amount, inkFollow, bounce, h, d, aim, loadX, loadY, transfer], () => {
        hit.step();
        const a = clamp(amount.x),
          detail = clamp(inkFollow.x),
          k = bounce.x,
          w = sin(a * PI),
          heat = clamp(h.x);
        const ax = loadX.x,
          ay = loadY.x,
          force = d.x,
          bias = ax * force;
        put(box, '--on', a);
        put(box, '--size', clamp(amount.x, 0, 1.065));
        put(box, '--ox', 50 + ax * 30 + '%');
        put(box, '--oy', 50 + ay * 30 + '%');
        put(box, '--bias', bias);
        touch(box, force * 0.94 + abs(k) * 0.68 - 0.12 * h.x);
        motion(
          box,
          0,
          -0.41 * h.x + 1.22 * force + 0.43 * k,
          1 + k * 0.042 - force * 0.016,
          1 - k * 0.059 - force * 0.039,
          group ? 0 : bias * 1.8 - k * 0.87,
        );
        const pos = group ? 0.02 + a * 0.59 - k * 0.16 : 0.71 - a * 0.58 - k * 0.13;
        light(
          mix(pos, nearest(aim.x, pos), heat * 0.8 * (1 - w)),
          a * (group ? 0.41 : 0.5) + w * 1.14 + heat * 0.73 + d.x * 0.44,
          23,
          23,
          1 + 0.35 * w,
        );
        if (group) {
          // The point settles after the outer rim. Only in-flight dots rotate.
          const lag = clamp(a - detail, -0.5, 0.5),
            offset = lag * 4.5 + force * 0.86 + heat * 0.61;
          put(box, '--cx', ax * offset + transfer.x * (1 - a) * 4.3 + 'px');
          put(box, '--cy', ay * offset + k * 0.92 + 'px');
          pen.start();
          for (let j = 0; j < 12; j++) {
            const z = (TAU * j) / 12,
              r = (1 - detail) * 8.3 + 1;
            pen.dot(
              r * cos(z + detail * 2) + transfer.x * 1.85,
              r * sin(z + detail * 2),
              1.32,
              j % 2 ? '#ffffff' : '#70beff',
              sin(PI * detail),
            );
          }
        } else {
          const tick = [];
          for (let x = -4; x <= 4; x++) {
            const y = x < -1 ? x + 3.6 : 1.6 - x;
            tick.push([x, y - 0.47], [x, y + 0.47]);
          }
          const u = smooth(0.015, 0.99, 0.18 * a + 0.82 * detail);
          // A held box hints at the first stroke. It cannot show a full check before release.
          matrix.style.translate = -bias * 0.76 + 'px ' + (k * 0.69 - ay * force * 0.55) + 'px';
          sweepGlyph(pen, tick, u, '#fff', 1.52, 1.41, 0.4 * k);
          if (!input.checked && u < 0.15 && force > 0.01)
            pen.stroke(
              [
                [-5.95, -0.52],
                [-5.95 + 3.2 * force, -0.52 + 3.2 * force],
              ],
              1.8,
              '#357bff',
              0.64 * force,
            );
          // The leading dot traces the same check path when the gesture reverses.
          const pt = (t) => [mix(-6.08, 6.08, t), 3.95 - 12.16 * abs(t - 0.375)];
          const path = u > 0.375 ? [pt(0), pt(0.375), pt(u)] : [pt(0), pt(u)];
          pen.stroke(path, 2.04, 'white', smooth(0.09, 0.71, u));
          pen.dot(...pt(u), 2.9, '#d3fbff', sin(PI * u));
        }
      });
      function sync(direction = 0) {
        if (amount.t === +input.checked) return;
        motionState.seatKey(input.nextElementSibling, input.checked ? 1 : -1, 41);
        if (group && direction) transfer.kick((input.checked ? -1 : 1) * direction * 58 - transfer.v);
        hit.arm(+input.checked);
        amount.to(+input.checked);
        inkFollow.w = input.checked ? 17.5 : 24;
        inkFollow.to(+input.checked);
      }
      input.onchange = () => (group ? pickRadio(i) : sync());
      return {
        row,
        input,
        sync,
        set(v) {
          input.checked = v;
          sync();
        },
      };
    });
  }
  if ($('#checks')) checks.push(...choices('#checks', config.labels ?? ['标题', '摘要', '附件'], false));
  if ($('#radios')) radios.push(...choices('#radios', config.labels ?? ['普通', '重要', '紧急'], true));
  function pickRadio(i) {
    const direction = Math.sign(i - lastRadio);
    lastRadio = i;
    radios[i].input.checked = true;
    radios.forEach((b) => b.sync(direction));
  }
  checks.forEach(({ row, input }, i) =>
    grip(row, () => {
      const before = checks.map((d) => d.input.checked),
        rect = $('#checks').getBoundingClientRect();
      input.focus({ preventScroll: true });
      const cancel = () => checks.forEach((item, j) => item.set(before[j]));
      const update = (e) => {
        if (
          e.clientY < rect.top - 5 ||
          e.clientY > rect.bottom + 5 ||
          e.clientX < rect.left - 3 ||
          e.clientX > rect.right + 3
        ) {
          cancel();
          return;
        }
        const idx = clamp(Math.floor(((e.clientX - rect.left) / rect.width) * 3), 0, 2);
        checks.forEach((item, j) => item.set(j >= min(idx, i) && j <= max(idx, i) ? !before[i] : before[j]));
      };
      return { move: update, up: update, cancel };
    }),
  );
  return radios.length
    ? { read: () => lastRadio, write: pickRadio }
    : {
        read: () => checks.map((c) => c.input.checked),
        write: (v) => checks.forEach((c, i) => c.set(!!v[i])),
      };
}
