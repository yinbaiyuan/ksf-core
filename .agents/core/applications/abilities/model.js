export const types = { assistant: '助理', partner: '搭档', competency: '基本功', 'data-package': '数据包' };
export const identity = (n) => n.source + ':' + n.id + '@' + n.version;
export const lead = (n) => n.type === 'partner' || n.type === 'assistant';
export const role = (n) => (lead(n) ? '主持' : n.type === 'competency' ? '方法' : '资料');
export function rules(metadata) {
  if (!Object.hasOwn(metadata, 'exclusive_with')) return [];
  const r = metadata.exclusive_with;
  if (
    !Array.isArray(r) ||
    r.some((t) => typeof t !== 'string' || (t !== '*' && !Object.hasOwn(types, t))) ||
    new Set(r).size !== r.length ||
    (r.includes('*') && r.length !== 1)
  )
    throw Error('组合限制格式错误，请检查 exclusive_with');
  return r;
}
export function conflicts(nodes) {
  const pairs = [];
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i],
        b = nodes[j];
      if (identity(a) === identity(b)) continue;
      if (a.id === b.id) {
        pairs.push({ a, b, reason: a.name + ' 有两个来源或版本，请选择一个' });
        continue;
      }
      const reasons = [];
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        const r = rules(x);
        if (r.includes('*')) reasons.push(x.name + ' 要求单独使用');
        else if (r.includes(y.type)) reasons.push(x.name + ' 不能与其他' + types[y.type] + '同用');
      }
      if (reasons.length) pairs.push({ a, b, reason: reasons.join('，') });
    }
  return pairs;
}
export function abilityRef({ source, id, version, user_revision, definition_digest }) {
  return { source, id, version, user_revision, definition_digest };
}

export function invocation(items, question, project) {
  return { members: items.map(abilityRef), question, project: project ? { name: project, scope: 'current' } : null };
}

function quoted(name) {
  return '「' + name.replace(/[\r\n]+/g, ' ').replaceAll('「', '『').replaceAll('」', '』') + '」';
}

function callInstruction(nodes) {
  const groups = [];
  for (const [type, label] of Object.entries(types)) {
    const names = nodes.filter(n => n.type === type).map(n => quoted(n.name));
    if (names.length) groups.push(label + names.join('、'));
  }
  const list = groups.length > 1 ? groups.slice(0, -1).join('、') + '和' + groups.at(-1) : groups[0];
  return '请调用' + list + '。';
}

export function prompt(nodes, question, project = null) {
  const unique = [...new Map(nodes.map((n) => [identity(n), n])).values()];
  if (!unique.length) throw Error('请先选择能力');
  const issues = conflicts(unique);
  if (issues.length) throw Error(issues.map((p) => p.reason).join('\n'));
  if (unique.filter(lead).length > 1) throw Error('请先选定一位主持者');
  for (const n of unique) {
    if (!Object.hasOwn(types, n.type)) throw Error('无法识别能力类型，请刷新后重试');
    rules(n);
  }
  const lines = [];
  if (project?.name) {
    const suffix = project.name.endsWith('项目') ? '' : '项目';
    lines.push('我要推进' + quoted(project.name) + suffix + '。');
  }
  lines.push(callInstruction(unique));
  if (question?.trim()) lines.push('', question);
  else lines.push('', '请先准备好上下文。如果所选能力要求开场问候，请先和我打个招呼。然后等我的下一步指令。');

  return lines.join('\n');
}
const norm = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .trim();
function score(n, word) {
  const name = norm(n.name),
    id = norm(n.id);
  if (word === name || word === id) return [0, 0];
  if (name.startsWith(word)) return [1, 0];
  if (name.includes(word)) return [2, 0];
  let i = -1,
    first = -1;
  for (const ch of word) {
    i = name.indexOf(ch, i + 1);
    if (i < 0) break;
    if (first < 0) first = i;
  }
  if (i >= 0) return [3, i - first + 1 - word.length];
  if (id.includes(word) || norm(n.description).includes(word)) return [4, 0];
}
export function search(nodes, q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return nodes
    .flatMap((n) => {
      const scores = words.map((w) => score(n, w));
      if (scores.some((v) => !v)) return [];
      return [
        { n, rank: Math.max(0, ...scores.map((s) => s[0])), gap: scores.reduce((a, b) => a + b[1], 0) },
      ];
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.gap - b.gap ||
        a.n.name.localeCompare(b.n.name, 'zh') ||
        identity(a.n).localeCompare(identity(b.n)),
    )
    .map((x) => x.n);
}
export function graph(rows) {
  const nodes = new Map(
    rows.map((n) => [identity(n), { ...n, key: identity(n), out: [], inc: [], unresolved: [] }]),
  );
  const edges = [];
  for (const n of nodes.values()) {
    for (const r of n.references ?? []) {
      if (r.kind === 'file') continue;
      const to = nodes.get(identity(r));
      if (r.error || !to) {
        n.unresolved.push(r);
        continue;
      }
      if (!n.out.includes(to.key)) {
        n.out.push(to.key);
        to.inc.push(n.key);
        edges.push({ source: n.key, target: to.key });
      }
    }
  }
  return { nodes, edges };
}

// Origin is a view over the effective directory. Keep the exact source in every identity.
const sourceLabels = new Map([
  ['system', '系统能力'],
  ['user', '个人能力'],
  ['ksf-abilities', 'KSF 公用能力源'],
]);
export const sourceLabel = (source) => sourceLabels.get(source) ?? source;
const external = (source) => source !== 'system' && source !== 'user';
export function inOrigin(source, origin) {
  if (origin === 'all') return true;
  if (origin === 'external') return external(source);
  return external(source) ? origin === 'source:' + source : origin === source;
}

export function originOptions(nodes, origin, matches = nodes) {
  const sources = new Set(nodes.map((n) => n.source).filter(external));
  // A source removed during refresh must not silently widen a filtered view.
  if (origin.startsWith('source:')) sources.add(origin.slice(7));
  const options = [
    ['all', '全部来源'],
    ['system', '系统能力'],
    ['external', '能力源能力'],
    ['user', '个人能力'],
    ...[...sources]
      .sort((a, b) => sourceLabel(a).localeCompare(sourceLabel(b), 'zh'))
      .map((id) => ['source:' + id, sourceLabel(id)]),
  ];
  // Keep sources with zero matches selectable and keep the parent count distinct from its children.
  const counts = new Map();
  for (const node of matches) {
    const id = external(node.source) ? 'source:' + node.source : node.source;
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (external(node.source)) counts.set('external', (counts.get('external') ?? 0) + 1);
  }
  return options.map(([value, name]) => {
    const count = value === 'all' ? matches.length : (counts.get(value) ?? 0);
    return { value, name, count, label: name + ' · ' + count };
  });
}

export function originGraph(g, origin) {
  if (origin === 'all') return g;
  const nodes = new Map();
  for (const [key, n] of g.nodes) if (inOrigin(n.source, origin)) nodes.set(key, { ...n, inc: [], out: [] });
  const edges = g.edges.filter(({ source, target }) => nodes.has(source) && nodes.has(target));
  for (const { source, target } of edges) {
    nodes.get(source).out.push(target);
    nodes.get(target).inc.push(source);
  }
  return { nodes, edges };
}
