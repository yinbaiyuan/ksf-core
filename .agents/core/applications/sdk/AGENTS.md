# SDK 组件开发

React Bits 仅供视觉与交互参考，禁止将其代码（含复制、改写、移植及依赖引入）纳入 KSF SDK 组件库或展示应用。

Kokonut UI 仅纳入 references.json 中固定来源的免费 MIT 条目，保留许可；Pro 与付费模板不纳入。

AI 先运行 `node scripts/ksf-app.mjs components guide --json` 取得目录，按任务选读一章、分类索引或单个组件。已知编号可直接用 `guide ACT-01 --json`。仅需完整导出时用 `guide full --json` 合并 [规范正文](DESIGN.md) 与 [逐项指南](components/guide.md)。修改规范、契约或示例后运行 `npm run components:generate` 与 `npm run components:check`，逐项指南与 `components/guide-index.md` 短入口由脚本同源生成。

公共组件、组合与展示示例以 [KSF 视觉与交互设计规范 V2.0](DESIGN.md) 为视觉与动作验收依据。保留原来源记录、许可和有价值的操作机制。既有调用保留默认业务行为，新增取值或关闭方式按需开启。联动变化与直接操作采用相同的完整状态动效。
