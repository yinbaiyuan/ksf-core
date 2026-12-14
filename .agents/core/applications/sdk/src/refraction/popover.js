import { layerMotion } from './layer.js';
export function mount(motionState) {
  const { $, $$, config, flyIn, focusNode, hint, imprint, listen, on, optionsKeys, put, setAttr, stage, view } =
    motionState;
  const { flights, unfurl, furl, settleLayer, content, overlay, notice, sheet, share } =
    layerMotion(motionState);
  let scene = 1;
  function adopt(i) {
    scene = i;
    sharing.forEach((b, j) => setAttr(b, 'pressed', j === i));
  }
  let transient = null;
  function dismissTransient(focus = false) {
    if (!transient) return;
    const item = transient;
    transient = null;
    if (item.panel === share)
      furl(share, () => {
        config.show(share, false);
      });
    else config.show(item.panel, false);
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
  const sharing = $$('#share button'),
    openShare = $('#openPopover');
  function pointShare(i) {
    put(share, '--shareY', sharing[i].offsetTop + 'px');
    share.classList.add('preview');
  }
  sharing.forEach((b, i) => {
    b.onpointerenter = b.onfocus = () => pointShare(i);
  });
  share.onpointerleave = () => {
    const live = sharing.indexOf(stage.getRootNode().activeElement);
    pointShare(live < 0 ? scene : live);
  };
  openShare.onclick = () => {
    if (!popAt(openShare, share)) return;
    settleLayer(share);
    share.inert = false;
    share.classList.remove('preview');
    sharing.forEach((b, i) => setAttr(b, 'pressed', i === scene));
    pointShare(scene);
    focusNode(sharing[scene]);
    unfurl(share, openShare, 'menu');
  };
  sharing.forEach(
    (b, i) =>
      (b.onclick = () => {
        sharing.forEach((o, j) => setAttr(o, 'pressed', i === j));
        pointShare(i);
        adopt(i);
        dismissTransient(true);
        imprint(openShare.querySelector('span') || openShare);
        hint('Popover', '共享范围已同步为「' + b.textContent + '」。');
      }),
  );
  share.onkeydown = (e) => {
    optionsKeys(share, e);
  };

  return { read: () => scene, write: adopt };
}
