/**
 * Page composition only. Entries, examples, capabilities and availability
 * come from the SDK. A row keeps comparable controls together. An isolated
 * id reserves the whole line for a larger or especially tall demonstration.
 */
const sections: Record<string, [string, ...string[]][]> = {
  foundation: [
    ['颜色、排版与图标', 'FND-01', 'FND-02 FND-03'],
    ['提示与动效', 'FND-04 FND-05'],
  ],
  layout: [
    ['排列与分栏', 'LAY-01 LAY-02', 'LAY-03'],
    ['滚动与吸附', 'LAY-04 LAY-11'],
    ['分隔与间距', 'LAY-05 LAY-10'],
    ['内容编排', 'LAY-07', 'LAY-08'],
    ['应用结构', 'LAY-09 LAY-13', 'LAY-12'],
  ],
  actions: [
    ['常用操作', 'ACT-01 ACT-03', 'ACT-02 ACT-09 ACT-10', 'ACT-04'],
    ['菜单与工具栏', 'ACT-05 ACT-08', 'ACT-06', 'ACT-07', 'ACT-11'],
    ['确认与撤销', 'ACT-14 ACT-18', 'ACT-12 ACT-17'],
    ['状态切换', 'ACT-13 ACT-19 ACT-21', 'ACT-15 ACT-20'],
    ['生成与调用', 'ACT-16 ACT-22 ACT-23'],
  ],
  ai: [
    ['AI SDK · 模型调用', 'AI-05 AI-06', 'AI-07', 'AI-09', 'AI-10 AI-11', 'AI-13 AI-12', 'AI-08'],
    ['输入与模型', 'INP-31', 'INP-37 FDB-11', 'INP-33 INP-20', 'AI-03'],
    ['资料与记忆', 'DSP-23', 'DSP-43', 'DSP-44', 'DSP-45'],
    ['生成与改写', 'AI-01 FDB-10', 'DSP-42', 'AI-04', 'DSP-20'],
    ['工具执行', 'AI-02 NAV-11', 'NAV-15', 'NAV-17', 'NAV-21'],
    ['会话管理', 'NAV-20', 'NAV-22', 'NAV-19'],
    ['业务流程', 'INP-40 NAV-16', 'NAV-14 NAV-18'],
  ],
  inputs: [
    ['文本输入', 'INP-01 INP-02', 'INP-03 INP-29 INP-19', 'INP-22 INP-30 INP-26'],
    ['基础选择', 'INP-05 INP-06', 'INP-07 INP-15', 'INP-08 INP-09'],
    ['多级选择', 'INP-23 INP-24', 'INP-25'],
    ['数值与刻度', 'INP-04 INP-10', 'INP-17 INP-13', 'INP-18', 'INP-16 INP-34', 'INP-36'],
    ['文件与图像', 'INP-14 INP-21', 'INP-35', 'INP-38'],
    ['业务输入', 'INP-32 INP-45', 'INP-42 INP-41', 'INP-46'],
  ],
  dates: [
    ['日期选择', 'INP-11 INP-12 INP-28'],
    ['日程安排', 'INP-39', 'INP-43', 'INP-44'],
  ],
  forms: [
    ['填写与分组', 'FRM-01', 'FRM-02', 'FRM-04'],
    ['校验与提交', 'FRM-03 FRM-05'],
  ],
  navigation: [
    ['页面切换', 'NAV-01 NAV-02', 'NAV-04', 'NAV-13'],
    ['目录与查找', 'NAV-03 NAV-06', 'NAV-07'],
    ['账号与团队', 'NAV-12', 'NAV-10'],
  ],
  display: [
    ['结构化数据', 'DSP-03', 'DSP-02 DSP-04', 'DSP-05'],
    ['内容组织', 'DSP-01 DSP-11', 'DSP-14'],
    ['标识与身份', 'DSP-06 DSP-07', 'DSP-08 DSP-18', 'DSP-24 DSP-25'],
    ['指标与趋势', 'DSP-10', 'DSP-32 DSP-33', 'DSP-29', 'DSP-30 DSP-34'],
    ['卡片与阅读', 'DSP-17 DSP-27', 'DSP-26', 'DSP-40', 'DSP-41'],
    ['票据', 'DSP-31', 'DSP-46'],
  ],
  media: [
    ['浏览与预览', 'DSP-09 DSP-15', 'DSP-16', 'DSP-19 OVR-05'],
    ['选片与构图', 'DSP-28', 'DSP-47', 'DSP-35', 'DSP-36'],
    ['播放与剪辑', 'DSP-39', 'DSP-37', 'DSP-38'],
  ],
  feedback: [
    ['消息提示', 'FDB-02 FDB-09', 'FDB-01'],
    ['进度与等待', 'FDB-03 FDB-05', 'FDB-04 FDB-13', 'FDB-08', 'FDB-12'],
    ['结果与评价', 'FDB-06', 'FDB-07 FDB-14', 'FDB-15'],
    ['任务反馈', 'FDB-16 FDB-17', 'FDB-18'],
  ],
  overlays: [
    ['对话与面板', 'OVR-01 OVR-02', 'OVR-06 OVR-09'],
    ['提示与确认', 'OVR-03 OVR-04 OVR-08'],
    ['反馈与订单', 'OVR-10', 'OVR-11'],
  ],
  flows: [['引导与流程', 'NAV-05', 'NAV-09']],
  extensions: [['按需扩展', 'EXT-04', 'EXT-10']],
};

export function gallerySections<T extends { id: string }>(group: string, available: readonly T[]) {
  const remaining = new Map(available.map((item) => [item.id, item]));
  const result: { title: string; rows: T[][] }[] = [];
  for (const [title, ...rows] of sections[group] ?? []) {
    const visible = rows
      .map((row) =>
        row.split(' ').flatMap((id) => {
          const item = remaining.get(id);
          if (!item) return [];
          remaining.delete(id);
          return [item];
        }),
      )
      .filter((row) => row.length);
    if (visible.length) result.push({ title, rows: visible });
  }
  // Future SDK additions stay usable before they get a curated position.
  if (remaining.size)
    result.push({ title: '其他组件', rows: Array.from(remaining.values(), (item) => [item]) });
  return result;
}
