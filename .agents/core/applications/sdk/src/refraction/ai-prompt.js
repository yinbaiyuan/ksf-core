import { recordData } from './records.js';
export function mount(motionState) {
  const {
    $,
    activeEdge,
    changeText,
    checkShape,
    clamp,
    clearTimeout,
    config,
    cue,
    draw,
    el,
    foam,
    focusNode,
    hint,
    imprint,
    matrixPath,
    put,
    reduced,
    rippleText,
    setAttr,
    setTimeout,
    spring,
    surface,
  } = motionState;
  const { records, record, terms, pad, stateOf, statusColor } = recordData(config);
  let fullAnswer = false,
    attachment = null,
    aiTimer = 0;
  const ask = $('#ask'),
    aiState = $('#aiState'),
    send = $('#send'),
    attach = $('#attach'),
    modelChoice = $('#model');
  // The caller owns the source row; only animate a non-interactive copy inside this window.
  let flight;
  function cancelFlight() {
    flight?.cancel();
    flight = undefined;
  }
  motionState.on(reduced, 'change', cancelFlight);
  motionState.on(motionState.view, 'resize', cancelFlight);
  motionState.on(motionState.stage.getRootNode(), 'scroll', cancelFlight, true);
  function carry(r) {
    cancelFlight();
    if (!r || !motionState.motionOK()) return;
    motionState.seatKey(attach, 1, 316);
    const source = config.referenceSource(r.id);
    const stage = motionState.stage;
    if (!source?.isConnected || source.ownerDocument !== stage.ownerDocument || !source.offsetWidth) return;
    const a = source.getBoundingClientRect(),
      b = attach.getBoundingClientRect(),
      box = stage.getBoundingClientRect();
    const bounds = config.host?.getBoundingClientRect();
    const startX = a.left + Math.min(14, a.width / 2),
      startY = a.top + a.height / 2;
    if (
      bounds &&
      (startX < bounds.left || startY < bounds.top || startY > bounds.bottom || startX > bounds.right)
    )
      return;
    if (!source.contains(source.getRootNode().elementFromPoint?.(startX, startY))) return;
    const scale = box.width / stage.offsetWidth;
    if (!scale) return;
    const sx = (startX - box.left) / scale,
      sy = (startY - box.top) / scale,
      ex = (b.left + b.width / 2 - box.left) / scale,
      ey = (b.top + b.height / 2 - box.top) / scale;
    const node = el('div');
    node.className = 'travellingSlip';
    setAttr(node, 'hidden', true);
    stage.append(node);
    const mix = motionState.mix;
    const path = (t, bow, angle, size, opacity, offset) => ({
      transform:
        'translate3d(' +
        (mix(sx, ex, t) + bow - 16) +
        'px,' +
        (mix(sy, ey, t) - 16) +
        'px,0) rotate(' +
        angle +
        'deg) scale(' +
        size +
        ')',
      opacity,
      offset,
    });
    const trip = cue(
      node,
      'flight',
      [
        path(0, 0, -15, 0.38, 0, 0),
        path(-0.015, -5, -9, 0.87, 0.9, 0.12),
        path(0.15, -22, -19, 1, 0.99, 0.31),
        path(0.68, -27, -7, 0.91, 1, 0.58),
        path(0.985, -2, 3, 0.69, 0.95, 0.78),
        path(1.004, 0, -1, 0.54, 0.35, 0.88),
        path(1, 0, 0, 0.4, 0, 1),
      ],
      464,
      0,
      'linear',
    );
    flight = trip;
    trip.onfinish = trip.oncancel = () => {
      node.remove();
      if (flight === trip) flight = undefined;
    };
  }
  function attachTo(r) {
    const prior = attachment;
    attachment = r;
    setAttr(attach, 'pressed', !!r);
    if (prior !== r) carry(r);
    changeText(attach, r ? '×' : '＋');
    setAttr(attach, 'label', r ? '移除引用' : '附上当前表格项目');
    changeText(aiState, r ? '已引用 ' + r.name : '');
    aiState.title = aiState.textContent;
    if (prior !== r && attach.offsetWidth) {
      cue(
        attach,
        'turn',
        [
          { rotate: r ? '-44deg' : '44deg' },
          { rotate: r ? '3deg' : '-3deg', offset: 0.75 },
          { rotate: '0deg' },
        ],
        286,
      );
      if (r)
        cue(
          aiState,
          'reply',
          [
            { opacity: 0.1, translate: '-10px 0' },
            { opacity: 1, translate: '0 0' },
          ],
          243,
          61,
        );
      else imprint(attach, -1, 0.76);
    }
  }
  attach.onclick = () => attachTo(attachment ? null : record());
  modelChoice.onclick = () => {
    fullAnswer = !fullAnswer;
    changeText(modelChoice, fullAnswer ? '深入' : '快速');
    rippleText(modelChoice);
  };
  function abortAI(msg = '') {
    clearTimeout(aiTimer);
    aiTimer = 0;
    setAttr(send, 'label', '模拟发送');
    setAttr(send, 'busy', false);
    signalAI(msg && !msg.startsWith('已停止') ? 2 : 0);
    attach.disabled = modelChoice.disabled = false;
    changeText(aiState, msg);
    aiState.title = msg;
  }
  function requestAI() {
    if (aiTimer) {
      abortAI('已停止，可再次发送');
      cue(
        aiState,
        'reply',
        [
          { opacity: 0.28, translate: '6px 0' },
          { opacity: 1, translate: '0 0' },
        ],
        196,
      );
      return;
    }
    if (!ask.value.trim()) {
      focusNode(ask);
      changeText(aiState, '请先输入问题');
      aiState.title = '请先输入问题';
      setAttr(ask, 'invalid', true);
      imprint(aiState);
      return;
    }
    setAttr(ask, 'invalid', false);
    aiState.title = '';
    cue(
      aiState,
      'reply',
      [
        { opacity: 0.23, translate: '-7px 0' },
        { opacity: 1, translate: '0 0' },
      ],
      204,
    );
    const r = attachment || record(),
      detail = fullAnswer,
      when = (config.time ?? '14:30').split(':').map(Number).map(pad).join(':');
    changeText(aiState, '正在模拟整理…');
    signalAI(1);
    setAttr(send, 'label', '停止模拟');
    setAttr(send, 'busy', true);
    attach.disabled = modelChoice.disabled = true;
    aiTimer = setTimeout(
      () => {
        const reply =
          r.name +
          ' · ' +
          r.date.slice(5).replace('-', '/') +
          ' ' +
          when +
          (detail ? ' · ' + stateOf(r) : '');
        abortAI(reply);
        cue(
          aiState,
          'reply',
          [
            { clipPath: 'inset(0 96% 0 0)', opacity: 0.4 },
            { clipPath: 'inset(0 0% 0 0)', opacity: 1 },
          ],
          321,
        );
        hint('AIPrompt', '本地模拟结果　' + reply);
      },
      detail ? 1450 : 920,
    );
  }
  ask.oninput = () => {
    if (ask.value.trim() && ask.getAttribute('aria-invalid') === 'true') {
      setAttr(ask, 'invalid', false);
      attachTo(attachment);
    }
  };
  send.onclick = requestAI;
  ask.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      requestAI();
    }
  };
  for (const el of [send, attach, modelChoice]) surface(el, 0.74);
  activeEdge(ask, $('.prompt'));
  const promptArrow = [
    '    •    ',
    '   •••   ',
    '  • • •  ',
    ' •  •  • ',
    '    •    ',
    '    •    ',
    '    •    ',
    '    •    ',
  ];
  const square = ['       ', ' ••••• ', ' ••••• ', ' ••••• ', ' ••••• ', ' ••••• ', '       '];
  // One stable set of points: arrow -> stop -> check -> arrow. Cancelling
  // a generation can reverse the movement wherever the points currently are.
  const morphSend = matrixPath(send, promptArrow, square, 22, checkShape);
  const glyphProgress = spring(0, 23, 0.82),
    resolved = spring(0, 20, 0.84),
    sendBeat = spring(0, 29, 0.64);
  let aiMode = 0,
    restAt = 0,
    lastGlyph = '';
  function signalAI(mode) {
    aiMode = mode;
    restAt = mode === 2 ? motionState.clock + 1.07 : 0;
    if (mode === 1) {
      resolved.to(0);
      foam(send, 0.73);
    }
    if (mode === 2) {
      resolved.to(1);
      sendBeat.kick(8);
    }
    glyphProgress.to(+(mode !== 0));
  }
  draw(() => {
    if (aiMode === 2 && motionState.clock >= restAt) signalAI(0);
    if (aiMode === 2 || (aiMode === 1 && !reduced.matches)) motionState.continueMotion();
    const busy = aiMode === 1 && !reduced.matches;
    const state = [aiMode, glyphProgress.x, resolved.x, sendBeat.x].join(':');
    if (!busy && lastGlyph === state) return;
    lastGlyph = state;
    const progress = clamp(glyphProgress.x),
      completion = clamp(resolved.x);
    morphSend(progress, 0, sendBeat.x, completion || 1 - progress, busy ? 1 : 0, completion);
  });
  const promptBody = $('.prompt');
  const progressDots = el('div');
  progressDots.className = 'pulseLine';
  setAttr(progressDots, 'hidden', true);
  for (let i = 0; i < 7; i++) {
    const dot = el('i');
    put(dot, '--j', i);
    progressDots.append(dot);
  }
  promptBody.append(progressDots);

  return {
    refresh: () => {
      if (attachment && !aiTimer) attachTo(attachment);
    },
    read: () => ask.value,
    write: (v) => {
      ask.value = v;
    },
  };
}
