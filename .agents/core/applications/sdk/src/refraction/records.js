export function recordData(config) {
  const records = config.records.map((row) => ({
    ...row,
    checks: [...(row.checks ?? [true, false])],
    archived: !!row.archived,
  }));
  // Identity and order changes remount the controller. Only merge changed fields:
  // a local uncommitted edit must not be overwritten by changes to a sibling.
  let source = config.records;
  config.mergeRows = (next) => {
    if (!next || source === next) return false;
    let changed = false;
    for (let i = 0; i < source.length; i++) {
      const a = source[i],
        b = next[i],
        row = records[i];
      for (const key of ['name', 'state', 'date', 'archived']) {
        if (a[key] !== b[key] && row[key] !== b[key]) {
          row[key] = key === 'archived' ? !!b[key] : b[key];
          changed = true;
        }
      }
      if (String(a.checks) !== String(b.checks) && String(row.checks) !== String(b.checks)) {
        row.checks = [...(b.checks ?? [true, false])];
        changed = true;
      }
    }
    source = next;
    return changed;
  };
  const pad = (n) => String(n).padStart(2, '0');
  const terms = ['状态', '进行中', '待确认', '已完成', '已归档'];
  function stateOf(r) {
    return r.archived ? '已归档' : r.state;
  }
  function statusColor(r) {
    return ['', '#2765ea', '#c88618', '#0a9d77', '#7c8699'][terms.indexOf(stateOf(r))];
  }
  const record = () => records.find((r) => r.id === config.activeId) ?? records[0];
  return { records, record, terms, pad, stateOf, statusColor };
}
