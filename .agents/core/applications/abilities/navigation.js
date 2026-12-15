// A visit records only the browsing context, never drafts, selections for an
// Agent call, animation preferences, or the path of a pointer on the canvas.
export function startNavigation(view) {
  return { past: [], view, future: [], typing: false };
}

// The overview highlights the first selection without switching to a layered
// layout. Keep that anchor when inspecting neighbours, including on Back.
export function inspectNode(view, key) {
  if (view.focus) return { selected: key };
  const overviewKey = key ? view.overviewKey || view.selected || null : null;
  return { selected: key, overviewKey };
}

function sameVisit(a, b) {
  return (
    ['selected', 'focus', 'overviewKey', 'depth', 'direction', 'origin', 'q', 'space', 'list'].every((k) => a[k] === b[k]) &&
    a.filter.length === b.filter.length &&
    a.filter.every((t) => b.filter.includes(t))
  );
}
export function navigation(state, action) {
  const { past, view, future } = state;
  switch (action.type) {
    case 'reset':
      return startNavigation(action.view);
    case 'patch':
      return { ...state, view: { ...view, ...action.values } };
    case 'endSearch':
      return state.typing ? { ...state, typing: false } : state;
    case 'back':
      return past.length
        ? {
            past: past.slice(0, -1),
            view: past.at(-1),
            future: [view, ...future],
            typing: false,
          }
        : state;
    case 'forward':
      return future.length
        ? {
            past: [...past, view],
            view: future[0],
            future: future.slice(1),
            typing: false,
          }
        : state;
    case 'visit': {
      const next = { ...view, ...action.values };
      if (sameVisit(next, view)) return state;
      const combine = state.typing && action.search;
      if (combine && sameVisit(next, past.at(-1))) {
        return { ...state, view: next, past: past.slice(0, -1), typing: false };
      }
      return {
        view: next,
        past: combine ? past : [...past.slice(-99), view],
        future: [],
        typing: !!action.search,
      };
    }
    default:
      return state;
  }
}
