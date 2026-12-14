import { recordData } from './records.js';
export function mount(motionState) {
  const {
    $,
    $$,
    abs,
    changeText,
    clamp,
    config,
    cue,
    el,
    fit,
    focusNode,
    imprint,
    min,
    motionOK,
    round,
    setAttr,
    travellingFace,
  } = motionState;
  const { records, terms, pad, stateOf, statusColor } = recordData(config);
  let current = records[0].id;
  const record = () => records.find((r) => r.id === current);
  let filter = 0,
    order = 1,
    sortBy = 'date';
  function listRows() {
    return records
      .filter((r) => (filter ? terms[filter] === stateOf(r) : !r.archived))
      .sort((a, b) => order * a[sortBy].localeCompare(b[sortBy], 'zh-CN'));
  }
  function selectRecord(id) {
    releaseOrder();
    current = id;
    renderTable(true);
  }
  const tableHost = $('[data-type=Table] .paper'),
    rowIndicator = travellingFace(tableHost, 'rowFace');
  function renderTable(reveal = false, lockRow = false) {
    const all = listRows(),
      body = $('#records'),
      area = body.closest('.paper');
    const savedTop = area.scrollTop;
    const signature = all.map((r) => JSON.stringify([r.id, r.name, r.date, stateOf(r)])).join();
    const same = body.dataset.order === signature && body.childElementCount > 0;
    body.dataset.order = signature;
    if (!same) body.replaceChildren();
    $('#sortTitle').dataset.dir = sortBy === 'name' ? order : '';
    $('#sortDate').dataset.dir = sortBy === 'date' ? order : '';
    for (const [key, b] of [
      ['name', $('#sortTitle')],
      ['date', $('#sortDate')],
    ])
      setAttr(b.parentElement, 'sort', sortBy === key ? (order > 0 ? 'ascending' : 'descending') : 'none');
    changeText($('#stateFilter'), terms[filter]);
    if (same) {
      for (const tr of body.querySelectorAll('[data-key]')) {
        const chosen = +tr.dataset.key === current;
        if (chosen !== tr.classList.contains('selected')) {
          tr.classList.toggle('selected', chosen);
          setAttr(tr.querySelector('button'), 'pressed', chosen);
        }
      }
    } else
      for (const r of all) {
        const tr = el('tr'),
          cell = el('td'),
          button = el('button', r.name),
          when = el('td', r.date.slice(5).replace('-', ' / ')),
          mark = el('td'),
          label = el('span', stateOf(r));
        tr.dataset.key = r.id;
        button.title = r.name;
        setAttr(button, 'pressed', r.id === current);
        tr.classList.toggle('selected', r.id === current);
        label.dataset.state = terms.indexOf(stateOf(r));
        label.className = 'status';
        label.style.setProperty('--dot', statusColor(r));
        cell.append(button);
        mark.append(label);
        tr.append(cell, when, mark);
        body.append(tr);
        tr.onclick = (e) => {
          rowIndicator.press();
          selectRecord(r.id);
          if (!e.detail) focusNode($('#records tr.selected button'));
        };
      }
    if (!same && !all.length) {
      const cell = el('td', '暂无匹配，点击状态表头继续切换');
      cell.colSpan = 3;
      cell.className = 'empty';
      body.appendChild(el('tr')).append(cell);
    }
    const selectedRow = body.querySelector('.selected');
    if (reveal && selectedRow) {
      const h = selectedRow.offsetHeight;
      const y = all.indexOf(record()) * h;
      if (h)
        area.scrollTop = clamp(
          round(savedTop / h) * h,
          y + h + body.previousElementSibling.offsetHeight - area.clientHeight,
          y,
        );
    } else area.scrollTop = 0;
    rowIndicator.follow(selectedRow, lockRow);
  }
  function releaseOrder() {
    cue(tableHost.querySelector('.rowFace'), 'order', null);
    for (const tr of tableHost.querySelectorAll('tr[data-key]')) cue(tr, 'order', null);
  }
  function arrangeRows(reveal = false, forceSort = null) {
    const before = new Map(
      $$('#records [data-key]').map((r) => [r.dataset.key, r.getBoundingClientRect().top]),
    );
    releaseOrder();
    if (forceSort) forceSort();
    renderTable(reveal, true);
    if (!motionOK()) return;
    const rows = $$('#records tr[data-key]').map((tr) => [
      tr,
      (before.get(tr.dataset.key) - tr.getBoundingClientRect().top) / fit,
    ]);
    for (const [tr, dy] of rows) {
      if (abs(dy) < 0.6) continue;
      const live = tr.classList.contains('selected');
      const dist = Number.isFinite(dy) ? clamp(dy, -146, 146) : 12;
      const ms = 264 + min(116, abs(dist) * 0.9),
        line = [
          { translate: '0 ' + dist + 'px', opacity: live ? 0.94 : 0.31 },
          { translate: '0 ' + -Math.sign(dist) * 0.86 + 'px', opacity: 1, offset: 0.78 },
          { translate: '0 0', opacity: 1 },
        ];
      cue(tr, 'order', line, ms, 0, 'cubic-bezier(.22,.72,.28,1)');
      if (live) cue(tableHost.querySelector('.rowFace'), 'order', line, ms, 0, 'cubic-bezier(.22,.72,.28,1)');
    }
  }
  function orderBy(key) {
    arrangeRows(false, () => {
      order = sortBy === key ? -order : 1;
      sortBy = key;
    });
  }
  $('#sortTitle').onclick = () => orderBy('name');
  $('#sortDate').onclick = () => orderBy('date');
  $('#stateFilter').onclick = () => {
    arrangeRows(false, () => {
      filter = (filter + 1) % terms.length;
      const rows = listRows();
      if (rows.length && !rows.includes(record())) {
        current = rows[0].id;
      }
    });
    imprint($('#stateFilter'), 1, 0.72);
  };
  renderTable(true);
  return { read: () => current, write: selectRecord, refresh: () => arrangeRows(true) };
}
