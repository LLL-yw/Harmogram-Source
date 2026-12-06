# 0.10.0：代理链接与扫码路由

后续 0.11.0 已接入外部 URI 冷/热启动、连接前暂存和明确查看，代理仍复用此预览确认；当前范围与新包证据见 [INCOMING_LINKS.md](INCOMING_LINKS.md)。下文保留 0.10.0 的实现/验收边界，扫码相册仍待验。

2026-10-14 启动，2026-10-15 完成这一批实现与验收记录，versionCode 11。在 0.9.0 代理管理基础上，加入设置中的“链接 / 扫码导入”，与已有“扫码加好友”入口共用 `ProxyImportPanel`。扫描结果是代理链接时展示代理确认页，联系人或群链接仍走原来的资料流程。外部系统 URI 注册、冷启动链接暂存和跨应用跳转尚未接入。

依据 [Telegram 官方代理链接文档](https://core.telegram.org/api/links#proxy-links) 支持 `t.me/socks` / `tg://socks` 和 `t.me/proxy` / `tg://proxy`。域名还允许既有的 telegram.me / telegram.dog；接受 tg: 简写。Socks 用户名/密码为可选参数；MTProto 链接密钥允许十六进制及 Base64/Base64URL，解析后统一为十六进制 API 配置。HTTP 代理仍可以手工设置，没有假造官方 HTTP 代理链接格式。

固定 TDLib 源码 `LinkManager.cpp`、`ProxySecret.cpp/.h` 和 `ConnectionCreator.cpp` 用于核对参数、密钥尺寸及重复配置行为。重复导入相同代理复用标识；仅保存不会关闭已经启用的同一配置。手工编辑选择不启用时，针对 TDLib 编辑仍保留激活的语义，显式调用关闭代理。离线传输同步这些规则，仍不建立网络连接。

## 解析与确认规则

纯核心 `ProxyLinks` 在本地解析。拒绝伪造域名、userinfo/端口等不支持的 URI authority、片段、未知/跨类型/重复参数、损坏编码、控制字符及不合法地址/端口/密钥；参数只解码一次，链接上限 2048 字符。错误不回显链接或认证值。

`ProxyImportController.preview` 不查询、添加或启用代理，可观察快照仅含类型、服务器、端口和认证是否存在。确认时先刷新本地配置，再保存；提供“添加并启用”和“仅保存”。取消、停止和并发有保护。失败或结果不确定会消耗这次确认并要求返回列表核对，避免自动重复提交。

页面输入为密码类型，预览隐藏用户名、密码及 MTProto 密钥；原始链接和认证值不放进 Preferences、剪贴板或日志。成功、取消与离开清除页面持有内容。系统扫码继续使用 ScanKit 自带相机/相册界面；模拟器按钮输入演示链接，不冒充物理摄像头识码。

## 验证进度

123 项核心测试通过（本轮新增 14），严格类型/项目检查及 111 处生产 TL 请求/构造器字段核对通过；两架构 SDK 编译/HAP/ELF 审计通过。

- ARM64：40,040,286 字节，SHA-256 `9dc6fd71b27e631082ce98ebfcdbe1540ee67f9fe961546df7fce7c549803e6a`，含真实 TDLib，未签名、未运行。
- x86_64：3,570,183 字节，SHA-256 `8b35f22bd58a6cefb36cd74b96ba4c52ca5838aeb61a3e2a94a00091c9becc1f`，离线传输，不含 TDLib，未签名。

原 HDC 目标消失时，检查发现所有模拟器进程已关闭；按已接受的设备配置启动 Mate 90 Pro Max，使用 SDK `-noWindow` 保留原数据，恢复目标为 `127.0.0.1:5557`，HarmonyOS 7/API 26/x86_64，1320×2848。启动日志在 `dist/runtime-tests/emulator-restore-0.10.*.log`；与此前 0.9.0 记录的 5555 环境分开描述。未自动接受新协议。

本轮 **64 项运行时检查通过，另 1 项明确待验**：导入预览/取消/确认/去重/扫码结果分流 13、实际粘贴输入 5、设置与实际文件回收 19、联系人/群聊/系统相机 27。总报告见 [0.10.0 验证报告](../dist/runtime-tests/Harmogram-0.10.0-validation.json)，四份子报告均绑定上面两包。

实际粘贴包含 query、百分号编码的 UTF-8 用户名和密码中的加号/等号；伪造 Telegram 域名被拒绝，正确链接从真实输入控件进入预览和确认，编辑页回读用户名一致。预览与取消不会添加配置，重复导入复用 ID，仅保存不激活新配置。系统扫码相机窗口已打开/取消，联系人确认、临时资料二维码、群邀请、成员提及、权限编辑、移出确认、建群及匿名发送者显示回归通过。

**待验的一项是系统扫码窗口里的相册页打开**。真实控件包含“扫描二维码”和“图库”，自动点击后仍留在相机窗口；没有把它计作相册打开成功，原因尚未确定。物理识码及此相册流程需后续设备/平台验证。探测过程的实景截图已移除，只保留相关控件证据。

验证脚本适配：等待原生窗口出现；相册/键盘只在实际仍存在时返回，避免多按 Back 退出应用页面；兼容早期 TextInput 与当前 TextArea 输入控件。联系人/群聊流程中断点保留原文件与恢复说明（`scanner-resume.json`、`keyboard-resume.json`），没有重复确认联系人或建群。首次设置空目录列表没有输出空数组 JSON，修复序列化后完整重录，旧目录 `settings-0.10.0-20261014-attempt1` 保留。SDK 脚本传入含 `&` 的链接时使用远端 shell 的正规引用，避免把查询参数当作命令。

真实代理、真实 Telegram 账号、ARM64、物理二维码识别、6.1/平板、弱网和长期运行仍待验。0.9.0 的 74 项报告与包继续保持历史记录，不算本轮通过数；Harmogram 标签 E/F 日志为空只代表该过滤条件。

```powershell
npm test
npm run typecheck
node scripts/check-tdlib-api.mjs
./scripts/test-proxy-import-emulator.ps1
node scripts/validate-proxy-import-runtime.mjs
./scripts/test-proxy-paste-emulator.ps1
node scripts/validate-proxy-import-runtime.mjs dist/runtime-tests/proxy-paste-0.10.0-20261014-final paste
./scripts/test-settings-emulator.ps1 -Version 0.10.0 -Device 127.0.0.1:5557 -OutputDirectory dist/runtime-tests/settings-0.10.0-20261014-final
node scripts/validate-settings-runtime.mjs dist/runtime-tests/settings-0.10.0-20261014-final
./scripts/test-social-emulator.ps1 -Version 0.10.0 -Device 127.0.0.1:5557 -OutputDirectory dist/runtime-tests/social-0.10.0-20261014-final
node scripts/validate-social-runtime.mjs dist/runtime-tests/social-0.10.0-20261014-final 0.10.0
node scripts/validate-release-0.10.mjs
```
