# 0.12.0：消息搜索、系统音乐播控与已读提示

2026-10-15，versionCode 13。本批实现聊天内/所有聊天消息搜索、Telegram 音乐消息播放与鸿蒙 AVSession 集成，以及服务端已读位置驱动的消息状态。保留离线演示；模拟 Telegram 数据、实际本机音频播放和系统播控分别验收。

## 搜索消息

会话列表增加“搜索所有聊天的消息”，聊天页增加“搜索”；原来的输入框仍明确标为筛选已加载会话。新页面调用固定 TDLib 的 `searchMessages` / `searchChatMessages`，并非只搜索当前缓存。支持当前聊天/所有聊天切换、清空、结果分页、空结果、失败重试与点击结果定位原消息。

字段按本地 `td-c15d3f5a/td/generate/scheme/td_api.tl` 核对：当前 `searchChatMessages` 使用 `topic_id`，返回 `foundChatMessages.next_from_message_id`；全局使用 `foundMessages.next_offset`。短页或带后续游标的空页不当作结束；重复游标提示重新搜索。结果按 `(chatId,messageId)` 去重，查询最多 256 字、单次请求最多 40 条、本次最多保留 200 条。服务器报告数与已加载数分别显示。

`MessageSearch` 使用 generation 隔离旧查询/关闭后的回包，并保留当前查询期间的内容更新与永久删除标记，避免迟到结果复活已删消息。更新记录超过 1000 项时要求重搜。停止时解除订阅，不写查询或结果到偏好/文件，不回显上游错误细节。

点击结果后按实际消息 ID 请求周围历史，替换对应消息窗口、保留请求期间的新更新和删除标记，居中定位并描边。原草稿按聊天继续保留。打开搜索页本身不会调用可见消息已读上报；进入聊天看到原消息后仍按现有可见列表上报。

边界：当前为消息关键词搜索，没有日期/发送者/类型筛选、公开用户/群/频道发现或全文离线索引。TDLib 全局普通消息搜索不覆盖秘密聊天。原每窗口 300 条/最多 6 窗口限制仍存在，不能当作无限历史或话题隔离已完成。

## 音乐与系统媒体管理

`Models.decodeMedia` 解析 `messageAudio` 的文件、标题、艺术家、时长、说明及可用封面缩略图字段。下载完成后可“播放音乐”；实际播放由 `MusicSession` 的 AVPlayer 执行。界面提供播放/暂停、进度、上下曲、当前队列、返回后的迷你栏和明确停止。队列来自当前已加载聊天中已下载的音乐，最多 100 首；保持消息顺序，去重并支持连续播放。返回播放页不会销毁播放器。

按 [华为 AVSession 开发指导](https://developer.huawei.com/consumer/en/doc/harmonyos-guides-V13/using-avsession-developer-V13) 和本机 SDK 26.0.0.105 接入系统媒体播控：创建 `audio` 会话，设置 assetId、标题、艺术家、实际时长、播放状态与毫秒进度，绑定返回应用的 WantAgent，注册 play/pause/stop/seek/playNext/playPrevious。系统控制中心操作与应用内按钮使用同一个核心播放器。

只有会话已接入且 AVPlayer 正在播放时才申请 `AUDIO_PLAYBACK` 连续任务，module 声明 `audioPlayback` 和 `KEEP_BACKGROUND_RUNNING`。暂停、完成、错误、停止和断开会释放后台任务；系统取消任务时暂停播放。关闭完整播放器保留迷你栏；明确停止、连接关闭或 Ability 销毁会释放 AVPlayer、FD 和 AVSession。系统会话/后台任务不可用时界面显示实际能力，切到后台会暂停；没有把申请失败显示为后台已开启。打开视频先暂停音乐，原视频后台暂停策略保留。

准备顺序已按本机 SDK 修正：`audioRendererInfo` 在 initialized 设置，prepare 完成后在 prepared 设置 `audioInterruptMode`，然后 play。独立模式下收到音频中断暂停/停止提示会暂停，不擅自恢复。

边界：当前下载后播放，不含流式/边下边播、音乐发送/导入、全库歌单、随机/循环模式、跨进程播放恢复、歌词或封面画廊。普通文件形式的音频仍走文件保存入口。已验证 AAC LC/M4A；其他系统支持格式仍需实际文件验收。控制中心已实测，锁屏、实体耳机/蓝牙按键、来电中断和长期后台/耗电仍待真机验证。

## 已读提示

保存聊天初始 `last_read_outbox_message_id`，处理 `updateChatReadOutbox` 并保持水位单调；迟到聊天快照不倒退已读状态。收到自己的已读上报结果或 `updateChatReadInbox` 只更新未读数，不据此推断对方已读。状态进入消息行 fingerprint，确保原有行会更新。

| 场景 | 显示 |
| --- | --- |
| 等待发送 / 发送失败 | `◷ 发送中` / `⚠ 发送失败`，优先于已读水位 |
| 普通已发送 | `✓ 已发送`，不宣称送达某台设备 |
| 私聊已读水位覆盖消息 | `✓✓ 已读` |
| 普通群/超级群已读水位覆盖消息 | `✓✓ 有人已读`，不表示所有成员已读 |
| 频道发布 / 自己的收藏夹 | `✓ 已发布` / `✓ 已保存` |

语义参考 [Telegram FAQ](https://telegram.org/faq#q-what-do-the-check-marks-mean) 与[官方群聊提示](https://t.me/s/TelegramTips?before=303)，实际数据由固定 TDLib 聊天/更新字段提供。没有实现读取时间、已读成员名单等额外功能。离线演示仅在 DemoTransport 内模拟延迟已读更新；真实后端没有计时器推断已读。

## 本轮证据

**157 项核心测试（新增 23）、116 处生产 TL 字段核对、严格类型/项目检查、两架构 SDK 构建及 HAP/ELF 审计通过。43 项本包运行时断言通过：搜索/已读 19，音乐/系统媒体 24。**

- 搜索：原生输入、全局短页游标、聊天范围切换、空结果、初始四十条历史之外的原消息 ID 定位、搜索前后草稿保留。
- 已读：同一行先已发送再已读，失败消息不被水位误标；群显示有人已读、收藏夹显示已保存。
- 音乐：两段原创低音量 45 秒 AAC 文件实际下载；SHA-256 与打包资源相同；AVPlayer 时间推进/暂停/跳转，系统元数据、控制中心播放/暂停/上下曲实际执行，迷你栏，Home 后返回继续推进，停止后系统会话数归零。
- 后台仅测本次进程 Home 后四秒驻留及相关界面操作，没有长期保活或真实设备音频路由结论。Harmogram 标签 E/F 日志查询为空，只代表该过滤范围。

包与哈希见 [BUILD.md](BUILD.md)，总报告见 [Harmogram-0.12.0-validation.json](../dist/runtime-tests/Harmogram-0.12.0-validation.json)。最终目录：`search-read-0.12.0-20261015-final`、`music-0.12.0-20261015-final-run2`，两份子报告均绑定最终两包。实际系统为 HarmonyOS 7/API 26/x86_64、1320×2848、HDC 5557；仅离线包运行。真实 Telegram 搜索/已读、ARM64、真实账号/代理、6.1/平板仍未验收，系统扫码相册旧待验项也未因此解决。

早期失败保留：ArkTS 对象展开/throw 类型修正；一次复编译因自动审批额度未执行，之后原通道恢复。首个音乐探测因 initialized 设置音频焦点而收到 5400102，修正后实际 AAC 与系统控制成功；探测包哈希与说明在 `search-music-0.12.0-probe/attempt-note.json`。探测中 HDC inputText 会追加旧查询，正式脚本明确使用清空入口。音乐首次完整回归没有等到欢迎页，后续 Ability 列表无 Harmogram，原因未定；原始证据在 `music-0.12.0-20261015-final`，脚本改为记录启动返回值并允许一次就绪重试，完整重跑成功，没有更改产品包来迁就该启动问题。

## 复现

```powershell
npm test
npm run typecheck
npm run check
node scripts/check-tdlib-api.mjs
./scripts/build-hap.ps1 -Target emulator
./scripts/build-hap.ps1 -Target default
./scripts/test-search-read-emulator.ps1
./scripts/test-music-emulator.ps1
node scripts/validate-release-0.12.mjs
node scripts/check-release-links.mjs
```

音乐资源由 `scripts/generate-music-fixtures.py --ffmpeg <本机FFmpeg路径>` 生成，清单为 `dist/music-fixtures-0.12.0.json`；没有使用外部歌曲，原 JPEG/视频字节保持不变。
