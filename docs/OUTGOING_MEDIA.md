# 0.8.0：单附件发送

后续 0.9.0：提交前持久化保护源文件、当前持有排除和从未提交文件回收已实现；本轮 39 项原生附件/实际文件回归再次通过，见 [设置与回收范围](SETTINGS_CONNECTION.md)、[0.9.0 附件报告](../dist/runtime-tests/attachments-0.9.0-20261014-final/validation.json)。下文为 0.8.0 历史实现与验收记录。

2026-10-13，versionCode 9。图片、视频、文件发送已接入业务层和 ArkUI；修复后的最终包已在 HarmonyOS 7 / API 26 / x86_64 模拟器完成 39 项附件断言，消息/草稿回归另列记录。

## 已接入的功能

- 输入栏 `+` 打开图片、视频和文件系统选择器；一次选择一个附件，准备后显示名称/大小，照片显示缩略图。
- 附件按聊天保留，编辑现有文字消息时隐藏附件，取消编辑后恢复；最多为 6 个聊天保留未发送附件。
- 说明可留空，最长 1024 个 Unicode 字符；普通回复和命名提及复用输入核心层。
- 发送前按图片/视频/文件检查群权限，权限与文本发言权限分开；回复检查后再次核对，防止等待期间撤销权限仍发出。
- TDLib `sendMessage` 自动上传沙箱文件；气泡读取 `file.remote` 上传进度，普通文件可下载/保存。失败消息继续使用原消息身份重试。
- 发送成功接受后清除对应附件/说明/回复；请求失败保留输入，超时结果不确定时不自动重发。已提交或可能已提交的文件保留供上传、重试和预览。

离线演示有 JPEG、8 秒 H.264 MP4 和文本文件三个入口。素材实际写入沙箱，图片调用原生 ImagePacker；视频使用元信息提取器与独立的异步 AVSource 模块读取编码，准备附件不启动播放器。网络上传进度由 DemoTransport 模拟，NativeTransport 使用真实 TDLib 更新。

## 文件准备与边界

系统选择器授权的 URI 通过文件描述符复制到私有 `filesDir/outgoing`，不把 picker URI 直接交给 TDLib；复制后核对大小。仅清理自己生成的单个文件，不清理用户原文件。

照片重新编码为 JPEG，质量 90，限制 10 MiB、宽高和不超过 10000、比例不超过 20。视频要求单视频轨 H.264 MP4；异步 AVSource 检查最多 64 条轨道、最多 2 个在途任务，复制并持有 FD 到任务完成，读取过程中释放所有格式/媒体源对象。没有视频转码或流式布局优化。其他格式可按普通文件发送，文件发送禁用自动媒体类型识别。

新增 native 模块 `libattachmentmeta.so`，独立于 TDLib bridge，链接系统 avsource/core/codecbase 库。接口定义与本机 SDK 头文件核对；官方参考 [AVSource](https://developer.huawei.com/consumer/cn/doc/doccenter-references/api/capi-avsource)。

本轮客户端单文件上限 256 MiB，附件目录上限 512 MiB；这些是本客户端开发阶段限制，不代表 Telegram 的服务器上限。已经提交的文件不自动删除，目录限额耗尽时拒绝新附件；缓存管理/按引用安全回收属于下一项工作。未发送附件不跨进程恢复，文字草稿仍遵循 0.7.0 的同步边界。

协议以固定 TDLib `c15d3f5a` 为准：`inputMessagePhoto → inputPhoto`、`inputMessageVideo → inputVideo`、`inputMessageDocument → inputDocument`，文件为 `inputFileLocal`。实际字段经 [TL 核对脚本](../scripts/check-tdlib-api.mjs) 检查。

## 已通过的检查

95 项核心测试通过（新增 11 项），涵盖附件校验、每聊天/编辑隔离、文件所有权、说明、重复提交、群分类型/成员限制、等待回复期间权限撤销或切换、关闭时不确定结果保留文件、上传状态/文档解码、离线 ID 替换和取消孤立任务。严格 TypeScript/项目检查通过，99 处生产请求/构造器 TL 字段核对通过。两架构 SDK 编译和 HAP/ELF 审计通过。

最终 [附件报告](../dist/runtime-tests/attachments-0.8.0-20261013-final/validation.json) 的 **39 项断言通过**：说明/回复与附件跨会话保留、空说明发送、上传进度/状态、JPEG 实际解码、H.264 视频准备/播放进度推进/暂停、文档移除/重选、系统选择器打开/取消、实际 Documents 导出/重新选择/沙箱复制/再次发送与文件内容核对。截图检查了 `video-playing.png` 和 `attachment-draft.png`，视频画面实际显示。

最终文件往返 [证据](../dist/runtime-tests/attachments-0.8.0-20261013-final/file-round-trip.json)：129 字节，原始与重新导入内容 SHA-256 均为 `76345376fda915bc3bc1dabad3074ddf72c20b7ed158fb8ab2de597785deac9d`。系统只授权选定文件；没有读取其他个人文件。图片准备还核对了本地 JPEG 的 640×400 尺寸及 25,873 字节；JPEG 重新编码后与输入文件字节不同，未把它作为上传到服务器的完整性证明。

验证发现并修复：AVPlayer 在 initialized 状态不能读取轨道，prepare 又因无播放环境进入错误状态；最终改为后台 AVSource 探测。系统选择器嵌入调用应用的窗口，会继承 bundleName；断言改为核对实际选择器控件与授权提示。首次输入法声明由用户自行处理。早期审批额度阻塞现已解除；中间构建和 `verify1/verify2` 失败记录保留，最终报告只绑定下表的修复后包。

待运行的测试脚本已准备：

```powershell
./scripts/test-attachments-emulator.ps1 -OutputDirectory dist/runtime-tests/attachments-0.8.0-20261013-final
node scripts/validate-attachments-runtime.mjs dist/runtime-tests/attachments-0.8.0-20261013-final
./scripts/test-message-actions-emulator.ps1 -Version 0.8.0 -OutputDirectory dist/runtime-tests/messages-0.8.0-20261013-final-run2
node scripts/validate-message-actions-runtime.mjs dist/runtime-tests/messages-0.8.0-20261013-final-run2
./scripts/test-composer-emulator.ps1 -Version 0.8.0 -OutputDirectory dist/runtime-tests/composer-0.8.0-20261013-final
node scripts/validate-composer-runtime.mjs dist/runtime-tests/composer-0.8.0-20261013-final
```

脚本仅接受不含 TDLib 的离线 x86_64 包，不访问真实账号。最终 [消息回归](../dist/runtime-tests/messages-0.8.0-20261013-final-run2/validation.json) 的 26 项和 [草稿回归](../dist/runtime-tests/composer-0.8.0-20261013-final/validation.json) 的 16 项均通过；加上 39 项附件/文件检查共 81 项，见 [总报告](../dist/runtime-tests/Harmogram-0.8.0-validation.json)。三份报告均核对最终 HAP 哈希。最终 Harmogram 标签 E/F 日志为空，只代表该过滤条件，不代表全系统无错误。

## 安装包

| 包 | 字节 | SHA-256 |
| --- | ---: | --- |
| [ARM64 / 含 TDLib](../dist/Harmogram-0.8.0-arm64-unsigned.hap) | 39,803,020 | `23594786c41e09da2b7beb328dc83404b46426c2dffdf4d295e43cc5a2b53dd0` |
| [x86_64 / 离线演示](../dist/Harmogram-0.8.0-x86_64-demo-unsigned.hap) | 3,332,917 | `0d15dfe86be6a40378b88034febad2b22ff06cfae42f1632991c400cdeae37af` |

两包未签名，普通真机需要调试签名。真实网络上传/接收端一致性、真实权限/弱网、大文件/其他编码、系统图库实际图片/视频选择、ARM64 加载和 HarmonyOS 6.1/平板尚未验收。图库为空，当前实际选择结果覆盖 Documents 文档；图库入口与取消通过。没有媒体相册、多文件队列、相机/录音、压缩设置、付费媒体或后台传输保证。
