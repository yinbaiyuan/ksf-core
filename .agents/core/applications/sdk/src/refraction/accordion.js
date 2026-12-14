import { recordData } from './records.js';
import { disclosure } from './reveal.js';
export function mount(motionState) {
  const { $, $$, config, cue, foam, imprint, listen, put, setAttr, stage, surface, swapLabel } = motionState;
  const revealPanel = disclosure(motionState);
  const { records, record, terms, pad, stateOf, statusColor } = recordData(config);
  const fold = $('#fold'),
    foldBox = $('#foldDetail'),
    checkItems = $$('#foldDetail input');
  function foldTo(open) {
    if (open === !foldBox.inert) return;
    const owner = fold.closest('.sample'),
      panel = $('#accordion');
    setAttr(fold, 'expanded', open);
    motionState.rock($('#checksDone'), open ? 4 : -4, 312, 62);
    foldBox.inert = !open;
    if (open) owner.classList.add('open');
    revealPanel(panel, open, foldBox.offsetHeight, 266, () => owner.classList.remove('open'));
    if (open)
      checkItems.forEach((c, i) =>
        cue(
          c.parentElement,
          'detail',
          [
            { translate: '0 -5px', opacity: 0.3 },
            { translate: '0 0', opacity: 1 },
          ],
          224,
          24 + i * 43,
        ),
      );
  }
  fold.onclick = () => foldTo(foldBox.inert);
  checkItems.forEach(
    (b, i) =>
      (b.onchange = () => {
        record().checks[i] = b.checked;
        syncChecks();
        foam(b, 1.8);
      }),
  );
  function syncChecks() {
    checkItems.forEach((b, i) => (b.checked = record().checks[i]));
    if (fold.firstChild.nodeValue !== '评审清单') fold.firstChild.nodeValue = '评审清单';
    const tally = record().checks.filter(Boolean).length;
    const out = $('#checksDone');
    if (out.textContent !== tally + '/2') {
      swapLabel(out, tally + '/2', tally > parseInt(out.textContent) ? 1 : -1);
      if (tally === 2) imprint(fold.querySelector('i'), -1, 0.72);
    }
    put(fold, '--completed', tally / 2);
  }
  listen(
    'pointerdown',
    (e) => {
      if (true && !stage.contains(e.composedPath()[0])) foldTo(false);
    },
    true,
  );
  syncChecks();
  surface(fold, 0.78);
  return {
    refresh: syncChecks,
    read: () => record().checks.slice(),
    write: (v) => {
      record().checks = v.slice();
      syncChecks();
    },
  };
}
