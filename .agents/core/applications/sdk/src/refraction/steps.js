export function mount(motionState) {
  const {
    $,
    PI,
    abs,
    bell,
    buttons,
    carriage,
    changeText,
    clamp,
    config,
    el,
    max,
    measurePart,
    min,
    mix,
    motion,
    round,
    rowKeys,
    setAttr,
    sin,
    smooth,
    spring,
    surface,
    watch,
  } = motionState;
  const pathLine = $('#phases i'),
    route = carriage(1, 20),
    stopsAt = buttons($('#phases'), config.labels ?? ['草稿', '评审', '定稿'], 'step', stepTo);
  let step = 1;
  const lands = stopsAt.map((b, i) => {
    b.prepend(el('span'));
    surface(b, 0.55);
    return spring(i === 1 ? 1 : 0, 24, 0.76);
  });
  const token = el('em');
  $('#phases').append(token);
  setAttr(token, 'hidden', true);
  function stepTo(i) {
    if (step !== i) motionState.rock(stopsAt[i].firstChild, Math.sign(i - step) * 5, 294, 103);
    step = i;
    route.set(i);
    stopsAt.forEach((b, j) => {
      if (!b.firstChild.textContent) changeText(b.firstChild, j < i ? '✓' : j + 1);
      b.tabIndex = i === j ? 0 : -1;
      setAttr(b, 'current', i === j ? 'step' : false);
      b.classList.toggle('done', j < i);
      lands[j].to(+(j === i));
    });
  }
  rowKeys(stopsAt, () => step, stepTo, false);
  const links = [0, 1].map(() => {
    const link = el('u');
    link.append(el('b'));
    $('#phases').append(link);
    return link;
  });
  let tokenWidth = 0;
  const segmentsAt = [],
    lanes = [];
  const strides = stopsAt.map((b) => {
    const mark = el('i');
    mark.className = 'stride';
    mark.innerHTML =
      '<svg viewBox="0 0 18 16" aria-hidden="true"><path d="M3 8 L7 12 L15 3" fill="none" pathLength="1" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.append(mark);
    return mark;
  });
  function markSteps() {
    route.step();
    if (!segmentsAt.length) return;
    const p = clamp(route.pos, 0, 2),
      gap = Math.floor(p);
    const x = mix(segmentsAt[gap], segmentsAt[min(2, gap + 1)], p - gap);
    const stretch = abs(route.stretch);
    links.forEach((l, i) => {
      const [at, len] = lanes[i];
      const ratio = clamp((x - at + tokenWidth * 0.37) / (len + tokenWidth * 0.37));
      l.firstChild.style.transform = 'scaleX(' + ratio + ')';
      l.firstChild.style.opacity = ratio ? 1 : 0;
    });
    const cross = sin((p - gap) * PI);
    motion(
      token,
      x - tokenWidth / 2,
      -3.7 * cross,
      1 - 0.62 * cross + 0.28 * stretch + 0.1 * route.bounce.x,
      1 - 0.71 * cross - 0.1 * stretch - 0.14 * route.bounce.x,
    );
    token.style.opacity = 1 - 0.55 * cross;
    stopsAt.forEach((b, j) => {
      const weight = bell(j - p, 0.31);
      const handed = smooth(0.15, 0.78, p - j);
      const marker = String(j + 1);
      if (b.firstChild.textContent !== marker) changeText(b.firstChild, marker);
      motion(strides[j], 0, 1.1 * (1 - handed), 0.84 + 0.16 * handed);
      strides[j].firstChild.firstChild.style.strokeDashoffset = 1 - handed;
      strides[j].style.opacity = handed;
      b.firstChild.style.color =
        handed > 0.55 ? 'transparent' : weight > 0.56 ? '#fff' : j <= step ? 'var(--sea)' : 'var(--muted)';
      motion(b.firstChild, 0, -1.6 * weight * clamp(abs(route.front.v) * 0.28), 0.97 + 0.05 * lands[j].x);
    });
  }
  measurePart(() => {
    if (!pathLine.parentElement.offsetWidth) return;
    tokenWidth = token.offsetWidth;
    segmentsAt.splice(
      0,
      3,
      ...stopsAt.map((b) => b.offsetLeft + b.firstChild.offsetLeft + b.firstChild.offsetWidth / 2),
    );
    links.forEach((l, i) => {
      const b = stopsAt[i],
        left = b.offsetLeft + b.offsetWidth + 2;
      const span = max(1, stopsAt[i + 1].offsetLeft - left - 2);
      lanes[i] = [left, span];
      l.style.left = left + 'px';
      l.style.width = span + 'px';
      const idx = stopsAt[i];
      strides[i].style.left = segmentsAt[i] - idx.offsetLeft - tokenWidth * 0.5 + 'px';
    });
    markSteps();
  });
  watch([route.front, route.back, route.bounce, ...lands], markSteps);
  stepTo(1);
  return { read: () => step, write: stepTo };
}
