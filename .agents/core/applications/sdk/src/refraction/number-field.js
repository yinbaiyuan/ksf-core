export function mount(motionState) {
  const {
    $,
    abs,
    clamp,
    clearTimeout,
    cue,
    el,
    grip,
    max,
    optic,
    press,
    pressureFor,
    put,
    round,
    setAttr,
    setTimeout,
    spring,
    stage,
    surface,
    tracking,
    watch,
  } = motionState;
  surface($('#plus'), 1);
  surface($('#minus'), 1);
  const count = $('#amount'),
    old = $('#previous'),
    roll = spring(24, 38, 0.92);
  function editable(input, commit) {
    let initial;
    input.onfocus = () => {
      initial = input.value;
    };
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        const changed = input.value !== initial;
        input.value = initial;
        input.blur();
        if (changed)
          cue(
            input,
            'edit',
            [
              { opacity: 0.25, translate: '-6px 0' },
              { opacity: 1, translate: '0 0' },
            ],
            225,
          );
      }
      if (e.key === 'Enter') {
        const changed = input.value !== initial;
        input.blur();
      }
    });
    input.onblur = commit;
  }
  const cradle = $('.stepper'),
    stepLight = optic(cradle, 8, 26),
    boost = spring(0, 18, 0.6),
    driftStep = spring(0, 14, 0.84);
  const editingNumber = spring(0, 20, 0.74);
  count.addEventListener('focus', () => {
    editingNumber.to(1);
    roll.snap(minutes);
  });
  count.addEventListener('blur', () => editingNumber.to(0));
  count.addEventListener('input', () => boost.kick(8));
  let minutes = 24;
  const nextWheel = old.cloneNode(false);
  nextWheel.removeAttribute('id');
  nextWheel.hidden = true;
  old.after(nextWheel);
  function number(v) {
    const previous = minutes;
    minutes = clamp(round(v), 1, 99);
    count.value = minutes;
    setAttr(count, 'valuenow', minutes);
    if (minutes === previous) {
      if (v < 1 || v > 99)
        cue(
          cradle,
          'end',
          [
            { translate: '0 0' },
            { translate: (v < 1 ? 1.9 : -1.9) + 'px 0', offset: 0.25 },
            { translate: '0 0' },
          ],
          214,
        );
      return;
    }
    const dir = Math.sign(minutes - previous);
    driftStep.to(0);
    driftStep.kick(dir * 27 - driftStep.v * 0.65);
    boost.kick(max(0, 12 - boost.v));
    if (stage.getRootNode().activeElement === count || abs(minutes - previous) > 2) {
      roll.snap(minutes);
      if (stage.getRootNode().activeElement !== count)
        cue(
          count,
          'replace',
          [
            { opacity: 0.21, translate: '0 ' + dir * 6 + 'px' },
            { opacity: 1, translate: '0 0' },
          ],
          196,
        );
      return;
    }
    roll.w = abs(roll.v) > 3 ? 43 : 36;
    roll.to(minutes);
  }
  editable(count, () => number(/^\d{1,2}$/.test(count.value) ? +count.value : minutes));
  count.onkeydown = (e) => {
    const n = { ArrowUp: minutes + 1, ArrowDown: minutes - 1, Home: 1, End: 99 }[e.key];
    if (n != null) {
      e.preventDefault();
      number(n);
    }
  };
  watch([boost, editingNumber, roll, driftStep], () => {
    put(cradle, '--recess', clamp(0.58 * editingNumber.x + 0.48 * boost.x));
    stepLight(0.5 - 0.2 * driftStep.x, 0.04 + abs(boost.x) * 2.1 + editingNumber.x * 0.73, 338, 42);
    // Adjacent numbers share a continuous position, even if the next press
    // arrives while both are visible. Never transform a focused native caret.
    const x = clamp(roll.x, 1, 99),
      active = abs(x - minutes) > 0.006 && stage.getRootNode().activeElement !== count;
    count.style.opacity = active ? '0' : '1';
    old.hidden = nextWheel.hidden = !active;
    if (!active) return;
    const start = Math.floor(x);
    for (const [i, el] of [old, nextWheel].entries()) {
      const n = start + i,
        a = n - x;
      if (el.textContent !== String(n)) el.textContent = n;
      el.style.transform = 'perspective(130px) translateY(' + 25 * a + 'px) rotateX(' + -48 * a + 'deg)';
      el.style.opacity = n > 99 ? 0 : clamp(1 - abs(a) ** 1.6);
    }
  });
  for (const [button, dir] of [
    [$('#minus'), -1],
    [$('#plus'), 1],
  ]) {
    const stepInk = tracking(button, 4, {
      base: 0.15,
      idle: dir === 1 ? 0.38 : 0.62,
      reach: 14,
      response: (hot, impact) => {
        put(button, '--axis', 1 + hot * 0.065 - impact * 0.32);
        put(button, '--twist', dir * impact * 16 + 'deg');
      },
    });
    button.onclick = () => {
      stepInk.glint();
      number(minutes + dir);
    };
    grip(button, () => {
      button.focus();
      const start = minutes,
        rect = button.getBoundingClientRect();
      let n = 0,
        inside = true,
        timer = setTimeout(tick, 380);
      const within = (e) =>
        e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      function tick() {
        if (!inside) return;
        stepInk.glint();
        number(minutes + dir);
        n++;
        if (minutes > 1 && minutes < 99) timer = setTimeout(tick, n > 6 ? 72 : 120);
      }
      return {
        move(e) {
          if (within(e) === inside) return;
          inside = !inside;
          clearTimeout(timer);
          pressureFor.get(button).to(+inside);
          if (inside) timer = setTimeout(tick, n ? 158 : 380);
        },
        up(e) {
          clearTimeout(timer);
          if (!within(e)) number(start);
          else if (!n) number(minutes + dir);
        },
        cancel() {
          clearTimeout(timer);
          number(start);
        },
      };
    });
  }
  return { read: () => minutes, write: number };
}
