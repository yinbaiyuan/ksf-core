export function disclosure(motionState) {
  const { cue, motionOK, round } = motionState;
  function revealPanel(box, open, edge, duration, after) {
    const old = box._reveal;
    const set = () => {
      box._reveal = null;
      if (!box._opening) after();
    };
    if (old && motionOK()) {
      if (box._opening !== open) {
        box._opening = open;
        old.reverse();
      }
      return;
    }
    box._opening = open;
    const shut = { clipPath: 'inset(0 0 ' + edge + 'px 0 round 2px)' },
      wide = { clipPath: 'inset(0 0 0px 0 round 2px)' };
    if (!motionOK() || !box.offsetWidth || edge <= 0) {
      if (old) {
        old.onfinish = null;
        old.cancel();
      }
      set();
      return;
    }
    const a = cue(box, 'fold', [shut, wide], duration, 0, 'cubic-bezier(.29,.07,.22,1)');
    box._reveal = a;
    if (!open) {
      a.currentTime = a.effect.getTiming().duration;
      a.reverse();
    }
    a.onfinish = () => {
      a.cancel();
      set();
    };
  }
  return revealPanel;
}
