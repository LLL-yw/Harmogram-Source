# 音乐播放模式与队列（0.14.0）

四种模式共用一个 MusicPlayer：顺序播放到末曲结束；单曲在自然完成时重播，手动上下曲仍可切换；列表循环在首尾回绕；随机模式每轮播放完其余歌曲再重新抽取，轮次边界避免立即重播同一首。上一首在播放超过 3 秒时先回到曲首，否则按已听过的轨迹返回；随机轨迹最多保留 200 步。模式保留在当前进程内，重启不恢复播放队列。

队列最多 100 首、来源仍为当前聊天已下载的音乐；支持选择、上移、下移、移除。移动和移除其他曲目不重载当前文件、不改变进度；移除暂停中的当前曲目只准备下一首，保持暂停；移除播放中的当前曲目继续后继曲目；最后一首移除时销毁 AVPlayer、文件描述符和系统会话。修改队列会重置随机轮次和轨迹，避免已移除歌曲重新出现。

音乐页面使用可滚动主体，标题/停止按钮固定。鸿蒙 AVSession 发布 loopMode，接收系统循环切换和精确目标命令，API 26+ 补充上报支持的四种模式；较旧系统不调用这项新能力。系统旧切换命令由应用选下一种模式，目标命令按传入值设置，参考 [OpenHarmony AVSession 接入指南](https://github.com/openharmony/docs/blob/master/zh-cn/application-dev/media/avsession/avsession-access-scene.md) 和 [AVSession 目标模式接口](https://github.com/openharmony/docs/blob/master/zh-cn/application-dev/reference/apis-avsession-kit/arkts-apis-avsession-AVSession.md)。

测试同时保留真实音频与合成 Telegram 的边界：AAC 字节、AVPlayer 播完事件、系统控制中心、AVSession 元数据/模式、短时后台是实际平台能力；聊天、账号、音乐消息来源和文件下载路由来自离线 DemoTransport。没有验证真实 Telegram、ARM64 运行、6.1/实体平板、锁屏/耳机/来电、长期后台，也没有完整音乐库、流式播放、歌词或重启恢复。

**188 项核心测试、128 处 TL 字段核对、两架构构建/HAP/ELF 审计、40 项本包原生检查通过。** 模式/队列 16 项见 [报告](../dist/runtime-tests/music-modes-0.14.0-final-run4/validation.json)，基础音乐与系统播控 24 项见 [回归报告](../dist/runtime-tests/music-0.14.0-final-run3/validation.json)，哈希与包绑定见 [总报告](../dist/runtime-tests/Harmogram-0.14.0-validation.json)。系统实际循环按钮是长按展开后的控件，未把透明占位节点当作可用按钮；早期探测原因均留档。

复现：

```powershell
npm test
npm run typecheck
npm run check
node scripts/check-tdlib-api.mjs
./scripts/build-hap.ps1 -Target emulator
./scripts/build-hap.ps1 -Target default
./scripts/test-music-modes-emulator.ps1
./scripts/test-music-emulator.ps1 -Version 0.14.0 -OutputDirectory dist/runtime-tests/music-0.14.0-final-run3
node scripts/validate-release-0.14.mjs
```
