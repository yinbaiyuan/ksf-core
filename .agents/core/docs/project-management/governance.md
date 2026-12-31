# 项目治理文件协议与接口

项目治理使用[文档架构](document-architecture.md)组织方案、计划、执行和复盘。[正式模板](templates/README.md)可直接裁剪；阶段式引导由项目管理搭档及四个基本功负责。本文解释程序字段、读写、校验及兼容契约；定义由[能力原件](../../abilities/partners/project-manager/references/governance.md)、[程序模型](../../runtime/src/projects/governance/model.js)及[状态模型](../../runtime/src/projects/governance/states.js)持有，文档不参与业务定义或运行，不能用结构通过代替专业判断或真实用户验收。

## 格式与原件

根卡有 `governance_schema: 2` 时采用统一状态格式；schema1治理记录可读且只读保留，显式迁移后编辑；没有该字段时沿用旧JSON项目。未知版本或损坏保留原件并返回诊断，不回退读取旧JSON。项目文件是普通材料，不是第五类能力对象。

| 字段 | 共同语义 |
| --- | --- |
| governance_schema、kind | 当前格式2；kind为project、milestone、task、review |
| id、name | 稳定身份与可读名称；id最长128字符，字母/数字开头，可含._:-；改名不换id |
| status、owner | 本对象记录状态；负责人为文本或null，active/review任务需明确负责人 |
| updated | 实际ISO保存时间，由公共提交程序写入 |
| next_action | 本层唯一下一步，具体文本或null；正文不重复维护 |
| guidance | 按需保存{method,step,pending_questions}，表示未完成的阶段引导，不保存完整聊天或隐藏推理 |

项目、里程碑、任务统一使用planned（未开始）、active（进行中）、paused（已暂停）、review（待验收）、completed（已完成）、cancelled（已取消）。blocker表示受阻，不改变主状态；可开始按负责人、条件、承诺、层级和依赖计算。复盘记录仍为draft/completed，验收结论为pending/passed/failed/cancelled。状态定义与流转以程序states.js为准。

| 类型 | 专有内容 |
| --- | --- |
| project | level:A/B/C/D；mode:finite/ongoing；phase:definition/planning/execution/review；parent_project、child_projects、milestones、focus_milestones、goals、criteria、review_ref、risks、decisions |
| milestone | project、goal_ids、tasks、focus_tasks、depends_on、criteria、review_ref |
| task | project、milestone、goal_ids、work_type:delivery/acceptance、commitment:candidate/next/now、priority:high/normal/low、depends_on、criteria、blocker、resume_condition、context_refs、result_refs、verification |
| review | subject、outcome、basis_digest、criterion_results |

关联使用 `{id,path}`，path相对KSF根；项目目录物理平铺，逻辑父子可以继续嵌套。milestones、tasks等为显式索引。程序检查ID、路径、类型、双向归属、自指及循环；无索引文件不自动认定为正式任务。新项目默认在制上限1，迁移保留旧上限。

goals保留稳定id、title及可选successCriteria，goal_ids引用所属项目目标。criteria为`[{id,text}]`，记录完成条件定义。当前管理阶段表示本层管理重点，允许前一里程碑执行与后续规划同时存在。

## 验收、阻塞与上下文

任务验收保存在verification：`{basis_digest,results}`；里程碑/项目验收保存在复盘原件的basis_digest与criterion_results。结果项为`{criterion_id,result,evidence,reviewer,reviewed_at}`，通过条件需要实际复核者、ISO时间与证据。basis_digest是对criteria按键排序后JSON内容计算的SHA256。

本地证据使用`{path,digest}`，digest为原件SHA256；网页使用`{url,version}`，注明所核对的版本或时间，程序不自动联网验证内容。证据与上下文可以引用项目外的工作区原件，但拒绝越界路径、符号链接及实例私有运行/用户数据。正式治理原件及公共写入只位于项目或项目档案下；主文与内联预览单文件最大2MB。引用的二进制交付文件不受这一主文限制，证据摘要计算及校验流式读取，文件变化仍标记需复核。制品由生成工具保存，治理接口维护引用和验收信息。

completed任务要求每项条件通过。completed里程碑/项目还要求复盘completed且outcome=passed、下级必需工作已结束。复盘完成可得出failed或cancelled；任务/子项目全部结束不自动完成父级。ongoing项目不会因最后一个现有里程碑结束而自动结项。

证据或条件变化时，读取保留记录并标识需复核，阻止依赖该结果的新启动；不重写历史评审。新写入的完成声明必须使用当前有效依据。结构检查不判断证据语义或业务目标是否真实实现。

blocker非空的未结束对象需要解阻负责人（owner）、下一步和恢复条件；暂停保存status_reason、resume_status和恢复条件，取消或重开说明原因。active/review任务计入在制，受阻保留原状态的统计口径，不限制其他任务。未开始任务的可开始由当前事实计算；直接进入active/review也要检查准入。父级review仅允许work_type=acceptance的试用验收和补证；实质交付需将父级恢复active。里程碑的必要前置同时约束其任务的新启动；父子项目归属不是硬依赖。依赖可显式跨项目引用任务或里程碑，循环检查包含里程碑收口所需任务，取消前置不能冒充完成前置。

context_refs 和 result_refs 使用 path 或 url 及可选 role，分别指向当前需要的输入与有效结果。按[上下文维护](../../abilities/partners/project-manager/references/governance.md#主动维护项目上下文)在有效持续授权内主动提炼。未定方案须成形、有增量且后续需要，标明待确认。同题反复讨论就地修订，不逐轮追加。新任务主文为 task.md，独立的上下文按需使用 00索引、01背景、10调研等编号。不新增项目、里程碑编号上下文。既有P/M条目继续兼容读取。治理 read 的 contextEntries 返回入口，context-list 接收 {path} 并列出编号包的一层。跨层引用原件，验收指向具体文件。

项目、里程碑和任务在各自主文的同级目录保存灵感闪现.md。公共建档同次生成手记，内容由用户自由记录，保存时使用该手记的文件摘要核对并发修改。

## CLI和公共服务

```sh
.agents/ksf project governance read 示例 --json
.agents/ksf project governance check 示例 --json
.agents/ksf project governance apply 示例 --from candidate.json --dry-run --json
.agents/ksf project governance apply 示例 --from candidate.json --json
.agents/ksf project governance migrate 示例 --dry-run --json
.agents/ksf project governance reorganize 示例 --from reorganization.json --dry-run --json
.agents/ksf project governance recover operation-id --dry-run --json
```

read/check不写文件。read返回format、project、documents、etag、诊断、stale及可做集合；各原件返回metadata、body和文件etag。format为missing/legacy/documents。部分错误保留可读原件，调用方必须核对valid和诊断，不能把可读当成有效。

apply输入：

```json
{
  "operationId": "unique-operation-id",
  "ifMatch": "read返回的项目etag",
  "changes": [
    {
      "path": "项目/示例/M0-阶段结果/T0-具体工作/task.md",
      "ifMatch": "该原件etag；新文件用missing",
      "metadata": {"next_action": "核对本次结果"}
    }
  ]
}
```

metadata合并顶层字段，body提供时替换完整正文；无关元数据、正文和已有YAML注释尽量保留。文件总数最多128，编号上下文和灵感闪现可用contentBase64保存原字节，手记不解释为YAML元数据；不能借此覆盖根卡、旧JSON或任意业务文件。业务保存统一使用治理apply；project write仍可维护能力预设、工程关联、主题和摘要。

正常新建项目根卡时同次创建空 `成果/` 目录，check及apply预演返回 `directoryChanges`，实际提交沿项目锁和恢复日志办理；重试不重复创建，冲突停止。仅维护已有项目不会补建；目录与文件职责见[能力治理定义](../../abilities/partners/project-manager/references/governance.md#项目成果目录与产物归位)。

可选setParent为`{child:{id,path},parent:{id,path}|null}`，与changes同次提交，程序同步移除旧父关系并维护新父子两端。操作持有项目锁，核对整体与逐文件基线，保存恢复日志后逐文件发布，根卡最后发布。中断留下待恢复状态，读取不会把混合结果当作正常结果；不声称操作系统支持跨文件原子替换。

同操作ID与同请求可对账；内容不同、原件后续变化或并发冲突均不覆盖。recover先核对本次前后摘要，条件满足才回退本次差异；有后续修改时保留现场。正常完成的操作也可在原件未再变化时按明确回退要求恢复。

应用通过公共projects服务的governanceRead、governanceCheck、governanceApply、governanceMigrate、governanceRecover调用同一实现。应用只保留显示偏好与窗口草稿，原文修改同样经过版本核对、重叠修改选择和公共提交。

### 项目讨论与实际写入的关联

```sh
.agents/ksf project governance apply 示例 --from candidate.json --turn "$TURN" --json
.agents/ksf project governance review-turn 示例 --turn "$TURN" --task "$TASK" --json
```

`TURN` 取当前宿主提供的原生轮次，`TASK` 取任务主文的稳定 ID。省去 `--task` 可看同一轮次在该项目的多项任务。命令只复核本聊天已允许采集的事实，不决定单轮项目归属。采集关闭、暂停、禁记、中断、任务未知或路径过期时，不得据空结果判断没有遗漏。

旧调用不变。实际 apply 可选传 `--turn`，由当前会话身份、有效绑定、已采输入版本和实际任务文件交集建立关联。事务只留不可反推正文的校验摘要。完成后在原轮次保留操作号、输入摘要与任务入口，不复制消息。成功关联时 `writeReceipt` 含实际文件前后版本。未知或缺失只说明关联不足。失败、预演、无变化、重放都不新记。提交成功而回执缺失时按原操作号核实，不自动重做。

实际执行 `project governance apply --turn` 时，CLI 在取得项目写锁前，仅对当前聊天核对原生来源与最新轮次，并沿采集策略同步已落盘的输入。这样即便启动时输入尚未写入，也无需依赖 Web 轮询。空输入、来源不可靠、输入范围不一致、禁存、任务不匹配等情况不建立关联。已授权的项目编辑独立执行。写入已成功而关联不可用时，检查原件和操作记录，不因回执为 unknown 重复提交。预演和只读复核不触发这项同步。普通输入和原生转发入口见[对话归档](../runtime/task-capture.md)。

`review-turn` 不写入。它按轮次查对应事务并复查文件当前版本。每任务的 `linked` 只表示找到关联写入，`review` 提供复核原因，`quiet` 表示没有命中已有规则。采集延迟、输入追加、其他窗口覆盖、仅改主文和下一步未更新需分别判断。任务改名后由原治理定位机制重新确定路径。程序不能代替原件语义核验。

收尾采集只观察允许使用的用户输入及最终回复。下一次提交问题时，仅对紧邻、同一聊天、同一任务、已确认输入且上轮只有一个任务的缺口给 Agent 一次提示。未关联的暂缓或保存声明，以及正文和行动可能冲突的单一数量进入提示。其他情况保留观察。只读、不保存、归档时不据此补写。不会阻塞 Stop、调用模型、直接改项目或启动下一项。

### 对照原材料核验专题正文

```sh
.agents/ksf project governance review-coverage 示例 --from coverage.json --json
```

此只读命令按任务稳定 ID 读取该任务下的编号 Markdown 文件。输入包含 `taskId`、`mode` 和有序 `sources`。来源逐一提供 `id`、`text`、`units`。单元指定 `id`、`kind`、`file`，按 `endLine` 连续分段。用法与改写核对见[原始内容覆盖检查](../../abilities/competencies/project-context-maintenance/references/coverage.md)。不自动读取会话。结果 `items` 列出已匹配的来源行号与目标，`errors` 标出未覆盖项。原文、提示词、模板逐字匹配，改写仍由调用者复核含义。

若任务明确交付整理材料，在一条任务完成条件的 `retention` 中事先登记 `mode`（`organized` 或 `verbatim`）与 `sources`（有序的原始 ID 和 SHA-256，即 `{id,digest}`）。先写入专题，核对实际正文。对应验收结果的证据须含返回的所有 `data.evidence`。完成时在 apply 顶层 `coverage` 传入同一份核验请求，预演和提交都会重新检查登记范围、已保存内容和证据版本。核验请求本身不另存入项目日志。普通进展和未登记的既有任务沿用原验收。实现见[覆盖核验](../../runtime/src/projects/governance/coverage.js)。

## 迁移与归档

使用工作台项目应用的实例，迁移前必须核对**实际激活的应用包**支持Markdown治理，且当前后台提供配套公共服务。候选已构建、源码已修改或隔离样例通过，不能代替已启用；已有窗口仍固定旧包时，先经关闭保护保存草稿，再切换并重新打开。只使用CLI的实例按其实际入口验收。

项目切换后，从真实工作台打开刚迁移的项目，检查总览、里程碑与任务、复盘及灵感入口，并核对未迁移项目仍可读取。将实际包版本、摘要和打开结果随迁移证据保存。若旧应用收到PROJECT_MODEL_MIGRATED，应启用配套应用，不回退读取冻结JSON。项目已切换后不能只把应用退回不支持该格式的旧版；项目资料位于工作区，不属于应用私有dataStores，应用数据schema兼容检查不能证明项目格式兼容。

migrate默认只生成inventory、changes、approvalDigest和待审问题。执行时提交已审阅mapping、approvalDigest与operationId；来源或清单变化会拒绝旧摘要。新项目正文、规模、阶段条件和当前重点可在mapping中明确。有限/持续类型属于业务安排，不能从目录数量推断。

旧完成/取消事项留在历史导航；旧未结束事项为迁移候选，当前承诺和暂停分别保留。缺负责人、阶段条件或历史前置核对的事项不会伪装ready。历史前置保存在legacy_dependencies:{id,source,digest,verification}，未核对时阻止启动；用户可以在新计划中明确替代依赖。

迁移保留旧JSON与检查点，根卡原字节、源摘要和映射保存在迁移任务编号上下文。migration.aliases保存旧检查点到新任务的映射；唯一时接续，多义时澄清。没有新建复盘记录就不会补造新标准下的验收通过。旧management接口对已迁移项目返回PROJECT_MODEL_MIGRATED，旧JSON停止更新。

归档/恢复沿现有project archive/restore入口，治理项目使用同次过渡的结构化引用重定位、目录移动和恢复日志。保留业务状态，不递归归档子项目；工程留原位。预览列出所有受影响治理原件，历史正文和Markdown/Wikilinks仍需按实际入口复核。归档业务写入只读，引用重定位属于显式过渡维护。中断可使用project governance recover或project recover按实际操作ID核对回退。

### 保留项目身份并重组现行安排

已经采用Markdown治理的持续项目，可以在明确授权下用reorganize封存旧阶段并建立新的子项目计划。输入为`{operationId,ifMatch,snapshotPath,newProjects,changes,referenceChanges}`；changes沿用apply格式，newProjects为本次新建的直接子项目目录名。snapshotPath固定为`档案/项目历史资料/<项目目录名>/<批次>`，目标须不存在。总项目稳定ID和路径不变，新的里程碑使用新路径。

该历史目录是普通资料快照，不登记为另一份项目，不重复激活旧ID。旧根卡复制原字节，其余旧材料在同一文件系统内逐项移动；包括大文件、依赖快照和不跟随的符号链接。程序保存逐文件SHA256清单，核对封存前后摘要。工程、聊天和其他项目原件不随之移动。历史正文保留当时写法；现行导航通过原路径到历史路径的清单访问。

referenceChanges可选，每项为`{path,ifMatch,contentBase64}`，仅用于明确列出的现行Markdown导航，支持README、档案/archive.md及知识/能力/其他项目中的文档；调用方负责仅改已核对的引用并保留原文依据。聊天、个人运行数据和工程不在范围内。重组使用同一项目锁及待恢复标识，发布中断后禁止正常读取混合结果；recover预览核对旧资料与当前原件，后续修改或新增内容会阻止回退。完整快照需要扫描全部旧材料，预演和执行应给足时间。

## 错误与验证边界

错误使用PROJECT_GOVERNANCE_INPUT/INVALID/RELATION、CONFLICT、OPERATION_CONFLICT、NOT_READY、PATH、SIZE、ARCHIVED、PENDING、RECOVERY等代码，保留路径/字段或逐项issues。全量关联校验、程序回归、界面操作、当前Agent对话走查与真实用户效果分别记录。跨平台与长期效果只按实际证据声明。

## 统一状态格式升级

schema1治理记录沿migrate生成只读预演，mapping使用evidence_task_id及objects逐ID映射。backlog/ready合并planned，in_progress合并active；blocked必须明确原推进环节，保留障碍，paused须明确暂停前状态及原因。预演给出approvalDigest、源摘要和变更，审阅后提交operationId及approvalDigest。原字节备份和映射随指定任务保存；多文件锁、冲突、中断恢复沿同一apply实现。只读及预演不迁移，归档历史不升级。

## 项目归档与恢复的解释

本节解释能力包与公共程序已经定义的行为。实际过程见验收基本功的[归档与恢复阶段引导](../../abilities/competencies/project-acceptance/references/archive.md)，状态及条件提交见[runtime归档事务](../../runtime/src/projects/governance/lifecycle.js)，旧入口定位见[位置解析](../../runtime/src/projects/governance/locations.js)。

schema2项目保留六主状态；归档范围由位置派生，允许完成、取消或暂停后封存。项目整体搬至档案/项目，父子按显式清单维护，不自动递归；恢复只改变位置，不自动重开工作。归档记录留在archive_history，原字节与事务证据在公共操作日志中。正文及原始聊天保持，旧入口经project locate查阅。当前会话及祖先归档后只能查阅，先恢复并重新核对事实再执行。

Agent和应用均先预览project archive/restore，再提交同一targets、reason、actor，并携带operationId及预览ifMatch。旧格式沿原机制，本节不改变历史记录或自动迁移。

## 新任务自动编号说明

业务方法见项目管理搭档能力包的公共自动取号与建档定义，字段和安全约束由runtime/src/projects/governance/create-task.js及store.js持有，本文只解释调用。

CLI入口为project governance create-task，公共服务为projects.governanceCreateTask。传入operationId、milestone的id/path、name（默认不传stage）及必要任务业务字段；先dry-run，再携返回的ifMatch提交。预览不写文件、不占号，最终编号以提交回执为准。程序在项目锁内取下一个号、创建task.md并维护milestone.tasks与task_counters，取消编号不复用；同一创建重试沿用operationId。schema2 在各里程碑内从 T0、T1 起顺排，不补零，续号时计入历史补零编号。新建顺序任务由程序写入 `numbering_mode: sequential`，使任务在旧字母阶段中也能独立展示。显式 stage 参数仍兼容旧字母格式，不自动迁移旧项目。

## 统一阶段确认与执行边界

新完成及重开后完成里程碑需要现有apply的confirmMilestone意图：{subject:{id,path},scope_digest,source}。read/check返回confirmationScopes供当前范围核对，摘要依据稳定阶段身份、标准、证据版本及下级结论派生；路径归档和改号保留稳定身份，不冒充新的用户确认。工作台source.kind=workbench的调用身份由宿主核验，不能由请求伪造。对话source.kind=chat须引用chat_id、turn_id、message_id，Core核验可读的实际用户消息；Agent负责判断明确阶段通过语义。私密或未落盘来源不自动开放，保留待验收或由用户在工作台确认。

Core在复盘生成user_confirmation及实际确认正文，同一事务更新阶段和复盘；不得直接编辑确认记录。预演不保存事实，范围变化重新核对。旧完成记录不批量补认，新规则不倒写历史。

完成标准沿criteria写可观察结果、核对方法和责任。需要用户或外部结果而缺证时保持review，标准实质变化沿原摘要失效。任务允许多个聊天按编号文档分工，无聊天独占和执行令牌；保存继续核对整体及逐文件版本，冲突重读并合并。具体方法以能力治理定义为准。

## 任务文档上下文机制

接续、回答下一步或写回实质变化时，按[推进复核](../../abilities/partners/project-manager/references/governance.md#推进复核)判断旧行动是否仍指向未解决的任务缺口。结构检查通过不能证明行动仍有效。

任务材料的组织以[任务文档上下文机制](../../abilities/competencies/project-control/references/document-context.md)及[命名词表](../../abilities/competencies/project-control/references/document-names.md)为准。任务主文固定task.md；项目、里程碑主文保持project.md、milestone.md。新目录从 M0/T0 起，编号材料如01背景：范围与来源.md、10调研：全组汇总与导读.md，不在编号后加点号或空格。旧 00task.md 及 P/M 上下文入口继续兼容，读取不触发迁移。

create-task不会创建整套编号材料或成果文件。明确授权保存的材料通过现有条件写入和冲突检查维护；成果保存权限由能力定义及实际用户要求判断，程序不将完成状态解释为成果文件授权。renumber支持省略task_stages的T0映射，保持原主文文件名，不承担历史task.md或里程碑的批量改名。

项目任务数量不设上限，只保留实际在制及状态统计；旧上限字段不再参与可开始判断，界面不展示上限设置。
