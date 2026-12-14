export function mount(motionState) {
  const {
    $,
    abs,
    carriage,
    clamp,
    cue,
    document,
    el,
    focusNode,
    max,
    measurePart,
    min,
    mix,
    motion,
    motionOK,
    on,
    runAt,
    setAttr,
    stage,
    watch,
  } = motionState;
  const codeInput = $('#otp'),
    digits = $('#digits');
  const cells = Array.from({ length: 6 }, () => digits.appendChild(document.createElement('i')));
  let centres = [];
  const codeCursor = digits.appendChild(el('b')),
    codePos = carriage(3, 28);
  let lastCode = codeInput.value;
  cells.forEach((el) => setAttr(el, 'hidden', true));
  setAttr(codeCursor, 'hidden', true);
  function moveCursor() {
    codePos.step();
    const n = clamp(codePos.pos, 0, 5),
      left = Math.floor(n),
      v = n - left;
    if (!centres.length) return;
    const x = mix(centres[left], centres[min(5, left + 1)], v);
    motion(codeCursor, x - 7, 0, 1 + 1.55 * abs(codePos.stretch), 1);
  }
  watch([codePos.front, codePos.back, codePos.bounce], moveCursor);
  measurePart(() => {
    centres = cells.map((c) => c.offsetLeft + c.offsetWidth * 0.5);
    moveCursor();
  });
  function showCode() {
    const filtered = codeInput.value.replace(/\D/g, '').slice(0, 6);
    if (filtered !== codeInput.value) codeInput.value = filtered;
    const complete = filtered.length === 6,
      was = digits.classList.contains('complete');
    const removing = lastCode.length > filtered.length;
    lastCode = filtered;
    const idx = min(
      stage.getRootNode().activeElement === codeInput ? codeInput.selectionStart : filtered.length,
      5,
    );
    let j = 0;
    codePos.set(idx);
    cells.forEach((cell, i) => {
      const text = filtered[i] || '';
      cell.classList.toggle('on', i === idx);
      cell.classList.toggle(
        'sel',
        stage.getRootNode().activeElement === codeInput &&
          i >= codeInput.selectionStart &&
          i < codeInput.selectionEnd,
      );
      const match = cell.querySelector('span:not(.outDigit)')?.textContent || '';
      if (text === match) return;
      const key = el('span', text);
      for (const prev of cell.getAnimations({ subtree: true })) prev.cancel();
      const old = cell.firstElementChild;
      cell.replaceChildren();
      if (old && motionOK()) {
        old.className = 'outDigit';
        cell.append(old);
        const out = cue(
          old,
          'digit',
          [
            { opacity: 1, transform: 'none' },
            {
              opacity: 0,
              transform: 'translateY(' + (removing ? '88' : '-88') + '%) rotateX(52deg) scale(.94)',
            },
          ],
          138,
        );
        out.onfinish = () => old.remove();
      }
      if (text) {
        cell.prepend(key);
        runAt(
          key,
          [
            {
              opacity: 0,
              transform: removing
                ? 'translateY(-70%) rotateX(46deg)'
                : 'translateY(65%) rotateX(-56deg) scale(.89)',
            },
            { opacity: 1, offset: 0.61, transform: 'translateY(-4%) rotateX(4deg) scale(1.023)' },
            { transform: 'none' },
          ],
          295,
          j++ * 35,
        );
      }
    });
    digits.classList.toggle('complete', complete);
    if (complete && !was)
      cells.forEach((cell, i) => {
        const digit = cell.querySelector('span:not(.outDigit)');
        if (!digit) return;
        runAt(
          digit,
          [{ translate: '0 0' }, { translate: '0 -2.4px', offset: 0.4 }, { translate: '0 0' }],
          267,
          i * 36 + j * 28,
        );
      });
  }
  codeInput.onfocus = showCode;
  codeInput.oninput = showCode;
  codeInput.onkeyup = showCode;
  codeInput.onblur = showCode;
  codeInput.onpaste = (e) => {
    e.preventDefault();
    const v = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!v) return;
    if (v.length === 6) codeInput.value = v;
    else {
      const at = codeInput.selectionStart;
      codeInput.setRangeText(v.slice(0, 6 - at), at, max(codeInput.selectionEnd, at + v.length), 'end');
    }
    showCode();
  };
  codeInput.onpointerdown = (e) => {
    e.preventDefault();
    focusNode(codeInput);
    const r = digits.getBoundingClientRect(),
      i = clamp(Math.floor(((e.clientX - r.left) * 6) / r.width), 0, codeInput.value.length);
    codeInput.setSelectionRange(i, i + 1);
    showCode();
  };
  codeInput.onkeydown = (e) => {
    if (e.key === 'Escape') {
      codeInput.value = '';
      showCode();
    }
  };
  showCode();

  return {
    read: () => codeInput.value,
    write: (v) => {
      codeInput.value = v;
      showCode();
    },
  };
}
