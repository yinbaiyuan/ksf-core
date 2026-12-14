export function mount(motionState) {
  const {
    $,
    abs,
    bell,
    buttons,
    carriage,
    changeText,
    clamp,
    cue,
    el,
    imprint,
    indexGrip,
    max,
    measurePart,
    min,
    motion,
    press,
    rippleText,
    round,
    rowKeys,
    setAttr,
    smooth,
    spring,
    touch,
    uid,
    watch,
  } = motionState;
  let rating = 4;
  const ratingPad = $('#rating'),
    gradeIndex = carriage(3, 23);
  const stars = buttons(ratingPad, [1, 2, 3, 4, 5], 'star', (i) => setRating(i + 1 === rating ? 0 : i + 1));
  const starPath =
    'M12 1.6Q12.6 1.6 13 2.5L15.52 7.65 21.25 8.5Q23 8.76 21.8 10L17.6 14.2 18.54 20.12Q18.8 21.7 17.3 21L12 18.16 6.7 21Q5.2 21.7 5.46 20.12L6.4 14.2 2.2 10Q1 8.76 2.75 8.5L8.48 7.65 11 2.5Q11.4 1.6 12 1.6Z';
  const shine = stars.map((b, i) => {
    b.setAttribute('role', 'radio');
    setAttr(b, 'label', i + 1 + ' 星');
    b.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient x1="0%" y1="0%" x2="38%" y2="100%" id="' +
      uid +
      'gold' +
      i +
      '"><stop stop-color="#fff0af"/><stop offset="0.4" stop-color="#ffcd63"/><stop offset="1" stop-color="#ec8513"/></linearGradient></defs><path stroke="var(--tick)" fill="var(--slot)" d="' +
      starPath +
      '"/><g><path fill="url(#' +
      uid +
      'gold' +
      i +
      ')" stroke="#d98519" stroke-width=".82" d="' +
      starPath +
      '"/><path fill="#fff8" d="M12 3v9L9.24 8.17zM3 9.55 12 12 7 13.72Z"/><path fill="#ad4d031c" d="M12 12v5.4l5.74 2.99zM12 12l3.3-3.73 5.95 1.28Z"/></g></svg>';
    const a = spring(+(i < rating), 24, 0.71),
      [h, d] = press(b);
    b.onpointerenter = (e) => {
      if (e.pointerType !== 'touch' && !scoring()) previewScore(i + 1);
    };
    watch([a, h, d, gradeIndex.front, gradeIndex.back, gradeIndex.bounce], () => {
      const k = clamp(a.x),
        swing = gradeIndex.stretch;
      const near = bell(i - gradeIndex.pos, 0.76);
      const fill = b.firstChild.lastElementChild;
      fill.style.opacity = smooth(0.01, 0.48, k);
      fill.style.clipPath = k > 0.999 ? 'none' : 'inset(0 ' + (100 - 100 * k) + '% 0 0)';
      const lift = clamp(abs(a.v) * 0.13) + near * clamp(abs(gradeIndex.front.v) * 0.15);
      const rise = h.x * 0.083 - d.x * 0.071 + lift * 0.085 + 0.52 * (a.x - k);
      motion(
        b.firstChild,
        -2.5 * near * swing,
        -2.15 * h.x + d.x * 1.5 - lift * 2.35 + gradeIndex.bounce.x * near * 3,
        1 + rise,
        1 + rise * 0.8,
        d.x * 3 - 7 * near * swing + clamp(a.v * 0.86, -8, 8),
      );
    });
    return a;
  });
  let gradeSpan = 0;
  const starTrack = el('i'),
    savedStar = el('b');
  savedStar.className = 'savedStar';
  setAttr(savedStar, 'hidden', true);
  ratingPad.append(savedStar);
  ratingPad.append(starTrack);
  function gradeLine() {
    gradeIndex.step();
    const cell = gradeSpan;
    motion(starTrack, (gradeIndex.pos + 0.5) * cell - 7, 0, 1 + abs(gradeIndex.stretch) * 1.75, 1);
    starTrack.style.opacity = clamp(gradeIndex.pos + 1);
  }
  measurePart(() => {
    gradeSpan = ratingPad.clientWidth * 0.2;
    gradeLine();
  });
  watch([gradeIndex.front, gradeIndex.back, gradeIndex.bounce], gradeLine);
  let lastGrade = -1;
  function previewScore(n, slide) {
    const label = $('#ratingText');
    savedStar.style.opacity = rating && n !== rating ? '.76' : '0';
    motion(savedStar, (rating - 0.5) * gradeSpan - 4, 0);
    label.classList.toggle('preview', n !== rating);
    if (n !== lastGrade) {
      changeText(label, n + ' / 5');
      rippleText(label, Math.sign(n - lastGrade));
      lastGrade = n;
    }
    gradeIndex.set(slide ?? n - 1, slide != null);
    shine.forEach((a, j) => {
      const forward = a.x < +(j < n);
      a.w = clamp(forward ? 36 - 3.9 * j : 21 + 4 * j, 17, 36);
      a.to(+(j < n));
    });
  }
  function setRating(n) {
    if (rating !== n && n)
      motionState.rock(stars[n - 1].querySelector('svg'), Math.sign(n - rating) * 9, 324, 51);
    const old = rating;
    rating = n;
    if (old !== n) {
      if (n) imprint(stars[n - 1], 1, 1.1);
      for (let j = min(old, n); j < max(old, n); j++)
        if (j !== n - 1) {
          const delay = abs((old > n ? old - 1 : old) - j) * 33;
          cue(
            stars[j],
            'catch',
            [
              { translate: '0 0', scale: '1' },
              {
                translate: old > n ? '0 1.4px' : '0 -2px',
                offset: 0.43,
                scale: old > n ? '.92' : '1.045',
              },
              { translate: '0 0', scale: '1' },
            ],
            260,
            delay,
          );
        }
    }
    stars.forEach((b, j) => {
      b.tabIndex = j === max(0, n - 1) ? 0 : -1;
      setAttr(b, 'checked', j === n - 1);
    });
    previewScore(n);
  }
  const scoring = indexGrip(
    ratingPad,
    stars,
    () => max(0, rating - 1),
    (v, tap) => previewScore(round(v) + 1, tap ? null : v),
    (n, moved) => setRating(!moved && n + 1 === rating ? 0 : n + 1),
    () => previewScore(rating),
  );
  rowKeys(
    stars,
    () => max(0, rating - 1),
    (i) => setRating(i + 1),
  );
  ratingPad.onpointerleave = () => {
    if (!scoring()) previewScore(rating);
  };
  setRating(4);

  return { read: () => rating, write: setRating };
}
