// The navigation slot, including actual SDK controls, is measured in the host.
export function toolbarLayout(actions, budget) {
  const groups = (tools) =>
    [tools.filter((a) => a.id !== 'refresh'), tools.filter((a) => a.id === 'refresh')].filter(
      (g) => g.length,
    );
  function fits(tools, compact, extra = 0) {
    if (!tools.length) return true;
    const size =
      tools.length * (compact ? 56 : 66) +
      (tools.length - 1) * (compact ? 4 : 8) +
      (groups(tools).length > 1 ? (compact ? 8 : 14) : 0);
    return size + extra <= budget;
  }
  const compact = !fits(actions, false);
  if (fits(actions, compact)) return { groups: groups(actions), menu: [], compact };
  const visible = [];
  for (const action of [...actions].sort((a, b) => b.priority - a.priority)) {
    if (fits([...visible, action], true, 38)) visible.push(action);
  }
  return {
    groups: groups(actions.filter((a) => visible.includes(a))),
    menu: actions.filter((a) => !visible.includes(a)),
    compact: true,
  };
}
