export function mount(motionState) {
  const {
    $,
    abs,
    bell,
    buttons,
    changeText,
    clamp,
    config,
    detent,
    el,
    flyIn,
    focusNode,
    followMotion,
    grip,
    listen,
    max,
    measurePart,
    min,
    motion,
    motionOK,
    nearest,
    on,
    optionsKeys,
    press,
    put,
    rippleText,
    round,
    setAttr,
    smooth,
    spring,
    surface,
    view,
    watch,
  } = motionState;
  let transient = null;
  function dismissTransient(focus = false) {
    if (!transient) return;
    const item = transient;
    transient = null;
    config.show(item.panel, false);
    item.owner?.classList.remove('open');
    setAttr(item.trigger, 'expanded', false);
    item.trigger.removeAttribute('aria-activedescendant');
    if (focus) focusNode(item.trigger);
  }
  function popAt(trigger, panel) {
    if (transient?.panel === panel && transient.trigger === trigger) {
      dismissTransient();
      return false;
    }
    dismissTransient();

    const owner = trigger.closest('.sample');
    transient = { trigger, panel, owner };
    config.show(panel, true);
    owner?.classList.add('open');
    setAttr(trigger, 'expanded', true);
    if (panel.dataset.rfId !== 'share') flyIn(panel);
    return true;
  }
  listen(
    'pointerdown',
    (e) => {
      if (
        transient &&
        !transient.trigger.contains(e.composedPath()[0]) &&
        !transient.panel.contains(e.composedPath()[0])
      )
        dismissTransient();
    },
    true,
  );
  listen('focusin', (e) => {
    if (
      transient &&
      !transient.trigger.contains(e.composedPath()[0]) &&
      !transient.panel.contains(e.composedPath()[0])
    )
      dismissTransient();
  });
  listen('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && transient) {
      e.preventDefault();
      dismissTransient(true);
    }
  });
  on(view, 'blur', () => dismissTransient());
  const hour = $('#hour'),
    minute = $('#minute'),
    meridian = $('#meridian'),
    timeList = $('#timeList');
  const pad = (n) => String(n).padStart(2, '0');
  let hh = 14,
    mm = 30;
  const clockHour = (n) => pad(n % 12 || 12);
  function showPeriod(h) {
    const text = h < 12 ? '上午' : '下午';
    if (meridian.textContent !== text) {
      changeText(meridian, text);
      rippleText(meridian, h < 12 ? -1 : 1);
    }
    setAttr(meridian, 'label', text + '，点击切换到' + (h < 12 ? '下午' : '上午'));
  }
  function reel(button, size, start, unit) {
    const pos = spring(start, 29, 0.86),
      trail = spring(start, 17, 0.86),
      field = el('em'),
      settle = spring(0, 35, 0.68),
      notch = detent(pos, settle);
    const tape = [-1, 0, 1].map(() => field.appendChild(el('span')));
    button.replaceChildren(field);
    setAttr(field, 'hidden', true);
    const wrap = (v) => ((v % size) + size) % size;
    const [over, hold] = press(button),
      reelEdges = el('span');
    reelEdges.className = 'detents';
    setAttr(reelEdges, 'hidden', true);
    const ribs = Array.from({ length: 7 }, () => reelEdges.appendChild(el('b')));
    button.append(reelEdges);
    let distance = 22;
    const display = button === hour ? clockHour : pad;
    function drawReel() {
      notch.step();
      const center = round(pos.x),
        f = pos.x - center;
      const speed = Math.tanh((pos.x - trail.x) * 1.24);
      const contact = settle.x;
      tape.forEach((span, i) => {
        const d = i - 1 - f;
        changeText(span, display(wrap(center + i - 1)));
        span.style.transform =
          'translate3d(0,' +
          (d * distance + contact * 1.6) +
          'px,0) rotateX(' +
          (-d * 44 + speed * 4) +
          'deg) scale(' +
          (1 - 0.048 * abs(d) + 0.046 * contact) +
          ',' +
          (1 - 0.035 * abs(speed) - 0.07 * contact) +
          ')';
        span.style.opacity = clamp(1 - 0.82 * abs(d) ** 1.4);
      });
      put(button, '--lag', Math.tanh((pos.x - trail.x) * 1.35));
      const engage = clamp(0.26 + 0.28 * over.x + hold.x + abs(speed) + 0.52 * contact);
      reelEdges.style.opacity = engage;
      if (engage)
        ribs.forEach((b, i) => {
          const d = i - 3 - f * 2;
          const nearest = bell(d, 0.89);
          motion(b, 0, 4 * d, 1 + nearest * 0.95, 1 + nearest * 0.57);
          b.style.opacity = clamp(1 - abs(d) / 3);
        });
    }
    watch([pos, trail, settle, over, hold], drawReel);
    measurePart(() => {
      if (button.offsetHeight) distance = button.offsetHeight * 0.94;
      drawReel();
    });
    function set(v) {
      const b = round(pos.x),
        delta = wrap(v - b + size / 2) - size / 2;
      if (b + delta !== pos.t || pos.t !== pos.x) notch.arm(b + delta);
      pos.to(b + delta);
      trail.to(b + delta);
      setAttr(button, 'label', unit + ' ' + display(v));
    }
    function commit(v) {
      if (button === hour) timeSet(v, mm);
      else timeSet(hh, v);
    }
    function nudge(dir) {
      dismissTransient();
      if (button === minute) timeSet(hh + Math.floor((mm + dir) / 60), mm + dir);
      else commit(wrap(round(pos.t) + dir));
    }
    let wheelAt = -1,
      wheel = 0;
    button.onwheel = (e) => {
      e.preventDefault();
      if (!e.deltaY) return;
      // Trackpads emit trains of tiny deltas for a single tick.
      const now = e.timeStamp;
      if (now - wheelAt > 130 || Math.sign(wheel) !== Math.sign(e.deltaY)) wheel = 0;
      wheelAt = now;
      wheel += e.deltaY * (e.deltaMode ? 32 : 1);
      if (abs(wheel) >= 22) {
        nudge(Math.sign(wheel));
        wheel = 0;
      }
    };
    button.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        nudge(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
    grip(
      button,
      (e) => {
        const value = button === hour ? hh : mm,
          base = pos.x,
          wasOpen = transient?.trigger === button;
        const startHour = hh,
          zero = round(pos.t),
          carry = (target) => wrapDay(startHour + Math.floor((mm + target - zero) / 60));
        const wrapDay = (v) => ((v % 24) + 24) % 24;
        let prior = startHour;
        function rollHour(t) {
          if (button !== minute) return;
          const h = carry(t);
          if (h !== prior) {
            hReel.set(h);
            showPeriod(h);
            prior = h;
          }
        }
        focusNode(button);
        return {
          move(ev, dx, dy) {
            dismissTransient();
            const t = base - dy / distance;
            notch.cancel();
            pos.snap(t);
            trail.to(t);
            if (button === hour) showPeriod(wrap(round(t)));
            else rollHour(round(t));
          },
          up(ev, moved, vx, vy) {
            if (!moved) {
              if (wasOpen) dismissTransient();
              else pickTime(button);
              return;
            }
            // A slow drag is exact. A quick long throw can travel up to two more detents.
            const fast = motionOK() ? smooth(460, 1240, abs(vy)) * smooth(2.85, 4.65, abs(pos.x - base)) : 0;
            const coast = -Math.sign(vy) * fast * 2;
            const target = round(pos.x + coast);
            if (button === minute) timeSet(carry(target), wrap(target));
            else commit(wrap(target));
            if (fast > 0 && Math.sign(target - pos.x) === -Math.sign(vy))
              followMotion(pos, clamp(-vy / distance, -22, 22) * fast);
            else settle.kick(5.2 + min(5, abs(vy) * 0.003));
          },
          cancel() {
            timeSet(startHour, mm);
          },
        };
      },
      2,
    );
    return { set };
  }
  const hReel = reel(hour, 24, 14, '小时'),
    mReel = reel(minute, 60, 30, '分钟');
  function timeSet(h, m) {
    hh = (h + 24) % 24;
    mm = (m + 60) % 60;
    hReel.set(hh);
    mReel.set(mm);
    showPeriod(hh);
  }
  timeSet(14, 30);
  surface(meridian, 0.66);
  function pickTime(btn) {
    if (!popAt(btn, timeList)) return;
    const h = btn === hour,
      n = h ? hh % 12 : mm;
    timeList.replaceChildren();
    timeList.dataset.picker = h ? 'hour' : 'minute';
    const opts = buttons(
      timeList,
      Array.from({ length: h ? 12 : 60 }, (_, j) => (h ? clockHour(j) : pad(j))),
      h ? 'h' : 'm',
      (i) => {
        timeSet(h ? (hh >= 12 ? 12 : 0) + i : hh, h ? mm : i);
        dismissTransient(true);
      },
    );
    opts.forEach((b, j) => {
      b.setAttribute('role', 'option');
      setAttr(b, 'selected', j === n);
    });
    timeList.scrollTop = max(0, opts[n].offsetTop - timeList.clientHeight / 2 + 14);
    focusNode(opts[n]);
  }
  for (const el of [hour, minute]) {
    el.onclick = (e) => {
      if (!e.detail) pickTime(el);
    };
    el.onkeydown = (e) => {
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        pickTime(el);
      }
    };
  }
  timeList.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      (e.key === 'ArrowLeft' ? e.target.previousElementSibling : e.target.nextElementSibling)?.focus();
      return;
    }
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      const dest = Array.from(timeList.children).indexOf(e.target) + (e.key === 'ArrowDown' ? 4 : -4);
      e.preventDefault();
      timeList.children[dest]?.focus();
      return;
    }
    optionsKeys(timeList, e);
  };
  meridian.onclick = () => timeSet(hh + 12, mm);

  return { read: () => pad(hh) + ':' + pad(mm), write: (v) => timeSet(...v.split(':').map(Number)) };
}
