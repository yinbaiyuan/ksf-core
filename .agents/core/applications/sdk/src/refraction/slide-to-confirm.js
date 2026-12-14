export function mount(motionState) {
  const {
    $,
    abs,
    arrowShape,
    bell,
    changeText,
    checkShape,
    clamp,
    detent,
    el,
    focusNode,
    grip,
    hint,
    matrixPath,
    max,
    min,
    motion,
    optic,
    press,
    put,
    round,
    setAttr,
    smooth,
    spring,
    touch,
    watch,
  } = motionState;
  const lock = $('#confirm'),
    handleLock = lock.querySelector('i'),
    messageLock = lock.querySelector('span'),
    latch = spring(0, 22, 0.82),
    wakeLock = spring(0, 14, 0.8),
    [lockHover, lockDown] = press(lock);
  let confirmed = false,
    lockLength = 0,
    handleWidth = 0,
    handleHeight = 0,
    armed = false;
  const seat = spring(0, 34, 0.76),
    notchClick = spring(0, 34, 0.59);
  const edgeLock = optic(handleLock, 3, 16),
    lockMark = matrixPath(handleLock, arrowShape, checkShape);
  const latchHit = spring(0, 28, 0.57),
    lockStop = detent(latch, latchHit),
    checkStroke = spring(0, 18, 0.8);
  const dock = lock.querySelector('em');
  const trailShape = [];
  const chase = Array.from({ length: 12 }, () => dock.appendChild(el('b')));
  let heldLock = false;
  function setConfirm(flag) {
    const change = confirmed !== flag;
    heldLock = false;
    confirmed = flag;
    armed = false;
    seat.to(+flag);
    if (change && abs(+flag - latch.x) < 0.052) notchClick.kick(9);
    lockStop.arm(+flag);
    latch.to(+flag);
    wakeLock.to(+flag);
    checkStroke.to(+flag);
    changeText(messageLock, flag ? '已确认 · 撤销' : '向右滑动确认');
    lock.classList.toggle('done', flag);
    setAttr(lock, 'pressed', flag);
    setAttr(lock, 'label', flag ? '撤销确认' : '滑动确认，也可用空格或回车');
  }
  grip(
    lock,
    (e) => {
      focusNode(lock);
      const start = latch.x,
        done = confirmed;
      heldLock = true;
      lockStop.cancel();
      return {
        move(ev, dx) {
          if (done) return;
          const val = clamp(start + dx / lockLength);
          latch.snap(val);
          wakeLock.to(val);
        },
        up(ev, moved) {
          const r = lock.getBoundingClientRect();
          if (ev.clientY < r.top - 6 || ev.clientY > r.bottom + 6) return setConfirm(done);
          if (!done && !moved) hint('SlideToConfirm', '把蓝色滑钮拖到最右端，或按空格确认。');
          setConfirm(!done && moved && latch.x >= 0.88);
        },
        cancel() {
          setConfirm(done);
        },
      };
    },
    1,
  );
  lock.onclick = (e) => {
    if (!e.detail) setConfirm(!confirmed);
  };
  function drawLock() {
    lockStop.step();
    const n = clamp(latch.x),
      speed = n - wakeLock.x,
      bounce = latchHit.x;
    const ready = !confirmed && n >= 0.88 && (heldLock || lockDown.t > 0);
    if (ready !== armed) {
      armed = ready;
      seat.to(+(armed || confirmed));
      notchClick.kick(armed ? 12 : -5);
    }
    changeText(messageLock, confirmed ? '已确认 · 撤销' : ready ? '松开确认' : '向右滑动确认');
    lockMark(
      clamp(checkStroke.x + 0.18 * seat.x * (1 - checkStroke.x)),
      speed + lockHover.x * 0.12,
      lockDown.x + notchClick.x * 0.58,
      n + 0.17 * bounce,
    );
    chase.forEach((b, j) => {
      const dx = j / 11 - n;
      const wave = bell(dx, 0.112),
        settling = bell(dx + 0.15, 0.115) * abs(speed);
      const alpha = clamp(0.18 + wave * 0.74 + lockHover.x * 0.14 + settling);
      const key =
        round(alpha * 100) * 1e6 + round(wave * 150) * 1000 + round(settling * 100) * 10 + round(speed * 80);
      if (trailShape[j] === key) return;
      trailShape[j] = key;
      b.style.opacity = alpha;
      motion(b, -8 * speed * bell(dx, 0.19), 0, 1 + abs(speed) * 0.44, 1 + wave * 1.95 + settling * 1.6);
    });
    put(lock, '--seat', smooth(0.68, 0.95, n));
    put(lock, '--push', notchClick.x.toFixed(3));
    const compress = bounce + 0.78 * notchClick.x;
    const strain = 0.16 * Math.tanh(abs(speed) * 1.8) * smooth(0, 0.18, n) * (1 - smooth(0.8, 1, n));
    const pull = clamp(seat.x) * min(7, lockLength * (1 - n));
    motion(
      handleLock,
      n * lockLength + pull,
      0.8 * lockDown.x - 0.5 * lockHover.x + 0.45 * compress,
      1 + strain - 0.098 * compress,
      1 - 0.042 * lockDown.x + 0.075 * compress - 0.45 * strain,
    );
    touch(handleLock, lockDown.x);
    put(lock, '--portion', n);
    messageLock.style.opacity = confirmed
      ? smooth(0.5, 0.94, n)
      : ready
        ? clamp(0.19 + 0.81 * seat.x)
        : 1 - smooth(0.02, 0.52, n);
    motion(messageLock, lockLength * 0.125 * (1 - 2 * n), notchClick.x * 0.72, 1, 1 - 0.04 * notchClick.x);
    const engaged = n > 0.18 && n < 0.84;
    if (dock.classList.contains('engaged') !== engaged) dock.classList.toggle('engaged', engaged);
    edgeLock(
      0.58 - 0.44 * n + 0.26 * speed,
      0.32 + 0.45 * lockHover.x + 0.48 * lockDown.x + abs(speed),
      handleWidth,
      handleHeight,
    );
  }
  function layoutNew() {
    handleWidth = handleLock.offsetWidth;
    handleHeight = handleLock.offsetHeight;
    lockLength = max(0, lock.clientWidth - handleWidth - 6);
    if (lockLength) drawLock();
  }
  watch([latch, wakeLock, lockHover, lockDown, latchHit, checkStroke, notchClick, seat], drawLock);
  setConfirm(false);
  layoutNew();

  watch([latch, wakeLock, seat, lockDown, notchClick], () => {
    const pressure = clamp(seat.x * 0.76 + lockDown.x * 0.16 + notchClick.x * 0.09);
    const lag = Math.tanh((latch.x - wakeLock.x) * 3.8);
    motionState.put(handleLock, '--rx', (35 - 29 * lag).toFixed(1) + '%');
    motionState.put(handleLock, '--ry', (-10 + 32 * pressure).toFixed(1) + '%');
    motionState.put(handleLock, '--yield', (-1.55 * lag + notchClick.x * 0.71).toFixed(2) + 'px');
    motionState.put(lock, '--pressure', pressure.toFixed(2));
  });

  return { read: () => confirmed, write: setConfirm };
}
