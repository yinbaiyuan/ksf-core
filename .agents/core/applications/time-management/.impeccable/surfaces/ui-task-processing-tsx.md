---
version: 1
slug: "ui-task-processing-tsx"
primary_target: "ui/task-processing.tsx"
related_targets: ["ui/task-processing.css","ui/task-menu.tsx","ui/task-detail.tsx","ui/pages.tsx","ui/app.tsx"]
---

# 任务分步处理

mode: Operate
scope: existing application extension
build: code-led
seed: none (pinned)

## THESIS / DIRECTION

面向手动整理任务的本人，沿用当前 KSF 时间管理的 SDK Dialog、按钮、输入与日期时间控件。任务详情、style.css 与现有预测/待分配页是继承来源；不替换视觉世界，不新增栅格资产。

## FORM

Pinned 形式：用户原方案明确“两个入口，共用一套分步引导”“使用同一个引导面板切换步骤，避免连续弹出多个窗口”，并要求“顶部始终显示任务名称、当前步骤；连续模式额外显示已处理、暂跳和剩余数量。备注可按需展开查看”。采用现有应用内 Dialog 的同一面板，连续模式确认后换任务，独立模式确认后关闭回原位置。体验方向和表单先后次序均以已确认用户方案为准。

## FIRST VIEWPORT

顶部显示任务名称与当前问题，连续整理另显示已处理、暂跳及新收集剩余。首次直接显示可行动性的四个选择。每次只填写当前分支需要的一步。

## STORY

新收集列表“开始整理”连续处理；任务菜单/详情“处理此任务…”独立处理，成功后回原位置。所有八个分支手动可完成，只有最终确认后才改变当前任务及对应项目、参考条目或日程。分类缺失时可通过单独明确按钮维护整理配置，不提前修改任务。暂跳、返回与关闭保留草稿，未知结果核对原操作，不重复提交。

## QUALITY BAR

保持现有本机界面的克制信息密度、主题与焦点反馈，浅色/深色和390px窄窗下任务、问题、表单与动作完整可用。最早开始日期必选；计划与估时选填，真实截止保留。

## OWN-WORLD / ASSETS

既有 SDK 与应用样式为权威。现有 PRODUCT.md、DESIGN.md 和 design.json 缺失作为预存文档缺口保留，本次不生成替代系统。图标使用既有 Lucide；无新图像资产。

## FINISH

独立完成审查、普通扩展文档一致性核对、全部分支隔离交互与异常恢复、独立候选回归、备份及本机active和数据/草稿对账。本人体验单独保留，不据此完成M5。
