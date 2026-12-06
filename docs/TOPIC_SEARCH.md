# 独立论坛话题搜索

0.64.0 / code 65 已验收。目录进入或消息链接打开的论坛话题均可独立搜索，固定当前话题，保留关键词/媒体类型/发送者组合。不会切入全局发现或主聊天。清空只是移除查询/类型/发送者，话题本身由父页面固定。

SearchOptions 持有可选正 int32 forumTopicId，searchChatMessages 使用 typed messageTopicForum；拒绝全局/非法话题，分页与快照复制保存同一作用域，回包只有 chat/topic 精确匹配才显示。普通聊天搜索不加话题条件。选择结果后重新 getForumTopic/getForumTopicHistory 验证该消息仍属于同一话题，再恢复阅读并滚动到目标；缺失或已变化不关闭搜索。滚动延时回调校验活动页面、阅读 scope 与实际加载状态，不能用旧页面滚动新结果。

论坛 TopicComposer 留在父页面，搜索/取消/原文定位不重开或清空草稿、回复/附件；主会话与其他聊天草稿也独立保留。内容窗口仍合并父话题、搜索结果与草稿来源，已关闭话题维持只读，没有通过搜索绕开发送门禁。

6 新核心、全量776核心/269TL/严格类型项目/最终三包 SDK/HAP/ELF 和72本包原生通过；话题搜索9、发送者15、附件16、自动10、只读话题10、真实本地库12，另7组像素审计/18张PNG完整性哈希。[总报告](../dist/runtime-tests/Harmogram-0.64.0-validation.json)。首轮manifest/log保留topic-search-scroll-0.64.0-initial-build；最终定位截图已查看，原消息焦点与话题草稿同屏。真实Telegram/网络、完整历史索引、秘密聊天、ARM64真机/鸿蒙6.1/平板未验，包未签名。
