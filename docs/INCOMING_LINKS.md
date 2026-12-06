# 0.11.0：外部链接接收与暂存

2026-10-15，versionCode 12。`EntryAbility.onCreate` 接收冷启动 URI，`onNewWant` 接收已有实例的热启动 URI。Ability 显式声明 singleton，并将主页、`tg` 和指定 Telegram HTTP(S) 域名放在独立 skills 对象中。配置遵循 [OpenHarmony Deep Linking 文档](https://github.com/openharmony/docs/blob/master/en/application-dev/application-models/deep-linking-startup.md)，生命周期签名及 module 字段另核对本机 SDK 26.0.0.105。

## 使用行为

收到支持的链接后显示待处理提示，用户点击“查看链接”再进入资料或代理预览。当前设置、媒体浏览、群管理、消息操作与外部确认页不会被新链接替换。查看前保留当前聊天和输入草稿；关闭预览返回原聊天。联系人添加、入群和代理保存/启用继续使用原有明确确认。

- 尚未启动客户端：在欢迎页暂存；启动连接或离线演示后再查看。
- 客户端已启动、账号未授权：代理可预览；联系人和群邀请须等 `authorizationStateReady`。该授权门禁有核心测试，真实 TDLib 未登录窗口尚未运行验证。
- 最多一个活动预览和四个待处理链接，按到达顺序处理。前面的联系人链接在等待登录时，可先忽略它再查看后面的代理。
- 相同原始 URI 在待处理和活动期间去重；不会在关闭后自动重放。新的主动打开请求仍可再次预览。
- 原始 URI 仅在进程内传递，不写 Preferences、文件或应用日志；状态通知只含数量、类型和通用提示。进程重启清除暂存。操作系统如何记录外部 Want 不受应用控制。
- 满队列保留已有项并显示提示，不静默覆盖。无效或不支持链接不消耗原有待处理项。

## 当前接受的格式

格式依据 [Telegram 官方 Deep links](https://core.telegram.org/api/links)。支持三个域名 `t.me`、`telegram.me`、`telegram.dog` 的 HTTP(S) 地址：普通公开用户名、`contact/<token>`、`+<hash/phone>`、`joinchat/<hash>`，以及上一版的 SOCKS5/MTProto 代理链接。`tg://` / `tg:` 支持 `contact?token=`、`join?invite=`、`resolve?domain=`、`resolve?phone=` 和代理格式；普通资料链接可带空值 `profile`。

不支持的额外参数会被拒绝，避免忽略消息定位、机器人启动或草稿内容后打开错误页面。登录、OAuth、支付、Mini Apps、帖子、故事等入口尚未实现。拒绝伪造域名、userinfo、端口伪装、片段、控制符、重复/非法参数和超过 2048 字符的输入；报错不回显 URI 或代理认证值。用户/群的实际类型与权限仍由固定 TDLib 的 `getInternalLinkType` 和现有 SocialService 判定。

HTTP(S) skill 是普通 Deep Linking 声明，没有 Telegram 域名控制权，也没有配置经过域名验证的 App Linking。其他应用是否转交 HTTPS、浏览器默认打开方式和多客户端选择器均不能据此保证。

## 架构与复现

`IncomingLinks.ts` 管理纯内存 FIFO、分类、门禁和活动所有权；`AppSession` 持有跨 Ability/UI 初始化时序的收件箱；`Index` 订阅不含 URI 的快照、显示提示并交给 `SocialPanel` / `ProxyImportPanel`。新链接只入队，不调用添加联系人、入群或代理 mutation。断开后复用页面的 AttachmentFiles/LocalSettings，修复同页再次连接时丢失平台服务引用的问题。

```powershell
npm test
npm run typecheck
npm run check
node scripts/check-tdlib-api.mjs
./scripts/build-hap.ps1 -Target emulator
./scripts/build-hap.ps1 -Target default
./scripts/test-incoming-links-emulator.ps1
./scripts/test-incoming-matching-emulator.ps1
./scripts/test-incoming-draft-emulator.ps1
node scripts/validate-release-0.11.mjs
```

系统匹配负向证据另记录在 `links-matching-0.11.0-20261015-final`：`aa start -b com.example.harmogram -A ohos.want.action.viewData -U '<URI>'`，不指定 Ability。伪造域名和未声明 scheme 返回 10103101；这类测试还会出现“暂无可用打开方式”信息框，后续 UI 测试前应按实际窗口关闭。

## 验证证据与边界

核心测试与当前包运行证据见 [总报告](../dist/runtime-tests/Harmogram-0.11.0-validation.json)。两包及哈希见 [BUILD.md](BUILD.md)。测试对象是 Mate 90 Pro Max / HarmonyOS 7 / API 26 / x86_64 / 1320×2848，使用已有 5557 目标。`tg://` 冷/热启动未指定 bundle 或 Ability；HTTP(S) 正向使用指定 bundle、未指定 Ability 的隐式匹配，不能当作浏览器默认跳转验收。后台热启动保留原进程 PID；实际联系人、群邀请和代理后续业务使用明确标注的离线合成数据。

草稿测试早期输入命令把引号也输入到 TextArea，另一次被 URI 负向测试留下的系统信息框遮挡；失败控件与原因在 `links-draft-0.11.0-20261015-final` 和 `final-run2` 保留，最终完整测试为 `final-run3`。产品及最终 HAP 未因这两次测试问题修改。更早探测安装命令使用正斜杠路径，被 HDC 识别为相对路径，改为 Windows 绝对路径后才安装成功；未把失败调用计入通过。

扫码相册继续保留 0.10.0 的待验状态，本轮没有修复或重新验证该系统控件。已核对本机 ScanKit 提供独立 `detectBarcode.decode(InputImage)`，后续可结合系统 PhotoPicker 补独立相册识别入口，仍需实际图片结果验证。真实 Telegram/代理网络、ARM64 运行、6.1/平板、物理识码、HTTPS 默认处理和长期运行尚未验证。
