# 消息筛选与聊天发现（0.13.0）

消息搜索支持关键词与图片、视频、音乐、文件、链接筛选；选择类型后关键词可留空。全局搜索还支持私聊/群聊/频道及起止日期，日期按设备当地时区解释，包含结束当天。聊天内搜索只提供 TDLib 支持的消息类型字段。修改输入或筛选会清除旧结果，重新搜索使用初始游标；继续加载保留原查询参数。每次最多保留 200 条消息。

“用户 / 群 / 频道”通过 `searchChats` 查找已有聊天，并通过 `searchPublicChats` 查找公开名称/用户名；按已有、公开的顺序合并，依据 chat ID 去重。公开方法由服务端决定返回数量，排除联系人私聊及聊天列表内会话，不代表完整 Telegram 目录。最多保留 80 个聊天，缺失资料每批最多并行读取 4 个；部分失败保留成功项并提示重新搜索。查询停止或切换后，迟到的结果和资料读取不能恢复旧页面；资料快照不能覆盖更晚的实时更新。

已有聊天可直接打开；公开用户先显示资料，添加联系人和开始聊天是分别确认的操作。公开群和频道先显示预览，再确认加入或订阅；申请结果沿用现有待批准状态。查看、取消、搜索本身不添加联系人、不加入群、不发消息。预览返回保留查询与结果。

实现分布在 `SearchOptions`（类型/日期校验）、`MessageSearch`（消息游标）、`ChatDiscovery`（已有/公开查询与资料预算）、`SocialService.previewChat`（资料预览）、`SearchPanel`（原生筛选和模式切换）。使用共享 TdClient，不建立额外 Telegram 连接。生产字段以仓库固定 TDLib `c15d3f5a` 的 [TL schema](../native-deps/sources/td-c15d3f5a/td/generate/scheme/td_api.tl) 为准。

验收：**173 项核心测试（新增 16）、128 处生产 TL 字段核对、两架构构建和 38 项本包原生检查**。其中筛选/发现 19 项，原消息定位/草稿/已读回归 19 项。见 [总报告](../dist/runtime-tests/Harmogram-0.13.0-validation.json)、[筛选/发现报告](../dist/runtime-tests/search-discovery-0.13.0-final-run5/validation.json)、[搜索/已读报告](../dist/runtime-tests/search-read-0.13.0-final-run2/validation.json)。早期问题与修复记录在 [VALIDATION.md](VALIDATION.md)，不把失败/中止轮次计为通过。

演示数据额外提供未加入的公开群、频道和非联系人的用户名。它们不来自 Telegram；演示搜索确实按请求类型、日期和聊天类型先筛选再分页。公开群配置限制文本，加入后仍保留禁发提示，加入成功不提升发送权限。文件类型没有内置搜索命中样例，原生验收覆盖其空结果；图片/视频/音乐覆盖正向类型结果。

复现命令：

```powershell
npm test
npm run typecheck
npm run check
node scripts/check-tdlib-api.mjs
./scripts/build-hap.ps1 -Target emulator
./scripts/build-hap.ps1 -Target default
./scripts/test-search-discovery-emulator.ps1
./scripts/test-search-read-emulator.ps1 -Version 0.13.0 -OutputDirectory dist/runtime-tests/search-read-0.13.0-final-run2
node scripts/validate-release-0.13.mjs
node scripts/check-release-links.mjs
```

待补：按发送者/话题/日期跳转、搜索历史和保存、公开帖子搜索、完整音乐库与循环/随机播放、直接相册识码。签名真机、真实账号/代理网络、ARM64 运行、鸿蒙 6.1/平板尚未验收；现有音乐系统播控的原生证据属于 [0.12.0 历史批次](SEARCH_MUSIC_READ.md)，本轮未重复计入。
