# 屏幕隐私保护

0.50.0 / code 51。设置页新增整个应用窗口的手动保护开关，默认关闭；开启后保护范围包含欢迎页、设置、聊天、搜索、链接预览、论坛和媒体页面。本次进程内保持选择，普通断开 Telegram 连接不取消，重新启动进程恢复默认关闭。这里尚未自动联动 Telegram 的受保护聊天，不替代已有保存、复制和转发许可检查。

`ContentWindowPolicy` 汇总保护需求并串行执行同一窗口的变更。开启和重新保护必须等系统确认，窗口替换、关闭过程中的新保护请求和迟到响应不能误放行；调用失败保持正文隐藏，提供显式重试和取消。`PrivacyWindow` 调用 `setWindowPrivacyMode` 后回读 `WindowProperties.isPrivacyMode`，不能仅以 Promise 成功或按钮文案冒充生效。`EntryAbility` 在窗口创建/销毁时统一绑定；根视图隐藏正文及浮层，同时保留子组件，避免切换时丢失草稿、话题或设置页面状态。

应用声明 `ohos.permission.PRIVACY_WINDOW`。本地 SDK 将其用于限制窗口截屏/录屏并保护多任务预览；[官方权限说明](https://github.com/openharmony/docs/blob/master/zh-cn/application-dev/security/AccessToken/permissions-for-all.md#ohospermissionprivacy_window) 将 API 11 起的权限列为 normal/system_grant，API 9–10 则为 system_basic。模拟器实际调用、属性回读和截图检查与文档能力分开记录。

原生流程检查默认关闭、开启确认、设置页面保留、源草稿、独立论坛原文、普通断开保留、关闭确认、无账号再开启及新进程恢复默认。截图另做五项像素抽样和文件哈希检查：开启前、关闭后、重启后为普通页面，开启后的设置与论坛应用正文区域为黑色。抽样不含系统状态栏，不能据此断言所有像素、系统录屏、最近任务缩略图或辅助功能访问均已验证。

本轮尝试虚拟多任务键并保留 `privacy-recent-tasks.png`，但尚未可靠建立最近任务界面，因此该图片不计入多任务验证。实际录屏、通知/系统 AVSession 元数据隐私、物理设备和真实 Telegram 保护聊天联动均待验或待补。UI 自动化仍可读取视图属性，屏幕保护不是辅助功能数据隔离。

测试脚本：[原生流程](../scripts/test-screen-privacy-emulator.ps1)、[截图审核](../scripts/check-screen-privacy-captures.ps1)、[核心竞态](../tests/content-window-policy.test.mjs)。首轮驱动在欢迎页设置按钮尚未滚动可见时停止，保留 [失败说明](../dist/runtime-tests/screen-privacy-0.50.0-failed-offscreen/failure.txt)；加入有界滚动后全流程重跑。最终完整范围以 [总报告](../dist/runtime-tests/Harmogram-0.50.0-validation.json) 为准。所有 HAP 未签名，仅 x86_64 运行；真实账号、ARM64、鸿蒙 6.1/平板未验。
