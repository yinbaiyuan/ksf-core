# 正式项目模板

这些模板属于项目管理能力定义，元数据由程序defaultMetadata生成并按对象用途补全。替换ID、路径、目标和条件，未知留空。项目/里程碑/任务统一六主状态；可开始从当前事实计算，受阻保存在blocker。

- [project.md](project.md)
- [milestone.md](milestone.md)
- [task.md](task.md)
- [milestone-review.md](milestone-review.md)
- [project-review.md](project-review.md)
- [inspiration.md](inspiration.md)

模板是起点，必须经公共 check/apply 校验。普通任务建目录、task.md 和灵感闪现.md。任务内编号上下文按[上下文维护](../references/governance.md#主动维护项目上下文)核对持续授权与建档条件。

项目根放project.md、成果/、M0-阶段结果/及项目复盘.md；里程碑放milestone.md、T0-具体工作/及复盘.md。三层主文不编号。每个任务的上下文从 00 独立编号，按需与 task.md 同级存放，编号后不加点号或空格。项目、里程碑不新增对应上下文体系。三层都在主文同级放 [灵感闪现](inspiration.md)，供用户记录本层想法。

新任务目录采用T0-具体工作，按T1、T2顺排，task_code与目录一致；不新设字母任务阶段。旧任务改号须走公共renumber预览与提交，不能直接改目录名。

新任务使用公共 create-task 按模板职责生成。传入所属里程碑和业务信息，不传stage，编号、稳定 ID、路径、milestone.tasks 索引和 task_counters 由程序维护。预览不占号。

成果目录由公共建档创建为空目录，不放占位文件。结果可以直接是代码能力或运行入口，不强制每个任务另出文件；只有用户主动明确要求保存、生成文件、导出或更新成果文件时，才在授权范围内保存并以result_refs引用；日常推进、任务完成及阶段通过不授权成果文件写入。获明确文件授权的工作草稿持续维护，重要基线、交付、回退及验收依据固定版本，具体判据只由[治理定义](../references/governance.md)持有。过程和历史证据保留原处，旧项目不自动整理。

编号材料模板：[组统领](context-group.md)、[子文档](context-document.md)。编号和读写规则见[任务文档上下文机制](../../../competencies/project-control/references/document-context.md)持有；模板不触发文件生成。
