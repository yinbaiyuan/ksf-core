---
id: "competency.ksf.project-planning"
name: "项目计划"
description: "沿已确认方案分解子项目、里程碑和任务，通过阶段式引导明确成果、依赖、责任和当前一小批行动，形成滚动计划。"
version: 0.3.4
status: active
references:
  - +competency.ksf.project-context-maintenance@0.1.0
  - ../project-control/references/document-context.md
  - ../../partners/project-manager/references/governance.md
---

# 项目计划

## 结果与使用

沿已确认方案分解子项目、里程碑和任务，通过阶段式引导明确成果、依赖、责任和当前一小批行动，形成滚动计划。

输入：有效方案、完成条件、现实资源、期限和当前安排。

## 执行方法

推进具体任务时，按[项目推进时的正文与回复](../project-context-maintenance/competency.md#项目推进时的正文与回复)交付。拆分依据、依赖、备选路径和暂缓理由留在原件，区分建议与承诺。给用户当前建议和计划入口，不重列任务树。

将整理已有讨论或保存原文作为交付目标时，按[保存用途](../project-context-maintenance/competency.md#先按用途决定保留范围)从原始材料登记完成条件。

任务边界、承诺、依赖、取消或延期变化时，在继续下一步前调用共用的[项目上下文维护](../project-context-maintenance/competency.md)，核对变化、受影响原件和旧行动。

日常交付以具体任务为单位，里程碑保持为可独立验收的阶段结果。先复用已确认阶段，新增阶段须说明成果、标准及独立管理的必要性并取得用户对安排的确认；没有合适阶段时提出建议，不为承接新指令自动创建里程碑。

按具体结果及单独管理的价值拆任务；同一结果的连续修改复用，范围扩大为多个结果时重新安排。当前一小批细化，远期阶段保留目标与主要结果，明确要求完整拆分时照办；判据与返工边界见[治理定义](../../partners/project-manager/references/governance.md)。

先读[阶段引导](references/process.md)当前步骤及必要前后衔接。每步明确目的、输入、引导、动作、阶段产物和退出条件，按实际信息判断推进；已有决定复用，关键缺口再问一两个问题。按缺口给分析与候选，允许用户修正；目标和授权已明确时连续执行当前任务，不逐阶段停等确认。

[模板入口](templates/README.md)提供当前正式文件模板；[完整交互样例](examples/guided-project.md)和[评估案例](evals/cases.json)用于检查实际过程。只读当前所需资源，不逐轮全包加载。

## 专业成果与接手条件

按可检查成果及单独管理的必要性安排任务，明确实际主责方、输入原件及版本、返回成果、接收方需要作出的决定与接手条件。角色参与不自动成为独立任务，一张图也不自动成为一项任务；同一成果的修订、检查和返工保持原任务连续。

只为真实不可缺少的结果设置硬依赖。某部分专业输入已足够时可先处理该部分，其余缺口明确待补；方案来源、背景引用和参与关系不直接等于执行前置。需求或约束变化后，沿真实使用关系调整受影响任务及验收，不机械重排所有任务，也不擅自取消尚未解除的硬依赖。

规划形成可接续判断时按[上下文维护](../../partners/project-manager/references/governance.md#主动维护项目上下文)维护现有记录，不为未来阶段预建编号材料。交接信息沿现有context_refs、result_refs、任务正文及编号原件引用；版本与接手结论写在需要它的任务摘要，不新增字段、独立交接状态表或专业定义副本。具体接收、退回与变化复核由项目执行承接。

## 文档组织的衔接

涉及任务材料组织时，读取[任务文档上下文机制](../project-control/references/document-context.md)的组谱、命名与双生成模式。按当前任务明确0x背景边界、1—8业务组及9组复盘，组号表达推导顺序，X0统领与X1—X9展开互为汇总；组谱和依赖链写在独立的上下文导读或相关统领中，task.md 只引用入口。规划组谱不创建材料占位，不把文档组依赖自动扩大成任务硬依赖。

## 保存、恢复与边界

持有计划与分解，不代替定方案作重要价值取舍，不把任务目录数当进展。用户已要求实际工程交付且缺工作区时，可沿repository create/link的预览、执行和check安排工程；不因建计划顺带提交Git或创建远程。

本步骤的进度记录、个人设置读取、条件写入和证据区分沿[进度记录与条件写入](../../partners/project-manager/references/governance.md#进度记录与条件写入)执行。

按[里程碑与任务编号](../../partners/project-manager/references/governance.md#里程碑与任务编号)安排里程碑。每个项目从 M0 起，按 M1、M2 递增，不补零。已有里程碑按最大已用序号续排。

新增任务先按[任务命名](../../partners/project-manager/references/governance.md#任务命名)核对十字上限与辨识度，再按[治理定义](../../partners/project-manager/references/governance.md)调用公共create-task，不传stage，每个里程碑从 T0、T1 起顺排，不补零，生成 task.md 及索引。已有任务按最大已用序号续排，原路径不变。

## 项目成果

成果保存范围、管理记录与成果文件的边界沿[成果文件与保存授权](../../partners/project-manager/references/governance.md#项目成果目录与产物归位)执行。

先明确结果及实际入口；取得用户明确的成果文件保存或更新要求后，再确定成果路径、对应源文件和导出文件。引用已有工程或制品入口，在明确授权范围内按交付或回退需要导出，不要求每项工作生成文档或每次构建另存成果。草稿与固定版本的选择统一沿[治理定义](../../partners/project-manager/references/governance.md)。

## 阶段确认、标准质量与多窗口协作

本步骤涉及完成标准与体验确认时，沿[完成标准与阶段确认](../../partners/project-manager/references/governance.md#阶段确认标准质量与多窗口协作)核对。
