export function mount(motionState) {
  const {
    $,
    assignId,
    bell,
    changeText,
    checkShape,
    clamp,
    cue,
    draw,
    el,
    imprint,
    matrixPath,
    min,
    motion,
    publish,
    put,
    round,
    setAttr,
    setValue,
    spring,
    surface,
    wake,
    watch,
  } = motionState;
  const progressKey = $('#advance'),
    meter = $('#meter');
  let percent = 68,
    running = false,
    shownProgress = -1;
  meter.replaceChildren();
  const meterCells = Array.from({ length: 28 }, () => meter.appendChild(el('span')));
  const goFlag = el('i');
  setAttr(goFlag, 'hidden', true);
  progressKey.prepend(goFlag);
  const weight = spring(0, 22, 0.84),
    headValue = spring(68, 29, 0.91);
  const levels = [];
  function fillScale() {
    const pos = (headValue.x * meterCells.length) / 100;
    meterCells.forEach((m, i) => {
      const f = clamp(pos - i),
        focus = bell(i + 0.5 - pos, 1.6);
      const key = round(f * 128) * 12000 + round(focus * 110) * 106 + round(focus * weight.x * 100);
      if (levels[i] === key) return;
      levels[i] = key;
      put(m, '--k', f);
      put(m, '--hot', focus);
      motion(m, 0, 0, 1, 1 + focus * (0.32 + 0.3 * weight.x));
    });
  }
  watch([weight, headValue], fillScale);
  function showProgress() {
    const n = percent >= 100 ? 100 : Math.floor(percent);
    if (n !== shownProgress) {
      changeText(progressKey.lastElementChild, n + '%');
      shownProgress = n;
      setValue(meter, n);
    }
    const mode = running ? '暂停' : n >= 100 ? '重置' : '继续';
    setAttr(progressKey, 'label', mode + '进度 ' + n + '%');
    if (progressKey.dataset.mode !== mode) {
      const prior = progressKey.dataset.mode;
      progressKey.dataset.mode = mode;
      weight.to(+running);
      if (prior) {
        doneProgress.to(+(mode === '重置'));
        imprint(goFlag);
        if (mode === '重置') {
          cue(
            meter,
            'finish',
            [
              { scale: '1 1' },
              { scale: '1 1.10', offset: 0.26 },
              { scale: '1 .96', offset: 0.58 },
              { scale: '1 1' },
            ],
            390,
          );
          cue(progressKey.lastElementChild, 'finish', [
            { translate: '0 2px', opacity: 0.52 },
            { translate: '0 -.7px', opacity: 1, offset: 0.54 },
            { translate: '0 0' },
          ]);
        }
      }
    }
    if (running) headValue.snap(percent);
    else {
      headValue.w = n === 0 ? 17 : 31;
      headValue.to(percent);
    }
  }
  function advance() {
    motionState.rock(goFlag, running ? -5.4 : 5.4, 264, 44);
    if (percent >= 100) {
      percent = 0;
      running = false;
    } else running = !running;
    showProgress();
    wake();
  }
  progressKey.onclick = advance;
  surface(goFlag, 0);
  assignId(goFlag, 'advanceFlag');
  const flagProgress = matrixPath(
    goFlag,
    ['•     ', '••    ', '••••  ', '••••••', '••••  ', '••    ', '•     '],
    ['••   ••', '••   ••', '••   ••', '••   ••', '••   ••', '••   ••', '••   ••'],
    18,
    checkShape,
  );
  const doneProgress = spring(0, 22, 0.84);
  let lastFlag = '';
  watch([weight, doneProgress], () => {
    const pos = clamp(weight.x + doneProgress.x),
      done = clamp(doneProgress.x);
    const key = round(pos * 180) + ':' + round(done * 180) + ':' + motionState.light;
    if (lastFlag === key) return;
    lastFlag = key;
    flagProgress(pos, 0, 0, 1, 0, done);
  });
  draw((dt) => {
    if (running) {
      percent = min(100, percent + dt * 17);
      if (percent === 100) running = false;
      showProgress();
      publish();
      if (running) motionState.continueMotion();
    }
  });
  showProgress();
  return {
    read: () => round(percent),
    write: (v) => {
      percent = clamp(v, 0, 100);
      showProgress();
    },
  };
}
