export function mount(motionState) {
  const {
    $,
    abs,
    animate,
    clamp,
    cue,
    document,
    el,
    getComputedStyle,
    hint,
    imprint,
    listen,
    measure,
    min,
    motion,
    optic,
    reduced,
    scaleOf,
    setAttr,
    spring,
    stage,
    touch,
    tracking,
    watch,
  } = motionState;
  function caretPosition(input) {
    const css = getComputedStyle(input);
    measure.font = [css.fontWeight, css.fontSize, css.fontFamily].join(' ');
    const n = input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
    const width =
      measure.measureText(input.value.slice(0, n)).width + (parseFloat(css.letterSpacing) || 0) * n;
    return input.offsetLeft + clamp(width - input.scrollLeft, 0, input.offsetWidth);
  }
  const chips = $('#chips'),
    add = $('#add');
  let labels = [],
    chipLights = [],
    labelSnap = false;
  const addLabel = add.closest('label'),
    tagSpot = optic(addLabel, 4, 16);
  const tagFocus = spring(0, 21, 0.74),
    tagAim = spring(24, 21, 0.7);
  function tagPosition() {
    if (stage.getRootNode().activeElement === add) tagAim.to(caretPosition(add));
  }
  add.addEventListener('focus', () => {
    tagFocus.to(0.91);
    tagPosition();
  });
  add.addEventListener('blur', () => tagFocus.to(0));
  add.addEventListener('input', () => {
    tagFocus.kick(11);
    tagPosition();
  });
  listen('selectionchange', tagPosition);
  addLabel.onpointerenter = () => {
    if (stage.getRootNode().activeElement !== add) tagFocus.to(0.55);
  };
  addLabel.onpointermove = (e) => {
    if (stage.getRootNode().activeElement !== add)
      tagAim.to(clamp((e.clientX - addLabel.getBoundingClientRect().left) / scaleOf(addLabel), 10, 85));
  };
  addLabel.onpointerleave = () => {
    if (stage.getRootNode().activeElement !== add) tagFocus.to(0);
  };
  watch([tagFocus, tagAim], () => {
    if (!addLabel.hidden && tagFocus.x > 0.01) {
      const w = addLabel.offsetWidth;
      tagSpot(0.5 + (w * 0.5 - tagAim.x) / (2 * (w + 33) - 17), tagFocus.x, w, 33);
    } else tagSpot(0, 0);
  });
  function tags(arr) {
    const existing = new Map(Array.from(chips.children).map((chip) => [chip.dataset.name, chip]));
    const prev = new Map(Array.from(existing, ([name, node]) => [name, node.getBoundingClientRect().left]));
    const priorAdd = addLabel.hidden ? null : addLabel.getBoundingClientRect().left;
    for (const [name, node] of existing)
      if (!arr.includes(name)) {
        node._trace.release();
        node.remove();
      }
    chipLights = [];
    labels = arr;
    for (const [i, name] of arr.entries()) {
      if (existing.has(name)) {
        const node = existing.get(name);
        if (chips.children[i] !== node) chips.insertBefore(node, chips.children[i] || null);
        continue;
      }
      const chip = document.createElement('div'),
        text = document.createElement('span'),
        b = document.createElement('button');
      chip.className = 'chip';
      chip.dataset.name = name;
      text.textContent = name;
      text.title = name;
      b.type = 'button';
      b.innerHTML = '<i class="cross"></i>';
      setAttr(b, 'label', '移除' + name);
      chip.append(text, b);
      chips.insertBefore(chip, chips.children[i] || null);
      motionState.rock(chip, i % 2 ? 2.2 : -2.2, 348, 112);
      b.onclick = (e) => {
        const i = labels.indexOf(name);
        const clone = chip.cloneNode(true),
          x = (chip.getBoundingClientRect().left - $('#tags').getBoundingClientRect().left) / scaleOf(chips),
          y = chips.offsetTop;
        clone.inert = true;
        Object.assign(clone.style, {
          position: 'absolute',
          left: x + 'px',
          top: y + 'px',
          pointerEvents: 'none',
          transformOrigin: '82% 50%',
        });
        tags(labels.filter((t) => t !== name));
        if (!reduced.matches) {
          $('#tags').append(clone);
          const anim = animate(
            clone,
            [
              { transform: 'scale(1)' },
              { offset: 0.3, transform: 'translate(1px,1px) rotate(1deg) scale(.97)' },
              { transform: 'translate(0,-2px) rotate(3deg) scale(.67,.85)', opacity: 0 },
            ],
            176,
          );
          anim.onfinish = anim.oncancel = () => clone.remove();
        }
        if (!e.detail) (chips.querySelectorAll('button')[min(i, labels.length - 1)] || add).focus();
      };
    }
    add.closest('label').hidden = labels.length >= 3;
    chips.hidden = !labels.length;
    if (labelSnap && !addLabel.hidden) {
      addLabel.getAnimations().forEach((a) => a.cancel());
      const delta =
        priorAdd == null ? 8 : (priorAdd - addLabel.getBoundingClientRect().left) / scaleOf(chips);
      if (abs(delta) > 0.1)
        animate(
          addLabel,
          [
            { transform: 'translateX(' + delta + 'px)', opacity: priorAdd == null ? 0 : 1 },
            { transform: 'translateX(0)', opacity: 1 },
          ],
          256,
        );
    }
    for (const el of chips.children) {
      const trace = (el._trace ??= tracking(el, 4, {
        base: 0.135,
        idle: 0.62,
        reach: 17,
        response: (h, k) => {
          touch(el, k * 1.15 - h * 0.1);
          motion(el, 0, -h * 0.62 + k * 1.21, 1 - 0.028 * k, 1 - 0.043 * k, k * 1.52);
        },
      }));
      chipLights.push(trace);
      const oldX = prev.get(el.dataset.name);
      if (oldX === undefined && prev.size) trace.glint();
      if (oldX === undefined && labelSnap)
        cue(
          el,
          'entry',
          [
            { scale: '.71 .91', translate: '-6px 2px', opacity: 0.1 },
            { scale: '1.028 .974', translate: '.63px -.65px', offset: 0.64 },
            { scale: '1', translate: '0 0', opacity: 1 },
          ],
          315,
        );
      else if (oldX !== undefined) {
        cue(el, 'entry', null);
        cue(el, 'reflow', null);
        const dx = (oldX - el.getBoundingClientRect().left) / scaleOf(chips);
        if (abs(dx) > 0.36)
          cue(
            el,
            'reflow',
            [
              { translate: dx + 'px 0' },
              { offset: 0.77, translate: -0.014 * dx + 'px 0' },
              { translate: '0 0' },
            ],
            308,
            22,
          );
      }
    }
  }
  add.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && add.value.trim()) {
      e.preventDefault();
      const value = add.value.trim();
      if (labels.includes(value)) {
        const at = labels.indexOf(value);
        chipLights[at].glint();
        imprint(chips.children[at], -1, 0.8);
        hint('TagsInput', '这个标签已经添加过了。');
        add.select();
        return;
      }
      add.value = '';
      tags([...labels, value]);
      tagPosition();
      if (labels.length === 3) chips.lastElementChild.querySelector('button').focus();
    } else if (e.key === 'Backspace' && !add.value && labels.length) tags(labels.slice(0, -1));
    else if (e.key === 'Escape') {
      add.value = '';
      add.blur();
    }
  };
  tags(['设计', '研发']);
  labelSnap = true;

  return { read: () => labels.slice(), write: tags };
}
