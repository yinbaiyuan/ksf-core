---
id: "competency.ksf.project-definition"
name: "项目方案"
description: "通过阶段式引导识别真实问题、现状、目标、完成条件、规模与总体路径，形成可判断和继续规划的项目方案。"
version: 0.3.3
status: active
references:
  - +competency.ksf.project-context-maintenance@0.1.0
  - ../../partners/project-manager/references/governance.md
---

# 项目方案

## 结果与使用

通过阶段式引导识别真实问题、现状、目标、完成条件、规模与总体路径，形成可判断和继续规划的项目方案。

输入：用户原始诉求、已确认项目或明确建档目标、当前事实与来源、有效授权。

## 执行方法

推进具体任务时，按[项目推进时的正文与回复](../project-context-maintenance/competency.md#项目推进时的正文与回复)交付。完整比较进入任务专题，保留假设、反例和未定取舍。给用户当前主张和选择依据的入口，只提出真正改变方案的问题。

用户改变目标、非目标、范围、成功条件或关键取舍时，在继续下一步前调用共用的[项目上下文维护](../project-context-maintenance/competency.md)，核对变化、受影响原件和旧行动。按[授权边界](../../partners/project-manager/references/governance.md#主动维护项目上下文)维护当前判断。

先读[阶段引导](references/process.md)当前步骤及必要前后衔接。每步明确目的、输入、引导、动作、阶段产物和退出条件，按实际信息判断推进；已有决定复用，关键缺口再问一两个问题。默认逐阶段给分析与候选，允许用户修正；不将每条工具操作变成确认仪式。

[模板入口](templates/README.md)提供当前正式文件模板；[完整交互样例](examples/guided-project.md)和[评估案例](evals/cases.json)用于检查实际过程。只读当前所需资源，不逐轮全包加载。

## 方案与专业定义的衔接

项目方案确定受益者、目标、结果边界、可观察完成条件与总体路径，识别哪些未知需要专业支持。软件产品中的产品行为、技术模型和交互方案分别交适用专业方法，项目方案只引用原件和关键结论，不替专业方编写另一套PRD或架构定义。

安排专业介入时明确需要支持的决定、已有依据与版本、返回成果和未决。关键规则不足以支持后续工作时先补该规则；可独立的方案部分继续，不以假设填满全部设计。普通非软件项目直接按其结果选方法，不为套软件流程添加角色、图示或阶段。

## 文档组织的衔接

项目方案与边界由project.md持有；里程碑由milestone.md协调，不新增这两层的编号上下文。具体工作的材料组织交拆计划与管执行，保持事实源引用。

## 保存、恢复与边界

负责项目根卡建档及方案；需要分解工作时交项目计划。外部导入交独立能力；不自动创建工程、发布或开展未授权外部操作。

新建项目或子项目时，按[建档步骤](references/process.md#confirm校准并建档)为每张根卡填写并核对项目简称 `short_name`。用户未指定时由 Agent 直接拟定。

本步骤的进度记录、个人设置读取、条件写入和证据区分沿[进度记录与条件写入](../../partners/project-manager/references/governance.md#进度记录与条件写入)执行。

## 项目成果

成果保存范围、管理记录与成果文件的边界沿[成果文件与保存授权](../../partners/project-manager/references/governance.md#项目成果目录与产物归位)执行。

先明确项目希望改变的结果，可以是代码能力、运行系统、待审方案或交付文件，不强制增加成果文档。建档仍通过公共接口创建空成果目录，不预建分类或清单；已有项目只在用户明确要求保存成果文件且确需本地交付时安全补建。成果、证据、版本及历史边界统一沿[治理定义](../../partners/project-manager/references/governance.md)办理。

## 阶段确认、标准质量与多窗口协作

本步骤涉及完成标准与体验确认时，沿[完成标准与阶段确认](../../partners/project-manager/references/governance.md#阶段确认标准质量与多窗口协作)核对。
