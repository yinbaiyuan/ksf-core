export function mount(motionState) {
  const {
    $,
    abs,
    bell,
    buttons,
    carriage,
    clamp,
    cue,
    glyph,
    motion,
    optic,
    press,
    put,
    reduced,
    rowKeys,
    setAttr,
    spring,
    touch,
    tracking,
    watch,
  } = motionState;
  let page = 1;
  const list = $('.pagesInner'),
    bubble = $('.pagesInner .pill'),
    cursor = spring(1, 27, 0.81),
    raise = spring(0, 21, 0.8),
    hop = carriage(1, 24);
  const pages = buttons(list, [1, 2, 3, 4, 5], 'p', goPage);
  pages.forEach((b, i) => {
    setAttr(b, 'label', '第 ' + (i + 1) + ' 页');
    b.innerHTML = '<span>' + (i + 1) + '</span>';
  });
  const glider = optic(bubble, 5, 16),
    [overPage, pageDown] = press(list);
  for (const button of [$('#back'), $('#forward')]) tracking(button, 5, { reach: 14 });
  function goPage(n) {
    const next = clamp(n, 0, 4);
    if (page !== next && (next === 0 || next === 4)) {
      const sign = next === 4 ? 1 : -1;
      cue(
        $(sign > 0 ? '#forward' : '#back'),
        'limit',
        [{ translate: '0 0' }, { translate: sign * 2.1 + 'px 0', offset: 0.32 }, { translate: '0 0' }],
        246,
        105,
      );
    }
    if (page !== next) motionState.rock(pages[next].firstElementChild, -4 * Math.sign(next - page), 298, 91);
    page = next;
    hop.set(page);
    pages.forEach((b, i) => {
      setAttr(b, 'current', i === page ? 'page' : false);
      b.tabIndex = i === page ? 0 : -1;
    });
    $('#back').disabled = page === 0;
    $('#forward').disabled = page === 4;
  }
  rowKeys(pages, () => page, goPage, false);
  goPage(1);
  hop.bounce.snap(0);
  $('#back').onclick = () => goPage(page - 1);
  $('#forward').onclick = () => goPage(page + 1);
  list.onpointermove = (e) => {
    if (e.pointerType === 'touch' || reduced.matches) return;
    const rect = list.getBoundingClientRect();
    cursor.to(clamp(((e.clientX - rect.left) / rect.width) * 5 - 0.5, 0, 4));
    raise.to(1);
  };
  list.onpointerleave = () => raise.to(0);
  watch([hop.front, hop.back, hop.bounce, cursor, raise, pageDown], () => {
    hop.step();
    const v = hop.stretch,
      unit = 262 / 5;
    const profile = (i) => bell(i - cursor.x, 0.8) * raise.x;
    const off = (i) => (i - cursor.x) * profile(i) * 9;
    const x = (hop.pos + 0.5) * unit + off(hop.pos),
      w = 36 + abs(v) * 15 + hop.bounce.x * 4;
    const press = pageDown.x * 0.86 * bell(cursor.x - hop.pos, 0.6) + hop.bounce.x + abs(v) * 0.49;
    touch(bubble, press - 0.13 * profile(hop.pos));
    motion(
      bubble,
      x - w * 0.5,
      -3.55 * profile(hop.pos) + 1.27 * press,
      w / 36,
      1 - hop.bounce.x * 0.089 + profile(hop.pos) * 0.039 - 0.019 * press,
    );
    glider(
      0.59 - 0.24 * v - 0.085 * profile(hop.pos),
      0.54 + abs(v) + 0.56 * profile(hop.pos),
      36,
      35,
      1 + abs(v) * 0.43,
    );
    pages.forEach((b, i) => {
      const h = profile(i);
      const aside = (i - hop.pos) * bell(i - hop.pos, 0.94) * abs(v);
      put(b, '--underlight', clamp(h * (1 - bell(hop.pos - i, 0.55))));
      motion(
        b.firstElementChild,
        off(i) + 2.14 * aside,
        -3.55 * h + press * 1.25 * bell(hop.pos - i, 0.48) + pageDown.x * h * (1 - bell(hop.pos - i, 0.5)),
        1 + 0.115 * h,
      );
      // Recolour only the portion of a digit actually covered by the moving selection.
      const dx = (x - (i + 0.5) * unit - off(i) - 2.14 * aside) / (1 + 0.115 * h),
        span = (w * 0.5) / (1 + 0.115 * h);
      const left = clamp(8 + dx - span, 0, 16),
        right = clamp(8 + dx + span, 0, 16);
      const glyph = b.firstElementChild;
      const full = left === 0 && right === 16,
        empty = left === right;
      glyph.style.color = full ? 'white' : empty ? 'var(--ink)' : 'transparent';
      glyph.style.backgroundImage =
        full || empty
          ? 'none'
          : 'linear-gradient(90deg,var(--ink) ' +
            left +
            'px,white ' +
            left +
            'px,white ' +
            right +
            'px,var(--ink) ' +
            right +
            'px)';
    });
  });
  return { read: () => page + 1, write: (v) => goPage(v - 1) };
}
