import { recordData } from './records.js';
import { layerMotion } from './layer.js';
export function mount(motionState) {
  const {
    $,
    animate,
    changeText,
    clamp,
    config,
    cue,
    el,
    focusNode,
    getComputedStyle,
    grip,
    hint,
    motionOK,
    prepare,
    publish,
    setAttr,
    stage,
    swapLabel,
  } = motionState;
  const { records, record, terms, pad, stateOf, statusColor } = recordData(config);
  const { flights, unfurl, furl, settleLayer, content, overlay, notice, sheet, share } =
    layerMotion(motionState);
  let owner = null,
    closing = null;
  const backLayer = Array.from(stage.children).filter((child) => child !== overlay);
  function showSheet(kind) {
    const modal = kind === 'Dialog';
    const btn = $('#open' + kind);
    const r = record();
    if (closing) {
      settleLayer(sheet);
      closing = null;
    }
    owner = btn;
    config.show(overlay, true);
    resetDrawer();
    backLayer.forEach((c) => (c.inert = true));
    sheet.classList.toggle('drawer', !modal);
    changeText($('#sheetTitle'), modal ? '重命名项目' : '评审详情');
    settleLayer(sheet);
    sheet.inert = false;
    if (modal) {
      content.innerHTML =
        '<form id="renameForm"><label for="rename">项目名称</label><input autocomplete="off" id="rename" maxlength="24" aria-describedby="renameHint"><p id="renameHint" role="status">仅修改本页的模拟资料</p><div class="sheetButtons"><button type="button" class="glass" id="cancelName">取消</button><button type="submit" class="key">确认</button></div></form>';
      prepare(content);
      const input = $('#rename'),
        warn = $('#renameHint');
      input.value = r.name;
      $('#cancelName').onclick = () => hideSheet();
      const reason = () => {
        const s = input.value.trim();
        return !s
          ? '请输入项目名称。'
          : records.some((q) => q !== r && q.name === s)
            ? '已有同名项目，请换一个名称。'
            : '';
      };
      input.oninput = () => {
        if (!warn.classList.contains('error')) return;
        const message = reason();
        if (message) {
          changeText(warn, message);
          return;
        }
        warn.classList.remove('error');
        swapLabel(warn, '仅修改本页的模拟资料', -1);
        setAttr(input, 'invalid', false);
      };
      $('#renameForm').onsubmit = (e) => {
        e.preventDefault();
        const s = input.value.trim();
        if (reason()) {
          changeText(warn, reason());
          warn.classList.add('error');
          setAttr(input, 'invalid', true);
          focusNode(input);
          if (s) input.select();
          cue(
            warn,
            'warning',
            [
              { opacity: 0.22, translate: '0 -5px' },
              { opacity: 1, translate: '0 .54px', offset: 0.64 },
              { opacity: 1, translate: '0 0' },
            ],
            244,
          );
          cue(
            input,
            'validation',
            [
              { scale: '1' },
              { offset: 0.28, scale: '.998 .955' },
              { offset: 0.58, scale: '1 1.014' },
              { scale: '1' },
            ],
            285,
          );
          return;
        }
        r.name = s;
        hideSheet();
        publish();
        hint('Dialog', '项目已更名为「' + s + '」。');
      };
      focusNode(input);
      input.select();
    } else {
      content.replaceChildren();
      const name = el('strong', r.name),
        list = el('dl'),
        flag = el('i');
      flag.className = 'drawerFlag';
      for (const [label, value] of [
        ['当前状态', stateOf(r)],
        ['评审日期', r.date.replaceAll('-', ' / ')],
        ['开始时间', config.time ?? '14:30'],
        ['预计用时', (config.minutes ?? 24) + ' 分钟'],
        ['共享范围', config.access ?? '项目成员'],
        ['评审清单', r.checks.filter(Boolean).length + ' / 2'],
        ['优先级', config.priority ?? '重要'],
      ]) {
        list.append(el('dt', label), el('dd', value));
      }
      const count = el('div');
      count.className = 'reviewTrack';
      for (let j = 0; j < 2; j++) {
        const segment = el('span', j ? '同步结论' : '核对原型');
        segment.classList.toggle('ready', r.checks[j]);
        count.append(segment);
      }
      content.append(flag, name, list, count, el('small', '向右拖动左侧把手即可关闭。仅本页模拟。'));
      focusNode($('#dismiss'));
    }
    overlay.getAnimations().forEach((a) => a.cancel());
    animate(overlay, [{ backgroundColor: 'transparent' }, { backgroundColor: '#08173536' }], 238);
    unfurl(sheet, btn, modal ? 'dialog' : 'side');
  }
  function hideSheet(now = false, after = null) {
    if (overlay.hidden) return;
    if (closing && !now) return;
    const finish = () => {
      config.show(overlay, false);
      backLayer.forEach((c) => (c.inert = false));
      if (owner?.offsetWidth) focusNode(owner);
      owner = null;
      closing = null;
      sheet.inert = false;
      resetDrawer();
      after?.();
    };
    if (now || !motionOK()) {
      settleLayer(sheet);
      return finish();
    }
    const shade = getComputedStyle(overlay).backgroundColor;
    overlay.getAnimations().forEach((a) => a.cancel());
    overlay.style.backgroundColor = 'transparent';
    animate(overlay, [{ backgroundColor: shade }, { backgroundColor: 'transparent' }], 196);
    closing = furl(sheet, finish);
  }
  const rail = el('div');
  rail.className = 'drawerGrip';
  rail.title = '向右拖动关闭';
  setAttr(rail, 'hidden', true);
  sheet.append(rail);
  let pulling = false;
  function resetDrawer() {
    pulling = false;
    cue(sheet, 'springBack', null);
    cue(overlay, 'springBack', null);
    sheet.style.removeProperty('transform');
    overlay.style.removeProperty('background-color');
    rail.classList.remove('pulled');
  }
  function pullDrawer(x, w) {
    sheet.style.transform = 'translate3d(' + x + 'px,0,0)';
    overlay.style.backgroundColor = 'rgba(5,14,32,' + 0.25 * (1 - clamp(x / w)) + ')';
  }
  function settleDrawer() {
    const start = getComputedStyle(sheet).transform,
      shade = getComputedStyle(overlay).backgroundColor;
    resetDrawer();
    cue(
      sheet,
      'springBack',
      [{ transform: start }, { transform: 'translateX(-2px)', offset: 0.71 }, { transform: 'translateX(0px)' }],
      332,
    );
    cue(overlay, 'springBack', [{ backgroundColor: shade }, { backgroundColor: '#050e2040' }], 265);
  }
  grip(
    rail,
    () => {
      if (closing || !sheet.classList.contains('drawer')) return;
      const w = sheet.offsetWidth,
        at = new DOMMatrixReadOnly(
          getComputedStyle(sheet).transform === 'none' ? '' : getComputedStyle(sheet).transform,
        ).m41;
      for (const a of flights.get(sheet) || []) if (a.playState === 'running') a.finish();
      resetDrawer();
      overlay.getAnimations().forEach((a) => a.cancel());
      let x = at;
      pulling = true;
      rail.classList.add('pulled');
      pullDrawer(x, w);
      return {
        move(e, dx) {
          x = clamp(at + dx, 0, w);
          pullDrawer(x, w);
        },
        cancel: settleDrawer,
        up(e, moved, speed) {
          if (moved && x > 22 && x + clamp(speed * 0.125, -82, 114) > w * 0.35) {
            pulling = false;
            rail.classList.remove('pulled');
            hideSheet();
          } else settleDrawer();
        },
      };
    },
    1,
  );
  if ($('#openDialog')) $('#openDialog').onclick = () => showSheet('Dialog');
  if ($('#openDrawer')) $('#openDrawer').onclick = () => showSheet('Drawer');
  $('#dismiss').onclick = () => hideSheet();
  overlay.onpointerdown = (e) => {
    if (e.target === overlay) hideSheet();
  };
  overlay.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      if (e.defaultPrevented) return;
      e.preventDefault();
      hideSheet();
      return;
    }
    if (e.key !== 'Tab') return;
    const seq = Array.from(sheet.querySelectorAll('button,input')).filter((b) => !b.disabled);
    const i = seq.indexOf(stage.getRootNode().activeElement);
    e.preventDefault();
    focusNode(seq[(i + (e.shiftKey ? -1 : 1) + seq.length) % seq.length]);
  };

  return {
    read: () => record().name,
    write: (v) => {
      record().name = v;
    },
  };
}
