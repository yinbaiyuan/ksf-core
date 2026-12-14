export function mount(motionState) {
  const {
    $,
    PI,
    abs,
    buttons,
    clamp,
    config,
    cue,
    document,
    glyph,
    listen,
    motion,
    on,
    optic,
    put,
    setAttr,
    sin,
    smooth,
    spring,
    stage,
    surface,
    tracking,
    view,
    watch,
  } = motionState;
  surface($('#select'), 0.69);
  const select = $('#select'),
    menu = $('#options'),
    selection = $('#selection'),
    aperture = spring(0, 18.6, 0.81);

  const lit = tracking(select, 5, { base: () => 0.09 + 0.44 * aperture.x, idle: 0.37, reach: 35 });
  let scene = 1,
    pointed = 1,
    opened = false;
  const high = document.createElement('div'),
    hoverRow = spring(1, 23, 0.75);
  high.className = 'highlight';
  high.setAttribute('aria-hidden', 'true');
  menu.append(high);
  const sweepRow = optic(high, 4, 16),
    followRow = spring(1, 16, 0.8);
  const disclosure = glyph(select);
  watch([aperture], () => {
    const a = clamp(aperture.x);
    disclosure.start();
    for (let i = -4; i <= 4; i++)
      for (let j = 0; j < 2; j++) {
        const p = smooth(0.043 * (i + 4), 0.66 + 0.043 * (i + 4), a);
        const y = (2 - abs(i)) * 1.47 * (1 - 2 * p) + (j - 0.5) * 1.48;
        disclosure.dot(
          i * 1.59 - sin(p * PI) * i * 0.22,
          y,
          1.39,
          motionState.light > 47 ? '#1e365e' : '#cee3ff',
        );
      }
    const tipY = 2.94 * (1 - 2 * a);
    disclosure.stroke(
      [
        [-6.35, -tipY],
        [0, tipY],
        [6.35, -tipY],
      ],
      1.76,
      motionState.light > 47 ? '#1e365e' : '#cee3ff',
      1 - sin(a * PI),
    );
  });

  const opts = buttons(menu, config.labels ?? ['仅自己', '项目成员', '团队成员', '所有人'], 'opt', adopt);
  function point(i) {
    if (pointed === i && opened && select.getAttribute('aria-activedescendant')) return;
    pointed = i;
    hoverRow.to(i);
    followRow.to(i);
    if (opened && i !== scene) put(select, '--aim', Math.sign(i - scene));
    else put(select, '--aim', 0);
    opts.forEach((b, j) => b.classList.toggle('active', j === i));
    if (opened) setAttr(select, 'activedescendant', opts[i].id);
  }
  function menuTo(show) {
    if (show === opened) return;
    opened = show;
    setAttr(select, 'expanded', show);
    motionState.rock(selection, show ? -0.87 : 0.65, 273);
    if (!show) put(select, '--aim', 0);
    config.show(menu, true);
    menu.inert = !show;
    aperture.to(+show);
    if (show) {
      if (aperture.x < 0.04) {
        hoverRow.snap(scene);
        followRow.snap(scene);
      }
      point(scene);
    } else select.removeAttribute('aria-activedescendant');
  }
  function adopt(i) {
    if (scene !== i) {
      lit.glint();
      const dir = Math.sign(i - scene);
      cue(
        selection,
        'option',
        [
          { opacity: 0.1, translate: '0 ' + dir * 8 + 'px' },
          { offset: 0.75, opacity: 1, translate: '0 ' + -0.62 * dir + 'px' },
          { opacity: 1, translate: '0 0' },
        ],
        258,
      );
    }
    scene = i;
    selection.textContent = opts[i].textContent;
    opts.forEach((o, j) => setAttr(o, 'selected', i === j));
    menuTo(false);
  }
  opts.forEach((o, i) => {
    o.tabIndex = -1;
    o.setAttribute('role', 'option');
    o.onpointermove = () => point(i);
    o.onpointerdown = (e) => e.preventDefault();
  });
  select.setAttribute('role', 'combobox');
  adopt(1);
  select.onclick = () => menuTo(!opened);
  select.onkeydown = (e) => {
    if (e.key === 'Tab' || e.key === 'Escape') {
      menuTo(false);
      return;
    }
    if (opened && ['Home', 'End'].includes(e.key)) {
      e.preventDefault();
      point(e.key === 'Home' ? 0 : opts.length - 1);
      return;
    }
    if (['Enter', ' '].includes(e.key) && opened) {
      e.preventDefault();
      adopt(pointed);
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      menuTo(true);
      point((pointed + (e.key === 'ArrowUp' ? 3 : 1)) % 4);
    }
  };
  listen(
    'pointerdown',
    (e) => {
      if (opened && !stage.contains(e.composedPath()[0])) menuTo(false);
    },
    true,
  );
  watch([aperture, hoverRow, followRow], () => {
    if (menu.hidden) return;
    const k = clamp(aperture.x),
      f = 1 - k;
    if (!opened && k < 0.002) {
      config.show(menu, false);
      return;
    }
    // Each row starts at the disclosure arrow, then fans out into the menu.
    const along = Math.tanh((hoverRow.x - followRow.x) * 1.64);
    motion(high, 0, 38 * hoverRow.x, 1 - 0.009 * abs(along), 1 + 0.072 * abs(along));
    sweepRow(0.75 - 0.045 * along, (0.54 + 0.68 * abs(along)) * k, 328, 38);
    menu.style.opacity = smooth(0.01, 0.34, k);
    menu.style.transform =
      'perspective(760px) translateY(' +
      -10 * f +
      'px) rotateX(' +
      -9 * f +
      'deg) scale(' +
      (0.82 + 0.18 * smooth(0, 0.88, k)) +
      ',' +
      (0.38 + 0.62 * aperture.x) +
      ')';
    for (const [i, o] of opts.entries()) {
      const u = smooth(0.07 + i * 0.085, 0.79 + i * 0.065, k);
      motion(o, 0, -(2 + i * 5) * (1 - u), 0.96 + 0.04 * u, 0.95 + 0.05 * u);
      o.style.opacity = u;
    }
  });
  on(view, 'blur', () => menuTo(false));
  return { read: () => scene, write: adopt };
}
