import {MotionIcon} from '@ksf/sdk/motion-icon';
import React, { useEffect, useState, useMemo, useRef, useSyncExternalStore } from 'react';
import { mountReact } from '@ksf/sdk/react';
import { FileText, Braces, ChevronRight } from 'lucide-react';
import { DefinitionReader } from './DefinitionReader.jsx';
import { AbilityArt } from './AbilityArt.jsx';
import { AbilityToolbar } from './AbilityToolbar.jsx';
import { DirectoryFilters } from './DirectoryFilters.jsx';
import { inspectNode, navigation, startNavigation } from './navigation.js';
import { relationLayers, focusRange } from './focusLayers.js';
import { Kbd } from '@ksf/sdk/kbd';
import { useWindowContext } from '@ksf/sdk/window-context';
import { SearchField } from '@ksf/sdk/search-field';
import { AgentSummonButton } from '@ksf/sdk/codex-chat-button';
import { createCodexChatController } from '@ksf/sdk/codex-chat-controller';
import { Network, Icon, resetCamera } from './Network.jsx';
import {
  abilityRef,
  invocation,
  conflicts,
  rules,
  identity,
  types,
  role,
  lead,
  search,
  graph,
  sourceLabel,
  inOrigin,
  originGraph,
  originOptions,
} from './model.js';
import '@ksf/sdk/theme.css';
import './style.css';

const clearFilters = { q: '', filter: [], origin: 'all' };
const initial = () => ({
  ...clearFilters,
  selected: null,
  overviewKey: null,
  focus: null,
  depth: 1, direction: 'both',
  list: false,
  space: false,
  cam: resetCamera(),
});
const byKey = (nodes) => nodes.map(identity).sort().join('|');
const params = (sdk) => new URLSearchParams(sdk.getSnapshot().search);
const status = { active: '已生效', draft: '草稿', archived: '已归档' };
function Seal({ n }) {
  return <AbilityArt className="ab-seal" type={n.type} size={36} />;
}
function State({ n }) {
  return (
    <span className="ab-state" data-state={n.status}>
      {status[n.status] ?? '不可用'}
    </span>
  );
}
function Kind({ n }) {
  return (
    <span className="ab-kind" data-kind={n.type}>
      <AbilityArt type={n.type} size={18} />
      {types[n.type]}
    </span>
  );
}
function Action({ icon, label, children, ...props }) {
  return (
    <button className="ab-btn" type="button" title={label} aria-label={label} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
function definition(o, n) {
  const r = rules(o.metadata);
  return { ...n, ...abilityRef(o), status: o.metadata.status, name: o.metadata.name, exclusive_with: r };
}
function useDirectory(sdk, revision) {
  const [data, update] = useState({ rows: [], busy: true, issues: [] });
  useEffect(() => {
    let gone = false;
    async function load() {
      update((d) => ({ ...d, busy: true, error: '' }));
      const { rows, issues } = await sdk.call('directory', {});
      if (gone) return;
      const wait = rows.filter((n) => !n.references);
      update({ rows, issues, busy: !!wait.length });
      // Hosts before the relation projection return only summaries. Do not fetch definition bodies.
      if (!wait.length) return;
      const resolved = new Map();
      for (let i = 0; i < wait.length; i += 6) {
        const chunk = await sdk.call('relations', { items: wait.slice(i, i + 6).map(abilityRef) });
        if (gone) return;
        for (const row of chunk) resolved.set(row.key, row);
      }
      update({ rows: rows.map((n) => ({ ...n, ...resolved.get(identity(n)) })), issues, busy: false });
    }
    load().catch((e) => {
      if (!gone) update((d) => ({ ...d, busy: false, error: e.message }));
    });
    return () => {
      gone = true;
    };
  }, [sdk, revision]);
  return data;
}
function createController(sdk) {
  const transport = {
    check: () => sdk.call('chat.check', {}),
    create: (req) => sdk.call('chat.create', req),
    operation: async (operationId) => {
      // Never recreate an unconfirmed operation during recovery.
      try {
        return await sdk.call('chat.operation', { operationId });
      } catch (e) {
        throw Error(e.message);
      }
    },
    openDesktop: (threadId) => sdk.call('chat.open', { threadId }),
  };
  return createCodexChatController({
    client: transport,
    storage: sdk.durableSession,
    storageKey: () => 'abilities-call:' + encodeURIComponent(sdk.surfaceId),
  });
}
function Explorer({ sdk, controller }) {
  const { material, toolbarHost } = sdk.getSnapshot();
  const theme = material.themeMode ?? 'system';
  const [revision, refresh] = useState(0),
    data = useDirectory(sdk, revision);
  const g = useMemo(() => graph(data.rows), [data.rows]);
  const [{ view, past, future }, dispatch] = React.useReducer(navigation, null, () =>
    startNavigation(initial()),
  );
  const [locate, setLocate] = useState(null);
  const { q, filter, origin, selected, focus, list, space, cam } = view;
  const [settings, setDisplay] = useState(() => ({
    spin: true,
    light: false,
    many: true,
    paused: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }));
  const display = { ...settings, space };
  const updateDisplay = ({ space: next, ...changes }) => {
    if (next !== undefined) patch({ space: next });
    if (Object.keys(changes).length) setDisplay((old) => ({ ...old, ...changes }));
  };
  const { spin, light, many, paused } = settings;
  const scoped = useMemo(() => originGraph(g, origin), [g, origin]);
  const matches = useMemo(() => search([...g.nodes.values()], q), [g, q]);
  const sources = useMemo(() => {
    const nodes = [...g.nodes.values()];
    return originOptions(
      nodes,
      origin,
      filter.length ? matches.filter((n) => filter.includes(n.type)) : matches,
    );
  }, [g, origin, matches, filter]);
  const patch = (values) => dispatch({ type: 'patch', values });
  const visit = (values, search = false) => dispatch({ type: 'visit', values, search });
  const viewId = list ? 'list' : space ? 'space' : 'graph';
  const [detail, setDetail] = useState(null),
    [retry, again] = useState(0);
  const [typing, typeText] = useState('');
  const [dropdown, show] = useState(false),
    [index, highlight] = useState(0),
    [composing, compose] = useState(false);
  const [toast, tell] = useState(''),
    [modal, dialog] = useState(null),
    [drafts, setDrafts] = useState({});
  const [members, setMembers] = useState([]),
    [standby, setStandby] = useState([]);
  const [project, setProject] = useState(() => params(sdk).get('project') || ''),
    [projects, setProjects] = useState([]);
  const routedProject = useRef(params(sdk).get('project'));
  const [projectError, setProjectError] = useState('');
  const [expanded, expand] = useState(false);
  const [sort, setSort] = useState(''),
    [reader, setReader] = useState(null);
  const [working, busy] = useState(false),
    lock = useRef(false);
  const root = useRef(),
    input = useRef(),
    results = useRef(),
    lastFocus = useRef(),
    dialogBox = useRef();
  const [panelWidth, setPanelWidth] = useState(0);
  const filterPanelId = React.useId();
  const [filtersPinned, pinFilters] = useState(true);
  const [drawer, setDrawer] = useState(false);
  React.useLayoutEffect(() => {
    const target = root.current;
    const measure = () => setPanelWidth(target.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    measure();
    return () => observer.disconnect();
  }, []);
  const wide = panelWidth >= (selected ? 1080 : 840);
  const filtersOpen = drawer || (wide && filtersPinned);
  const filterName = [
    origin === 'all' ? '' : sources.find((o) => o.value === origin)?.name,
    ...filter.map((t) => types[t]),
  ]
    .filter(Boolean)
    .join('、');
  function toggleFilters() {
    show(false);
    if (drawer) setDrawer(false);
    else if (wide) pinFilters(!filtersPinned);
    else setDrawer(true);
  }
  const { commands } = useWindowContext();
  const [shortcut, setShortcut] = useState('');
  React.useLayoutEffect(() => {
    if (!commands) return;
    const id = 'abilities.find';
    const command = commands.register({
      id,
      label: '搜索能力',
      shortcut: 'Primary+F',
      allowEditable: true,
      execute: () => {
        if (input.current && !input.current.disabled) {
          input.current.focus();
          input.current.select();
          show(true);
        }
      },
    });
    setShortcut(commands.describe(id)?.displayShortcut ?? '');
    return () => command.dispose();
  }, [commands]);
  // The host allocates the remaining toolbar width after overflow and navigation.
  const [placeholder, setPlaceholder] = useState('搜索能力');
  useEffect(() => {
    if (!input.current) return;
    const observer = new ResizeObserver(
      ([
        {
          contentRect: { width },
        },
      ]) => {
        setPlaceholder(width >= 62 ? '搜索能力' : width >= 32 ? '搜索' : '');
      },
    );
    observer.observe(input.current);
    return () => observer.disconnect();
  }, [toolbarHost]);
  const current = g.nodes.get(selected),
    center = scoped.nodes.get(focus);
  const anchor = center || scoped.nodes.get(view.overviewKey || selected);
  const direction = center ? view.direction : 'both';
  const tree = useMemo(() => relationLayers(scoped.nodes, anchor?.key, direction), [scoped, anchor, direction]);
  const range = useMemo(() => focusRange(tree, center ? view.depth : 1), [tree, center, view.depth]);
  function changeRelations(nextDirection, depth) {
    if (!anchor || depth == null) return;
    const next = nextDirection === direction ? tree : relationLayers(scoped.nodes, anchor.key, nextDirection);
    const visible = focusRange(next, depth);
    if (direction === nextDirection && visible.depth === range.depth) return;
    setLocate(null);
    // Remember the requested depth when one of the directions runs out early.
    const keep = selected && next.distance.get(selected) <= visible.depth;
    visit({
      focus: anchor.key,
      overviewKey: null,
      depth,
      direction: nextDirection,
      selected: panelWidth < 740 ? null : keep ? selected : selected ? anchor.key : null,
      cam: resetCamera(),
    });
  }
  const ranked = useMemo(
    () => matches.map((n) => scoped.nodes.get(n.key)).filter(Boolean),
    [scoped, matches],
  );
  const hits = ranked.filter((n) => !filter.length || filter.includes(n.type));
  const chat = useSyncExternalStore(controller.subscribe, controller.getSnapshot).entries.window;
  const projectValid = !project || projects.includes(project);
  const selectedObject = detail?.key === selected ? detail : null;
  const draft = (ns) => drafts[byKey(ns)] ?? '';
  function writeDraft(ns, s) {
    setDrafts((old) => ({ ...old, [byKey(ns)]: s }));
  }
  const refreshNow = () => refresh((v) => v + 1);
  const read = async (n) => {
    const res = await sdk.call('readObject', { type: n.type, ref: n.id + '@' + n.version, source: n.source });
    const o = res.data.object;
    if (identity(o) !== n.key) throw Error('来源或版本已变化，请刷新后重新选择');
    return { o, errors: res.errors ?? [], key: n.key };
  };
  useEffect(() => {
    let gone = false;
    sdk
      .call('projects', {})
      .then((a) => {
        if (!gone) {
          setProjects(a);
          setProjectError('');
        }
      })
      .catch((e) => {
        if (!gone) setProjectError(e.message);
      });
    return () => {
      gone = true;
    };
  }, [sdk, revision]);
  useEffect(() => {
    let gone = false;
    if (!current) {
      setDetail(null);
      return;
    }
    read(current)
      .then((d) => {
        if (!gone) setDetail(d);
      })
      .catch((e) => {
        if (!gone) setDetail({ key: current.key, error: e.message });
      });
    return () => {
      gone = true;
    };
  }, [selected, revision, retry]);
  useEffect(() => {
    if (data.busy || data.error) return;
    const valid = (v) => (!v.selected || g.nodes.has(v.selected)) && (!v.focus || g.nodes.has(v.focus))
      && (!v.overviewKey || g.nodes.has(v.overviewKey));
    if (!valid(view) || (focus && !center)) {
      tell('原能力已变化，请重新选择');
      dispatch({ type: 'reset', view: { ...view, selected: null, overviewKey: null, focus: null, depth: 1, direction: 'both' } });
    } else if (!past.every(valid) || !future.every(valid)) dispatch({ type: 'reset', view });
  }, [data]);
  useEffect(() => {
    function route() {
      const p = params(sdk),
        ref = p.get('ref'),
        path = p.get('path'),
        source = p.get('source');
      const incomingProject = p.get('project');
      if (incomingProject && incomingProject !== routedProject.current) setProject(incomingProject);
      routedProject.current = incomingProject;
      if ((!ref && !path) || data.busy || data.error) return;
      const match = [...g.nodes.values()].find((n) =>
        ref
          ? [n.id, n.id + '@' + n.version].includes(ref) &&
            (!source || source === 'effective' || source === n.source)
          : n.path === path,
      );
      if (match) {
        visit({ ...initial(), selected: match.key });
        setLocate(match.key);
      } else tell('该能力不在当前目录中，请检查来源或版本');
      sdk.navigate({ ref: null, path: null, type: null, source: null }, true);
    }
    route();
    return sdk.subscribe(route);
  }, [g, data.busy, data.error, sdk]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => tell(''), 4200);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (dropdown) results.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  }, [index, dropdown]);
  useEffect(() => {
    if (!modal) return;
    const prev = document.activeElement;
    const el = dialogBox.current;
    el?.querySelector('select,textarea,button')?.focus();
    return () => {
      if (prev?.isConnected) prev.focus();
    };
  }, [modal]);
  useEffect(() => {
    controller.restore('window');
    return sdk.onBeforeClose(async () => {
      if (controller.getSnapshot().entries.window?.busy) return false;
      await controller.flush();
      return true;
    });
  }, []);
  function choose(key, inspect = false) {
    expand(false);
    show(false);
    if (!key) {
      visit({ selected: null, overviewKey: null });
      lastFocus.current?.focus?.();
      return;
    }
    lastFocus.current = document.activeElement;
    if (!scoped.nodes.has(key) && g.nodes.has(key)) {
      visit({ ...clearFilters, selected: key, overviewKey: null, focus: key, depth: 1, direction: 'both', list: false, cam: resetCamera() });
      setLocate(key);
      return;
    }
    if (inspect && !list) {
      setLocate(null);
      visit(inspectNode(view, key));
      return;
    }
    const outside = center && !range.keys.includes(key);
    if (outside) {
      visit({ selected: key, focus: key, depth: 1, direction: 'both', cam: resetCamera(), list: false });
    } else visit({ selected: key, overviewKey: null });
    setLocate(key);
  }
  function focusOn(key) {
    setLocate(null);
    const keepRange = !list && !!center;
    visit({
      focus: key,
      overviewKey: null,
      selected: root.current.clientWidth < 740 ? null : key,
      depth: keepRange ? view.depth : 1,
      direction: keepRange ? direction : 'both',
      list: false,
      cam: resetCamera(),
    });
  }
  function returnToMap() {
    setLocate(null);
    show(false);
    visit({ focus: null, overviewKey: null, selected: null, depth: 1, direction: 'both', cam: resetCamera() });
  }
  function travel(type) {
    const target = type === 'back' ? past.at(-1) : future[0];
    if (!target) return;
    show(false);
    highlight(0);
    setLocate(target.selected || target.focus);
    dispatch({ type });
  }
  function resetFilters() {
    show(false);
    query(clearFilters);
  }
  function query(values) {
    setLocate(null);
    const next = { ...view, ...values };
    const keep =
      current &&
      inOrigin(current.source, next.origin) &&
      (!next.filter.length || next.filter.includes(current.type)) &&
      search([current], next.q).length;
    visit(
      { ...values, focus: null, overviewKey: null, depth: 1, direction: 'both', selected: keep ? selected : null, cam: resetCamera() },
      Object.keys(values).length === 1 && 'q' in values,
    );
    highlight(0);
  }
  function keydown(e) {
    if (reader || drawer || e.defaultPrevented || e.nativeEvent.isComposing || composing) return;
    if (modal && e.key === 'Tab') {
      const controls = [...dialogBox.current.querySelectorAll('button:not(:disabled),select,textarea,input')];
      if (e.shiftKey && document.activeElement === controls[0]) {
        e.preventDefault();
        controls.at(-1)?.focus();
      }
      if (!e.shiftKey && document.activeElement === controls.at(-1)) {
        e.preventDefault();
        controls[0]?.focus();
      }
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (modal) dialog(null);
      else if (dropdown) {
        // A search input also clears itself on Escape unless we cancel the native action.
        e.preventDefault();
        show(false);
        dispatch({ type: 'endSearch' });
      } else choose(null);
    }
    if (
      !modal &&
      !e.target.closest('textarea,[contenteditable=true]') &&
      (e.metaKey || e.ctrlKey) &&
      e.key.toLowerCase() === 'f'
    ) {
      e.preventDefault();
      input.current.focus();
      input.current.select();
      show(true);
    }
    if (e.target !== input.current) return;
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      show(true);
      highlight((i) => Math.max(0, Math.min(hits.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))));
    }
  }
  async function run(task) {
    if (lock.current) {
      tell('正在核对上次选择，请稍候');
      return;
    }
    lock.current = true;
    tell('');
    busy(true);
    try {
      await task();
    } catch (e) {
      tell(e.message);
    } finally {
      lock.current = false;
      busy(false);
    }
  }
  async function resolve(ns) {
    if (data.error) throw Error('无法核对当前目录，请先刷新');
    const items = [];
    for (const n of ns) {
      const { o, errors } = await read(n);
      if (o.metadata.status !== 'active' || errors.length)
        throw Error(n.name + ' 暂不可调用，' + (errors[0]?.message ?? '请检查状态'));
      const old =
        n.definition_digest ?? (selectedObject?.key === n.key && selectedObject.o?.definition_digest);
      if (old && o.definition_digest !== old)
        throw Error(n.name + ' 定义已更新，请刷新后重新选择或移出再添加');
      items.push(definition(o, n));
    }
    const problems = conflicts(items);
    if (problems.length) throw Error(problems.map((p) => p.reason).join('，'));
    return items;
  }
  function add(n, switching = false) {
    return run(async () => {
      if (members.some((m) => m.key === n.key)) {
        tell('已在本次组合中');
        return;
      }
      const [item] = await resolve([n]);
      const issues = conflicts([...members, item]);
      const oldLead = members.find(lead);
      const others = standby.filter((x) => x.key !== item.key);
      if (lead(item) && oldLead && !issues.length && !switching) {
        setStandby([...others, item]);
        tell(oldLead.name + ' 继续主持，点击备选可切换');
        return;
      }
      const remove = members.filter(
        (a) => issues.some((p) => p.a === a || p.b === a) || (lead(item) && lead(a)),
      );
      const next = [...members.filter((a) => !remove.includes(a)), item];
      const apply = async () => {
        const valid = await resolve(next);
        setMembers(valid);
        setStandby([...others, ...remove.filter(lead)]);
        if (lead(item) && oldLead) tell('已切换为' + item.name + '主持');
        dialog(null);
      };
      if (issues.length) {
        dialog({
          title: '调整本次组合',
          body:
            issues.map((p) => p.reason).join('\n') +
            '\n将移出 ' +
            remove.map((a) => a.name).join('、') +
            '\n本次使用 ' +
            next.map((a) => a.name).join('、'),
          confirm: rules(item).includes('*') ? '仅用它' : '改用' + item.name,
          apply,
        });
      } else await apply();
    });
  }
  function copy(ns) {
    return run(async () => {
      const items = await resolve(ns);
      const text = await sdk.call('copy', invocation(items, draft(ns), project));
      try {
        await navigator.clipboard.writeText(text);
        tell('已复制，可粘贴到已有对话');
      } catch {
        dialog({ title: '请手动复制提示词', text });
      }
    });
  }
  async function prepareRequest(ns) {
    const request = invocation(await resolve(ns), draft(ns), project);
    const text = await sdk.call('prepare', request);
    return { ...request, text };
  }
  function summon(ns, label = '召唤 Agent', compact = false) {
    return (
      <AgentSummonButton
        controller={controller}
        contextKey="window"
        size="m"
        presentation={compact ? 'icon' : 'label'}
        label={label}
        contextSummary={'用' + ns.map((n) => n.name).join('、') + '新建对话'}
        disabled={working || !!data.error || ns.some((n) => n.status !== 'active')}
        beforeActivate={() => {
          if (chat?.status === 'unknown') return true;
          show(false);
          dialog({ title: '召唤 Agent', ns });
          return false;
        }}
        prepare={() => prepareRequest(ns)}
      />
    );
  }
  function projectSelect() {
    return (
      <select
        aria-label="关联项目（可选）"
        value={project}
        onChange={(e) => setProject(e.target.value)}
      >
        <option value="">不关联项目</option>
        {!projectValid && <option disabled value={project}>{project}（暂不可用）</option>}
        {projects.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    );
  }
  function remove(key) {
    tell('');
    setStandby((old) => old.filter((m) => m.key !== key));
    const next = members.filter((m) => m.key !== key);
    setMembers(next);
    if (!next.length) {
      setStandby([]);
      expand(false);
    }
  }
  function column(field, label) {
    const on = sort === field || sort === '-' + field;
    return (
      <button
        className="ab-column"
        onClick={() => setSort(sort === field ? '-' + field : sort === '-' + field ? '' : field)}
        title={on ? '切换排序' : '按' + label + '排序'}
        aria-pressed={on}
      >
        {label}
        <Icon
          size={13}
          name={on ? 'down' : 'sort'}
          style={{ transform: sort === '-' + field ? 'rotate(180deg)' : '' }}
        />
      </button>
    );
  }
  function rows(pop = false) {
    if (!pop && hits.length) {
      const ordered = sort
        ? hits.slice().sort((a, b) => {
            const key = sort.replace('-', '');
            const delta =
              key === 'links'
                ? b.inc.length + b.out.length - a.inc.length - a.out.length
                : (a[key] ?? '').localeCompare(b[key] ?? '', 'zh');
            return sort.startsWith('-') ? -delta : delta;
          })
        : hits;
      return (
        <>
          <div className="ab-colheads">
            {column('name', '能力名称')}
            <span>用途</span>
            {column('status', '状态与来源')}
            {column('links', '关联')}
            <span>操作</span>
          </div>
          {ordered.map((n) => {
            const added = [...members, ...standby].some((m) => m.key === n.key);
            return (
              <div key={n.key} className="ab-record" aria-current={n.key === selected} data-kind={n.type}>
                <button
                  className="ab-open"
                  onClick={() => choose(n.key)}
                  aria-label={'查看' + n.name}
                  title={n.id + '@' + n.version}
                >
                  <span className="ab-identity">
                    <Seal n={n} />
                    <span>
                      <strong>{n.name}</strong>
                      <small>
                        {types[n.type]}　v{n.version}
                      </small>
                    </span>
                  </span>
                  <span className="ab-purpose" title={n.description}>
                    {n.description || '暂无用途说明'}
                  </span>
                  <span className="ab-origin">
                    <State n={n} />
                    <small>{sourceLabel(n.source)}</small>
                  </span>
                  <span
                    className="ab-counts"
                    title={origin === 'all' ? '引用 / 被引用' : '仅统计当前来源范围内的引用'}
                  >
                    {data.busy ? (
                      '…'
                    ) : (
                      <>
                        <span>
                          引用 <b>{n.out.length}</b>
                        </span>
                        <span>
                          被引用 <b>{n.inc.length}</b>
                        </span>
                      </>
                    )}
                  </span>
                </button>
                <div className="ab-row-actions">
                  <Action icon="focus" label={'聚焦' + n.name} onClick={() => focusOn(n.key)} />
                  {n.status === 'active' && (
                    <>
                      <Action
                        icon={added ? 'check' : 'plus'}
                        label={(added ? '移出组合 ' : '加入组合 ') + n.name}
                        disabled={working}
                        onClick={() => (added ? remove(n.key) : add(n))}
                      />
                      {summon([n], members.length ? '仅用此项' : '召唤 Agent', true)}
                    </>
                  )}
                  {n.status !== 'active' && (
                    <Action icon="right" label={'打开' + n.name + '详情'} onClick={() => choose(n.key)} />
                  )}
                </div>
              </div>
            );
          })}
        </>
      );
    }
    return hits.length ? (
      hits.map((n, i) => (
        <div key={n.key} className="ab-row" aria-current={pop ? i === index : n.key === selected}>
          <button className="ab-result" onClick={() => choose(n.key)}>
            <Kind n={n} />
            <span>
              <strong>{n.name}</strong>
              <small>{n.description}</small>
              <small>
                {n.status !== 'active' && (status[n.status] ?? '不可用') + ' · '}
                {sourceLabel(n.source)} · {n.id}@{n.version}
              </small>
            </span>
          </button>
          {members.length > 0 && (
            <Action
              label={'加入组合 ' + n.name}
              icon="plus"
              disabled={working || n.status !== 'active'}
              onClick={() => add(n)}
            />
          )}
          {summon([n], members.length ? '仅用此项' : '召唤 Agent', true)}
        </div>
      ))
    ) : (
      <div className="ab-empty">
        当前条件下没有结果<Action onClick={resetFilters}>清除条件</Action>
      </div>
    );
  }
  function details(n) {
    const o = selectedObject?.o;
    const r = o?.metadata.exclusive_with;
    const added = [...members, ...standby].some((m) => m.key === n.key);
    const available = n.status === 'active';
    return (
      <aside className="ab-detail" aria-label="能力详情" data-kind={n.type}>
        <div className="ab-summary">
          <div className="ab-title">
            <Seal n={n} />
            <div>
              <h2>{n.name}</h2>
              <div className="ab-meta">
                {types[n.type]} <span>v{n.version}</span>
                <State n={n} />
              </div>
            </div>
            <button
              className="ab-dismiss"
              title="关闭详情"
              aria-label="关闭详情"
              onClick={() => !list && !focus && panelWidth < 740 ? focusOn(n.key) : choose(null)}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
          {available && (
            <div className="ab-launch">
              {summon([n], members.length ? '仅召唤此能力' : '召唤 Agent')}
              <Action icon="copy" disabled={working || !!data.error} onClick={() => copy([n])}>
                复制提示词
              </Action>
              <Action
                icon={added ? 'check' : 'plus'}
                disabled={working || (!added && !!data.error)}
                aria-pressed={added}
                label={added ? '移出组合' : '加入组合'}
                onClick={() => (added ? remove(n.key) : add(n))}
              >
                {added ? '已加入组合' : '加入组合'}
              </Action>
            </div>
          )}
        </div>
        <div className="ab-scroll" key={n.key}>
          {!available && (
            <p className="ab-note">
              当前为{status[n.status] ?? '不可用状态'}，可查看定义和引用。仅已生效的能力可调用。
            </p>
          )}
          <p className="ab-description">{n.description || '暂无用途说明'}</p>
          {r !== undefined && (
            <p className="ab-note">
              {!Array.isArray(r)
                ? '限制格式错误'
                : r.includes('*')
                  ? '完全独立使用'
                  : r.length
                    ? '不能同用 · ' + r.map((k) => types[k]).join('、')
                    : '未限制组合'}
            </p>
          )}
          {selectedObject?.error && (
            <p>
              {selectedObject.error}
              <Action onClick={() => again((v) => v + 1)}>重试</Action>
            </p>
          )}
          {selectedObject?.errors?.map((e, i) => (
            <p className="ab-note" key={i}>
              {e.message}
            </p>
          ))}
          {!selectedObject?.error && (
            <div className="ab-doc-links" aria-busy={!o}>
              <button disabled={!o} onClick={() => setReader({ object: o, initial: 'body' })}>
                <FileText size={17} />完整定义<ChevronRight size={15} />
              </button>
              <button disabled={!o} onClick={() => setReader({ object: o, initial: 'metadata' })}>
                <Braces size={17} />元数据<ChevronRight size={15} />
              </button>
            </div>
          )}
          <div className="ab-id">
            来源　{sourceLabel(n.source)}
            {sourceLabel(n.source) !== n.source && ' · ' + n.source}
            <br />
            {n.id}@{n.version}
          </div>
        </div>
      </aside>
    );
  }
  function mode(next) {
    show(false);
    const nextSpace = next === 'space';
    visit({ list: next === 'list', space: next === 'list' ? space : nextSpace });
    if (nextSpace && !space) updateDisplay({ spin: !paused && !center && !current });
  }
  const actions = [];
  function action(id, label, art, priority, onAction, pressed, busy = false) {
    actions.push({
      id,
      label,
      art,
      priority,
      pressed,
      busy,
      disabled: !!modal,
      onAction: () => {
        show(false);
        onAction();
      },
    });
  }
  if (!list) {
    if (space)
      action(
        'orbit',
        '自动环绕',
        'orbit',
        55,
        () => updateDisplay(spin && !paused ? { spin: false } : { spin: true, paused: false }),
        spin && !paused,
      );
    action('motion', paused ? '继续动效' : '暂停动效', paused ? 'play' : 'pause', 60, () =>
      updateDisplay({ paused: !paused }),
    );
    action('labels', '更多名称', 'labels', 50, () => updateDisplay({ many: !many }), many);
    action('theme', light ? '深色图谱' : '浅色图谱', light ? 'moon' : 'sun', 40, () =>
      updateDisplay({ light: !light }),
    );
  }
  action('refresh', '刷新', 'refresh', 80, refreshNow, undefined, data.busy);
  return (
    <div
      className="ab-shell ksf-sdk-surface"
      data-motion={paused ? 'off' : 'on'}
      data-ksf-theme={theme}
      ref={root}
      onKeyDown={keydown}
      onPointerDown={(e) => {
        if (!e.target.closest('.ab-find, .ab-popup')) show(false);
      }}
    >
      <AbilityToolbar
        filtersOpen={filtersOpen}
        filterPanelId={filterPanelId}
        filterName={filterName}
        filterCount={hits.length}
        toggleFilters={toggleFilters}
        view={viewId}
        onView={mode}
        actions={actions}
        theme={theme}
        disabled={!!modal || !!reader}
        back={past.length ? () => travel('back') : null}
        forward={future.length ? () => travel('forward') : null}
      >
        <div className="ab-find" role="search">
          <SearchField
            ref={input}
            aria-label="搜索能力"
            placeholder={placeholder}
            title="搜索名称、用途或 ID (⌘ / Ctrl + F)"
            disabled={!!modal || drawer}
            clearable
            searchPosition="start"
            searchLabel="聚焦搜索"
            searchAction={<MotionIcon name="search" size={17} />}
            suffix={shortcut && !q && !composing ? <Kbd>{shortcut}</Kbd> : undefined}
            onBlur={() => dispatch({ type: 'endSearch' })}
            value={composing ? typing : q}
            onCompositionStart={(e) => {
              typeText(e.currentTarget.value);
              compose(true);
            }}
            onCompositionEnd={(e) => {
              compose(false);
              query({ q: e.currentTarget.value });
              show(!!e.currentTarget.value);
            }}
            onValueChange={(value) => {
              if (composing) typeText(value);
              else {
                query({ q: value });
                show(!!value);
              }
            }}
            onSearch={() => {
              if (composing) return;
              if (dropdown && hits[index]) choose(hits[index].key);
              else {
                input.current?.focus();
                show(true);
              }
            }}
            onFocus={() => q && show(true)}
            onClick={() => q && show(true)}
          />
        </div>
      </AbilityToolbar>
      {dropdown && (
        <div className="ab-popup" ref={results}>
          <div className="ab-results-head">
            <small>找到 {hits.length} 项</small>
            <button
              onClick={() => {
                show(false);
                visit({ list: false });
              }}
            >
              查看图谱
            </button>
          </div>
          {rows(true)}
        </div>
      )}
      {(data.error || data.issues.length > 0) && (
        <div className="ab-note">
          {data.error || '有来源未完整读取 · ' + data.issues[0]} <button onClick={refreshNow}>重试</button>
        </div>
      )}
      <div className="ab-body">
        <DirectoryFilters
          id={filterPanelId}
          pinned={wide && filtersPinned}
          theme={theme}
          partial={!!data.error || !!data.issues.length}
          drawer={drawer}
          onClose={() => setDrawer(false)}
          origin={origin}
          sources={sources}
          filter={filter}
          ranked={ranked}
          count={hits.length}
          busy={data.busy}
          hasQuery={!!q}
          onChange={(values) => {
            show(false);
            query(values);
          }}
          reset={resetFilters}
        />
        <main>
          {list ? (
            <div className="ab-list" key={origin + '|' + q + '|' + filter.join(',')}>
              {rows()}
            </div>
          ) : data.busy && !g.nodes.size ? (
            <div className="ab-empty">正在读取能力目录…</div>
          ) : (
            <Network
              focusOn={focusOn}
              busy={data.busy}
              graph={scoped}
              hits={hits}
              display={display}
              updateDisplay={updateDisplay}
              selected={selected}
              focus={center?.key}
              requestedDepth={center ? view.depth : 1}
              changeRelations={changeRelations}
              overview={returnToMap}
              range={range}
              tree={tree}
              choose={(key) => choose(key, true)}
              cam={cam}
              move={(cam) => patch({ cam })}
              picked={members.map((x) => x.key)}
              locate={locate}
              onLocated={() => setLocate(null)}
              clear={resetFilters}
            />
          )}
        </main>
        {current && details(current)}
      </div>
      {members.length > 0 && (
        <footer data-expanded={expanded}>
          <button className="ab-fold" onClick={() => expand(!expanded)}>
            {expanded
              ? '收起组合'
              : '组合 · ' + members.length + (standby.length ? ' / 备选 ' + standby.length : '')}
          </button>
          <div className="ab-tags">
            {members.map((n) => (
              <span key={n.key} data-kind={n.type}>
                <button onClick={() => choose(n.key)}>
                  <AbilityArt type={n.type} size={16} />
                  {role(n)} · {n.name}
                </button>
                <button aria-label={'移除' + n.name} disabled={working} onClick={() => remove(n.key)}>
                  <Icon name="close" size={14} />
                </button>
              </span>
            ))}
            {standby.map((n) => (
              <span className="ab-standby" key={n.key}>
                <button title="切换主持者" disabled={working} onClick={() => add(n, true)}>
                  <AbilityArt type={n.type} size={16} />
                  备选 · {n.name}
                </button>
                <button
                  aria-label={'移除备选' + n.name}
                  onClick={() => setStandby(standby.filter((x) => x !== n))}
                >
                  <Icon name="close" size={14} />
                </button>
              </span>
            ))}
          </div>
          <div className="ab-flex">
            <button
              className="ab-text"
              disabled={working}
              onClick={() => {
                tell('');
                setMembers([]);
                setStandby([]);
                expand(false);
              }}
            >
              清空
            </button>
            <Action icon="copy" label="复制组合提示词" disabled={working || !!data.error} onClick={() => copy(members)}>
              复制提示词
            </Action>
            {summon(members, '召唤组合')}
          </div>
        </footer>
      )}
      {chat?.message && (
        <div className="ab-status" role="status">
          {chat.status === 'opened' ? '请求已受理，采用情况待确认' : chat.message}
          {chat.status === 'opened' && (
            <button className="ab-text" onClick={() => controller.openLast('window')}>
              查看对话
            </button>
          )}
          {chat.status === 'unknown' && (
            <button
              className="ab-text"
              onClick={() =>
                controller.launch('window', () => {
                  throw Error('请核对上次操作');
                })
              }
            >
              核对原操作
            </button>
          )}
        </div>
      )}
      {reader && <DefinitionReader {...reader} close={() => setReader(null)} />}
      {modal && (
        <div
          className="ab-curtain"
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog(null);
          }}
        >
          <div role="dialog" aria-modal="true" aria-label={modal.title} ref={dialogBox} className="ab-dialog">
            <h2>{modal.title}</h2>
            {modal.ns && (
              <>
                <div className="ab-invited">
                  {modal.ns.map(n => <span key={n.key}><AbilityArt type={n.type} size={18} />{n.name}<small>{role(n)}</small></span>)}
                </div>
                <label>关联项目（可选）{projectSelect()}</label>
                {!!projectError && (
                  <p>
                    {projectError}
                    <button onClick={refreshNow}>重试</button>
                  </p>
                )}
                <label>
                  问题（可选）
                  <textarea
                    placeholder="描述你想解决的问题，也可以在新对话里继续…"
                    value={draft(modal.ns)}
                    onChange={(e) => writeDraft(modal.ns, e.target.value)}
                  />
                </label>
              </>
            )}
            {modal.text && <textarea readOnly onFocus={(e) => e.target.select()} value={modal.text} />}
            {modal.body && <p>{modal.body}</p>}
            <div className="ab-flex">
              <Action onClick={() => dialog(null)}>{modal.text ? '关闭' : '取消'}</Action>
              <span className="grow" />
              {modal.ns && (
                <>
                  <Action icon="copy" onClick={() => copy(modal.ns)}>
                    复制提示词
                  </Action>
                  <button
                    className="ab-btn ab-primary"
                    disabled={!projectValid || working || chat?.busy || chat?.status === 'unknown'}
                    onClick={() => {
                      const ns = modal.ns;
                      dialog(null);
                      controller.launch('window', () => prepareRequest(ns));
                    }}
                  >
                    新建对话
                  </button>
                </>
              )}
              {modal.confirm && (
                <button className="ab-btn ab-primary" disabled={working} onClick={() => run(modal.apply)}>
                  {modal.confirm}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div role="status" className="ab-toast" onClick={() => tell('')}>
          {toast}
        </div>
      )}
    </div>
  );
}
export function start(container, sdk) {
  const controller = createController(sdk);
  const root = mountReact(() => <Explorer sdk={sdk} controller={controller} />, container, sdk);
  return {
    dispose() {
      root.dispose();
      controller.dispose();
    },
  };
}
