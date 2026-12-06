# 消息深链预览与原文定位

后续 0.49.0 已增加 [独立论坛话题只读](FORUM_READER.md)。下面保留 0.48.0 当时范围与证据，时间戳/评论等其他特殊目标仍待补。

0.48.0 / code 49。公开用户名/消息编号、私有 c/频道编号/消息编号，以及 tg resolve/privatepost 消息形式接入应用内预览。气泡链接沿用原消息两次核对与目标确认，外部链接继续进入有界队列并要求已授权，扫码/相册识码与粘贴在解析后走同一消息面板；不再误当用户资料或群邀请。

格式与参数依据固定 TDLib LinkManager::get_message_link_info 源码。拒绝伪造域名、端口、凭据、控制字符、重复参数、编号溢出及未支持的动作参数；不以 URL 中的编号自行推算真实聊天或 TDLib 消息 ID。预览请求 getInternalLinkType 与 getMessageLinkInfo 后严格匹配目标，再读取 getChat；没有加入、发送或已读操作。原始地址留在当前作用域内存，不进入快照或日志。

确认定位前再次读取相同消息目标，发现删除、不可访问、账号变化、作用域过期或目标替换就停止。普通消息复用 openSearchResult 获取缓存外历史、定位与返回最新，保留源聊天草稿。消息为空、论坛/评论等话题、音视频时间戳、相册、投票选项或任务定位只显示明确说明，按钮禁用；不默默丢掉目标参数进入主聊天。独立话题阅读尚未在本版实现。

11 项本批核心覆盖格式等价与边界、授权队列、只读与再次确认、目标变更、特殊目标、删除竞态、页面/账号隔离、服务端分类和缓存外定位。全套 601 核心、236 处 TL、严格类型/项目和三个双架构 SDK/HAP/ELF 通过。35 项本包原生包括新深链 13、旧链接回归 10、真实本地库 12，截图已检查，见 [预览](../dist/runtime-tests/message-deep-links-0.48.0-final/message-link-preview.png)、[定位](../dist/runtime-tests/message-deep-links-0.48.0-final/message-link-positioned.png)。

原生只验证合成 TGX 研究消息、扫码页粘贴和定向外部 Want；物理相机、其他真实应用派发和 Telegram 网络目标未验。最终结果以 [本版总报告](../dist/runtime-tests/Harmogram-0.48.0-validation.json) 为准，三个包未签名，ARM64、鸿蒙 6.1/平板待验。
