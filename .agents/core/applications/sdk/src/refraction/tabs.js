export function mount(motionState) {
  const {
    $,
    abs,
    bell,
    buttons,
    carriage,
    clamp,
    config,
    motion,
    optic,
    press,
    put,
    rowKeys,
    setAttr,
    smooth,
    spring,
    watch,
  } = motionState;
  let tab = 0;
  const tabs = buttons($('#tabs'), config.labels ?? ['全部', '进行中', '已完成'], 'tab', changeTab),
    tabBar = $('#tabs i'),
    tabSpring = carriage(0);
  tabs.forEach((b) => b.setAttribute('role', 'tab'));
  const tabLight = optic(tabBar, 2, 16),
    tabPull = spring(0, 16, 0.72);
  $('#tabs').addEventListener('pointerleave', () => tabPull.to(0));
  tabs.forEach((button, i) => {
    const [hot, down] = press(button);
    button.onpointermove = (e) => {
      const r = button.getBoundingClientRect();
      tabPull.to(clamp((e.clientX - r.left) / r.width - 0.5 + i - tab, -1, 1));
    };
    watch([tabSpring.front, tabSpring.back, tabSpring.bounce, hot, down], () => {
      const amount = bell(tabSpring.pos - i, 0.35);
      put(button, '--underlight', clamp(hot.x * (1 - amount) + 0.6 * down.x));
      const drift = tabSpring.stretch * amount;
      motion(
        button,
        -drift * 1.54,
        -hot.x * 0.69 + 1.65 * down.x + 0.72 * amount * tabSpring.bounce.x - abs(drift) * 1.82,
        1 - down.x * 0.016,
        1 - down.x * 0.025,
      );
    });
  });
  function changeTab(i) {
    if (i !== tab) motionState.rock($('#tabs>i'), -1.9 * Math.sign(i - tab), 302, 23);
    tab = i;
    tabSpring.set(i);
    tabPull.to(0);
    tabs.forEach((b, j) => {
      setAttr(b, 'selected', i === j);
      b.tabIndex = i === j ? 0 : -1;
    });
  }
  rowKeys(tabs, () => tab, changeTab);
  changeTab(0);
  tabSpring.bounce.snap(0);
  watch([tabSpring.front, tabSpring.back, tabSpring.bounce, tabPull], () => {
    tabSpring.step();
    const s = tabSpring,
      d = s.stretch,
      w = 43 + smooth(0, 1, s.pos) * 14 + abs(d) * 82 + s.bounce.x * 6;
    motion(
      tabBar,
      ((0.5 + s.pos - 0.19 * d) * 338) / 3 - w / 2,
      0,
      w / 54,
      1 + abs(d) * 0.29 - 0.32 * s.bounce.x,
    );
    put(tabBar, '--tab-pull', clamp(29 * d + tabPull.x * 13, -22, 22) + 'px');
    tabLight(
      0.55 - d * 0.39 + abs(s.bounce.x) * 0.25 - tabPull.x * 0.12,
      0.73 + abs(d) + abs(tabPull.x) * 0.26,
      54,
      4,
      1 + abs(d) * 0.44,
    );
  });
  return { read: () => tab, write: changeTab };
}
