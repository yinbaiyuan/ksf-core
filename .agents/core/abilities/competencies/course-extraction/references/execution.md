# 命令与执行规范

## 运行条件与固定位置

Python 3.10及以上，标准库即可，无需网络、模型API或依赖安装。程序负责机械处理，大模型负责知识、案例、关系与图意判断。先从当前KSF对象读取结果取得本能力有效目录。

```sh
COURSE_TOOL='<本能力有效目录>/scripts/course_extract.py'
COURSE_DIR='<实际课程目录>'
COURSE_WORK='<实际课程目录>/萃取工作'
COURSE_PACKAGE='<本次知识包实际目录>'
python3 "$COURSE_TOOL" --help
```

所有命令从终端执行，Agent宿主可经`functions.exec`中的`tools.exec_command`传入真实命令。路径采用可靠shell引用；必要参数中含引号等特殊字符时用结构化进程参数，避免文本插值。stdout为执行回执，知识和过程材料均保存为MD。

```text
萃取工作/
  材料清单.md                    程序生成的来源路径、摘要和行数
  来源映射.md                    模型给语义对应，程序检查定位并保存
  进度.md                        真实产物摘要及下一步
  文件检查.md                    程序结果与检查边界
  图片识别/
    图片清单.md                  来源、位置、实际图片、摘要和处理声明
    识别记录/img-0001.md         模型识别结果与核验声明
    局部图/                      按实际需要建立
  测试/<运行ID>/                 逐轮固定版本、问题、答案和评判
```

可用`--work`将工作材料放到本次任务允许的其他位置；所有后续命令使用同一位置。程序只在明确工作位置写生产记录。包由模型和数据包定义方法组织，知识内容保持一个主要维护版本。

## 1. 材料准备与全文读取

明确纳入来源后逐个传`--source`，路径相对课程目录或使用其内部绝对路径。程序不根据目录内容猜测哪份是完整课程。

```sh
python3 "$COURSE_TOOL" prepare --course "$COURSE_DIR" --source '<课程正文.md>' --work "$COURSE_WORK"
# 多个纳入文件再增加 --source '<另一正文.md>'；独立图片附件也可登记为source。
python3 "$COURSE_TOOL" read --work "$COURSE_WORK" --source src-0001 --start 1 --end 160
```

`prepare`输出实际sources/images数量，建立材料和图片清单；对Markdown内联图片保留每次出现的来源上下文，登记本地文件或远程缺口。HTML、引用式图片及课件附图需要模型补充盘点，可通过额外source明确纳入；准备回执不是完整性验收。JSON或其他材料可登记定位，程序不将其中内容自动当作课程知识。

`read`返回带行号文本、摘要、起止行和总行数。按真实行数连续读取，截断则缩短区间补读；读取回执不自动证明模型已经完整理解。来源变更时先查看实际差异，再用同范围的`prepare --refresh`更新摘要；源范围改变则使用新的工作目录，以免混淆基线。

## 2. 图片识别和保存

```sh
python3 "$COURSE_TOOL" image-prompt --work "$COURSE_WORK" --id img-0001
```

该命令返回实际图片路径、当前摘要、源前后各约8行上下文、视觉调用代码、识别要求和结果文件位置。模型需补读不足的上下文。

在当前Agent的`functions.exec`中执行返回的代码：

```javascript
const r = await tools.view_image({path: "<image-prompt返回的path>"});
image(r.image_url);
```

模型实际取得像素后，使用[单图模板](../templates/image-record.md)形成临时MD输入，逐项写入可见事实、关系、解释、知识、未知和写回位置。关键数字、单位、方向与条件回看复核。关键事实按“对象—字段—取值—单位/周期—限定—结构对应”核对。小字、低分辨率、勾选密集、相邻行易混或原图与正文/判据不一致时，必须实际看清对应局部；长图先看全图结构，再以本地裁切工具取原始分辨率区域、必要时放大后通过同一视觉工具查看。原件不改，局部图放在工作目录`图片识别/局部图/`，记录原图摘要、裁切坐标和实际看见的范围；仅放大模糊像素不能制造确定性，必要时取得更清晰原件。

逐项检查数值、单位、周/月/年周期、至少/至多/不等否定限定、全部勾选与行列归属、箭头方向和阶段对应。核对准确后记录原图事实，不把推断写成转录。原件仍不清时注明未辨认字段及用途影响；原件清楚但旧文字、识别记录或评分不同，则带原证交争议裁定，不能直接把事实改成未知。已有图像记录可按相同摘要复用，发生关键字段争议时仍回原图，不用旧记录为自己作证。

```sh
python3 "$COURSE_TOOL" image-save --work "$COURSE_WORK" --id img-0001 --from '<已填写识别记录.md>' --status 待复核 --tool 'functions.exec/tools.view_image'
# 实际完成复核后，更新同一输入，保存核验声明：
python3 "$COURSE_TOOL" image-save --work "$COURSE_WORK" --id img-0001 --from '<复核后识别记录.md>' --status 已核验 --tool 'functions.exec/tools.view_image'
```

程序校验实际图片摘要、必要MD章节、占位符和声明工具，记录时间并保存到`图片识别/识别记录/<ID>.md`，同步清单声明。程序不独立证明模型看过图；真实视觉调用与上下文在任务证据中可追溯。纯文字核验或确认装饰图可按实际处理记录`text-review`或`visual-review`及理由，不能虚报模型识别。

后续通过`cat '<工作目录>/图片识别/识别记录/img-0001.md'`读完整记录，将核实知识写入主题正文，再更新“知识写回”。图像变化则标回待识别；远程或缺失图片先取得真实文件再继续。API视觉仅在明确选择、接口配置与有效授权具备时使用，默认当前Agent视觉读取。

## 3. 模型萃取与来源映射

大模型通读完整纳入范围，结合已核验图片，按基本功的知识成果标准写主题、案例与关系。模型形成知识对应后执行：

```sh
python3 "$COURSE_TOOL" map --work "$COURSE_WORK" --id method-feedback --source src-0001 --start 120 --end 156 --target "$COURSE_PACKAGE/反馈方法.md" --heading '适用条件' --note '方法与条件；本次已回源核验'
```

`map`要求源摘要未变、行号有效、正文和标题真实存在；保存源位置及正文摘要。相同知识可对应多段来源，多条映射共享知识ID；同一ID及同一源区间再次登记会更新该行。正文修改后对受影响映射重新确认并登记。源文件/图片语义、关系类型及案例真实性由大模型确认；程序只做定位和版本检查。

`cat "$COURSE_WORK/来源映射.md"`反查；必要时`read`核对源行号。逐章覆盖、合理精简和未决按[覆盖复核与验收](coverage-acceptance.md)在生产资料说明；映射行数不能证明全课无遗漏。图片知识在记录中保留实际图和上下文，可把其来源正文位置映射到知识，同时注明图片ID。

## 4. 保存与恢复

```sh
python3 "$COURSE_TOOL" checkpoint --work "$COURSE_WORK" --file "$COURSE_PACKAGE/datapackage.md" --file "$COURSE_PACKAGE/反馈方法.md" --next '继续第二章，第161行；复核img-0002'
python3 "$COURSE_TOOL" resume --work "$COURSE_WORK"
```

模型先保存并读回正文、映射和图片记录，再checkpoint真实文件。`--file`可重复，覆盖所有需要固定的当前产物与生产记录，勿包含进度文件自身。程序写摘要与下一步，恢复时核对来源、图片和快照输出，并返回改变或缺失清单。

`resume`不修改材料也不自动将变更判作错误；模型检查其影响后接续，相关源变更先核实再refresh，更新主题后重登记映射与快照。进度不是第二套完成证明，全文读取范围及已核验事实按实际填写。

## 5. 文件和资源检查

```sh
python3 "$COURSE_TOOL" check --work "$COURSE_WORK" --package "$COURSE_PACKAGE"
```

检查入口存在、MD内联链接/图片目标、包外和绝对依赖、常用标题锚点、当前源与产物摘要、映射源行和标题，以及图片记录结构。保存`文件检查.md`并返回错误和警告。

退出码0仅表示已实现范围内未发现机械错误；1为检查未通过；2为输入/执行错误。HTML和引用式链接有警告并须人工核对，锚点按常用规则近似检查；动态链接和复杂Markdown需实际读取复核。外部依赖作为离线交付缺口报告，不进行联网访问。隔离迁移检查按声明环境执行。

文件检查不检查知识意义、源真假、案例充分性、关系因果或全课覆盖，也无法独立确认看图声明。完成来源对账、模型语义检查与独立答题后分别给出结论。

## 6. 重复测试

按[测试规程](evaluation.md)使用`eval-init`、`eval-record`、`eval-amend`和`eval-report`。实际新作答或改包后复测使用新运行ID；对同一固定输入及答案的评判勘误，先由模型或人按争议规则形成裁定，再追加勘误，不改原题、答案或初评。

```sh
python3 "$COURSE_TOOL" eval-amend --work "$COURSE_WORK" --run course-a-r01 --case Q1 --id adjudication-01 --supersedes initial --verdict 未通过 --reason '已回源确认的具体判定理由' --basis '<含原证位置和裁定结论的MD>' --reviewer '<实际裁定者>'
python3 "$COURSE_TOOL" eval-report --work "$COURSE_WORK" --run course-a-r01
```

`--supersedes`首次填`initial`，后续填本题当前生效勘误ID；同ID或过期前项拒绝写入。`--basis`必须是实际非空裁定文件，程序固定其路径与摘要，变更会使勘误失效待复核。结果追加在同轮`评分勘误.md`，不更改`结果清单.md`。`eval-report`的`counts`与`effectiveResults`按有效勘误计算，`originalCounts`保留初评；引用失效或链不一致的题记待判定并报告错误，不能沿用过时通过。无勘误时兼容既有运行。当前裁定依据失效时先待判定；实际重新核准后保存新的裁定文件、追加替代当前项的勘误，旧依据失效留历史警告。原题、包、答案或勘误链被篡改则先处理完整性问题，不能用新评分掩盖。程序不理解依据，也不自动批准裁定或生成评分。

## 7. 标准数据包交付检查

最终产物必须按[标准数据包制作与交付](datapackage-delivery.md)通过数据包设计与正式对象接口形成。

```sh
python3 "$COURSE_TOOL" package-check --work "$COURSE_WORK" --ksf-root '<当前KSF根>' --ref '<完整data-package.ID@精确版本>'
```

`package-check`从KSF注册信息定位包，调用原生check与精确版本user read，拒绝把普通MD目录当成正式对象；最终模式要求active。制作中可使用`--allow-draft`检查候选，但不能作为最终交付。结果保存在`标准数据包检查.md`；`deliveryReady=false`提醒调用方另行完成语义和实际选读验收，程序不自动宣布整课完成。

本课程交付默认自包含，包内文件检查比公共数据包规范的可外部访问范围更严格；必要例外须先明确实际交付环境及验证路径。映射目标必须属于当前检查包，避免以另一份知识正文冒充本包覆盖。
