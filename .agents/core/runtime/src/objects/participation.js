import { fail, parseReference, protectedPaths } from './schema.js';
import { resolveObject } from './references.js';

// Only explicitly active members count. Reading an object or expanding a reference is not adoption.
export function checkParticipation(c, bindings, turnIds = []) {
  const members = new Map();
  const add = (row) => {
    if (Object.hasOwn(protectedPaths, row.id)) return;
    const prior = members.get(row.id);
    if (prior && prior !== row)
      fail('ABILITY_VERSION_CONFLICT', '同一能力不能同时采用不同来源或版本。', { id: row.id });
    members.set(row.id, row);
  };
  for (const b of bindings.filter(Boolean)) add(resolveObject(c, parseReference(b.ref), b.source));
  for (const id of new Set(turnIds)) {
    if (members.has(id) || Object.hasOwn(protectedPaths, id)) continue;
    // Chat counters may refer to historical or non-catalogue objects.
    if (!c.rows.some((r) => r.id === id)) continue;
    add(resolveObject(c, { id }));
  }
  const conflicts = [];
  const list = [...members.values()];
  for (const [i, a] of list.entries())
    for (const b of list.slice(i + 1)) {
      const from = [a, b]
        .filter((n) => {
          const exclusions = n.metadata.exclusive_with ?? [];
          return exclusions.includes('*') || exclusions.includes(n === a ? b.type : a.type);
        })
        .map((n) => n.id);
      if (from.length) conflicts.push({ a: a.id, b: b.id, from });
    }
  if (conflicts.length)
    fail(
      'ABILITY_EXCLUSIVE',
      '以下能力不能同时采用：' + conflicts.map((x) => x.a + ' 与 ' + x.b).join('、'),
      { conflicts },
    );
}
