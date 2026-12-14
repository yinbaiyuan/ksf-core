import { recordData } from './records.js';
import { layerMotion } from './layer.js';
export function mount(motionState) {
  const {
    $,
    changeText,
    clearTimeout,
    config,
    document,
    el,
    focusNode,
    hint,
    listen,
    max,
    reduced,
    setAttr,
    setTimeout,
  } = motionState;
  const { records, record, terms, pad, stateOf, statusColor } = recordData(config);
  const { flights, unfurl, furl, settleLayer, content, overlay, notice, sheet, share } =
    layerMotion(motionState);
  let undoAct = null,
    noticeTimer = 0;
  let noticeRemaining = 0,
    noticeStarted = 0,
    noticeClock = null;
  const track = el('i');
  track.className = 'life';
  setAttr(track, 'hidden', true);
  notice.append(track);
  function clearToast(immediate = false) {
    clearTimeout(noticeTimer);
    noticeRemaining = noticeStarted = 0;
    undoAct = null;
    noticeClock?.cancel();
    noticeClock = null;
    notice.classList.remove('held');
    if (notice.hidden) return;
    if (immediate) {
      settleLayer(notice);
      notice.inert = false;
      config.show(notice, false);
    } else
      furl(notice, () => {
        config.show(notice, false);
      });
  }
  function armToast() {
    if (
      !noticeRemaining ||
      notice.hidden ||
      noticeStarted ||
      notice.matches(':hover,:focus-within') ||
      document.hidden
    )
      return;
    notice.classList.remove('held');
    if (!reduced.matches) {
      noticeClock ??= track.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
        duration: 5800,
        easing: 'linear',
        fill: 'forwards',
      });
      noticeClock.currentTime = 5800 - noticeRemaining;
      noticeClock.play();
    }
    noticeStarted = performance.now();
    noticeTimer = setTimeout(() => clearToast(), noticeRemaining);
  }
  function pauseToast() {
    if (!noticeStarted) return;
    clearTimeout(noticeTimer);
    noticeRemaining = max(1, noticeRemaining - (performance.now() - noticeStarted));
    noticeStarted = 0;
    notice.classList.add('held');
    if (noticeClock) {
      noticeClock.pause();
      noticeClock.currentTime = 5800 - noticeRemaining;
    }
  }
  function showToast(text, undo) {
    clearToast(true);
    void notice.offsetHeight;
    config.show(notice, true);
    changeText(notice.firstElementChild, text);
    undoAct = undo;
    $('#undo').hidden = !undo;
    unfurl(notice, $('#openToast'), 'message');
    if (undo) motionState.rock($('#undo'), -3.2, 295, 165);
    noticeRemaining = 5800;
    armToast();
  }
  listen('visibilitychange', () => (document.hidden ? pauseToast() : armToast()));
  notice.onpointerenter = notice.onfocusin = pauseToast;
  notice.onpointerleave = notice.onfocusout = () => queueMicrotask(armToast);
  $('#clearNotice').onclick = () => clearToast();
  $('#undo').onclick = () => {
    const act = undoAct;
    clearToast();
    act?.();
    focusNode($('#openToast'));
  };
  $('#openToast').onclick = () => {
    const r = record(),
      before = r.archived;
    r.archived = !before;
    changeText($('#openToast span'), r.archived ? '恢复' : '归档');
    showToast('已' + (before ? '恢复' : '归档') + '「' + r.name + '」', () => {
      r.archived = before;
      if (record() !== r) config.onUndoRecord(r);
      syncLabel();
      hint('Toast', '已撤销，项目状态已恢复。');
    });
  };

  const syncLabel = () => changeText($('#openToast span'), record().archived ? '恢复' : '归档');
  syncLabel();
  return {
    refresh: syncLabel,
    read: () => record().archived,
    write: (v) => {
      record().archived = v;
      changeText($('#openToast span'), v ? '恢复' : '归档');
    },
  };
}
