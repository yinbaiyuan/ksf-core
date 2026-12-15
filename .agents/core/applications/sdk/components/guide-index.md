# KSF 组件库 · AI 读取入口

按任务选读，信息够用即停。输入与轨道凹，按键与抓手凸，阅读与定位平，临时覆盖浮。
图标先读 rule:8，按陶瓷正反例验收样板后再批量制作。
改窗口主工具栏先读 rule:7、8、10。对照时间管理，用 StackedTool 和写实物件，普通 actions 仅适合标准命令。实测选中、动效和窄窗。
在 KSF 实例根目录执行下列命令，将「应用目录」换成目标工程的绝对路径。若无法运行命令，请索取对应章节、组件或示例。

    node .agents/core/applications/sdk/scripts/ksf-app.mjs components guide rule:12 --json

替换 components 后面的参数。已安装 SDK 命令行时可用 `ksf-app components`。指南正文在 guide.source。
- 查规范或分类用 `guide rule:12 --json` 或 `guide group:actions --json`。
- 找组件用 `search 按钮 --limit 5 --json`。已知编号直接用 `guide ACT-01 --json` 看设计、职责和例号。
- 写代码前用 `read ACT-01 --app-dir "应用目录" --json` 核对目标，再按返回的例号取一例，如 `example button.basic --app-dir "应用目录" --json`。
- 仅当目标查询 canGenerateSdkUsage 为 true 时生成调用。待实现项没有正式接口。

## 规范 · rule:序号
1 先确定设计依据 ｜ 2 先找真实能力 ｜ 3 从时间管理试点得到的约束 ｜ 4 尺寸与对齐 ｜ 5 材质与色彩 ｜ 6 文字与空间 ｜ 7 窗口与工具栏 ｜ 8 图标设计规范 ｜ 9 动效与输入 ｜ 10 真实接入示例 ｜ 11 各分类验收 ｜ 12 一眼能看懂的结构 ｜ 13 可复用尺度 ｜ 14 动效按状态变化分配 ｜ 15 30 个基准控件与日夜切换的操作检查 ｜ 16 兼容和发布前核查

## 分类 · group:代号
foundation 基础呈现与规范 ｜ layout 布局与容器 ｜ actions 操作与命令 ｜ ai AI 交互与应用 ｜ inputs 输入与选择 ｜ dates 日期与时间 ｜ forms 表单组织与校验 ｜ navigation 导航与定位 ｜ display 数据与内容展示 ｜ media 媒体浏览与预览 ｜ feedback 反馈与数值 ｜ overlays 弹层与辅助说明 ｜ flows 引导与流程 ｜ extensions 按需扩展