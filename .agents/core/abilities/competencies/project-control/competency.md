---
id: "competency.ksf.project-control"
name: "项目执行"
description: "恢复真实进展并分阶段引导下一行动、执行交接、结果检查和变化处理；维护任务状态、编号上下文与必要上层协调，支持新旧项目接续。"
version: 0.3.5
status: active
references:
  - +competency.ksf.project-context-maintenance@0.1.0
  - ./references/document-context.md
  - ./references/professional-handoff.md
  - ../../partners/project-manager/references/governance.md
---

# 项目执行

## 结果与使用

恢复真实进展并分阶段引导下一行动、执行交接、结果检查和变化处理；维护任务状态、编号上下文与必要上层协调，支持新旧项目接续。

输入：项目入口、当前任务关系、实际成果、变化和有效授权；必要外部操作身份。

## 执行方法

推进具体任务时，按[项目推进时的正文与回复](../project-context-maintenance/competency.md#项目推进时的正文与回复)交付。先确定本次要更新的专题。恢复、插问后续作、纠偏和专业返回都重新核对正文与当次反馈。正文读回后，按[生成项目消息](../project-context-maintenance/competency.md#生成项目消息)调用 `scripts/reply.mjs`。需用户即时操作时交代完整步骤。

讨论转向、专业交接、验证、解阻或返工时，在继续下一步前调用共用的[项目上下文维护](../project-context-maintenance/competency.md)，核对变化、受影响原件和旧行动。

“继续项目／推进里程碑”先恢复其中明确当前任务，没有明确任务或有多个候选时给主建议并等待选择。只有普通接续请求时，任务内连续执行不扩大为整阶段顺序执行；用户明确授权按既定任务顺序推进整阶段时，在该范围内连续执行，仍逐项核对依赖和验收；阶段进展可据实维护，里程碑完成必须交验收基本功取得用户对该阶段的明确确认。

恢复或回答下一步前、实质变化写回前，先按[推进复核](../../partners/project-manager/references/governance.md#推进复核)核对当前结果、未决、完成条件和 next_action。旧行动已过时就纠正，即使本轮只是追问。

先读[阶段引导](references/process.md)当前步骤及必要前后衔接。每步明确目的、输入、引导、动作、阶段产物和退出条件，按实际信息判断推进；已有决定复用，关键缺口再问一两个问题。按缺口给分析与候选，允许用户修正；目标和授权已明确时连续执行当前任务，不逐阶段停等确认。

[模板入口](templates/README.md)提供当前正式文件模板；[完整交互样例](examples/guided-project.md)和[评估案例](evals/cases.json)用于检查实际过程。只读当前所需资源，不逐轮全包加载。

## 按需组织专业交接

需要交接专业成果、接收退回或处理上游变化时，先读[专业交接与变化复核](references/professional-handoff.md)。明确目标与允许范围、输入和成果原件及版本、已定内容、依据与未决、接手条件和返回责任；以接收方本次决定所需信息判断是否可继续，不把文件存在等同接手成功。

接收缺口返回相应原件主责方，保留已确认成果及可独立工作；上游变化只安排真实受影响部分复核。专业决定仍由专业方持有，项目只组织跟进。沿当前任务、既有编号文档和治理字段保存，不新增状态库或交接基本功。没有专业交接的普通任务不强制加载本资源，也不要求软件领域助理或图示方法。

## 任务文档上下文机制

任务恢复、整理材料或推进文档组前，完整读取[任务文档上下文机制](references/document-context.md)；命名需要选词时再读[命名词表](references/document-names.md)。先按任务索引读主文（新建用 task.md，旧 00task.md 沿用原路径），再按需读 00 导读和相关 X0 统领，最后按需展开子文档；沿编号推导链逐组收口。每轮按[上下文维护](../../partners/project-manager/references/governance.md#主动维护项目上下文)判定增量与权限。对照保存用途，进展就地提炼，已有讨论的整理按原始材料核验，先更新事实所在子文档，再更新受影响的 X0 统领和已有导读，必要时同步任务主文的当前判断与阅读入口；上层仅同步影响整体判断的摘要和引用。

## 项目恢复、暂停与检查点

对尚未迁移的项目继续读取原管理主件及checkpoint_schema:1检查点，维护原任务/<任务名>.md；不因恢复自动迁移。legacy和documents不得混写，格式未知或损坏保留原件。专业结果仍交相应承接方，管理状态不启动定时器、发送或部署。

本步骤的进度记录、个人设置读取、条件写入和证据区分沿[进度记录与条件写入](../../partners/project-manager/references/governance.md#进度记录与条件写入)执行。

## 封存后的接续

恢复工作时先核对公共上下文的PROJECT_WORK_ARCHIVED提示及项目、祖先的范围。已归档时只读定位原件，停止执行；按最新etag退出受影响绑定，不能凭旧缓存继续。用户要求恢复时交验收基本功处理位置恢复，再核对目标、依赖、证据及下一步。已结束对象不自动重开，暂停对象先核对原环节。

新增或受托改名时，先按[任务命名](../../partners/project-manager/references/governance.md#任务命名)核对十字上限与辨识度。新增任务按[治理定义](../../partners/project-manager/references/governance.md)调用公共create-task，不传stage，每个里程碑从 T0、T1 起顺排，不补零，生成 task.md 及索引。已有任务按最大已用序号续排，原路径不变。

## 项目成果

成果保存范围、管理记录与成果文件的边界沿[成果文件与保存授权](../../partners/project-manager/references/governance.md#项目成果目录与产物归位)执行。

先判断新结果是否仍在当前任务条件内；独立能力或范围扩展交拆计划，连续修改和明确返工沿原任务接续。任务主文维护当前摘要，过程材料与必要历史保留原处，避免逐轮追加流水。取得用户明确的成果文件保存或更新要求后，才在授权范围内保存或导出到成果目录；编辑前核对草稿或固定版本，具体成果、证据和版本保护沿[治理定义](../../partners/project-manager/references/governance.md)，不为每次修改另造报告、安装包副本或编号上下文。

## 阶段确认、标准质量与多窗口协作

本步骤涉及完成标准与体验确认时，沿[完成标准与阶段确认](../../partners/project-manager/references/governance.md#阶段确认标准质量与多窗口协作)核对。

多聊天的文档分工与并发保存沿[共同协作规则](../../partners/project-manager/references/governance.md#阶段确认标准质量与多窗口协作)执行。
