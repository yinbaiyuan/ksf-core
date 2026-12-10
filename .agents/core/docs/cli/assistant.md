# assistant 命令

已实现。普通助理承载多个搭档的助理机制。assistant.ksf.entry 是受保护的总助理；根 AGENTS.md 只负责启动，不单独注册能力。

## 位置与公共规则

系统区 `.agents/core/abilities/assistants/`，用户区 `能力/助理/`，入口 `assistant.md`。对象以整个承载目录为单位；新用户目录使用完整三段 ID，类型标识为 `assistant`。专业对象边界见[助理说明](../objects/assistant.md)。

五个操作的参数、输入输出、错误码、接管及写入规则统一见[对象命令公共规则](objects.md)，字段契约见[对象元数据规范](../对象元数据规范.md)。日常写入只影响用户区，首次修改系统对象自动派生完整目录及 .upstream/ 基线；不另建本类型的例外语义。

## 调用

```sh
.agents/ksf assistant --help
.agents/ksf assistant list --source all --json
.agents/ksf assistant read assistant.yinchao.sample --part metadata --json
.agents/ksf assistant read assistant.yinchao.sample@0.1.0 --part body --source user --json
.agents/ksf assistant check assistant.yinchao.sample --json
.agents/ksf assistant write assistant.yinchao.sample --data '{"metadata":{"name":"示例","description":"说明用途、结果与边界","status":"draft","version":"0.1.0"},"body":"# 示例定义\n"}' --dry-run --json
.agents/ksf assistant remove assistant.yinchao.sample --dry-run --json
```

示例 ID 为占位用法；不存在的 read/check/remove 报错。去掉 --dry-run 后才实际创建、修改或物理删除整个用户目录。read 默认 --part all，--source 默认 effective；list 返回摘要，不能把列举成功当作正文已读取。

## 检查与实现

check 覆盖公共契约、类型与位置、重复身份、本地精确引用和用户基线，不判断助理正文专业质量。空目录允许，目录或对象损坏会明确报错，部分有效项与完整性分别报告。

本类型复用共享对象服务与测试，不维护独立解析器。测试与真实入口验证的范围、源码位置和失败恢复方式见[公共规则](objects.md)。返回[索引](index.md)。

## 显式迁移

旧协同/cooperation类别改为助理/assistant；原入口与Runtime搭档合并为assistant.ksf.entry。运行接口只接收新类别，历史读取仍保留旧身份及当前身份的关联。

```sh
.agents/ksf assistant migrate --dry-run --json
.agents/ksf assistant migrate --apply --json
```

预览只读。执行前应协调相关写入，更新Core和根入口的工作由已核验的本地切换方案处理；本命令只迁移实例内活跃能力及资源、项目现行引用、对象设置、聊天参与记录和当前工作绑定。关联能力源及已安装包须单独校验和换接，不由本命令擅自改写发行原件。源协议仍为schema_version: 2。

两旧入口身份按聊天的原生轮次去重，延续Runtime runId并保留变量；同键异值或已有未知目标会停止，不静默覆盖。原件字节与旧新身份/runId对应保存在.agents/runtime-data/assistant-migration/state.json，写入新修订。中断后以同一命令恢复，重跑按摘要对账，不重复累计。源数据出现后续变化时保留现场，禁止用旧快照强行覆盖。

原始聊天、签名证据、历史路由和旧发行包保持原文。旧类型不能作为新写入的别名。

## 桌面投影操作

现有assistant query --from - --json和assistant refresh --json继续服务桌面投影。宿主assistant-entry.js桥只接受query/refresh，不提供能力写入或迁移入口。
