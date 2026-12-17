# AI 任务服务首版接入说明

应用开发的唯一入口为[应用开发者手册](app-development/README.md)，公共调用契约见[统一AI接入](app-development/ai.md)。本文保留架构/实例操作及既有验证依据；接口新增包括describe、事件hasMore和SDK材料上传辅助。
本页说明已实现的调用方式和边界；职责、生命周期与架构约束以[设计主件](ai-task-service.md)为准。模型质量与真实业务验收分别记录，不以接口可用代替。

## 配置与调用

工作台「系统设置 → AI 服务」配置连接与执行配置。设置保存在当前实例的 `.agents/user-data/ai/`，与浏览器偏好分开。先保存连接，再检查连接，最后配置应用使用的 profile ID。修改已有标识会另存为新项，原项及引用它的应用保持不变。切换执行方式时保留启用状态和并发上限，只有当前方式对应的字段会写入配置。

启用 API 连接及其执行配置时需要指定非空模型。检查、写入预览和实际保存都会核对连接与执行配置的兼容性。CLI 使用默认模型时，先指定模型或暂时停用相关配置，再切换到 API。应用可选列表会跳过缺少模型的已启用 API 配置及带有不支持选项的 Codex 配置。

- API 连接支持 `openai-responses-v1` 和 `openai-transcription-v1`，对应 OpenAI 文本/专用文件转写，基础地址示例为 `https://api.openai.com/v1`、凭据引用 `env:OPENAI_API_KEY`。切换供应商使用明确协议，不能仅改地址推定兼容。
- Codex 连接使用 `kind: codex`、可执行文件绝对路径、可选的 `codexHome` 和并发额度。受管生成仅支持 macOS 上的 `codex-cli 0.178.0` 和 ChatGPT 文件登录。连接检查运行 `--version` 和 `login status`。本地登录检查和实际执行都在独立临时配置目录中链接账号的 `auth.json`，详见[平台兼容](runtime/platforms.md)。
- 执行配置声明 `id`、`executorId`、`enabled`、`model`（API 必填）、`timeoutMs`（1000—3600000）、`maxAttempts`（1—5）、`retryDelayMs`（0—60000）、`maxInputBytes`（最多 128 MiB）、`maxOutputBytes`（最多 512 KiB）。可选 `reasoningEffort`。支持输出 Token 限制的文本 API 可配置 `maxOutputTokens`。Codex 配置此字段会返回 `AI_CAPABILITY_UNSUPPORTED`。字节限制只约束接收的正文，无法限制模型消耗。

SDK v1 应用后端可以直接调用公共服务，或打包使用 SDK 的 `createAIClient(context)`：

```ts
import { createAIClient } from '@ksf/sdk/ai-tasks';

const ai = createAIClient(context);
const accepted = await ai.submit({
  contractVersion: 'ai-task-v1',
  idempotencyKey: 'meeting-2026-10-27:minutes:v1',
  profileId: 'text-openai',
  instruction: '整理纪要，区分决定与提议，缺少信息时明确保留未知。',
  inputs: [{ kind: 'text', name: 'transcript', text: '虚构会议材料' }],
  outputSpec: { format: 'text', mediaType: 'text/markdown' },
  context: { businessRunId: 'meeting-2026-10-27', stepId: 'minutes' },
});
// 与业务步骤一起保存 accepted.aiTaskId，再退出普通 RPC。
const current = await ai.get(accepted.aiTaskId);
```

底层方法为 `context.services.call('ai', method, paramsArray)`。公共方法为 describe、submit、get、cancel、events、register、readResult。前端先调用自己的应用后端，appId/version/releaseDigest 由受管进程的服务桥绑定。客户端提交 appId 会被拒绝。v1 应用不强制迁移，原 workspace/tasks 服务签名不变。

`watch(id, {afterSeq, signal, intervalMs})` 使用有界短轮询；断开 UI 订阅不取消任务。先按hasMore排空当前事件分页，再在终态或 reconciling 返回，应用按业务规则继续处理或等待核对。生成结果的最终 revision 应与业务步骤一起保存，避免重复推进。

## 材料与结果

`register({name,mimeType}, text)` 支持最多 512 KiB 文本；普通提交总请求最多 768 KiB。引用使用 `{kind:'material',materialId,sha256}`。材料归属、大小与摘要会核对，不接受任意工作区路径。

音频走 `POST /api/ai/material-upload?instanceId=<有效应用租约>&name=<编码后的文件名>`。正文为二进制流，MIME 放在 Content-Type，使用当前工作台 X-KSF-Token 与同源保护；最多 128 MiB。上传不代表转写适配器接受该大小。首版转写单文件上限 25 MiB，支持所声明的音频格式；时长和实际解码由供应商验证。输出 `{text,segments:null,speakers:null}`，不造时间戳和说话人。

JSON 输出根类型为 object，所有对象显式 `additionalProperties:false`，字段列入 required，可空值用 null 类型。支持的有界子集为 type、properties、required、additionalProperties、items、enum、const、anyOf、description、title、minimum、maximum、minLength、maxLength、minItems、maxItems；未知关键字、过深结构和不能映射的原生约束在接收前拒绝。首版 methodRefs 仅接受空列表，选定的方法正文请明确作为 text 输入；不自动运行 KSF 入口或能力路由。

成功输出先保存结果文件，再保存任务聚合。`get` 返回有界 inline value 与结果摘要；`readResult` 再核对已保存结果的身份和摘要。失败候选不会作为成功输出供应用采用。

## 管理与恢复

管理接口全部为会话保护的 POST：

| 路径 | 请求 | 作用 |
| --- | --- | --- |
| /api/ai/inspect | {} | 最近 100 个任务的运行摘要、连接与模型摘要和后台异常提示。排除正文、凭据引用、原始错误和本机路径 |
| /api/ai/config | {kind:"connections" 或 "profiles"} | 读配置及全局 revision |
| /api/ai/config | {kind,config:{revision,items}} | 乐观校验后更新整类配置 |
| /api/ai/check | {executorId,ifMatch} | 使用 ai.connections 的 etag，本地检查前后核对连接版本，不调用模型 |
| /api/ai/probe | {profileId,operationId,confirm:true,versions:{connections,profiles}} 或 {aiTaskId} | 主动确认后用两个配置域的 etag 提交一次固定短句，按任务编号查询进度。待核对期间只读取原任务，未确认停止时禁止在当前页重复测试 |
| /api/ai/storage | {operation:"estimate"} 或 {operation:"clean",version} | 预估占用和保护原因，确认后按版本清理冗余临时文件。任务结束、执行退出和收稿以最晚时间为准，满 7 天后方可清理 |
| /api/ai/desktop | {} | Desktop 会话连接状态；不创建线程或模型轮次，不接受执行操作参数 |
| /api/ai/task | {aiTaskId} | 按编号读取历史任务的管理摘要，不含上下文和输出。原应用通过自身任务接口收稿 |

任务重试只用于已知可安全重试的限流或输出修复，保留任务编号并创建新 attempt。API HTTP 5xx、发送后网络断线及未完整取得响应均保守进入 reconciling。OpenAI Responses 使用 store:false，只取最终文本并校验，不保存推理过程；没有可查询的持久上游结果时，不具备自动 API 对账能力。取消后未确认停止的执行继续占用并发名额。取消或截止后收到可确认执行结果的回执，系统更新退出状态及用量，保留取消或超时结论，不再发布结果。等待重试时取消，上一轮的错误保留在该次尝试中。

每次尝试由监督进程启动独立的 Codex App Server，通过 stdio 收发协议消息，在临时线程中生成文本或结构化结果。不回退到 Exec，不接受工具执行授权。增量仅用于预览，只有成功终态且通过校验的结果可采用。进程停止使用当前 worker 持有的 child handle/process group；恢复时只核对带 task/attempt 身份的回执，不根据历史 PID 杀进程。原始事件、stderr、reasoning 与工具日志不持久保存。

每根由单写者持有 writer.lock。启动时验证任务版本、请求摘要、事件序列和成功结果；运行中任务先进入 reconciling，不批量重排队。CLI worker 在服务断开后停止其子进程并保存回执；恢复后按回执结束原 attempt。损坏记录、未知版本、归属不明的锁保留并报错。文件/目录同步与原子替换已经实现；真实断电、Windows 文件系统和长期运行尚未实测。 成功任务文件仅保存结果格式和引用。恢复时按任务、尝试、格式和摘要核对结果文件，所有查询以该文件为准。

活动监视器按执行尝试汇总已知用量。即使文本 API 拒绝或未完成输出，也保留响应中有效的输入和输出 Token 数。缺失的数值保持未知，费用未知为 null。待核对期间仍保留并发占位。只靠事后回执确认退出的尝试无法还原准确执行时长，相关任务不计入平均执行时长，等待回执的时间也不计入峰值并发。同一次尝试的迟到回执按字段补齐已知用量，两个快照不累加。timedAttempts 表示可核实执行区间的尝试数。若只有部分尝试可核实，peak 是下界。有尝试但全部缺失时返回 null，没有尝试时返回 0。

首版尚无 API 远端查询或人工结算回填入口。结果未知时，界面可读取诊断和取消，但取消不会释放未确认停止的执行额度；不要改动任务文件来绕过该约束。CLI 已实现监督回执对账，API 对账扩展仍需供应商可验证的依据。

## 应用后台入口

需要常驻的 SDK v1 应用声明 `backend.lifecycle:"resident"`，同时在 permissions 列出 `background`，后端返回 `startBackground()`。主服务启动、安装/启用后启动此入口；按需应用使用 `on-demand`，业务持续期间用 tasks.run 或持久后台保活。`dispose()` 应停止计时器。后台保留与 tasks.run 的短期保活分别管理，不用永久任务阻塞更新。后台不能自行越过在途调用/操作的排空条件。

应用的日期、时区、定时、补跑、业务状态和发布回执仍由应用代码保存。Core 不解释“早会”“日刊”或业务 DAG。机器离线不承诺准点，具体补跑/截止策略由应用实现。

## 验证与交付边界

已提供公共核心、适配器、进程故障、服务桥和后台生命周期测试；真实 Codex 及安装应用的真实调用单独运行显式脚本，使用虚构材料。真实文本 API 需要后台凭据，真实音频需要单独的转写供应商与配置。用户已确定早会当前只做本地核对导出，团队文档/发送后续接；早读来源、时间和定时启用由独立应用配置；后续真实业务验证由所在项目记录，不从公共 AI 服务推定配置已就绪。两个业务应用在独立工程中交付，不随 Core 自动安装；本轮没有公开发行。
