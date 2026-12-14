export function mount(motionState) {
  const {
    $,
    PI,
    abs,
    bell,
    clamp,
    deltaDigits,
    detent,
    document,
    el,
    focusNode,
    grip,
    hypot,
    measurePart,
    min,
    motion,
    numberDrums,
    press,
    put,
    round,
    setAttr,
    setValue,
    spring,
    touch,
    watch,
  } = motionState;
  const dial = $('#dial'),
    knob = $('.knob'),
    needle = knob.querySelector('span');
  const showDial = numberDrums($('#volume')),
    dialBars = $('#bars');
  let dialWidth = 0;
  measurePart(() => {
    dialWidth = dialBars.clientWidth;
    put(dialBars, '--index-x', (dialWidth * +dial.getAttribute('aria-valuenow')) / 100 + 'px');
  });
  const loud = spring(62, 26, 0.85),
    echo = spring(62, 15, 0.81),
    [dialH, dialD] = press(dial);
  loud.epsilon = 0.004;
  echo.epsilon = 0.012;
  const pressFit = spring(0, 39, 0.57),
    rotorLatch = detent(loud, pressFit);
  const guide = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  guide.setAttribute('d', 'M47 1.2h6l-3 4.8Z');
  guide.setAttribute('fill', 'var(--sea)');
  guide.setAttribute('opacity', '0');
  $('.graduations').append(guide);
  const studs = Array.from({ length: 41 }, (_, i) => {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    for (const [key, val] of Object.entries({
      x1: 50,
      y1: i % 5 === 0 ? 10 : 7.5,
      x2: 50,
      y2: 4,
      'stroke-width': i % 5 === 0 ? 1.85 : 1.22,
      transform: 'rotate(' + (i * 7 - 140) + ' 50 50)',
    }))
      l.setAttribute(key, val);
    l.style.transformOrigin = '50px 50px';
    $('.graduations').append(l);
    return l;
  });
  const arc = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [k, v] of Object.entries({
    d: 'M 25.57 79.11 A 38 38 0 1 1 74.43 79.11',
    pathLength: 100,
    fill: 'none',
    'stroke-width': 2.55,
    stroke: 'var(--soft)',
    'stroke-linecap': 'round',
  }))
    arc.setAttribute(k, v);
  const inkArc = arc.cloneNode(true);
  arc.setAttribute('opacity', 0.18);
  inkArc.setAttribute('stroke', 'var(--accent)');
  $('.graduations').append(arc, inkArc);
  const strips = Array.from({ length: 25 }, () => $('#bars').appendChild(document.createElement('i')));
  // Arc between the point first held and the current reading. A fine touch
  // in the centre gets the same reference as a full turn at the rim.
  const deltaArc = arc.cloneNode(true),
    dialReadout = $('.dialText'),
    turnRead = el('span');
  turnRead.className = 'deltaRead';
  setAttr(turnRead, 'hidden', true);
  dialReadout.append(turnRead);
  const dialDelta = deltaDigits(turnRead, true);
  deltaArc.setAttribute('stroke', 'var(--sea)');
  deltaArc.setAttribute('stroke-width', '1.8');
  deltaArc.setAttribute('transform', 'translate(50 50) scale(1.25) translate(-50 -50)');
  deltaArc.setAttribute('opacity', '0');
  $('.graduations').append(deltaArc);
  const brake = spring(0, 38, 0.61),
    arcForce = spring(0, 27, 0.78);
  let originTurn = 62,
    softLimit = 0;
  function beginTurn(pos) {
    originTurn = pos;
    arcForce.to(1);
    guide.setAttribute('transform', 'rotate(' + (2.8 * pos - 140) + ' 50 50)');
  }
  function stopTurn() {
    arcForce.to(0);
    softLimit = 0;
  }
  function volumeTo(v, direct = false) {
    v = clamp(v, 0, 100);
    setValue(dial, round(v));
    if (direct) {
      rotorLatch.cancel();
      loud.snap(v);
    } else {
      rotorLatch.arm(round(v));
      loud.to(round(v));
    }
    echo.to(v);
  }
  grip(
    dial,
    (e) => {
      const b = dial.getBoundingClientRect(),
        start = loud.t;
      focusNode(dial);
      beginTurn(start);
      const point = (ev) => [(ev.clientX - b.left) / b.width - 0.5, (ev.clientY - b.top) / b.height - 0.5];
      const angle = (ev) => (Math.atan2(...[point(ev)[0], -point(ev)[1]]) * 180) / PI;
      const centre = hypot(...point(e)) < 0.18;
      let was = angle(e),
        n = loud.x;
      function move(ev, dx, dy) {
        if (centre) n = start + (dx - dy) * 0.21;
        else {
          if (hypot(...point(ev)) < 0.1) return;
          const a = angle(ev);
          n += (((a - was + 540) % 360) - 180) / 2.8;
          was = a;
        }
        const end = n < 0 ? -1 : n > 100 ? 1 : 0;
        if (end && end !== softLimit) brake.kick(13 * end);
        softLimit = end;
        n = clamp(n, 0, 100);
        volumeTo(n, true);
      }
      return {
        move,
        up(ev, moved) {
          stopTurn();
          volumeTo(moved ? n : centre ? start : (angle(ev) + 140) / 2.8);
        },
        cancel() {
          stopTurn();
          volumeTo(start);
        },
      };
    },
    1,
  );
  dial.onkeydown = (e) => {
    let n = {
      ArrowRight: loud.t + 1,
      ArrowUp: loud.t + 1,
      ArrowDown: loud.t - 1,
      ArrowLeft: loud.t - 1,
      Home: 0,
      End: 100,
    }[e.key];
    if (n != null) {
      e.preventDefault();
      volumeTo(n);
    }
  };
  dial.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      volumeTo(loud.t - Math.sign(e.deltaY));
    },
    { passive: false },
  );
  dial.ondblclick = () => volumeTo(62);
  const dialMarks = [],
    dialSlots = [];
  watch([loud, echo, dialH, dialD, pressFit, brake, arcForce], () => {
    rotorLatch.step();
    guide.setAttribute('opacity', clamp(arcForce.x));
    const hit = pressFit.x;
    const v = clamp(loud.x, 0, 100),
      lag = Math.tanh((v - echo.x) / 11);
    showDial(v);
    const delta = round(v) - round(originTurn),
      strength = clamp(arcForce.x);
    deltaArc.setAttribute('opacity', strength * (delta ? 0.85 : 0));
    if (strength) {
      deltaArc.setAttribute('stroke-dasharray', abs(v - originTurn) + ' 110');
      deltaArc.setAttribute('stroke-dashoffset', -min(v, originTurn));
      dialDelta(delta);
    }
    turnRead.style.opacity = strength;
    motion(turnRead, 0, (1 - strength) * 3, 1, 1);
    needle.style.translate = brake.x * 1.4 + 'px ' + abs(brake.x) * 0.82 + 'px';
    motion(
      knob,
      0,
      dialD.x * 1.66 - 0.5 * dialH.x + 0.53 * hit,
      1 - dialD.x * 0.023 + 0.02 * hit,
      1 - dialD.x * 0.023 - 0.04 * hit,
    );
    touch(knob, dialD.x + 0.49 * hit);
    needle.style.transform = 'rotate(' + (2.8 * v - 140) + 'deg)';
    inkArc.setAttribute('stroke-dasharray', v + ' 101');
    inkArc.style.opacity = clamp(v);
    put(knob, '--rx', 23 + lag * 32 + v * 0.3 + '%');
    put(knob, '--angle', 2.8 * echo.x - 140 + 'deg');
    motion(
      knob.querySelector('i'),
      -lag * 2,
      dialD.x * 0.78,
      1 - 0.085 * dialD.x + 0.12 * hit,
      1 - 0.085 * dialD.x - 0.15 * hit,
      lag * 16,
    );
    put(dialBars, '--index-x', (dialWidth * v) / 100 + 'px');
    for (const [i, l] of studs.entries()) {
      const lit = i * 2.5 <= v;
      const wave =
        bell(i * 2.5 - v, 5.3) * (0.72 + 1.4 * dialH.x + abs(lag) * 1.1 + 1.6 * hit) +
        abs(lag) * 1.38 * bell(i * 2.5 - echo.x, 6);
      const key = round(100 * wave) * 2 + Number(lit);
      if (dialMarks[i] === key) continue;
      dialMarks[i] = key;
      l.setAttribute('stroke', lit ? 'var(--accent)' : 'var(--soft)');
      l.setAttribute('opacity', lit ? 1 : 0.62);
      const h = i % 5 === 0 ? 6 : 3.5;
      l.style.transform =
        'rotate(' +
        (i * 7 - 140) +
        'deg) translateY(-46px) scaleY(' +
        ((h + wave - (i % 5 === 0 ? 1.2 : 0)) / h).toFixed(3) +
        ') translateY(46px)';
    }
    for (const [i, b] of strips.entries()) {
      const active = (100 * i) / strips.length < v;
      const scaleY =
        0.76 + 0.62 * bell((100 * i) / strips.length - echo.x, 13) * (0.46 + abs(lag) + 0.76 * hit);
      const key = round(100 * scaleY) * 2 + Number(active);
      if (dialSlots[i] === key) continue;
      dialSlots[i] = key;
      b.style.background = active ? 'var(--accent)' : 'var(--rule)';
      motion(b, 0, 0, 1, scaleY);
    }
  });
  watch([loud, echo, dialD, pressFit], () => {
    const angle = ((2.8 * echo.x - 140) * Math.PI) / 180;
    const bias = Math.tanh((loud.x - echo.x) * 0.23);
    motionState.put(knob, '--roll', (25 - 13 * Math.cos(angle) + 12 * dialD.x - bias * 5).toFixed(1) + '%');
    motionState.put(knob, '--tooth', (0.9 - 0.37 * abs(bias)).toFixed(2));
  });

  return { read: () => +dial.getAttribute('aria-valuenow'), write: (v) => volumeTo(v) };
}
