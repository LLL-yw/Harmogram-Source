# 手动未读标记

0.20.0 / versionCode 21。长按主列表会话，选择“手动标为未读”或“取消未读标记”。主列表显示独立的“未读标记”，可以与置顶及真实未读消息数量共存。取消手动标记不清空真实未读数，也不发送消息已读回执；本批没有批量已读入口。

ChatUnread 只发送 `toggleChatIsMarkedAsUnread`，不根据 RPC 成功本地造状态。ChatStore 读取初始 `chat.is_marked_as_unread`，并通过 `updateChatIsMarkedAsUnread` 更新标记；`updateChatReadInbox` 继续单独处理真实未读数，出站已读水位与气泡回执保持独立。真实客户端打开会话后，服务器可能根据读取状态更新标记，应用遵循后续更新。

同会话/同向请求共享在途结果，相反意图在完成前拒绝；幂等状态不重复请求，旧连接与迟到结果隔离，错误不暴露服务端细节。长按原生菜单保留置顶操作，清除一种标记不会顺带清除另一种，当前草稿保留。

新增 6 项核心测试；当前 **245 项核心测试、138 处 TL 核对、严格类型/项目检查及双架构 SDK/HAP/ELF 审计通过**。原生脚本为 [test-chat-unread-emulator.ps1](../scripts/test-chat-unread-emulator.ps1)。Telegram 状态为离线合成，真实账号标记同步、重启保持、ARM64、6.1/平板仍待验。

最终 **9 项本包原生检查通过**，覆盖菜单/取消、手动标记/清除、真实 3 条未读保留、与置顶共存及顺序、单独取消置顶、草稿保留。见 [总报告](../dist/runtime-tests/Harmogram-0.20.0-validation.json)、[原生报告](../dist/runtime-tests/chat-unread-0.20.0-final/validation.json)。截图已检查；主列表三入口使“扫码加好友”文字挤压，已列下一项布局修复，不影响二维码功能的历史验证。
