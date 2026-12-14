export function mount(motionState) {
  const {
    $,
    abs,
    animate,
    clamp,
    cue,
    document,
    getComputedStyle,
    hint,
    listen,
    measure,
    optic,
    put,
    scaleOf,
    spring,
    stage,
    tracking,
    watch,
  } = motionState;
  const title = $('#name'),
    clear = $('#clear');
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
        if (changed && input === title) {
          const line = edit.querySelector('.commitLine');
          cue(
            line,
            'set',
            [
              { opacity: 0, scale: '0 1' },
              { offset: 0.48, opacity: 0.96, scale: '1 1' },
              { opacity: 0, scale: '1 .25' },
            ],
            418,
          );
        }
      }
    });
    input.onblur = commit;
  }
  function syncText() {
    const empty = !title.value;
    if (clear.hidden && !empty)
      animate(
        clear,
        [
          { opacity: 0, transform: 'scale(.76)' },
          { offset: 0.7, opacity: 1, transform: 'scale(1.025)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        210,
      );
    clear.hidden = empty;
  }
  editable(title, syncText);
  title.oninput = syncText;
  // Read the active string in the same typeface as the native input.
  const edit = $('#fieldName'),
    lineLight = optic(edit, 5, 33);
  const caret = spring(42, 22, 0.77),
    afterCaret = spring(42, 14, 0.81),
    intensity = spring(0, 18, 0.82),
    typing = spring(0, 20, 0.54);
  function caretPosition(input) {
    const css = getComputedStyle(input);
    measure.font = [css.fontWeight, css.fontSize, css.fontFamily].join(' ');
    const n = input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
    const width = measure.measureText(input.value.slice(0, n)).width + (parseFloat(css.letterSpacing) || 0) * n;
    return input.offsetLeft + clamp(width - input.scrollLeft, 0, input.offsetWidth);
  }
  function locate() {
    if (stage.getRootNode().activeElement !== title) return;
    caret.to(caretPosition(title));
    afterCaret.to(caret.t);
  }
  title.addEventListener('input', () => {
    locate();
    typing.kick(11);
  });
  title.addEventListener('scroll', locate);
  listen('selectionchange', locate);
  edit.onpointerenter = () => {
    if (stage.getRootNode().activeElement !== title) intensity.to(0.46);
  };
  edit.onpointermove = (e) => {
    if (stage.getRootNode().activeElement !== title)
      caret.to(clamp((e.clientX - edit.getBoundingClientRect().left) / scaleOf(edit), 14, 320));
  };
  edit.onpointerleave = () => {
    if (stage.getRootNode().activeElement !== title) intensity.to(0);
  };
  title.addEventListener('focus', () => {
    intensity.to(1);
    locate();
  });
  title.addEventListener('blur', () => {
    intensity.to(0);
    caret.to(42);
    afterCaret.to(42);
  });
  // Reflections trail the caret without delaying text or selection.
  const afterglow = optic(edit, 5, 17);
  watch([intensity, typing, caret, afterCaret], () => {
    put(edit, '--recess', clamp(0.74 * intensity.x + 0.37 * typing.x));
    const phase = (x) => 0.5 + (169 - x) / 742;
    const flash = stage.getRootNode().activeElement === title ? clamp(abs(caret.x - afterCaret.x) / 46) : 0;
    afterglow(phase(afterCaret.x), flash * 0.58, 338, 42, 0.8);
    lineLight(
      phase(caret.x),
      0.045 + 0.88 * intensity.x + 0.66 * typing.x,
      338,
      42,
      1 + clamp(abs(caret.v) / 1800) * 0.55 + typing.x * 0.5,
    );
  });
  const doneLine = document.createElement('i');
  doneLine.className = 'commitLine';
  edit.append(doneLine);
  clear.onpointerdown = (e) => e.preventDefault();
  tracking(clear.firstElementChild, 10, { source: clear, reach: 9 });
  $('#fieldName').onclick = (e) => {
    if (e.target === $('#fieldName')) title.focus();
  };
  clear.onclick = () => {
    title.focus();
    cue(
      title,
      'edit',
      [
        { opacity: 0.2, translate: '4px 0' },
        { opacity: 1, translate: '0 0' },
      ],
      210,
    );
    title.value = '';
    syncText();
    locate();
    typing.kick(12);
    hint('TextField', '名称已清空。按 Esc 恢复。');
  };
  syncText();
  return {
    read: () => title.value,
    write: (v) => {
      title.value = v;
      syncText();
      locate();
    },
  };
}
