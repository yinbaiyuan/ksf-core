import {groupRules, itemLines} from '../src/component-guide.js';

/** Build the human / agent index from the same contract used by executable examples. */
export function designGuide(standard, groups, contracts) {
  const rules = groupRules(standard);
  const byId = new Map(contracts.map(c => [c.id,c]));
  const lines = [
    '# KSF 组件逐项指南 · 书布与瓷白 V2.0',
    '',
    '由 DESIGN.md 与组件契约生成。用稳定编号检索。先读[尺寸、状态和交互](../DESIGN.md)，再按本页找到组件职责、接入限制与真实示例。文中的可用状态指本 SDK 的目录，目标支持需另行核对。',
    '',
    '正文按公开目录顺序排列。组合范式只使用各自声明的组件。无独立导出时按示例组合，不能把范式名称当作导入。',
    '',
  ];
  for (const group of groups) {
    const rule=rules.get(group.id);
    if(!rule)throw Error('分类缺少设计要求 '+group.id);
    lines.push('## '+group.label,'',rule,'');
    for(const item of group.items) {
      lines.push(...itemLines(item, byId.get(item.id)));
    }
  }
  return lines.join('\n');
}
