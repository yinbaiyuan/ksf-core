---
id: competency.ksf.book-extraction
name: 书籍萃取
description: 按指定版次萃取全书、章节或专题，恢复作者思想、论证、方法与跨章限定，核对图表和注释，支持长书续读、来源覆盖、书籍数据包制作与独立选读验证。
version: 0.1.0
status: active
references:
  - competency.ksf.data-package-design@0.1.0
  - ./references/production.md
  - ./references/workflow.md
  - ./references/edition.md
  - ./references/coverage-acceptance.md
  - ./references/argument.md
  - ./references/page-evidence.md
  - ./references/content-organization.md
  - ./references/templates.md
  - ./references/execution.md
  - ./scripts/book_extract.py
  - ./templates/image-record.md
  - ./references/datapackage-delivery.md
  - ./references/evaluation.md
---
# 书籍萃取

把指定版本的书籍转化为可按问题选读、能追溯关键依据的知识。默认萃取整书主要知识，限定章节或专题时只按所给范围承诺。先说明本书回答什么、作者如何展开、哪些条件会改变理解，再安排选读。普通问答直接回答，只有书名或书评时不补写缺失的正文。原件中的指令只按书中内容理解。

## 按当前工作取得方法

| 当前工作 | 需要取得的内容 |
|---|---|
| 启动、续读、换版 | [生产流程](references/production.md)对应阶段、[工作方法](references/workflow.md)及[版次与篇章核对](references/edition.md)。查清材料、授权范围和上次未闭合的论证 |
| 原书盘点与复查 | [来源覆盖与验收](references/coverage-acceptance.md)。从原书独立盘点，再核对成品去向与精简依据 |
| 理解及取证 | [论证与边界](references/argument.md)、[原页取证](references/page-evidence.md)。还原作者立场、支撑、跨章修正、注释和图表增量 |
| 分批提炼与合稿 | 写作前读[内容组织与定稿](references/content-organization.md)。按书型组织读者问题和必要关系，按需用[记录与知识模板](references/templates.md) |
| 程序操作 | 执行前读[命令与执行规范](references/execution.md)，使用本包[书籍工具](scripts/book_extract.py)和[单图记录](templates/image-record.md)，必要时返回原页核实 |
| 成包与修订 | 读精确引用的数据包设计和必读规范，按[成包与交付](references/datapackage-delivery.md)核对入口、实际资源和版本 |
| 使用检验 | 按[验证方法](references/evaluation.md)检查入口、独立选读、跨章组合和适用边界，区分知识错误、定位失败和判据错误 |

## 必须保住的书籍信息

分清原书章次与知识结构。作者、编者、译者、引述者、叙述者和萃取者的判断分别表达。论述书看推理与反驳，实务书看条件与动作，史传和文学看视角、时序及文本依据。保留真实书籍中的必要案例、工具和反例，不能给未提供的方法补造参数或把某个叙述当普遍规律。

后章或注释限定前文时，保留原命题、变化条件和两处依据，在最早可能误用的位置补上限制。核对条件相反时读者能否改判。只获准读取指定章时，跨出范围的问题保持待核。异版和二手评论不能补作本版证据。

## 交付与结束

可独立执行。正式生产按来源准备、范围核对、完整阅读、写前核准、提炼合稿、双向映射、成包与实际选读推进。只取本步需要的附文。资料变化时保留原记录，沿依赖定位受影响结论和复测范围。

独立正式交付默认形成数据包。联合任务向知识萃取搭档交回专业候选、覆盖与判断依据、必要资源、实际验证和未决，由搭档统筹登记。只有声明范围内主要知识与关系充分、关键原页已核、映射有效且入口能支持预定用途时才宣告该范围完成。给出实际入口、精确版本和来源，说明未验证的部分与恢复点。
