# AI连接与执行配置

接口是config的ai.connections和ai.profiles两个领域；实际字段以[AI配置契约](../../../../runtime/src/ai-tasks/profiles.js)和[配置领域](../../../../runtime/src/configuration/catalog.js)为准，没有独立的“ai select”CLI。

先读两域及当前需要的任务用途。connections定义真实连接，profiles通过executorId引用连接；按实际存在的ID选择，名称不是权限或认证证明。kind=codex要求本机真实绝对可执行路径及必要认证目录；kind=api要求支持的protocolId、不含凭据的HTTPS基础地址及env:变量名引用。不能把访问令牌写入JSON或日志，也不能把本机路径推给其他设备作为可用事实。

调整profile前保留其他列表项，核对enabled、executorId及契约要求的超时、重试、输入输出限制；模型名和能力需来自真实可用信息，未知不填猜测。先check和dry-run，获当前授权后write，再用实际write/apply回执及读回确认。连接与配置的默认空列表不等于宿主Agent无法工作，两者不是同一调度入口。

effect=new-task：变更只影响后续新接收任务，已接收任务沿其执行快照；不终止或重跑已有任务。保存、后台应用、认证就绪及真实任务成功分别报告。只需要配置时不额外发起模型调用；请求真实联通验证时再按具体输入和授权跑实际任务并保留独立回执。失败先区分配置校验、缺执行器、路径或认证、网络和模型结果，不以无限重试处理。恢复只回到本次已知配置差异并用新etag，不合并计数或历史任务。
