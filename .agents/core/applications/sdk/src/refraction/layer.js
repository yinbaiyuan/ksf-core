export function layerMotion(motionState) {
  const {
    $,
    $$,
    el,
    fit,
    foam,
    getComputedStyle,
    max,
    min,
    motionOK,
    round,
    runAt,
    setAttr,
    surface,
    tracking,
  } = motionState;
  const flights = new WeakMap();
  function settleLayer(panel) {
    const flight = flights.get(panel);
    if (!flight) return;
    for (const a of flight) {
      a.onfinish = null;
      a.cancel();
    }
    flights.delete(panel);
  }
  function unfurl(panel, key, kind) {
    settleLayer(panel);
    panel.inert = false;
    if (!motionOK() || !key.offsetWidth) return;
    const a = key.getBoundingClientRect(),
      b = panel.getBoundingClientRect();
    const w = b.width / fit,
      h = b.height / fit;
    const tx = (a.x + a.width / 2 - b.x - b.width / 2) / fit,
      ty = (a.y + a.height / 2 - b.y - b.height / 2) / fit;
    const small = kind === 'message' || kind === 'menu',
      side = kind === 'side';
    const arc = kind === 'message' ? -21 : side ? 10 : 18;
    const time = side ? 440 : small ? 313 : 386;
    const iw = max(0, (w - a.width / fit) / 2),
      ih = max(0, (h - a.height / fit) / 2);
    const endRadius = side ? 0 : small ? 6 : 8;
    function step(x, y, ix, iy, rad, offset, opacity = 1) {
      const dx = iw * ix,
        dy = ih * iy;
      return {
        offset,
        opacity,
        transform: 'translate3d(' + x + 'px,' + y + 'px,0)',
        clipPath: 'inset(' + dy + 'px ' + dx + 'px round ' + rad + 'px)',
      };
    }
    const frames = [
      step(tx, ty, 1, 1, 5, 0, 0.66),
      step(tx * 0.74, ty * 0.64 + arc * 0.5, 0.77, 0.82, 6, 0.15),
      step(tx * 0.24, ty * 0.18 + arc * 0.24, side ? 0.47 : 0.26, side ? 0.09 : 0.25, endRadius, 0.35),
      step(tx * 0.026, ty * 0.018, 0.025, 0.037, endRadius, 0.54),
      step(side ? -3 : 0, small ? -1 : -2, 0, 0, endRadius, 0.71),
      step(0, 0, 0, 0, endRadius, 1),
    ];
    const open = side
      ? runAt(
          panel,
          [
            { transform: 'translateX(100%)' },
            { offset: 0.76, transform: 'translateX(.3%)' },
            { transform: 'translateX(0)' },
          ],
          time,
          0,
          'cubic-bezier(.29,.83,.27,1)',
        )
      : runAt(panel, frames, time, 0, 'cubic-bezier(.23,.13,.22,1)');
    if (side) {
      const mark = el('i');
      motionState.seatKey(key, 1, 61);
      mark.className = 'reach';
      overlay.append(mark);
      const s = overlay.getBoundingClientRect();
      Object.assign(mark.style, {
        left: (a.right - s.left) / fit + 'px',
        top: (a.y + a.height / 2 - s.top) / fit + 'px',
        width: max(1, (s.right - a.right) / fit) + 'px',
      });
      const wave = runAt(
        mark,
        [
          { scale: '0 1', opacity: 0.9 },
          { offset: 0.4, scale: '1 1', opacity: 0.9 },
          { scale: '1 1', opacity: 0 },
        ],
        208,
      );
      wave.onfinish = () => mark.remove();
      wave.oncancel = () => mark.remove();
    }
    const subs =
      panel === sheet
        ? [$('#sheetTitle'), $('#dismiss'), ...Array.from((side ? content : $('#renameForm')).children)]
        : Array.from(panel.children);
    const actions = [open];
    actions.key = key;
    actions.side = side;
    actions.small = small;
    actions.start = frames[0];
    for (const [i, c] of subs.entries()) {
      if (c.hidden || c.classList.contains('life')) continue;
      actions.push(
        runAt(
          c,
          [
            { opacity: side ? 0.8 : 0.44, translate: side ? '26px 0' : '0 7px' },
            { opacity: 1, translate: '0 0' },
          ],
          side ? 351 : 207,
          (side ? 12 : 20) + min(i, 5) * (side ? 13 : 11),
        ),
      );
    }
    flights.set(panel, actions);
    foam(key, 0.55);
  }
  function furl(panel, done) {
    const animations = flights.get(panel);
    if (!animations?.length || !motionOK()) {
      settleLayer(panel);
      done();
      return;
    }
    if (animations.closing) return animations[0];
    const { key, side, small, start } = animations;
    const opening = animations[0];
    panel.inert = true;
    const finish = () => {
      settleLayer(panel);
      panel.inert = false;
      done();
      if (key?.isConnected && key.offsetWidth) foam(key, 0.61);
    };
    const fraction =
      opening.effect.getComputedTiming().progress ?? (opening.playState === 'finished' ? 1 : 0);
    if (fraction < 0.68) {
      // Catch an opening layer at the precise position where it was interrupted.
      for (const a of animations) {
        a.updatePlaybackRate(-1.32);
        a.play();
      }
      opening.onfinish = finish;
      return opening;
    }
    const css = getComputedStyle(panel);
    const from = { transform: css.transform, opacity: css.opacity };
    if (!side)
      from.clipPath =
        css.clipPath === 'none' ? 'inset(0px 0px round ' + (small ? 6 : 8) + 'px)' : css.clipPath;
    const frames = side
      ? [from, { transform: 'translateX(100%)' }]
      : [from, { transform: start.transform, clipPath: start.clipPath, opacity: 0.22 }];
    const left = side && css.transform !== 'none' ? new DOMMatrixReadOnly(css.transform).m41 : 0;
    const ms = side ? max(108, 239 * (1 - left / panel.offsetWidth)) : small ? 159 : 215;
    settleLayer(panel);
    const close = runAt(
      panel,
      frames,
      ms,
      0,
      side ? 'cubic-bezier(.42,0,.4,1)' : 'cubic-bezier(.48,.015,.4,1)',
    );
    const returning = [close];
    for (const el of Array.from(panel.children)) {
      if (el.hidden || el.classList.contains('life')) continue;
      returning.push(
        runAt(
          el,
          [
            { opacity: 1, translate: '0 0' },
            { opacity: side ? 0.48 : 0, translate: side ? '18px 0' : '0 4px' },
          ],
          side ? ms : ms * 0.52,
          0,
          'cubic-bezier(.26,.16,.52,.95)',
        ),
      );
    }
    for (const a of returning.slice(1)) a.effect.updateTiming({ fill: 'forwards' });
    Object.assign(returning, { key, side, small, start, closing: true });
    flights.set(panel, returning);
    close.onfinish = finish;
    return close;
  }

  const overlay = $('#overlay'),
    sheet = $('#sheet'),
    content = $('#sheetContent'),
    notice = $('#notice'),
    share = $('#share');
  for (const b of $$('#actions button')) {
    surface(b, 0.7);
    tracking(b, 5, { reach: 16, base: 0.09, live: true });
    setAttr(b, 'haspopup', b.dataset.rfId !== 'openToast' ? 'dialog' : 'false');
  }
  return { flights, unfurl, furl, settleLayer, content, overlay, notice, sheet, share };
}
