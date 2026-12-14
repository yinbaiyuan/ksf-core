# KSF 时间管理 CLI

官方源版本1.0.1，要求KSF Core 0.6.22及以上，应用包不设置操作系统或芯片门槛，使用宿主提供的Node.js运行环境。OmniFocus连接为可选功能，仅限macOS，需要本机应用和自动化授权；中国节假日订阅需联网。业务数据由当前KSF实例保存。本地重复仅支持日、周、月、年；原生复杂规则不被静默简化。

## 全应用撤销与重做

应用与CLI共用最近100步持久业务历史，从此版本启用后开始记录；自动同步、节假日缓存、刷新和维护不入栈。每个业务事务（包括整理、联动日程、清单转换和复盘安排）算一步。先调用history.get取得version及undo/redo.id，再给history.undo或history.redo传入稳定operationId、ifMatch=version、targetId；成功后读取新状态。多窗口头部变化返回HISTORY_CHANGED；同字段新修改或新增引用返回HISTORY_CONFLICT，业务与游标均保持，可明确调用history.skip，传同一版本、目标及direction=undo|redo，保留新修改并跳过该步。不要自动跳过。

撤销恢复原对象ID及字段，保留无关的新修改，不恢复整库或同步快照。operations.get核对未知回执，同一编号重试返回同一结果。已发布的新建任务撤销后通过原同步队列在OmniFocus放弃，重做恢复同一原生ID；项目/标签可恢复停用，不永久删除。history.get.pendingNative表示尚未对齐的撤回。自动同步关闭时补偿保留待执行，恢复同步后执行，不能把本地成功当成两端已完成。重复实例重做完成时保留已有下一实例，不重复生成。

界面工具栏提供刷新、撤销、重做。Cmd/Ctrl+Z与Cmd/Ctrl+Shift+Z在当前窗口及其弹层生效，输入框使用系统文字撤销，组合输入不拦截。尚未保存的编辑优先使用随草稿保存的本地历史；一次日历拖动为一步，连续方向键合并。保存后折叠为一次业务操作，通知关闭不影响历史。

## 当前 OmniFocus 自动同步

连接设置支持 automatic 布尔字段；自动模式需 enabled 与 automatic 同时为 true，旧配置默认仍按原语义。自动模式收取 OmniFocus 收件箱未完成任务，按稳定对应关系检查所有已同步任务的完成状态，回传已整理的下一步/项目行动/日程任务及必要的项目、父任务和标签；保持原归属与标签层级。没有对应关系的将来也许、等待及未整理新任务不会被首次发布；所有已关联任务持续同步归属、标签、日期等支持字段，不因转为等待、将来也许、未整理或清空计划而中断。最早开始已明确但没有计划日期的已整理行动也可发布。旧 remoteProjectIds/localProjectIds/includeCompleted 等配置保留，自动模式不要求逐项选择范围。

后台声明 resident 与 background 权限，在 KSF 主服务运行期间调度，不依赖任务窗口。启动、唤醒/回到前台、进入收件箱请求检查；保存成功后合并约10秒（连续编辑最长60秒），每5分钟补查。退出或休眠后补查。多个触发共用执行租约，发生失败退避重试；未知写入先核对原对象，无法唯一核实则保留待核对，不重复创建。sync.request 接收 reason=startup|wake|inbox|retry、稳定 operationId，仅入队；sync.status 支持 compact=true 的精简状态（不返回对应表），automation 返回调度、成功时间与错误。sync.run/import/configure/resolve/reconcile 保留，配置/结果核对也沿用版本和操作回执。

每轮先收取远端变化再发布本地变化；完成状态跟随原对象，普通同步不重建已完成任务；明确重新打开沿用三方合并。支持重复完成实例与下一实例分开映射。自动模式从原生分页快照读取未改变对象，避免逐任务发起原生调用。连接页只展示自动同步开关、状态、上次成功和必要核对，旧连接草稿仍保留，不代存其余字段。

# KSF时间管理 CLI

所有操作通过应用后端，SQLite 为唯一主库，不直接修改数据库或旧 Markdown。调用前读取当前安装摘要并使用expectedPackageDigest。写操作给稳定operationId，更新带ifMatch（读取返回的版本）；创建使用missing。未知写入先operations.get，不另建操作号重发。

参数统一为 `{expectedPackageDigest,operationId,params:{...}}`。结果为ok/data/versions/warnings/errors。同步默认关闭，普通读写不连接OmniFocus。sync.import按配置范围只读导入（包含完整标签树），不会回写原生；可明确用projectBindings把空的默认流程项目对应到原生项目，避免重复。sync.run进行双向对齐。

## data.simplifyTaskTimes

参数：preview、previewToken。

## data.inspect

参数：无。

## data.init

参数：无。

## data.recover

参数：无。

## data.reindex

参数：无。

## data.backup

参数：无。

## tasks.appointments

参数：id。读取任务的关联日程（包含已取消记录）、时区及时间表版本`versions.personal`。

## tasks.setAppointment

参数：id、appointmentId（选填）、data、ifMatch、taskIfMatch（兼容旧调用可省略，新调用应携带tasks.get的任务版本）。data只接受start/end/allDay，起止遵守日程校验；ifMatch为时间表版本。原子写入日程和任务plannedDate，计划开始始终等于当前日程开始；全天为纯日期，结束不包含。无appointmentId时更新唯一有效日程或创建/恢复稳定日程；旧数据多项日程需明确选择，选择后其余归入取消历史。保留旧ID、备注、来源以及任务期限、预计时长和生命周期。

## tasks.cancelAppointment

参数：id、appointmentId、ifMatch、taskIfMatch。原子取消日程并清空任务plannedDate，保留任务及历史，不恢复旧计划。重复请求沿原operationId核对。

## tasks.convertToPlan

参数：id、appointmentId、ifMatch、taskIfMatch。取消当前日程占用，保留当前日程开始作为普通计划；全天保留日期。不得从已取消日程恢复旧开始。

## data.unifyArrangements

先以preview:true只读预览，返回previewToken、changes、ambiguous。携带同一预览令牌和稳定operationId提交，先完整备份，再原子对齐唯一有效日程的计划开始；来源原件存入机器/统一安排的操作档案。多项旧日程先明确选择，读取本身不迁移，失败沿原操作号核对/恢复。

所有计划写入口（update/arrange/schedule/reschedule/unschedule）、时间表编辑与集中同步共享同一规则：改开始整体移动日程并保留其时长；清空取消日程；纯日期转换为全天。不要将同一安排当作两个独立字段编辑。

## tasks.list

参数：filter、offset、limit。

标签日常浏览使用 `filter.status:"active"` 与 `filter.inheritedClosed:false`，在分页前排除已完成、已放弃及已结束项目／父任务中的事项；父标签包含后代标签。显式查看全部状态时不传这两个过滤条件。此筛选不改变原任务。

`filter.needsOrganization:true` 为应用待分配（原收件箱），包含新收集及已归项目但整理未完整的活动任务。每项附带只读 `organization:{pending,collected,reasons:[{code,label,field,groupId?}]}`；tasks.get 返回相同判定。`workspace.overview.inbox` 给出同一范围的 ids、count、collectedCount、incompleteCount，counts.inbox 为待分配总数，counts.captured 为原始未归项目数。

缺项按整理分支判断：所有当前行动需要有效项目归属；没有可行动分类时提示补分类。下一步行动／安排为项目检查和谁做、精力深度、有效计划日期及预计时长，推迟与截止不能代替计划；指派给他人检查执行人与推迟所表达的检查日期，不要求个人精力、计划或估时；日程表任务检查关联日程完整起止或全天，不额外要求推迟或估时；两分钟事项未完成时仍待当场处理，垃圾／参考资料等待实际分流。归入四个将来也许池后不要求提前安排。根分类和矛盾分类不能算整理完成。以上仅是待分配提醒，不是普通读写的硬性门槛。分类组优先读 organization.classificationTags 中的稳定引用（actionable/actionType/withWhom/energyDepth/assignee）；未配置时只识别唯一同名根“可行动吗／如何行动／和谁做／精力深度／指派给”。不从任务标题猜分类，选择根标签本身不等于已选分类；没有这些分组时只检查是否有标签。委派事项在存在“指派给”分组时检查执行人。

父任务或项目的有效计划可满足计划检查；普通计划可纯日期，不要求时刻、截止、重复或预计时长。四个将来也许项目及其子任务已明确去向，退出待分配，不要求提前分类或排期；已完成、已放弃及继承关闭的任务不进入。其他搁置或未来推迟不会掩盖未整理事项。这些仅为查询提示，不阻止用户保存、完成或自行安排。

`filter.container:'inbox'` 继续只读物理收件箱及其子任务，供来源同步和归属操作使用，不能用它代替待分配清零核对。查询不改变任务的项目、标签、日期或版本，不触发 OmniFocus 同步。

数量口径：`counts.all` 是自身状态仍为 active 的全部任务；`inbox.collectedCount + inbox.incompleteCount = counts.inbox` 只覆盖待整理范围，未来池看 `counts.future`。三者之和不必等于全部：已整理完整的活动任务已退出待分配，继承关闭的活动对象也不进入。核对差额时按稳定任务 ID 逐项查归属及 organization/effective，不能为凑数改任务或放宽筛选。

应用入口统一更名为“待分配”。目录为“全部事项”、分隔线、“新收集”“整理不完整”；全部事项只汇总后两类，使用 counts.inbox，不是 counts.all，不纳入已整理事项或将来也许。原有 page=tasks、taskScope=inbox、container.kind=inbox 和会话／草稿键保持兼容，OmniFocus 的原生收件箱仍使用原名称。

## tasks.get

参数：id。

## tasks.create

参数：name、note、container、tagIds、flagged、estimatedMinutes、businessLinks。

## tasks.update

参数：id、patch。

## tasks.move

参数：id、container。

## tasks.organize

参数：id、destination、pool、container、tagIds。

## tasks.arrange

参数：id、container、plannedDate、estimatedMinutes、schedule。

## tasks.schedule

参数：id、plannedDate、estimatedMinutes、schedule。

## tasks.reschedule

参数：id、date。

## tasks.unschedule

参数：id。

## tasks.complete

参数：id、at、actualWorkDate。

## tasks.reopen

参数：id。

## tasks.drop

参数：id、at。

## tasks.progress

参数：id、text、occurredAt、actualMinutes、links。

## projects.list

参数：无。

## projects.get

参数：id。

## projects.create

参数：name、note、type、tagIds、deferDate、plannedDate、dueDate、reviewInterval。

## projects.update

参数：id、patch。

## tags.list

参数：无。

## tags.get

参数：id。

## tags.create

参数：name、parentId、status、childrenAreMutuallyExclusive。

## tags.update

参数：id、patch。

## timetable.get

参数：无。

## timetable.update

参数：data。

`data.busyBlocks`中的日程必须有`start`和`end`。`allDay`缺失或false为定时日程，双端必须含时刻且end晚于start；true为全天日程，新编辑以`kind:date`存储开始包含、结束不包含区间。界面结束日期包含当天。例如一天全天的start为2026-11-28、end为2026-11-29。旧allDay=true时刻值只读按日期范围兼容。输入未完整保存在界面草稿，不能写入业务日程；版本检查、原子写入与操作号对账不变。普通任务的plannedDate仍允许纯日期或单个时刻，不要求end，也不由预计时长自动生成日程。

## settings.get

参数：id。

## settings.update

参数：id、patch。

## records.list

参数：date、text。

## records.get

参数：id。

## records.create

参数：name、note、date、startDate、endDate、refs、category。

## records.update

参数：id、patch。

## workspace.overview

`directoryCounts.projects[id]` 和 `directoryCounts.tags[id]` 各返回 `{active, all}`，分别对应项目／标签视图的未完成和所有状态范围。项目包含子任务的继承归属；标签包含后代并按任务去重，未完成范围排除继承结束的任务。该数量覆盖整个对象范围，不随界面搜索缩小；由同一工作区快照计算，不读取前端的局部任务缓存。

参数：date。

## calendar.week

参数：startDate。

## reviews.list

参数：date。

## reviews.mark

参数：id、confirmed、reviewedTaskIds、date、snapshotToken。

## sync.configure

参数：patch。

## sync.preview

参数：无。

## sync.status

参数：无。

## sync.import

参数：projectBindings。

## sync.run

参数：无。

## sync.resolve

参数：conflictId、choice。

## sync.reconcile

参数：pendingId、remoteId。

## referenceLists.list

参数：无。

## referenceLists.get

参数：id。

## referenceLists.create

参数：name、note、items。

## referenceLists.update

参数：id、patch。

## referenceLists.capture

参数：id、itemId、name、note。

## referenceLists.convertProject

参数：projectId、preview、previewToken。

## operations.get

参数：id。

## links.projects

参数：无。

## links.objects

参数：name、scope。

参考清单为category=reference-list的普通记录，专用接口维护items（id,parentId,name,note,archived,order）与review（roundId,currentItemId,seenIds,skippedIds）。get附带linkedTasks及只读sourceHistory。update的patch仅支持name/note/items/review/archived；归档代替删除。capture需要清单ifMatch，返回新收件箱任务及referenceSource；重试沿原operationId。convertProject先preview:true取得previewToken与项目版本，再同一基线实际提交；后端先备份，事务保存清单、源档案、旧ID定位与原生项目排除，移出运行中的项目和任务。转换不调用OmniFocus。

日期值：date(YYYY-MM-DD)、datetime(RFC3339,timeZone)、floating(本地日期时间)。任务仅deferDate、plannedDate、dueDate、estimatedMinutes；schedule只作为旧输入归档兼容，不再驱动范围。计划不占用真实dueDate。

先data.inspect，空库显式data.init。workspace.overview和calendar.week是派生查询。sync.preview只读连接与范围，sync.run返回作业后沿原ID operations.get至终态。冲突使用sync.resolve；未知原生写入使用sync.reconcile核对，不盲目重试。

## 简化任务时间模型

任务时间只使用deferDate、plannedDate、dueDate、estimatedMinutes。计划允许纯日期或日期与时刻；预计时长可空，不推导结束时间、不建立任务预约，也不改变真实截止。tasks.arrange原子保存container、plannedDate及选填estimatedMinutes；tasks.schedule保留为兼容命名；tasks.reschedule只改计划日，tasks.unschedule只清计划，估时与期限保留。

旧schedule仅为兼容输入：mode/end/budgetMinutes归档到机器/旧执行安排；预算只补缺失estimatedMinutes，已有估时优先。旧fixed转时间表独立busyBlocks并保留来源；之后改任务计划不自动改约，应在时间表修改该预约。data.simplifyTaskTimes先preview:true取得previewToken，再以稳定operationId和previewToken执行；同事务保存任务、独立预约、档案和回执，未知结果沿operations.get核对。升级日常实例前先data.backup。迁移不调用OmniFocus；历史原生托管说明在后续主动同步时对齐，手机编辑保留冲突。

任务shouldUseFloatingTimeZone为可选布尔值，统一本人直接设置的推迟、计划、截止，纯日期不变；完成和放弃日期是独立历史事实。tasks.update支持completionDate/dropDate：填写切换相应结束状态，清空当前结束日期恢复active，保留审计历史和显式实际工作日。当前原生桥接无法安全回写历史结束日期，出现UNSUPPORTED_LIFECYCLE_DATE时可明确仅本地或采用原生值，不通过重复完成伪造日期。

## data.migrateSQLite

只读预览：params 为 `{preview:true}`，返回 counts、referenceItems、operations、inventory、previewToken。显式执行：params 为 `{previewToken}`，外层保持同一稳定 operationId。来源变化返回 CONFLICT；已经切换但响应中断先用 operations.get 核对原号。不会重读旧 Markdown 覆盖 SQLite。

## data.exportMarkdown

params 为空；稳定 operationId 对应一次一致快照，返回导出路径、revision 与文件摘要。普通保存不更新导出文件。

## workspace.changes

params 为 `{sinceRevision,date}`；返回 revision、changeSets、unchanged，有变更时附带一致的 compact workspace。upsert 中包含 kind/id/data/version，removed 中包含 kind/id，invalidated 给出受影响集合。日期改变需重新 overview，不能沿旧日期投影继续套用。

`workspace.overview` 兼容 `mode: compact | full`；界面使用 compact，完整同步资料通过 sync.status 查询。原有 data/versions/operationId 保留，SQLite 写入另返回 changeSet。

## data.identitySession

只读取得本次应用身份交接的工作区草稿种子和旧版草稿记录引用；前端仅在宿主持久会话不存在时读取，再通过公共durableSession创建当前应用身份的会话。不会覆盖已有草稿或自动提交旧输入。

## Agent边界

时间管理搭档和四项基本功只使用本应用公共CLI。应用代码负责SQLite读写、确定性校验、OmniFocus获取、集中合并及更新；方法不直接操作外部工具或原件。规则是建议，不能代替本人决定。维护期的身份交接工具tools/consolidate-identity.mjs仅在两套应用正常关闭和停止后显式运行，使用预览指纹、备份、候选校验和可重试切换，不是日常业务入口。

## data.identityArchive

参数为空，只读取得身份交接时保留的旧Demo业务快照、完成历史及来源信息。它不是运行库，也不用于覆盖新版当前字段；旧项目、任务和标签ID可通过对应get接口定位正式对象。

## reviews.get

参数：id。

## 将来也许与整份回顾（当前规则）

将来也许使用统一项目列表：四个未来池作为项目固定保留；其他活动／搁置项目只有到期需要回顾时才加入，完成回顾后退出。侧栏只有“全部事项”和项目列表，不另设待回顾分类。`workspace.overview` 的 `future` 提供同一次快照下的 `pools`、`tasks`、`total`、`dueProjects`、当地 `date` 和 `timezone`；顶层 `dueProjects` 使用同一队列。队列按应用时区的真实当地今天判断，包含今天，不包含明天；与预测或复盘选中的日期无关。`reviews.list` 的旧 `date` 参数保留兼容但不改变队列日期。

`reviews.get({id})` 一次返回 `project`、完整未完成 `items`、必要的已关闭 `ancestors`、`reviewedTaskIds`、`snapshotToken`、`date`、`timezone`、`reviewDue` 和 `reviewable`，同时返回项目及任务版本。它不分页，也不按可用性过滤，Agent不得以搜索、折叠或当前屏幕可见范围代替完整回顾。

实际核对整份项目后，使用稳定 operationId 调用 `reviews.mark({id,ifMatch,snapshotToken,reviewedTaskIds,confirmed:true})`。`ifMatch` 为刚读到的项目版本，任务范围和令牌原样取自 `reviews.get`。同一事务核验项目及任务快照；`REVIEW_CHANGED`／`CONFLICT` 时重新读取并请用户重新核对，不自动重试标记。新界面不传选中日期，默认以真实当地今天更新检查记录；兼容旧调用仍允许 `date` 和不带令牌的全范围确认。完成回顾只更新项目的 lastReviewDate／nextReviewDate，不完成任务、不安排今天、不重置周期，也不自动同步 OmniFocus。

保存失败保留现场；结果未知调用 `operations.get({id:原operationId})`，不要生成新编号重复提交。普通任务编辑、安排、完成和移出使用既有任务接口，完成后重新读取完整回顾范围。主动提前回顾同样使用此流程；已完成、已放弃项目不可标记。

### 统一项目列表与全部范围

`workspace.overview.future.projects` 是界面唯一项目目录：四个池按原顺序常驻（`pinned:true`），后续追加已到期的普通项目（按检查日期排序，`pinned:false`）；池已经到期时不重复追加。每项含id/name/nextReviewDate/reviewDue/ids。`future.itemCount` 是此列表全部项目的未完成事项数，`future.tasks`／`ancestors` 返回同一范围内的完整未完成任务及必要祖先。“全部事项”的项目、任务和数量使用这份目录，空的到期普通项目也保留以便回顾。`future.pools` 与 `future.total` 保留兼容含义，仍只对应四个池及池内未完成数。

选择任意目录项目均通过reviews.get读取整份项目，使用同一个任务大纲、检查器与完成回顾操作。四池完成回顾后继续显示，普通项目完成回顾并更新下次日期后退出；这一变化只影响查看范围，不完成、迁移或隐藏底层真实任务。原先四池独立scope会恢复为相同项目，不再保留一套独立池浏览逻辑。

### 项目浏览与逐项引导

界面进入单个项目时先展示普通清单，顶部仅保留项目信息和“逐项回顾／继续回顾”；不常驻项目切换器、项目序号或“完成回顾”。点击入口后按项目完整未完成范围逐项决定“放回待分配”或“已查看，暂不做”，选择后自动进入下一项。暂停继续、重开接续与重新开始均在既有应用持久会话中保存，不新增业务对象。

引导使用任务、必要祖先和项目版本核对看过范围；新增或变化的事项重新进入待看，已完成、放弃或移出本项目的事项退出当前范围。搜索和折叠不影响引导范围。看完后在引导总结处明确“完成本次回顾”，仍按完整快照与原操作编号调用 reviews.mark；失败及未知结果保留现场并核对原回执。CLI 原有完整项目确认契约保留，不增加逐项浏览字段作为业务写入的硬性前置。

四个也许项目在目录中常驻；应用判定已到回顾日期时显示问号标记（悬停可查看日期），未到期不显示。完成回顾后标记消失，项目仍保留。普通到期项目使用同样标记。

逐项回顾只提供“放回待分配”和“已查看，暂不做”两项决定，选择后进入下一项。后者仅保存 UI 浏览进度；前者调用 tasks.organize({id,destination:"inbox",ifMatch,operationId})，原子迁回收件箱，清空当前任务全部标签、旧项目返回线索、推迟／计划／截止日期、重复规则、预计时长及关联日程；保留备注、历史和子任务关系，等待统一整理。该去向不沿用输入中的 tagIds，后续整理时再重新选择标签。含子任务的任务整组迁入收件箱，子任务自身字段保持。普通本地操作不自动同步 OmniFocus。

### 新建任务与快速收集

工具栏“新建任务”（Mod+N）在当前任务列表录入，“快速收集”（Mod+Shift+N）使用轻量弹窗，仅保存标题及可选备注到待分配。普通创建只写本地，不触发OmniFocus同步。

`tasks.create`新增可选`plannedDate`（沿用任务DateValue）及`afterTaskId`（同父级插入锚点）；与名称、备注、container、tagIds一并原子提交。锚点消失或已换父级返回`CREATE_POSITION_CHANGED`，不留下新任务；重新定位须由调用方明确选择。未提供锚点时沿用末尾追加。锚点不成为任务字段。现有创建调用保持兼容。

快速收集回车保存并关闭；“保存并继续”确认成功后再清空。备注内回车换行，Mod+Enter保存并关闭。Esc及关闭保留草稿，遮罩不关闭。创建草稿保留完整提交快照和稳定操作号；未知结果用`operations.get`核对原编号，禁止重发新编号创建同一任务。

## projects.deletePreview / tags.deletePreview

参数：id。只读返回名称、受影响数量、previewToken 及对象版本。核心流程保护沿用原定义。

## projects.delete / tags.delete

参数：id、previewToken、confirmed:true、ifMatch；必须给稳定 operationId。项目删除保留全部任务，直接子任务移回待分配，内部子任务层级、标签、日期、时长与历史保留。标签删除只移除此标签的直接关联，直接子标签提升一级；不删除任务或后代标签。相关个人视图及匹配偏好同时移除并归档。预览后相关内容变化返回 CONFLICT，需重读范围并重新确认。

普通删除仅本地保存，不调用 OmniFocus；来源映射留档，本地移除的定义在 sync.import 与 sync.run 中不重新导入。尚在运行或结果待核对的同步需先结束。

## projects.restore / tags.restore

参数：deletionOperationId，给新的稳定 operationId。按原 ID 恢复对象及删除时改变的引用；相关数据或同步状态后来变化时返回 CONFLICT，保留删除档案，不能覆盖新修改。operations.get 可核对未知删除或恢复的原操作。界面删除后仅显示约3秒的成功提示，不提供撤销按钮；恢复使用上述公共接口，不新增垃圾箱。

## projects.deletePreview

参数：id。

## projects.delete

参数：id、previewToken、confirmed。

## projects.restore

参数：deletionOperationId。

## tags.deletePreview

参数：id。

## tags.delete

参数：id、previewToken、confirmed。

## tags.restore

参数：deletionOperationId。

## appointments.save

参数：id、data。

仅用于独立日程。`data.id` 与 `id` 一致，包含标题、起止绝对时间、全天标记及备注；使用时间表的 `ifMatch`。关联任务的日程仍通过任务检查器维护。保存不会改变任务计划或截止日期。

## appointments.cancel

参数：id。

使用时间表的 `ifMatch`。保留原日程并将状态改为 cancelled，释放占用。不可取消关联任务的日程。

## holidays.status

参数：无。

返回订阅配置、时区、最近检查和成功更新时间，以及逐年的 ready／cached／unpublished／error 状态、公告来源与本地缓存。读取不触发联网；conflicts 按日期返回未来已有安排与当前作息的冲突，可定位到预测，原安排保留。

## holidays.configure

参数：patch。

使用时间表的 `ifMatch`；支持 enabled、source（holiday-cn）、offProfileId、workProfileId。开启时必须明确指定已有的放假、补班日模板；不按名称猜测。配置随时间表保存，下载数据单独缓存。关闭保留已有缓存。

## holidays.refresh

参数：year、force。

通过后端检查指定年份及相邻年份；year 默认当前时间表时区的年份。普通检查每日去重，force=true 为手动更新；失败保留最近成功缓存，未公布年份明确标记。所有写入使用稳定 operationId，未知结果先 operations.get。生效顺序为本人日期例外＞节假日与调休＞每周作息，再扣除具体占用。刷新只重新计算容量和冲突，不移动任务、修改截止日期或日程，也不写入 OmniFocus。

### 标准作息的推荐语义

界面维护唯一的默认周表，通过跨日期矩形拖动设置每天同一推荐时段。日模板与既有引用在存储中保留兼容，界面不提供新建或切换多套标准作息。时段的 purpose 表示推荐活动；历史 availability 字段不用于任务准入或安排限制，容量只是参考估算。不再仅因安排落在推荐时段之外产生 RESERVED_TIME 或 CALENDAR_APPOINTMENT 警告。已有任务、日程、截止日期与实际占用保持原语义。

### 跨日期推荐时段对象

`timetable.get/update` 的时间表新增可选 `periods`。每个推荐时段只保存一个对象和稳定 `id`，`scope.kind=weekly` 时 `scope.days` 为星期数字1—7，`scope.kind=dates` 时为明确日期字符串（最多366天）。多天不生成多份时段，日期列只投影同一对象。

```json
{"id":"routine-work","scope":{"kind":"weekly","days":[1,2,3,4,5]},"start":"09:00","end":"18:00","endDayOffset":0,"purpose":"工作","availability":"available","state":"active"}
```

起止时间和推荐活动放在对象上；跨日结束用 `endDayOffset=1`。更新保留对象ID，修改 `scope.days` 调整适用范围。`state=cancelled` 保留来源屏蔽信息，防止已替换的旧按天副本重新出现。`replaces` 是兼容来源引用，不是额外的时段副本。界面可将语义相同的旧日时段投影成一个可编辑身份，第一次修改才保存该对象；读取及安装不改写旧模板、引用或草稿。

日期对象可替换它在指定日期继承的周时段，其余日期继续使用原周对象。本人日期覆盖仍优先于节假日及标准周表。节假日配置和日期覆盖的既有 profileId 字段也接受 `weekday:1` 至 `weekday:7`，表示实时引用默认周表对应星期，既有模板ID继续兼容。时段和作息均为推荐，不限制任务。整体保存沿原 `ifMatch` 与稳定 `operationId`，并发冲突保留草稿，未知回执按原操作对账。

跨日期时段在网格上以连续色带显示，一段连续日期只绘制一份边框、标题和交互目标。主体拖动平移整个对象，保持日期跨度和时长；左右边缘调整适用日期，上下边缘调整时间，Shift拖动保留重划范围。非连续适用日期保留真实空隙，所有部分仍属于同一ID。键盘左右键平移日期，上下键平移15分钟，Shift加左右键调整末日（Alt同时按下调整首日）。

时段可选 `category` 为 `work`（工作）、`study`（学习）或 `life`（生活），与自由文字 `purpose`（推荐活动）独立保存。省略或 `null` 表示未分类，旧时段不按活动、模板名或历史 availability 自动归类。新建时段默认工作，可随时修改或清空。分类仅供查看参考，不用于任务筛选、容量分区或执行限制；跨日期修改分类仍只更新原对象。

## dailyReview.list

参数：无。

## dailyReview.get

参数：date。

## dailyReview.save

参数：date、form。

## dailyReview.complete

参数：date、form、token。

没有实际推荐时段的作息按未知处理，包括已命名但空白的周作息、空白日期例外、节假日引用的空作息及取消最后一个时段后的日期。空白日期覆盖仍阻止继承，不自动回退周表；日期性质和说明保留。查询返回 `known=false`、`capacity.known=false`，容量与余量为 `null`，不产生 `OVER_BUDGET`；已有任务估时、安排与真实日程重叠提醒保留。前一天跨日时段的尾部继续显示，但不能据此推断空白当天的全部容量。

日复盘使用普通内容记录，统一通过 dailyReview 接口维护，不能用 records.update 覆盖其快照与版本。dailyReview.get 返回 token、record._version、form、实时 facts 与只读 latest；历史报告使用 latest.facts，不从当前任务重新覆盖。dailyReview.save 需要 ifMatch（新建为 missing），保存 form 的 remember、adjust、tomorrowTaskId 三个选填字符串。dailyReview.complete 另需 get 返回的 token，原子保存版本并应用明日选择；任务变化返回 REVIEW_CHANGED，报告变化返回 CONFLICT，输入应保留并由本人核对。重复调用保持原 operationId 和相同参数，结果未知先 operations.get。dailyReview.list 无参数，返回日期、草稿或完成状态及版本数。

日期例外中的标准作息虚线框仅作固定参考，包括当前继承的标准时段和被日期覆盖的标准参照。参考框不是按钮，不提供移动、缩放、删除、键盘调整或编辑入口；标准作息只在标准作息页维护。日期例外在网格中另行拖动绘制，点击网格不新建；已绘制的实际日期例外可整体移动、缩放和编辑。参考不写入时间表或参与容量，空白作息继续按未知处理。

日复盘日期约束：`dailyReview.get` 仅接受应用当地今天及以前的日期，并返回 today/access。新建及首次完成仅限 today；过去只有含已完成版本的报告可 save/complete 作为补充或更正，历史草稿不能跨日首次完成。未来返回 REVIEW_DATE_FUTURE，过去无已完成报告的写入返回 REVIEW_DATE_CLOSED。历史更正保留 facts 和 arrangement，不重新安排任务；tomorrowTaskId 与原报告不一致返回 REVIEW_ARRANGEMENT_READ_ONLY。已确认的原操作可按相同 operationId 对账或重放，日期变化不产生新写入。

收件箱清空事实：dailyReview.get 返回独立的 inboxClearing，dailyReview.list 返回 inboxClearedDates，不从 reports 的 facts.inbox 推断是否清空。统一对象事务检测活跃收件箱任务含子任务的真实非空→空，仅成功提交后记录首个当日事件；保留 at、timezone、operationId 和前后数量。重放、回滚或失败不产生新事件，0→0不计。cleared=false 表示没有可靠清空记录，不能证明旧日期从未清空。该记录不随复盘完成冻结，也不支持人工勾选伪造。

节假日订阅页以已保存配置显示“未启用／已启用／已生效”等状态，不再用尚未保存的勾选表示订阅生效。首次明确选择放假与补班采用的标准作息后，点击“启用并更新”一次保存并下载；已启用时修改作息使用“保存并更新”。所选作息预览只读已保存周表，标准作息未保存时明确提示。下载失败、缓存与待公布分别反馈，不将失败显示为更新成功；按年份列出实际放假／补班日期，支持定位日期例外。关闭订阅保留缓存与未提交作息输入，任务、日程及OmniFocus数据不改排。

日期例外按生效来源显示：普通日期的标准作息为固定只读虚线参考；节假日和调休采用的实际作息为实线，并覆盖该日的标准周作息，不叠画被覆盖的标准框。借用同一每周时段的普通日期与订阅日期分开投影，连续同类订阅日期保持连续色带。放假作息为空时该日保持未知，不回退显示标准工作时段；本人日期调整仍优先。显示投影的来源标记与ID不保存到时间表、不改变原任务或日程。

## tasks.process

参数：id、branch、form、expectedVersions、inboxOnly（选填），以及 ifMatch。branch 为 trash、future、reference、twoMinute、next、project、delegated、calendar。调用前读取任务、整理设置和目标对象；expectedVersions 用 `类型:id` 为键（settings:organization、tags:标签ID、projects:目标项目ID、records:参考清单ID、timetable:personal）。分类标签根和所选子标签均核对版本。

form 按分支提交：next/project 使用 withWhomId、energyDepthId，plannedDate 和 estimatedMinutes 表达计划与预计投入；可暂缺，保存后仍提示整理不完整。deferDate 选填，不再代替计划；delegated 使用 assigneeId/assigneeName 及必选 deferDate（检查日期），不再要求和谁做与精力深度。日期只有明确修改才传入，旧草稿中的日期不自动互换；next/calendar 使用 container；project 使用 projectName；delegated 增加 assigneeId/assigneeName；future 使用目标未来池 container；reference 使用 referenceListId 或 newListName、referenceName/referenceNote；twoMinute 必须 confirmedComplete=true；calendar 使用 appointment 起止与 allDay，可带 appointmentId 选择已有日程。相对日期先按应用时区转为明确日期，不自动生成截止。

转入将来也许（future）撤下当前执行安排：清空旧标签，仅保留“将来也许”分类；清空推迟、计划、截止、预计时长、重复规则和标旗，取消本任务关联的活动日程，保留标题、备注、附件、推进与关联、子任务及来源历史。旧草稿携带的日期不重新套用。tasks.organize 的 future 分支采用同一规则；直接修改项目归属不隐式清空任务。所有清理与迁移同一事务，可通过业务历史撤销。

一项处理使用一个稳定 operationId。任务、项目、参考清单、日程与真实清空记录一起提交；失败回滚，重复请求返回原回执。返回 taskId、task、branch、outcome 及关联引用。inboxOnly=true 会再次确认任务仍属于真实收件箱；任务已迁出返回 NOT_IN_INBOX。相关版本变化返回 CONFLICT，分类缺失返回 PROCESSING_CONFIGURATION，已关闭任务返回 INVALID_STATE；保留草稿，不推进队列。未知结果先 operations.get 核对原操作。参考资料原任务保留，tasks.get 的 processingReference 返回已存入条目，可在应用里追溯。

设置现收敛为时间与日历、匹配偏好、连接与同步、数据与恢复。默认去向项目与核心流程标签由系统直接保护；人员和自定义选项仍可编辑，任务仍可使用核心标签。原 organization 设置入口转至项目管理，既有组织配置与接口保留。匹配偏好以紧凑列表展示采用状态、适用范围与推荐时段，选中后编辑一项详情，沿用草稿、版本冲突和未知回执恢复；所有偏好只供安排参考。

## sync.request

参数：reason。

## history.get

参数：无。

## history.undo

参数：targetId。

## history.redo

参数：targetId。

## history.skip

参数：targetId、direction。


## tasks.deletePreview / tasks.delete / tasks.restore

任务本地删除使用与项目、标签一致的预览、确认、版本和操作号机制。deletePreview 接收 id，返回 previewToken 及任务版本；delete 接收 id、previewToken、confirmed:true、ifMatch。仍有子任务或返回引用时拒绝删除。关联日程、今日重点及记录的实时 refs 同事务清理，历史复盘快照及追加式审计保留。

已同步任务只在 KSF 删除并排除后续收取，不隐式删除或改写 OmniFocus 原件。restore 接收 deletionOperationId，恢复原 ID 和被本次清理的引用；无关新修改保留，同字段冲突停止。普通撤销／重做也包含任务删除。先保存 data.backup；未知结果沿 operations.get 核对原操作号。

## 本地任务重复

`tasks.update.patch.repetitionRule` 使用 `{ruleString, scheduleType, anchorDateKey, catchUpAutomatically?, method?}` 或 `null` 移除。日／周／月／年 RRULE 支持 `FREQ,INTERVAL,BYDAY,BYMONTHDAY,BYMONTH,BYSETPOS,WKST,COUNT,UNTIL`；例如工作日 `FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR`、每月第二个周五 `FREQ=MONTHLY;BYDAY=2FR`、月末 `FREQ=MONTHLY;BYMONTHDAY=-1`。数字、枚举、重复字段、互斥次数／结束条件在保存时校验；非法规则返回 INVALID_REPETITION，超出本地支持的字段返回 UNSUPPORTED_REPETITION，不保存或截断。既有原生复杂规则只读保留，遇到本地无法解释的规则停止本次完成并提示，原任务保持。

`tasks.complete` 及 active→completed 的显式完成日期设置，在原事务中创建下一次任务；复合任务处理的“两分钟已做完”和父任务自动完成同样处理。完成与生成作为一个历史步骤，失败整体回滚，原 operationId 重放返回同一个下一实例。返回任务的只读 `recurrence` 记录系列、次数、前后实例ID；不能通过 patch 编辑。不追补升级前已完成任务，不增加定时进程。未到下次开始时间仍按当前关注的日期门槛隐藏。

Regularly 从原日期继续；catchUpAutomatically=false 保留一次漏做的过去日期，为 true 时跳过已过期次数。FromCompletion 从实际完成的当地日期起算，并保留原时间和各日期间的日历关系。COUNT 包含初次及自动跳过的有效次数，下一实例保存扣除已消耗次数后的剩余 COUNT，保持与原生重复上限一致；UNTIL 包含结束日期／时刻；非法月日和不存在的夏令时时刻跳过，不算一次；月末请明确 BYMONTHDAY=-1。纯日期、浮动时刻与固定时区时刻分别保留，秒／毫秒不丢失。依据日期未填写时采用已有业务日期；全无日期则给下次设置可开始日期，不凭空增加截止。

下一实例复制内容、标签、预计时长、归属、链接及附件，清空完成／放弃／实际工作日和推进记录。任务组整体复制子树与活动关联日程，保留日历关系，使用新稳定ID；重复组中的子项不另外生成分支。旧实例及其日程作为历史保留。放弃不自动生成下一次；恢复旧实例后再次完成不会生成第二个下次。修改历史完成日期不追加重复实例。

KSF 本地完成时向 OmniFocus 发送 suppressRepeat 的完成操作，由 KSF 发布已创建的下一实例，避免两端各生成一条。已关联任务的下一实例沿原项目与标签结构自动发布。原生先完成仍按原链路收取；普通任务两端同时完成时采用已经产生的原生下一实例并沿本地ID对应，保留本地修改。任务组两端同时完成且对应关系无法唯一核实时整轮停止，提示 UNVERIFIED_REPEAT，不能猜测复制或重复发布。撤销／重做沿原历史和同步撤回机制，保持实例ID；未知回执沿 operations.get / sync.reconcile 核对，不重复执行。

日期规则参考 RFC 5545 §3.3.10（https://www.rfc-editor.org/rfc/rfc5545）及 OmniFocus 重复说明（https://support.omnigroup.com/documentation/omnifocus/universal/4.10.1/en/inspector/）。

## sync.inboxPerspective

仅在本人明确要求修改原生待分配透视时调用，不随普通同步自动运行。先用 `{id,preview:true}` 取得原规则、候选及 previewToken；核对后用 `{id,preview:false,previewToken,confirmed:true}` 和稳定 operationId 提交。保留原排除范围、未知与停用规则，补项目与可行动分类检查，普通行动改查计划，日程有计划开始后不再无条件进入。委派检查日期与两分钟分支保留。原生透视没有日程结束字段，只能检查计划开始；KSF继续检查真实起止／全天。预览后变化返回 CONFLICT；原规则持久备份，未知结果使用同一参数与操作号重试，先读回实际规则，不重复创建操作。此操作不修改任何业务任务、项目、标签或同步配置。

该接口支持 `inspect:true` 只读原生实际规则；需要恢复本次规则变更时，传 `restoreOperationId` 指向原修改操作，仍先预览再确认提交。恢复和变更均保存原始规则并在原生 setter 前核对完整快照。原生“在收件箱内”的归档字段为 `actionHasNoProject`，不能用任务属性名推测谓词；`actionIsInInbox` 已在写入前拦截。规则原样读回仅证明归档一致，交付仍须核对原生界面实际筛选。

只读排查单任务时可传 `{id,inspect:true,taskId:<本地任务ID>}`：应用按现有同步映射即时读取原生任务和透视诊断，返回本地估时及原生持续时间的值、类型与有限数检查。不会触发同步、改任务或改透视；未关联任务返回 NOT_LINKED。同步快照与这次直接读取须分别表达，不以旧快照代替原生当前值。

自动同步的首次发布门槛只适用于没有对应关系的本地任务：将来也许、等待和未整理的新任务继续保留本地。所有已经关联 OmniFocus 的任务持续合并支持字段；转为等待、移入／移出将来也许或回收待分配、缺少分类或日期时，项目、父任务、标签和日期均不因首次发布门槛被跳过。沿用原生ID，不创建替身；双端同字段变化保留冲突，未知迁移先核对原操作。sync.status 的待同步数量按相同范围计算，不能把尚未回写的已关联任务变化报成aligned。

## tasks.deletePreview

参数：id。

## tasks.delete

参数：id、previewToken、confirmed。

## tasks.restore

参数：deletionOperationId。

## desktop.overview

参数：无。只读返回应用当地今天的当前关注任务（沿用相同排序与版本）、最近两项未结束日程、总数和快照时间。仅投影必要字段，不返回全量同步映射、不初始化任务库。卡片完成调用既有 tasks.complete，并沿 operations.get 核对未知结果；快速收集打开现有应用收集面板和草稿，日程只取时间表真实起止或全天。

counts.inbox 沿用待分配规则（新收集＋整理不完整）；counts.todayTodo 按默认预测今天的未完成任务去重，包含今天稍后才能开始及跨日／全天关联日程中的任务，不含独立预约；counts.todayFlagged 为其中任务自身 flagged=true 的直接标旗任务，不计项目或父任务继承旗标。counts.todayDue 按应用时区统计今天有效截止且未完成的任务，同一任务只计一次，不含往日逾期。桌面“今天标旗”“今天待办”和“今天截止”均直接打开今天完整预测，不附加筛选。四项是不同维度，不相加作为总数。已完成、已放弃及继承关闭任务不计入。
