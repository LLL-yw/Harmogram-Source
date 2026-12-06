# 0.3.0 媒体功能与验收

后续 0.12.0 已增加 Telegram 音乐消息解析、AVPlayer 播放/队列/迷你栏与鸿蒙 AVSession 系统播控，实际 AAC、控制中心命令、短时后台与停止清理通过；当前范围见 [SEARCH_MUSIC_READ.md](SEARCH_MUSIC_READ.md)。本文保留原 0.3.0 图片/视频验收，不代表当前全部媒体功能。

2026-10-12，在本机 HarmonyOS 7.0.0.107 SP8 / API 26 / x86_64 手机模拟器验证。测试入口：体验离线演示 → 鸿蒙开发交流 → 图片和视频样例。样例为程序生成的原创 JPEG 与无音轨 H.264 MP4，不访问 Telegram。

| 功能 | 实现和验证 |
| --- | --- |
| 图片 | 解析 TDLib `messagePhoto`，选择最大尺寸；下载后显示缩略图，打开原生图片预览，按钮与双指缩放限制 1–4 倍。JPEG 加载和按钮缩放在模拟器通过；双指手势尚未单独实测。 |
| 视频 | 解析 `messageVideo`，整文件下载后用 ArkUI `Video` 播放沙箱 URI；可暂停、从头播放与拖动原生进度条。8 秒动态画面、播放、暂停、从头播放和后台暂停通过；任意位置拖动尚未单独实测。 |
| 下载 | TDLib `downloadFile` / `cancelDownloadFile` / `updateFile`，同文件请求合并，最多同时 3 个下载。离线演示分块写入实际文件，取消时清理 `.part`，完成时重命名。取消、重试与完成实测通过，网络下载未验证。 |
| 保存 | 调用系统 `DocumentViewPicker`，用户选择位置后复制文件，比较目标与源文件大小，再报告成功。图片、视频的 Documents 保存和取消流程在模拟器验证。 |
| 返回 | 系统返回键或“返回聊天”关闭预览，恢复聊天滚动位置；预览期间不会调用已移除的聊天列表滚动器。 |
| 状态 | 区分下载中、取消、失败、完成；未完成进度最多 99%，完成必须有本地路径。旧 RPC 回复/历史记录不会回滚较新的文件状态。错误可以重试，不假装下载成功。 |

测试期间发现并修复：`fd://` 不是此 ArkUI Video 的合法源，改为 `fileUri.getUriFromPath` 得到沙箱 URI；进度刷新重建 LazyForEach 行导致取消点击丢失，改为 MediaCard 内部订阅文件状态，父消息行保留稳定 key；预览返回丢失聊天滚动位置，加入位置恢复和系统返回键处理。实现依据包括本机 SDK `ets/component/video.d.ts`、CoreFileKit 声明以及固定版本 TDLib `td_api.tl`。

下载缓存已通过 HDC 的调试应用文件读取与原始资源对比：

| 资源 | 字节 | SHA-256 |
| --- | ---: | --- |
| 640 × 400 JPEG | 52,098 | `8143e8cfe331b2300ee660062ce67b963fdb277c23f7501c9e8b99b9c8426ad6` |
| 480 × 270、8 秒 MP4 | 485,650 | `9b418561796ab976fa448f7981ff717dd59cdf7008f1f75885caebab156be6d6` |

生成脚本为 `scripts/generate-media-fixtures.py`，资源目录为 `entry/src/main/resources/rawfile/media-demo`。生成工具 FFmpeg 只在本机使用，不进入 HAP。演示写入节流用于观察实际进度，不影响真实 TDLib 下载。

核心与数据源共 36 项自动测试通过，其中新增 10 项覆盖媒体选择、安全路径、完成条件、旧历史/回复、删除与内存回收、请求合并、取消竞态、并发上限、关闭、演示写入失败及进度更新保留父行。`npm run typecheck`、配置检查和生产请求 TL 字段检查通过。TL 检查明确排除含应用私有事件的离线 fixture transport，不等同于执行真实 RPC。

原始 UI dump、缓存副本与验收记录位于 `dist/runtime-tests/media-20261012`；失败尝试保留，最终通过的记录在 `validation.json` 列出。构建只证明 ARM64 包已包含 TDLib；未验证真机、真实 Telegram 图片/视频、音频、HDR/HEVC、大文件、后台持续下载、流式播放和媒体上传。
