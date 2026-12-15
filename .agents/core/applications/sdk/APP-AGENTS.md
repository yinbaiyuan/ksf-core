# KSF 应用界面开发

新建或修改窗口、卡片、布局、样式和交互前，先读本工程 SDK 的组件指南。已由 KSF 提供同一份有效短入口时可直接按需选读。纯后台工作跳过。

在安装依赖的应用根目录执行以下命令，读取返回的 `guide.source`。

```sh
node node_modules/@ksf/sdk/scripts/ksf-app.mjs components guide --json
```

按任务把 `guide` 换成 `guide rule:12`、`guide group:actions` 或 `guide ACT-01`，读取相关章节、分类或单项。已有且合适的组件优先复用。写调用前，沿同一命令入口用 `components read ACT-01 --app-dir . --json` 确认目标支持，再按返回的例号用 `components example button.basic --app-dir . --json` 取一例。仅在目标查询的 `canGenerateSdkUsage` 为真时生成调用。旧 SDK 缺工具时核对实际导出和类型，不自动升级。

窗口主工具栏先读 `guide rule:7`、`rule:8` 和 `rule:10`。对照时间管理，用 WindowToolbar 的 stacked 布局和 navigation，通过 StackedTool 提供写实物件。普通 actions 只提供通用命令样式。实测主工具图文、选中、动效中间帧和窄窗更多菜单。

核对凹凸层次、尺寸、间距、文字对比、浅深色、窄窗及交互状态。自定义实现说明原因。无需读取整库全文。
