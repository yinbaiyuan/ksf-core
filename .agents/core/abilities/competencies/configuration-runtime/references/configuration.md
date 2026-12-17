# 配置接口与生效

程序契约来自[配置命令](../../../../runtime/src/commands/configuration.js)、[领域目录](../../../../runtime/src/configuration/catalog.js)及[配置服务](../../../../runtime/src/services/configuration.js)。先用本实例启动器执行config list/read，不从说明猜支持。

config list --json列出领域、字段、capabilities、scope和effect；config read <domain> --json返回state、etag、values、effective及application。静态读/检查/预演不启动服务，不创建默认文件。缺失可使用程序默认值，损坏须保留原件。runtime领域的静态effective/application可能unknown，不能据此断言已应用或失败。

候选保存为JSON文件，执行config check <domain> --from <file> --json，然后config write <domain> --from <file> --if-match <read返回etag或missing> --dry-run --json。执行相同write去掉dry-run，再读回；需要实际重新应用时使用支持的config apply <domain> --if-match <当前etag> --json。reset支持--fields，仍带当前etag并先dry-run，不因修一个字段清空全域。顶层更新，嵌套对象和items列表整体替换；没有本次变化不重写。

服务端口只在service领域只读展示，修改走service port；不要将port混入config write service。sources领域只读，关联分发交源方法。collaboration.user/bot的长期修订交总助理按人设维护处理，USER/BOT原文不复制进能力或公开证据。AI、通信等runtime实际写入/应用会自动连接后台；service自启动有操作系统适配，平台不支持须返回限制。检查saved与application失败是否并存，先核实当前保存值及错误，再决定重试或恢复，不拿旧etag覆盖。
