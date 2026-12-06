# 下载缓存管理

0.17.0 / versionCode 18。在设置中打开“下载缓存管理”，读取 TDLib `getStorageStatistics`（单列最大的 100 个聊天）和 `getStorageStatisticsFast`。区分全部文件、普通媒体与数据库；数据库只展示、不清理。统计行 0 可能包含未单列聊天与未归属文件，不能把它当成某个聊天，单独清理按钮只用于非零聊天 ID。

可选择全部普通媒体、图片、视频、音乐或文件，再选择全部聊天或单个聊天。确认前只计算数量/字节估计；取消、更换类型、刷新或新确认会作废旧计划。确认后等待音乐停止、播放队列与系统会话释放，再通过 TDLib `optimizeStorage` 清理指定范围并刷新真实统计。只有返回的已删除统计用于成功提示，不把预计值当成已删除值。

MediaDownloads 持有清理互斥锁：有活跃上传/下载或未完成下载 RPC 时拒绝；清理中不能开始新下载，关闭后的旧下载对象也不能继续操作。生产路径不枚举或直接删除图库、附件源或数据库目录。白名单只提交 photo/video/audio/document 文件类型；不提交头像、贴纸、秘密媒体等类型。TDLib 的实际账号缓存行为仍待真机验证。

离线演示使用实际 app 私有目录中的原创缓存文件。重启后重新扫描已知资源，核对文件类型与大小；按白名单删除，未知文件保留。用于验证删除与重新下载，不代表真实 TDLib 存储 RPC 已验收。

**225 项核心测试、135 处生产 TL 核对、严格类型/项目检查、两架构 SDK/HAP/ELF 审计、41 项本包原生检查通过**：缓存 22 项、媒体库回归 19 项。测试实际核对 7→4→5→0 个缓存的统计、照片单独删除、其他类型字节保留、系统会话 Count=0、重新下载原 JPEG 的 SHA-256、重启重新扫描、全类型删除，以及附件源/未知文件在清理前后的 SHA-256 一致。见 [总报告](../dist/runtime-tests/Harmogram-0.17.0-validation.json)、[缓存报告](../dist/runtime-tests/cache-0.17.0-final-run2/validation.json)、[脚本](../scripts/test-cache-emulator.ps1)。截图已检查，熄屏覆盖已恢复。

首轮保护样本未传入应用目录，检查未完成，不算最终结果。按[华为沙箱调试文档](https://developer.huawei.com/consumer/cn/doc/harmonyos-guides/ide-device-file-explorer) 使用 `hdc file send -b` 和已观察到的 entry 模块沙箱路径后，正式轮次先校验写入完成及清理前哈希，再测试删除。没有修改系统安全配置或在产品中增加调试入口。

两包未签名，仅 HarmonyOS 7/API 26/x86_64 模拟器运行。真实 Telegram/ARM64、真实加密数据库、6.1/平板、自动缓存保留周期与磁盘空间压力仍待验收或实现。
