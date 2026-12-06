# 0.7.0：输入、草稿、发送与连接架构

2026-10-13，versionCode 8。普通输入、回复目标与临时编辑从页面移入 `ComposerController`；`DraftService` 管理每聊天草稿，`MessageSender` 管理发送与失败重试，`SessionHost` 管理单个 native 客户端的关闭和替换。

## 用户可见行为

- 切换聊天保留当前连接中的文本、提及实体与普通回复，会话列表显示“草稿：…”。
- 编辑已有消息使用独立缓冲，取消或保存编辑后恢复原来未发送草稿。
- 保存失败保留本地输入并显示重试入口；同步草稿冲突由用户选择，不静默覆盖。
- 暂不支持的复杂草稿禁用普通输入，保留远端内容。
- 失败消息提供“重试发送”；操作时重新检查等待秒数、发送权限与特殊身份/回复/Stars 条件。
- 发送结果不确定时保留输入并提示检查记录，不自动重新提交可能已经成功的发送。

离线演示在“周末计划 · 演示”增加一条失败消息，用于验证菜单、重试与 ID 替换。数据为合成数据，重新连接演示会重置，不能证明跨进程持久恢复。

## 协议与竞态

草稿采用固定 TDLib `c15d3f5a` 的 `draftMessage.content / draftMessageContentText`，不是旧版 `input_message_text` 字段。500ms 防抖、每聊天单请求、revision 校验避免旧加载/保存结果清除新输入。发送使用 `clear_draft=false`，收到有效消息身份后只清除发送时的草稿版本，随后显式保存空草稿。

无法完整表示的录音/视频、效果、建议帖子或自定义引用等草稿会被保留并阻止普通文本覆盖。效果 ID 按 JSON int64 字符串判断，非零大整数不会误判为空效果。当前键为 chatId，独立论坛话题草稿尚未支持。

重试使用 `resendMessages` 和原失败消息 ID。相同消息的并发重试共用请求；有效返回替换旧身份，空/无效返回保留原失败消息。再次失败保留新的失败身份供后续重试，迟到回包不能覆盖实时成功/编辑或复活已永久删除消息。实际 pending 状态仍由后续发送更新决定。

连接只允许同一个 service 实例启动一次，重复启动/停止共享在途结果。host 串行等待旧关闭，取消过期连接请求，关闭失败后拒绝启动新客户端。关闭前草稿有最多 1.5 秒保存窗口，进入后台也尝试保存，不能承诺强制终止后完整恢复。

官方语义参考：[Telegram Drafts](https://core.telegram.org/api/drafts)、[TDLib resendMessages](https://core.telegram.org/tdlib/docs/classtd_1_1td__api_1_1resend_messages.html)。实际字段以项目固定 TL 定义和 [核对脚本](../scripts/check-tdlib-api.mjs) 为准。

## 核心验证

84 项核心测试通过，新增 18 项覆盖草稿防抖/最新版本、冲突模拟、复杂内容保护、迟到加载、编辑隔离、跨聊天迟到发送、重复提交、超时不确定结果、重试限制/ID 替换、再次失败的新身份保留、实时发送/删除优先、连接串行/关闭失败与演示行为。严格 TypeScript/项目配置检查通过，91 处生产 TDLib 请求/构造器字段核对通过。

测试读取生产核心源码，跨设备更新使用可控假传输，不能证明真实服务器、数据库恢复或系统调度行为。

## 最终原生验证与产物

HarmonyOS 7 / API 26 / x86_64 Mate 90 Pro Max 模拟器，最终包 **42 项原生 UI 断言通过**：

| 记录 | 结果 | 覆盖 |
| --- | --- | --- |
| [草稿/重试报告](../dist/runtime-tests/composer-0.7.0-20261013-verified/validation.json) | 16 项通过 | 草稿列表预览、跨会话恢复、独立输入/回复、取消回复保留文字、发送后清空、失败菜单与错误、重试身份替换且不重复、发送状态 |
| [消息操作回归](../dist/runtime-tests/messages-0.7.0-20261013-verified/validation.json) | 26 项通过 | 长按菜单、回复、编辑/取消、转发、删除范围与取消、切换后状态保留、系统复制、只读目标错误 |

实际截图与 UI dump 同目录，包含 `failed-menu.png`、`retried.png`、`draft-list.png`、`reply-draft.png`。截图已检查，文本和回复栏均恢复；两份报告绑定下面的最终包哈希。运行时仅测试 x86_64 离线包，ARM64 的 `runtimeTested=false`。

| 包 | 字节 | SHA-256 |
| --- | ---: | --- |
| [ARM64 / 含 TDLib](../dist/Harmogram-0.7.0-arm64-unsigned.hap) | 39,637,272 | `2218da0bd58c56ccd2fbf9cc724cd61a20c1c8e9a1bccebc7f5c9ea230188fd8` |
| [x86_64 / 离线演示](../dist/Harmogram-0.7.0-x86_64-demo-unsigned.hap) | 3,167,275 | `025ea74aad0d9598edc2389157d125e7bcfc3df5ac745414f96053fdd8422947` |

两架构 SDK 构建和 HAP/ELF 审计通过；构建仍有既有设备能力/兼容 SDK 提示，且未配置签名。两份最终记录的 Harmogram 标签 E/F 日志为空，这只代表该过滤条件，不代表全系统日志无错。早期构建、启动/前台切换失败和修复前的回归记录保留，不用于证明当前最终包。

复核命令：

```powershell
./scripts/test-message-actions-emulator.ps1 -Version 0.7.0 -OutputDirectory dist/runtime-tests/messages-0.7.0-20261013-verified
node scripts/validate-message-actions-runtime.mjs dist/runtime-tests/messages-0.7.0-20261013-verified
./scripts/test-composer-emulator.ps1 -OutputDirectory dist/runtime-tests/composer-0.7.0-20261013-verified
node scripts/validate-composer-runtime.mjs dist/runtime-tests/composer-0.7.0-20261013-verified
```

脚本仅接受不含 TDLib 的 x86_64 离线包，全部操作针对模拟数据，不访问真实账号。

## 剩余边界

真实账号草稿跨设备同步、ARM64 TDLib 运行、退出/重启恢复、弱网与系统强制回收尚未实测。没有独立平台草稿持久化，依赖连接内状态与成功提交到 TDLib 的草稿；断网关闭或保存窗口耗尽可能丢失未确认内容。

复杂富文本编辑工具、录音/话题草稿、取消待发、付费/特殊回复修改后重试、完整发件箱、媒体上传、推送、多账号未实现。草稿及其他实体也没有统一内存预算。扩展点见 [ARCHITECTURE.md](ARCHITECTURE.md)。
