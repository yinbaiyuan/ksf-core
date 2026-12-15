// Shared by the offline generator, SDK query and component library.
export function guideChapters(standard) {
  return standard.split(/^## /m).slice(1).map((text, i) => {
    const [name, ...body] = text.split('\n');
    return {selector: 'rule:' + (i + 1), name: name.trim(), body: body.join('\n').trim()};
  });
}

export function groupRules(standard) {
  return new Map([...standard.matchAll(/^- `([a-z-]+)`　(.+)$/gm)].map(m => [m[1], m[2]]));
}

export function itemLines(item, c) {
  const lines = [];
  lines.push('### '+item.id+' · '+item.label+' / '+item.name,'',item.purpose,'');
  const design=c?.design??item.design;
  if(!design?.material || !design.interaction || !design.interruption)throw Error(item.id+' 缺少设计要求');
  lines.push('**'+(c?'设计与验收':'预研设计，尚未实现')+'**','',
    '- 材质结构　'+design.material,
    '- 状态与动作　'+design.interaction,
    '- 中断与边界　'+design.interruption,'');
  if(!c){
    if(item.delivery!=='planned')throw Error(item.id+' 缺少正式契约');
    lines.push('待实现。没有正式导出或可执行例子。','');
    return lines;
  }
  const example=c.examples.find(e=>e.id===c.showcase?.recommended)??c.examples[0];
  if (example) lines.push('推荐先试 ['+example.title+'](../'+example.file+')。'+example.effects,'');
  const binding=c.binding?.module?'`'+c.binding.module+'`':'按示例组合';
  lines.push('- '+binding+'。'+c.responsibilities.component.join(' '),
    '- 应用负责'+c.responsibilities.application.join(' '));
  if(c.prerequisites.length)lines.push('- 接入前核对 '+c.prerequisites.join(' '));
  if(c.unsupported?.length)lines.push('- 能力边界 '+c.unsupported.join(' '));
  lines.push('');
  for (const ex of c.examples){
    lines.push('- [`'+ex.id+'`](../'+ex.file+') '+ex.title+'。'+ex.effects);
  }
  lines.push('');
  return lines;
}

function guideIndex(chapters, groups) {
  return [
    '# KSF 组件库 · AI 读取入口',
    '',
    '按任务选读，信息够用即停。输入与轨道凹，按键与抓手凸，阅读与定位平，临时覆盖浮。',
    '图标先读 rule:8，按陶瓷正反例验收样板后再批量制作。',
    '改窗口主工具栏先读 rule:7、8、10。对照时间管理，用 StackedTool 和写实物件，普通 actions 仅适合标准命令。实测选中、动效和窄窗。',
    '在 KSF 实例根目录执行下列命令，将「应用目录」换成目标工程的绝对路径。若无法运行命令，请索取对应章节、组件或示例。',
    '',
    '    node .agents/core/applications/sdk/scripts/ksf-app.mjs components guide rule:12 --json',
    '',
    '替换 components 后面的参数。已安装 SDK 命令行时可用 `ksf-app components`。指南正文在 guide.source。',
    '- 查规范或分类用 `guide rule:12 --json` 或 `guide group:actions --json`。',
    '- 找组件用 `search 按钮 --limit 5 --json`。已知编号直接用 `guide ACT-01 --json` 看设计、职责和例号。',
    '- 写代码前用 `read ACT-01 --app-dir "应用目录" --json` 核对目标，再按返回的例号取一例，如 `example button.basic --app-dir "应用目录" --json`。',
    '- 仅当目标查询 canGenerateSdkUsage 为 true 时生成调用。待实现项没有正式接口。',
    '',
    '## 规范 · rule:序号',
    chapters.map((chapter, i) => (i + 1) + ' ' + chapter.name).join(' ｜ '),
    '',
    '## 分类 · group:代号',
    groups.map(group => group.id + ' ' + group.label).join(' ｜ '),
  ].join('\n');
}

// The complete guide is a separate explicit export, never a fallback for a bad selector.
export function guideSection(standard, groups, contracts, selector = '') {
  const key = selector.trim().toLowerCase();
  if (!key) return guideIndex(guideChapters(standard), groups);
  if (key.startsWith('rule:')) {
    const chapter = guideChapters(standard).find(c => c.selector === key);
    return chapter ? '## ' + chapter.name + '\n\n' + chapter.body : null;
  }
  const group = groups.find(g => 'group:' + g.id === key || g.items.some(item => item.id.toLowerCase() === key));
  if (!group) return null;
  const intro = ['## ' + group.label, '', groupRules(standard).get(group.id), ''];
  const item = group.items.find(item => item.id.toLowerCase() === key);
  if (!item) {
    const rows = group.items.map(i => '- ' + i.id + ' · ' + i.label + ' / ' + i.name + (i.delivery === 'planned' ? '（待实现）' : ''));
    return [...intro, '按编号读取单项，如 `ksf-app components guide ' + group.items[0].id + ' --json`。', '', ...rows].join('\n');
  }
  const contract = contracts.find(c => c.id === item.id);
  const lines = [...intro, ...itemLines(item, contract)];
  if (contract) lines.push('接入前用 `ksf-app components read ' + item.id + ' --app-dir "应用目录" --json` 核对目标。按需用 `ksf-app components example 例号 --app-dir "应用目录" --json` 读取一例。仅在 canGenerateSdkUsage 为 true 时生成调用。');
  return lines.join('\n').trimEnd();
}
