export function mount(motionState) {
  const {
    $,
    PI,
    TAU,
    abs,
    animate,
    clamp,
    config,
    cos,
    cue,
    detent,
    draw,
    feedback,
    glyph,
    mix,
    motion,
    nearest,
    optic,
    pixels,
    pointerPhase,
    put,
    reduced,
    setAttr,
    sin,
    smooth,
    spring,
    sqrt,
    stage,
    surface,
    tilt,
    wake,
  } = motionState;
  const save = $('#save'),
    caption = $('#save span'),
    progress = $('#save i'),
    saveIcon = pixels($('#save canvas'));
  const [saveHover, savePress, saveX, saveY] = surface(save, 0),
    lengthen = spring(1, 20, 0.82),
    pop = spring(0, 26, 0.66);
  const saveLand = detent(lengthen, pop),
    saveMark = save.querySelector('canvas'),
    afterPress = spring(0, 28, 0.78);
  let saving = -10,
    stamp = -1,
    lastSavePaint = '';
  const glowSave = optic(save, 5, 39),
    turn = spring(0.63, 16, 0.7);
  save.addEventListener('pointermove', (e) => turn.to(nearest(pointerPhase(save, e, turn.t), turn.x)));
  save.addEventListener('pointerleave', () => turn.to(nearest(0.63, turn.x)));
  if (config.type === 'submit') save.type = 'submit';
  const controlled = config.value !== undefined || config.type === 'submit';
  let phase = 'idle', extraRotation = 0;
  function start() {
    saving = motionState.clock;
    extraRotation = 0;
    stamp = saveX.x;
    setAttr(save, 'busy', true);
    feedback.textContent = '操作中';
    wake();
  }
  function write(next) {
    if (next === 'saving') start();
    else if (next === 'success') {
      // Keep the ring moving until confirmed, then resume just before the first checkmark dot.
      if (phase !== 'saving') start();
      extraRotation = Math.max(0, motionState.clock - saving - 0.88);
      saving += extraRotation;
    } else {
      saving = -10;
      setAttr(save, 'busy', false);
      feedback.textContent = '';
    }
    phase = next;
    save.disabled = next === 'saving' || next === 'success';
    lastSavePaint = '';
    wake();
  }
  save.onclick = (event) => {
    if (motionState.clock - saving < 2.65) {
      event.preventDefault();
      return;
    }
    config.onAction?.();
    if (!controlled) start();
  };
  // A single set of points changes from a down arrow, to a busy ring, to a check.
  const dotArrow = [
    [0, -4],
    [0, -3],
    [0, -2],
    [0, -1],
    [0, 0],
    [0, 1],
    [0, 2],
    [-1, 1],
    [1, 1],
    [-2, 0],
    [2, 0],
    [-3, -1],
    [3, -1],
  ];
  for (let x = -4; x <= 4; x++) dotArrow.push([x, 4]);
  const dotCheck = [];
  for (let x = -5; x <= 5; x++) {
    const y = x < -2 ? x + 5 : 1 - x;
    dotCheck.push([x, y], [x, y + 1]);
  }
  draw(() => {
    const elapsed = motionState.clock - saving,
      pending = phase === 'saving',
      t = pending ? Math.min(elapsed, 0.88) : elapsed,
      busy = t < 1.2,
      ok = t >= 1.2 && t < 2.65;
    if (phase === 'success' && !busy && !ok && save.disabled) save.disabled = false;
    // The wide key is the only animated label with three different states.
    // Keep its canvas entirely out of the path of unrelated gestures.
    if (t >= 2.95) {
      const state = [
        saveHover.x,
        savePress.x,
        saveX.x,
        saveY.x,
        turn.x,
        lengthen.x,
        pop.x,
        afterPress.x,
        motionState.light,
        stage.dataset.view,
        stamp,
        reduced.matches,
      ].join();
      if (state === lastSavePaint) return;
      lastSavePaint = state;
    } else lastSavePaint = '';

    if (busy && lengthen.t !== 0) {
      saveLand.arm(0);
      lengthen.to(0);
    }
    if (!busy && lengthen.t !== 1) {
      saveLand.arm(1);
      lengthen.to(1);
      setAttr(save, 'busy', false);
      if (ok) {
        cue(
          saveMark,
          'check',
          [{ rotate: '-7deg' }, { offset: 0.55, rotate: '2deg' }, { rotate: '0deg' }],
          274,
        );
        feedback.textContent = '操作完成';
      }
    }
    saveLand.step();
    const text = busy ? '保存中' : ok ? '已保存' : config.label || '保存设置';
    if (text !== save.getAttribute('aria-label')) setAttr(save, 'label', text);
    const next = reduced.matches ? text : ok ? '已保存' : config.label || '保存设置';
    if (next !== caption.textContent) {
      caption.textContent = next;
      if (!busy && !ok)
        animate(
          caption,
          [
            { opacity: 0.2, translate: '-50% -30%' },
            { opacity: 1, translate: '-50% -50%' },
          ],
          185,
        );
    }
    const k = reduced.matches ? 1 : clamp(lengthen.x),
      d = reduced.matches ? 0 : savePress.x,
      h = saveHover.x;
    if (afterPress.t !== d) afterPress.to(d);
    const wide = true ? 236 : 164;
    const w = reduced.matches ? wide : 46 + (wide - 46) * lengthen.x;
    const sx = w / wide;
    const orbit = turn.x + (reduced.matches ? 0 : smooth(0.07, 1.51, t) - 0.1 * pop.x - 0.07 * saveX.x * d);
    glowSave(
      orbit,
      0.63 + h * 0.38 + d * 0.28 + abs(pop.x) * 0.46,
      wide,
      true ? 32 : 43,
      (0.44 + 0.48 * k) / sqrt(sx),
    );
    // Compress the surface only. Maintain the glyph's actual size and keep
    // the two pieces balanced around their shared visual centre.
    save.style.scale = sx + ' 1';
    save.style.borderRadius = 5 / sx + 'px / 5px';
    put(save, '--spark', clamp(h * 0.18 + d * 0.46 + abs(pop.x) * 0.54));
    put(save, '--edgeX', 50 + 88 * saveX.x + '%');
    tilt(save, d, h, saveX.x, saveY.x, 1, pop.x, true);
    const separation = afterPress.x - d;
    const returning = reduced.matches ? +ok : smooth(1.14, 1.32, t) * (1 - smooth(2.52, 2.81, t));
    const labelLength = (true ? 54 : 64) * (1 - 0.25 * returning);
    const markX = -(labelLength + 11) * 0.5 * k + 1.5 * saveX.x * separation;
    motion(
      saveMark,
      markX / sx,
      0.38 * afterPress.x - 1.1 * saveX.x * d + 0.92 * pop.x,
      (1 + pop.x * 0.08) / sx,
      1 + separation * 0.06 - pop.x * 0.1,
    );
    const labelX = (true ? 16.5 : 18.5) * k + 0.85 * separation * saveX.x;
    motion(
      caption,
      labelX / sx,
      0.7 * saveX.x * d + 0.51 * afterPress.x + 0.45 * pop.x + (1 - k) * 3,
      1 / sx,
      1,
    );
    caption.style.opacity = smooth(0.53, 0.96, k);
    caption.style.clipPath = 'inset(0 ' + 100 * (1 - smooth(0.48, 1, k)) + '% 0 0)';
    progress.style.transform = 'scaleX(' + clamp(t / 0.92) + ')';
    progress.style.opacity = busy && !reduced.matches ? 1 : 0;
    const done = reduced.matches ? +ok : smooth(1, 1.39, t);
    saveIcon.start();
    for (let i = 0; i < 22; i++) {
      const delay = (i / 21) * 0.084 + (0.5 + stamp) * 0.048 * (0.5 + dotArrow[i][0] / 8);
      const u = reduced.matches
        ? +ok
        : smooth(delay, 0.37 + delay, t) * (1 - smooth(2.48 + delay, 2.84 + delay, t));
      const spin = pending ? elapsed : extraRotation + clamp(t, 0, 1.3);
      const a = (i / 22) * TAU - PI / 2 + spin * TAU * 1.25;
      const [x, y] = dotArrow[i];
      const glow = 1 - (0.8 * i) / 22;
      const pulse = reduced.matches ? 0 : (i < 13 ? -1 : 1) * h * 0.82 - (i < 13 ? afterPress.x * 2.15 : 0);
      const resolve = reduced.matches ? done : smooth(0.91 + delay + i * 0.003, 1.22 + delay + i * 0.008, t);
      const X = mix(x * 2.45 + stamp * 6 * sin(u * PI), mix(cos(a) * 9, dotCheck[i][0] * 1.95, resolve), u);
      const settle = reduced.matches ? 0 : sin(resolve * PI) * smooth(0.42, 1, resolve);
      const Y = mix(y * 2.45 - pulse, mix(sin(a) * 9, dotCheck[i][1] * 1.95, resolve) - settle * 2.8, u);
      saveIcon.dot(
        X,
        Y,
        mix(2.16, 2.2, u),
        i === 6 && u < 0.5 ? '#99ddff' : 'white',
        mix(1, mix(glow, 1, done), u),
      );
    }
    if (t < 2.95 && !(pending && reduced.matches)) motionState.continueMotion();
  });
  if (controlled) return { read: () => phase, write };
}
