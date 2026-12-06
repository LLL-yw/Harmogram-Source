# 系统通知许可与本地测试入口

0.158.0 / code159 源码候选。在设置中新增“系统通知”，可在登录前或离线演示时打开。完整交付保持0.151.0，本轮按用户选择不启动模拟器或操作设备。

进入页面只查询系统许可；用户点击“允许系统通知”才调用HarmonyOS许可请求，之后再次读取真实OS状态，不从API正常返回推断同意。已有许可不重复弹窗；未允许时不会自动申请或发送测试。许可允许后还需另行明确点击“发送本地测试提醒”。

平台适配使用已安装SDK的 `notificationManager.isNotificationEnabled`、UIAbilityContext重载的 `requestEnableNotification`、`publish`、按ID和label的 `cancel`，以及AbilityKit WantAgent。另提供API13能力检查后的 `openNotificationSettings` 入口；用户拒绝首次授权后可明确打开系统设置，返回后重新读取许可，不从打开设置推断授权。测试内容固定标注“Harmogram · 本地测试”，不接收账号/聊天/消息数据。相同ID/label更新同一测试提醒，清除仅针对这一个固定测试，不调用cancelAll，不处理音乐或其他聊天提醒。

点击测试提醒的WantAgent只启动当前应用的同一Ability，无聊天编号、消息编号、凭据或外部URI。关闭设置页后，尚未完成的WantAgent准备不能继续发布；已经发出的请求不会因页面关闭被自动重发或撤销。单次操作互斥、同意图并发合并；系统错误脱敏，未确认发布提示先检查系统通知栏。

设置页使用现有玻璃卡片与可滚动正文，固定底部许可重读按钮。发布成功只提示“测试提醒请求已提交，具体展示以系统通知设置为准”，不声称用户已经看见、响铃或点击成功。没有自动发送、周期测试、读取剪贴板或采集音频。

新增24项核心适配契约检查，使用明确的假OS适配器验证只读进入、独立请求/测试、许可回读、拒绝/错误、不沿用过期许可、单条固定内容、并发、关闭前后晚结果、清除范围、系统设置入口和快照隔离。这些检查不执行系统API，不是原生权限弹窗、实际通知展示或点击验证。SDK及后续原生状态按实际记录更新。

全量2287项核心、512处固定TL核对、严格类型/项目、本地文档链接和3项发布导出契约通过。实现使用已安装API26 SDK中API11起的现代字段（notificationSlotType、notificationContentType、actionType、actionFlags），兼容声明的API12基础；系统设置入口单独检查API13能力。WantAgent交互参考[OpenHarmony官方通知指南](https://github.com/openharmony/docs/blob/master/en/application-dev/notification/notification-with-wantagent.md)，具体签名仍以本机固定SDK为准。

首次SDK在ArkTS编译阶段拒绝页面错误状态中的对象展开，尚未生成本版HAP；改用显式字段后重新构建，核心业务与测试未变。原始SDK日志和初始源码快照保存在dist/runtime-tests，不把这次失败当成通过。

修复后的构建源 `f4d8f472bd51a18006f7fe836fc909e140862085` 的1021个跟踪文件在三个SDK目标构建前后一致；三个未签名HAP/ELF及原始SHA/源码绑定核对通过，记录在 `sdk-only-0.158.0-continuation.json`；[源码CI](https://github.com/LLL-yw/Harmogram/actions/runs/41988688142)实际成功。没有运行本版本系统API或取得原生截图，不据此提升完整交付版本。

尚未接入Telegram通知组的系统投递、静音/默认scope和内容保护策略、消息通知撤回/点击定位、Push Kit、后台保活或真实账号推送。0.157应用内活动提醒与本页独立；本地测试成功也不能证明上述能力可用。系统许可、通知栏展示、WantAgent点击、手机/平板和本版视觉仍待后续授权的原生验证。
