export function mount(motionState) {
  const {
    $,
    abs,
    bell,
    buttons,
    carriage,
    changeText,
    clamp,
    el,
    imprint,
    indexGrip,
    measurePart,
    motion,
    pointAt,
    press,
    put,
    round,
    rowKeys,
    setAttr,
    spring,
    stage,
    swapLabel,
    tint,
    watch,
  } = motionState;
  const palette = [
    ['石墨', '#344360'],
    ['湛蓝', '#245ef5'],
    ['鸢尾', '#725bdd'],
    ['青绿', '#069988'],
    ['琥珀', '#ed902d'],
    ['珊瑚', '#f06162'],
  ];
  let color = 1;
  const swatch = $('#swatch'),
    swipe = carriage(1, 24);
  const colors = buttons(
    swatch,
    palette.map((p) => p[0]),
    'tint',
    chooseColor,
  );
  const selector = el('span'),
    paintDot = el('i');
  selector.append(paintDot);
  swatch.append(selector);
  setAttr(selector, 'hidden', true);
  let swatchSpan = 0;
  const swatchHover = spring(1, 23, 0.78),
    [overColors, downColors] = press(swatch);
  const pigment = el('output'),
    chipTint = el('b'),
    inkTitle = el('span'),
    chipCode = el('code');
  pigment.className = 'pigment';
  pigment.append(chipTint, inkTitle, chipCode);
  swatch.append(pigment);
  setAttr(pigment, 'hidden', true);
  const hueLift = spring(0, 31, 0.79),
    hueX = spring(1, 25, 0.82);
  let lastInk = 1;
  function showInk(i) {
    const j = clamp(round(i), 0, 5),
      [name, ink] = palette[j];
    if (lastInk !== j || !inkTitle.textContent) {
      chipTint.style.backgroundColor = ink;
      swapLabel(inkTitle, name, j > lastInk ? 1 : -1);
      changeText(chipCode, ink.toUpperCase());
      lastInk = j;
    }
    hueX.to(i);
    hueLift.to(1);
  }
  colors.forEach((b, i) => {
    setAttr(b, 'label', palette[i][0]);
    b.onpointerenter = () => showInk(i);
    b.onfocus = () => {
      if (b.matches(':focus-visible')) showInk(i);
    };
    b.style.setProperty('--color', palette[i][1]);
    b.innerHTML = '<i></i>';
  });
  function shadeAt(i) {
    const value = palette[i][1];
    put(selector, '--chip', value);
  }
  function chooseColor(i) {
    if (color !== i) motionState.rock(colors[i].firstChild, Math.sign(i - color) * 2.4, 280, 54);
    const old = color;
    color = i;
    shadeAt(i);
    swipe.set(i);
    put(stage, '--project', palette[i][1]);
    if (old !== color) imprint(colors[i].firstChild, 1, 0.79);
    colors.forEach((b, j) => {
      setAttr(b, 'pressed', i === j);
      b.tabIndex = i === j ? 0 : -1;
    });
  }
  rowKeys(colors, () => color, chooseColor);
  indexGrip(
    swatch,
    colors,
    () => color,
    (t, snap) => {
      swipe.set(t, !snap);
      shadeAt(round(t));
      showInk(t);
    },
    (i) => {
      chooseColor(i);
      if (!swatch.matches(':hover')) hueLift.to(0);
    },
    (i) => {
      chooseColor(i);
      hueLift.to(0);
    },
  );
  swatch.onpointermove = (e) => {
    const p = pointAt(swatch, e, 6);
    swatchHover.to(p);
    showInk(p);
  };
  swatch.onpointerleave = () => hueLift.to(0);
  swatch.onfocusout = () => {
    if (!swatch.matches(':hover')) hueLift.to(0);
  };
  function redrawChips() {
    swipe.step();
    const d = clamp(downColors.x),
      hover = clamp(overColors.x),
      n = swipe.pos,
      w = swatchSpan;
    if (!w) return;
    const lifted = clamp(hueLift.x);
    pigment.style.opacity = lifted;
    const tx = clamp((hueX.x + 0.5) * w - 58, 0, 6 * w - 116);
    const cross = String(tx < 90 && lifted > 0.06);
    if (swatch.dataset.cross !== cross) swatch.dataset.cross = cross;
    motion(pigment, tx, 5 * (1 - lifted), 1, 0.88 + 0.12 * lifted);
    put(pigment, '--point', clamp((hueX.x + 0.5) * w - tx, 9, 107) + 'px');
    motion(
      selector,
      n * w,
      -1.5 * hover + 2 * d - abs(swipe.stretch) * 3.2,
      1 + 0.16 * abs(swipe.stretch),
      1 - 0.1 * d - 0.07 * abs(swipe.stretch),
    );
    motion(
      paintDot,
      -swipe.stretch * 9.8,
      -1.2 * swipe.bounce.x,
      1 - swipe.bounce.x * 0.32,
      1 + swipe.bounce.x * 0.14,
    );
    colors.forEach((b, i) => {
      const rank = bell(n - i, 0.47),
        reach = bell(swatchHover.x - i, 0.63) * hover;
      motion(
        b.firstChild,
        0,
        rank * d * 1.7 - 2.9 * reach,
        1 - 0.13 * rank + 0.04 * reach,
        1 - 0.22 * rank + 0.09 * reach,
        reach * 1.85 * clamp(i - swatchHover.x, -1, 1),
      );
      put(b, '--pick', rank.toFixed(3));
    });
  }
  watch(
    [swipe.front, swipe.back, swipe.bounce, overColors, downColors, swatchHover, hueLift, hueX],
    redrawChips,
  );
  measurePart(() => {
    swatchSpan = swatch.clientWidth / 6;
    redrawChips();
  });
  chooseColor(1);
  return { read: () => color, write: chooseColor };
}
