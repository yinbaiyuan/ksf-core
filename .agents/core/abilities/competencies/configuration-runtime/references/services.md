# 服务操作与恢复

实际接口见[service命令](../../../../runtime/src/commands/service.js)及[服务管理](../../../../runtime/src/services/service-manager.js)。均由本实例固定入口执行：

- 查询：service status --json、service doctor --json、service logs --json；核对root、state、实际port、pid、控制身份及诊断，不转抄控制令牌。
- 运行：service start/stop/restart --json；没有--dry-run。open还会打开工作台，只有确需打开时使用。默认不force；忙碌或APP_BUSY时核对实际任务与允许中断范围，不能为通过检查强停。
- 端口：service port <1-65535> --json；立即保存并返回restartRequired，不自动重启。CLI不接受if-match或dry-run，先核对当前值、端口占用与允许影响，再按授权执行；不能终止占用端口的未知进程。保存值与运行中的实际端口分别读回。
- 登录自启动：service autostart enable/disable/status --json，或使用service配置领域的版本条件和dry-run。设备范围按本机平台能力核对，不为普通检查自动启用。

启动后service status的running核对了本机控制身份与健康入口；doctor仍可能degraded，应列具体子服务或前端缺口，不宣称工作台和所有AI都正常。stopped、busy、upgrade-required、unresponsive及部署中分别按真实错误处理。优先诊断日志和当前事务，不删除锁/控制文件冒充恢复；版本事务恢复交系统版本维护。

改端口时先保留本次前值和服务原状态，按实际业务允许的时机停启，确认新入口对应本实例。失败可能已经保存新端口或启停了一部分；先status/read，必要时恢复本次端口、重新启动并核对。恢复到“原先停止”时应停止本次测试服务；有后来编辑或任务时不覆盖。日志仅保留本次必要且脱敏的部分，运行回执不是版本发行或日用升级证明。
