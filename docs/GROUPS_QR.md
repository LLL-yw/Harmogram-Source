# 0.5.0：群聊与扫码联系人

0.16.0 后续：直接相册识码、双码选择、原生保存与个人 PNG 再解码 17 项本包原生检查通过，物理相机和真实联系人令牌仍待验，见 [ALBUM_QR.md](ALBUM_QR.md)。下文是原始历史范围。

0.10.0 后续：通用扫码识别代理链接时已分流到共享代理预览/确认页，联系人和群链接保留原资料流程；本轮群聊/联系人/系统相机 27 项通过、系统扫码相册打开 1 项待验，详见 [PROXY_LINKS.md](PROXY_LINKS.md)。下文保留 0.5.0 历史范围与验证，不代表当前全部覆盖。

## 已实现的范围

会话保留普通群、超级群、频道与私聊类型。群消息解析 `messageSenderUser` 与 `messageSenderChat`，展示发送者昵称和头像；未缓存的用户/频道资料按需加载。匿名频道 ID 按非零有符号值处理，不会误作用户 ID。头像使用 TDLib 的小图文件，复用有并发限制的下载器；没有头像时显示姓名占位。

群资料包含名称、简介、成员数、本人角色和可用权限。支持成员列表、分页/搜索、打开成员资料与选择 @ 提及；无用户名的成员使用 TDLib 命名提及实体。提及位置以 UTF-16 计算，编辑文字会移动或丢弃受影响实体，发送前检查越界和重叠。关闭群资料/成员页后恢复聊天滚动位置。

可创建普通群，选择 Telegram 联系人或先创建空群；联系人按页加载，不读取设备通讯录。支持加入公开群和邀请链接、申请入群结果提示、邀请联系人、普通成员退出、管理员修改名称/简介、切换普通成员文本发言权限与移出成员。移出需两次点击确认，服务层再核对本人权限和目标角色，拒绝移出本人或管理员。默认权限修改保留其他字段。

普通群邀请逐个调用 `addChatMember`，历史转发数量为 0；超级群使用最多 20 人一批的 `addChatMembers`。服务会保留 Telegram 返回的部分失败信息。创建新的邀请二维码要求管理员邀请权限，与普通成员的邀请联系人权限分开。入群申请提交后显示等待批准，不冒充已经加入。

## 官方 Telegram 的参考流程

核对官方 Android 源码固定版本 `f2908b14133bbffbf7ab04f641ecb5bfaf533242`：

- [CameraScanActivity.java](https://github.com/DrKLO/Telegram/blob/f2908b14133bbffbf7ab04f641ecb5bfaf533242/TMessagesProj/src/main/java/org/telegram/ui/CameraScanActivity.java)：相机/相册扫码、识别回调，以及普通码和登录码的不同模式。
- [LaunchActivity.java](https://github.com/DrKLO/Telegram/blob/f2908b14133bbffbf7ab04f641ecb5bfaf533242/TMessagesProj/src/main/java/org/telegram/ui/LaunchActivity.java)：`contact/` 链接解析和 `contacts.importContactToken` 分支，获取用户信息后打开会话。
- [Telegram 链接协议](https://core.telegram.org/api/links)：用户名、手机号、临时联系人 token 和群邀请链接；临时资料码可用于没有用户名的用户，并有有效期。
- [contacts.addContact](https://core.telegram.org/method/contacts.addContact)：联系人添加是独立操作，不需要提供对方手机号。

本项目独立使用 TDLib 实现，不把这些 Android 源码编入应用。下载的参考文件仅留存在 `refs/telegram-official`。不根据用户的印象声称 TGX 一定没有扫码功能。

## 鸿蒙扫码实现

`TelegramScanner.ets` 调用 `@kit.ScanKit` 的系统默认扫描界面 `startScanForResult`，限制二维码类型，开启相册入口。SDK 声明该界面使用系统相机授权，应用无需另行请求相机权限；本项目也不增加设备通讯录权限。

扫描结果和粘贴链接使用同一解析通路：先检查 Telegram 域名/URI，再由 TDLib `getInternalLinkType` 判断具体类型。支持公开用户名、手机号资料、`t.me/contact/<token>` / `tg://contact?token=...`、公开群与私群邀请。用户资料先预览，由用户确认添加联系人或开始聊天；群邀请单独确认加入/申请。`addContact` 固定 `share_phone_number=false`。登录授权、代理、支付等其他码不会通过此入口执行。

“我的二维码”由 `getUserLink` 获取官方临时资料链接，使用 ArkUI `QRCode` 显示，并显示有效期；到期隐藏二维码，可返回重新获取。新生成的群邀请链接独立保存在页面状态，不被后续群资料更新覆盖。

## 实际验证与限制

2026-10-13：核心测试 56 项通过，严格类型与项目配置检查通过；68 处生产 TDLib 请求/构造器字段按当前打包的固定 TL schema 核对通过。两架构的 SDK 编译及 HAP/ELF 审计通过。

HarmonyOS 7 / API 26 / x86_64 手机模拟器通过最终 28 项 UI 断言，覆盖系统相机/相册入口与取消、模拟联系人预览/确认、个人二维码、群邀请、成员身份、提及、滚动位置、群资料保存、权限开关、邀请失败、移出确认、只读频道、建群及新群发送、负数 ID 的匿名发送者。

最终证据位于 `dist/runtime-tests/social-20261013-final`，`validation.json` 绑定最终两包 SHA-256。运行复核：

```powershell
./scripts/test-social-emulator.ps1
node scripts/validate-social-runtime.mjs
```

这个回归脚本只支持未包含 TDLib 的 x86_64 离线包。扫码后的用户、群和联系人操作使用明确标注的模拟结果；不进行真实 Telegram 联系人或群操作。

真实相机识码、相册图片解码、真实账号网络、真实用户头像下载、Mate/MatePad 与 HarmonyOS 6.1 尚未实测。模拟器相册为空；调试时 `generateBarcode` 的二维码图片生成接口明确报告不支持模拟器，因此未把它算作图片解码通过，最终离线演示已移除这项依赖。论坛独立话题、管理员角色授予/转让群主及其他高级管理尚未实现。
