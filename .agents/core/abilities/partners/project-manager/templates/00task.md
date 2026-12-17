---
governance_schema: 2
kind: task
id: TASK_ID
name: 具体工作
status: planned
owner: null
updated: 2026-01-01T00:00:00+08:00
next_action: null
status_reason: null
resume_status: null
work_type: delivery
task_code: T00 # 由create-task实际分配，此处仅示例
project:
  id: PROJECT_ID
  path: 项目/项目名称/project.md
milestone:
  id: MILESTONE_ID
  path: 项目/项目名称/M01-阶段结果/milestone.md
goal_ids:
  - GOAL_ID
commitment: candidate
priority: normal
depends_on: []
criteria:
  - id: TASK_DONE
    text: 在约定场景中取得可观察结果，通过明确办法由责任方核对
blocker: null
resume_condition: null
context_refs: []
result_refs: []
verification: null
---
# 具体工作

## 目标
要拿到什么具体结果及本次边界；可以直接引用代码能力、运行入口或方案。用户主动明确要求保存或更新成果文件后，才在授权范围内确定所属项目的成果路径及用途并写入；任务推进、完成或标准中的成果描述不替代明确保存要求，固定版本按治理定义办理，通过result_refs关联。

## 阅读协议
先读本00顶层的目标、范围及当前判断，再读与当前问题相关的X0统领，按需展开子文档；无材料时不预建。材料按有效授权实际保存后，在这里列出实际组谱、相对链接、展开或汇总模式及工序依赖链。0x背景边界，1—8业务组按需连续生长，9组复盘引用现有正式原件。

## 当前结果
已实际取得什么结果、当前采用什么；按需引用原件和检查证据，保持当前摘要，不逐轮追加过程流水或另造成果报告。涉及专业交接时，仅说明实际原件与版本、可接手范围或退回缺口、返回责任和变化影响；沿context_refs/result_refs及已有授权原件引用，不复制专业定义或新增交接状态表。

## 未决与缺口
还缺什么、哪些需要用户体验或外部结果核对。下一行动只写元数据 next_action；按授权优先修订原件，满足建档条件再创建编号材料。
