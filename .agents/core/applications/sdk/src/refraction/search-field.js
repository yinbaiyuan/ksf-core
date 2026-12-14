import { recordData } from './records.js';
export function mount(motionState) {
  const {
    $,
    activeEdge,
    assignId,
    changeText,
    clamp,
    config,
    cue,
    el,
    flyIn,
    focusNode,
    listen,
    max,
    motionOK,
    on,
    setAttr,
    view,
  } = motionState;
  const { records, terms, pad, stateOf, statusColor } = recordData(config);
  let current = records[0].id;
  const record = () => records.find((r) => r.id === current);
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
  const query = $('#query'),
    results = $('#results');
  let highlighted = 0,
    found = [];
  function chooseResult(i) {
    const r = found[i];
    if (!r) return;
    query.value = r.name;
    config.onAction?.(r.name);
    focusNode($('#emptySearch'));
    syncQuery();
    dismissTransient();
  }
  function syncQuery() {
    $('#emptySearch').hidden = !query.value;
    $('.search kbd').hidden = !!query.value;
  }
  function focusResult() {
    const b = found.length ? results.children[highlighted] : null;
    const from = results.querySelector('[aria-selected=true]');
    if (from && from !== b) setAttr(from, 'selected', false);
    if (!b) {
      query.removeAttribute('aria-activedescendant');
      return;
    }
    if (from !== b) {
      setAttr(b, 'selected', true);
      if (from)
        cue(
          b.firstChild,
          'lead',
          [{ translate: '-3px 0' }, { translate: '1px 0', offset: 0.6 }, { translate: '0 0' }],
          206,
        );
    }
    setAttr(query, 'activedescendant', b.id);
    const y = b.offsetTop;
    if (y < results.scrollTop || y + b.offsetHeight > results.scrollTop + results.clientHeight)
      results.scrollTop = clamp(results.scrollTop, y + b.offsetHeight - results.clientHeight + 4, y - 4);
  }
  function searchList() {
    syncQuery();
    const opening = transient?.panel !== results;
    if (opening) popAt(query, results);
    const word = query.value.trim().toLowerCase(),
      prev = found[highlighted];
    found = records.filter((r) => r.name.toLowerCase().includes(word));
    highlighted = opening ? 0 : max(0, found.indexOf(prev));
    const retained = new Map(
      Array.from(results.querySelectorAll('button'), (b) => [+b.dataset.ref, [b, b.offsetTop]]),
    );
    for (const [id, [b]] of retained) if (!found.some((r) => r.id === id)) b.remove();
    if (!found.length) {
      if (!results.firstChild) results.append(el('p', '没有匹配的项目'));
    } else results.querySelector('p')?.remove();
    const moves = [];
    for (const [i, r] of found.entries()) {
      const [old, y] = retained.get(r.id) || [];
      const b = old || el('button');
      if (!old) {
        b.dataset.ref = r.id;
        assignId(b, 'res' + r.id);
        b.tabIndex = -1;
        b.setAttribute('role', 'option');
        b.append(el('span'), el('small'));
        b.onpointerdown = (e) => e.preventDefault();
        b.onclick = () => chooseResult(found.indexOf(r));
        b.onpointermove = () => {
          const n = found.indexOf(r);
          if (n >= 0 && highlighted !== n) {
            highlighted = n;
            focusResult();
          }
        };
        results.insertBefore(b, results.children[i] || null);
      }
      const name = b.firstChild,
        k = r.name.toLowerCase().indexOf(word);
      if (word)
        name.replaceChildren(
          r.name.slice(0, k),
          el('mark', r.name.slice(k, k + word.length)),
          r.name.slice(k + word.length),
        );
      else changeText(name, r.name);
      changeText(b.lastChild, r.date.slice(5).replace('-', ' / '));
      if (!b.hasAttribute('aria-selected')) setAttr(b, 'selected', false);
      moves.push([b, y]);
    }
    focusResult();
    if (!motionOK()) return;
    moves
      .map(([b, y]) => [b, y - b.offsetTop])
      .forEach(([b, delta], i) => {
        if (opening || !Number.isFinite(delta))
          cue(
            b,
            'match',
            [
              { opacity: 0.08, translate: '0 -5px' },
              { opacity: 1, translate: '0 0' },
            ],
            196,
            opening ? i * 15 : 0,
          );
        else if (delta)
          cue(
            b,
            'match',
            [
              { translate: '0 ' + clamp(delta, -42, 42) + 'px', opacity: 0.5 },
              { translate: '0 0', opacity: 1 },
            ],
            210,
          );
      });
  }
  query.oninput = (e) => {
    if (!e.isComposing) searchList();
    else syncQuery();
  };
  query.oncompositionend = searchList;
  query.onclick = () => {
    if (results.hidden) searchList();
  };
  query.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      return;
    }
    if (!['Enter', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (results.hidden) searchList();
    if (e.key === 'Enter') {
      chooseResult(highlighted);
      return;
    }
    if (found.length) {
      highlighted = (highlighted + (e.key === 'ArrowUp' ? -1 : 1) + found.length) % found.length;
      focusResult();
    }
  };
  $('#emptySearch').onclick = () => {
    query.value = '';
    syncQuery();
    dismissTransient();
    focusNode(query);
  };
  activeEdge(query, $('.search'));
  syncQuery();
  return {
    read: () => query.value,
    write: (v) => {
      query.value = v;
      syncQuery();
    },
  };
}
