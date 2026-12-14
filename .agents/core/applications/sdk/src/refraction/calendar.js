import { recordData } from './records.js';
export function mount(motionState) {
  const {
    $,
    abs,
    assignId,
    changeText,
    config,
    cue,
    el,
    focusNode,
    hint,
    put,
    rippleText,
    round,
    setAttr,
    surface,
    travellingFace,
  } = motionState;
  const { records, record, terms, pad, stateOf, statusColor } = recordData(config);
  function dayKey(d) {
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  }
  function dayObj(key) {
    return new Date(key + 'T12:00:00');
  }
  function setMonth(date) {
    monthIndex = date.getMonth();
    year = date.getFullYear();
  }
  let year, monthIndex;
  setMonth(dayObj(record().date));
  const dateGrid = $('#days'),
    dateIndicator = travellingFace(dateGrid, 'dateFace');
  const dayDelta = el('small');
  assignId(dayDelta, 'dayDelta');
  $('#goMonth').after(dayDelta);
  function updateDateMark(b, key) {
    const item = records.find((r) => !r.archived && r.date === key);
    if (item) {
      if (!b.classList.contains('marked')) b.classList.add('marked');
      if (b.title !== item.name) b.title = item.name;
      put(b, '--dot', statusColor(item));
    } else if (b.classList.contains('marked')) {
      b.classList.remove('marked');
      b.removeAttribute('title');
    }
  }
  function clearPreviewDay() {
    if (dayDelta.textContent) dayDelta.textContent = '';
  }
  function previewDay(key) {
    const distance = round((dayObj(key) - dayObj(record().date)) / 86400000);
    if (!distance) return clearPreviewDay();
    const val = (distance > 0 ? '+' : '−') + abs(distance) + ' 天';
    if (dayDelta.textContent === val) return;
    dayDelta.textContent = val;
    cue(
      dayDelta,
      'delta',
      [
        { translate: '0 ' + (distance > 0 ? 3 : -3) + 'px', opacity: 0.28 },
        { translate: '0 0', opacity: 1 },
      ],
      150,
    );
  }
  dateGrid.onpointerleave = clearPreviewDay;
  let roving = '2026-12-15';
  function calendar(focusDate) {
    const first = new Date(year, monthIndex, 1),
      offset = (first.getDay() + 6) % 7;
    changeText($('#goMonth'), year + ' 年 ' + (monthIndex + 1) + ' 月');

    roving =
      focusDate || (record().date.slice(0, 7) === dayKey(first).slice(0, 7) ? record().date : dayKey(first));
    const total = offset + new Date(year, monthIndex + 1, 0).getDate() <= 35 ? 35 : 42;
    const calendarKey = year + '-' + monthIndex;
    const prior = dateGrid.dataset.month;
    const changed = !!prior && prior !== calendarKey;
    clearPreviewDay();
    if (dateGrid.dataset.month === calendarKey) {
      for (const b of dateGrid.querySelectorAll('button')) {
        updateDateMark(b, b.dataset.date);
        if ((b.tabIndex === 0) !== (b.dataset.date === roving))
          b.tabIndex = b.dataset.date === roving ? 0 : -1;
        if ((b.getAttribute('aria-pressed') === 'true') !== (b.dataset.date === record().date))
          setAttr(b, 'pressed', b.dataset.date === record().date);
      }
    } else {
      dateGrid.dataset.month = calendarKey;
      dateGrid.replaceChildren();
      for (const d of '一二三四五六日') dateGrid.append(el('span', d));
      dateGrid.classList.toggle('compact', total === 35);
      for (let i = 0; i < total; i++) {
        const date = new Date(year, monthIndex, 1 + i - offset),
          key = dayKey(date),
          b = el('button', date.getDate());
        b.dataset.date = key;
        setAttr(b, 'label', key);
        b.tabIndex = key === roving ? 0 : -1;
        b.classList.toggle('adjacent', date.getMonth() !== monthIndex);
        setAttr(b, 'pressed', key === record().date);
        updateDateMark(b, key);
        b.onpointerenter = b.onfocus = () => previewDay(key);
        b.onblur = clearPreviewDay;
        b.onclick = (e) => {
          const sign = key < record().date ? -1 : 1;
          record().date = key;
          setMonth(date);
          calendar();
          const picked = $('#days [aria-pressed=true]');
          if (!e.detail) focusNode(picked);
          dateIndicator.press();
          hint('Calendar', '「' + record().name + '」评审日期已调整为 ' + key + '。');
        };
        dateGrid.append(b);
      }
    }
    const selectedDay = dateGrid.querySelector('[aria-pressed=true]');
    if (selectedDay) dateIndicator.follow(selectedDay, changed);
    else dateIndicator.hide();
    if (changed && dateGrid.offsetWidth) {
      const [y, m] = prior.split('-').map(Number);
      const i = Math.sign((year - y) * 12 + monthIndex - m);
      swapMonthMotion(i);
    }
  }
  dateGrid.onkeydown = (e) => {
    if (!e.target.dataset.date) return;
    const dy = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (dy == null) return;
    e.preventDefault();
    const d = dayObj(e.target.dataset.date);
    d.setDate(d.getDate() + dy);
    setMonth(d);
    calendar(dayKey(d));
    focusNode($('#days button[tabindex="0"]'));
  };
  function shiftMonth(i) {
    setMonth(i === 0 ? new Date(2026, 11, 1) : new Date(year, monthIndex + i, 1));
    calendar();
  }
  const leaf = motionState.el('div');
  leaf.className = 'leafCast';
  motionState.setAttr(leaf, 'hidden', true);
  const foldEdge = motionState.el('i');
  leaf.append(foldEdge);
  $('#month').append(leaf);
  function paperTurn(dir) {
    if (!motionState.motionOK() || !$('#month').offsetWidth) return;
    leaf.style.transform = dir < 0 ? 'scaleX(-1)' : '';
    cue(
      foldEdge,
      'curl',
      [
        { transform: 'translateX(203%) skewX(0deg)', opacity: 0 },
        { transform: 'translateX(144%) skewX(-8deg)', opacity: 0.7, offset: 0.22 },
        { transform: 'translateX(14%) skewX(-5deg)', opacity: 0.31, offset: 0.62 },
        { transform: 'translateX(-118%) skewX(0deg)', opacity: 0 },
      ],
      342,
      0,
      'cubic-bezier(.23,.22,.27,1)',
    );
    motionState.rock($('.monthHeader'), -dir * 0.64, 306);
  }

  function swapMonthMotion(i) {
    paperTurn(i);
    rippleText($('#goMonth'), i);
    cue(
      dateGrid,
      'page',
      [
        { translate: i * 13 + 'px 0', opacity: 0.24 },
        { opacity: 1, translate: -0.62 * i + 'px 0', offset: 0.78 },
        { translate: '0 0', opacity: 1 },
      ],
      295,
    );
  }
  $('#goMonth').onclick = () => shiftMonth(0);
  $('#prevMonth').onclick = () => shiftMonth(-1);
  $('#nextMonth').onclick = () => shiftMonth(1);
  calendar();
  for (const b of [$('#prevMonth'), $('#nextMonth')]) surface(b, 0.78);
  return {
    refresh: () => {
      setMonth(dayObj(record().date));
      calendar();
    },
    read: () => record().date,
    write: (v) => {
      record().date = v;
      setMonth(dayObj(v));
      calendar();
    },
  };
}
