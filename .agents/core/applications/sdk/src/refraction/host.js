import { createMotion } from './motion.js';

// Keep the moving panel in the control's theme and focus order while escaping
// scroll clipping. A KSF window, including a zoomed preview, owns its bounds.
function placeLayer(stage, panel, config) {
  const document = stage.ownerDocument,
    view = document.defaultView;
  const part = panel.dataset.rfId;
  const modal = part === 'overlay',
    toast = part === 'notice',
    menu = part === 'share';
  const trigger = stage.querySelector('[data-rf-id=select],.picktime,.search,[data-rf-id=openPopover]');
  const update = () => {
    if (panel.hidden) return;
    const bounds = config.host?.getBoundingClientRect() ?? {
      x: 0,
      y: 0,
      width: view.innerWidth,
      height: view.innerHeight,
    };
    const rect = trigger?.getBoundingClientRect();
    const style = panel.style;
    if (modal) {
      // The top-layer backdrop inherits the control's zoom. Host bounds are viewport pixels.
      const zoom = panel.currentCSSZoom || parseFloat(stage.style.zoom) || 1;
      Object.assign(style, {
        top: bounds.y / zoom + 'px',
        left: bounds.x / zoom + 'px',
        width: bounds.width / zoom + 'px',
        height: bounds.height / zoom + 'px',
        right: 'auto',
        bottom: 'auto',
      });
    } else if (toast)
      Object.assign(style, {
        left: bounds.x + bounds.width / 2 + 'px',
        bottom: view.innerHeight - bounds.y - bounds.height + 15 + 'px',
        width: 'max-content',
        height: 'max-content',
        maxWidth: bounds.width - 14 + 'px',
      });
    else if (rect) {
      const z = part === 'options' ? rect.width / trigger.offsetWidth : 1;
      const width = menu ? Math.min(183, bounds.width - 12) : rect.width / z;
      const left = menu ? rect.left + (rect.width - width) / 2 : rect.left;
      Object.assign(style, {
        zoom: String(z),
        left: Math.max(bounds.x + 6, Math.min(bounds.x + bounds.width - width * z - 6, left)) / z + 'px',
        width: width + 'px',
        right: 'auto',
        bottom: 'auto',
        height: 'max-content',
      });
      const h = panel.offsetHeight * z;
      const up = rect.top - bounds.y >= h + 8 && (menu || rect.bottom + 6 + h > bounds.y + bounds.height);
      style.top = (up ? rect.top - h - 7 : rect.bottom + (part === 'options' ? 2 : 6)) / z + 'px';
    }
  };
  let events = null;
  function stop() {
    events?.abort();
    events = null;
    if (panel.matches(':popover-open')) panel.hidePopover();
  }
  if (typeof panel.showPopover === 'function') panel.popover = 'manual';
  function visible(show) {
    if (!show) {
      stop();
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    if (panel.isConnected && !panel.matches(':popover-open')) panel.showPopover?.();
    update();
    if (!events) {
      events = new view.AbortController();
      const opts = { signal: events.signal, capture: true };
      view.addEventListener('resize', update, opts);
      stage.getRootNode().addEventListener('scroll', update, opts);
    }
  }
  return { stop, visible, update };
}

// HTML is a static SDK template. All caller-supplied strings go through textContent or value.
export function connect(stage, definition, config, readProps) {
  const { ownerDocument: doc } = stage,
    view = doc.defaultView;
  const template = doc.createElement('template');
  template.innerHTML = definition.markup;
  stage.replaceChildren(template.content);
  let active = true,
    visible = true,
    disposed = false,
    queued = false;
  let api, previous, syncFrame = 0, fallback = 0;
  function publish() {
    if (disposed || queued || !api) return;
    queued = true;
    view.queueMicrotask(() => {
      queued = false;
      if (disposed) return;
      const value = api.read();
      if (same(previous, value)) return;
      previous = value;
      readProps().onValueChange?.(value);
      if (readProps().value !== undefined && !syncFrame) {
        syncFrame=view.requestAnimationFrame(()=>{syncFrame=0;sync()});
      }
    });
  }
  function same(a, b) {
    return (
      a === b ||
      (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]))
    );
  }
  function sync() {
    if (disposed || !api) return;
    const props = readProps();
    const changedRow = config.activeId !== props.activeId;
    if (props.records) {
      for (const key of ['activeId','time','minutes','priority','access']) config[key] = props[key];
    }
    if (config.mergeRows?.(props.records) || changedRow) {
      api.refresh?.();
      previous = api.read();
    }
    const next = readProps().value;
    if (next !== undefined && !same(next, api.read())) {
      api.write(next);
      previous = api.read();
    }
  }
  config.onUndoRecord = (row) => readProps().onUndoRecord?.(row.id, row.archived);
  config.referenceSource = (id) => readProps().referenceSource?.(id);
  config.onAction = (value) => readProps().onAction?.(value);
  const motion = createMotion(stage, config, publish);
  const layers = new Map();
  for (const panel of stage.querySelectorAll(
    '[data-rf-id=options],[data-rf-id=timeList],[data-rf-id=results],[data-rf-id=overlay],[data-rf-id=notice],[data-rf-id=share]',
  )) {
    layers.set(panel, placeLayer(stage, panel, config));
  }
  config.show = (panel, show) => layers.get(panel).visible(show);
  const theme = stage.closest('[data-ksf-view-theme],[data-ksf-theme]');
  const system = view.matchMedia('(prefers-color-scheme: dark)');
  const updateTheme = () => {
    const mode = theme?.dataset.ksfViewTheme ?? theme?.dataset.ksfTheme;
    motion.updateLighting(mode === 'dark' || ((mode === 'system' || !mode) && system.matches));
  };
  const events = new view.AbortController();
  const appearance = new view.MutationObserver(updateTheme);
  if (theme)
    appearance.observe(theme, {
      attributes: true,
      attributeFilter: ['data-ksf-theme', 'data-ksf-view-theme'],
    });
  system.addEventListener('change', updateTheme, { signal: events.signal });
  updateTheme();
  let observer, resize;
  function pause() {
    motion.setPaused(!active || !visible);
  }
  function dispose() {
    disposed = true;
    events.abort();
    view.cancelAnimationFrame(syncFrame);
    view.clearTimeout(fallback);
    observer?.disconnect();
    resize?.disconnect();
    appearance.disconnect();
    for (const l of layers.values()) l.stop();
    motion.destroy();
    stage.replaceChildren();
  }
  try {
    api = definition.mount(motion);
    if (api) {
      const initial = config.value ?? config.defaultValue;
      if (initial !== undefined && !same(initial, api.read())) api.write(initial);
      previous = api.read();
      // Native input dispatch can run microtasks between capture and the target handler.
      // Publish the committed value on bubble. For stopped events sample once after dispatch.
      const afterTarget=()=>{view.clearTimeout(fallback);fallback=0;publish()};
      const onCapture=()=>{if(!fallback) fallback=view.setTimeout(afterTarget,0)};
      for (const event of [
        'input',
        'change',
        'click',
        'submit',
        'pointerup',
        'pointercancel',
        'lostpointercapture',
        'keydown',
        'wheel',
        'focusout',
      ]) {
        stage.addEventListener(event,onCapture,{capture:true,signal:events.signal});
        stage.addEventListener(event,afterTarget,{signal:events.signal});
      }
    }
    resize = new view.ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (!width) return;
      const factor = width + 0.05 >= definition.width ? 1 : width / definition.width;
      // An unscaled stage already has its natural size. Avoid invalidating
      // its entire subtree before the initial measurement.
      const zoom = factor === 1 ? '' : String(factor);
      if (stage.style.zoom !== zoom) stage.style.zoom = zoom;
      motion.measureParts();
      for (const l of layers.values()) l.update();
      motion.wake();
    });
    resize.observe(stage.parentElement);
    if (view.IntersectionObserver) {
      observer = new view.IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        pause();
      });
      observer.observe(stage);
    }
    motion.wake();
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    dispose,
    sync,
    activate(next) {
      if (next !== active) {
        active = next;
        pause();
      }
    },
  };
}
