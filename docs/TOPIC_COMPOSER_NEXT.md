# 下一轮：话题回复与附件

这是接续设计，不增加当前安装包能力或验收计数。先完成 0.54.0 最终回归，再推进回复，随后做附件；话题管理另行排期。

0.54.0 已完整验收。后续工作区新增未接入的 TopicReply.ts / verifyTopicReply：并行重新读取消息与属性，严格核对 chat/message/typed topic、明确 can_be_replied、无 sending_state，前后检查作用域，返回有界摘要与保守隐私标记。8 专项与全套 680 核心、严格类型/项目检查通过，TL 静态站点变为 246（不是运行 RPC）；日志为 dist/runtime-tests/core-topic-reply-candidate.log。初次类型检查发现请求字段不应声明为要求 @type 的 TdObject，已改为与 TdClient 一致的 Record 并通过。它没有选择/发送/UI 接线，没有 SDK/原生候选验证，不改变已交付 0.54.0 的 672 核心/244 TL/63 原生计数。继续从草稿模型和双次预检接线，不能宣称已支持话题回复。

当前 TopicComposer 草稿只含 text，MessageSender.sendTopicText 的 reply_to 固定为空。ForumReader 校验原始 topic_id，但 MessageSummary 未保留可供回复预检使用的话题字段。普通 MessageActions.requireReply 只检查消息、聊天和 can_be_replied，不能直接作为同话题证明。

候选已另验真实 DemoTransport→TdClient 调用链：话题 7 的消息可预检，换为话题 8 被拒绝，主聊天草稿保持原值；两个读取中的任一 RPC 失败均不产生目标。账号数据仍为合成，没有发送请求。核心源码、测试文件与 680 项通过日志的哈希见 [候选证据](../dist/runtime-tests/topic-reply-candidate.json)。此报告独立于 0.54.0 完整交付报告。

本地固定 TDLib 的 schema 位于 native-deps/sources/td-c15d3f5a/td/generate/scheme/td_api.tl：messageTopicForum（3314）、inputMessageReplyToMessage（3396）、sendMessage（12592）。回复类型要求同聊天、同话题且 messageProperties.can_be_replied；跨话题需另一输入类型，首版不开放。后续动手前重新按方法名定位，行号随 schema 变更可能失效。

建议顺序：

1. 把回复目标纳入 chat/topic 独立内存草稿及快照，带目标 ID 和有界摘要，清除/返回/换话题保留规则与文字一致。空文字但有回复目标的草稿不可自动逐出。
2. 选择回复时重新读取消息和属性，验证精确 chat_id、message_id、typed topic_id 与 can_be_replied；发送前再次核对，删除、权限变化、退出授权和旧作用域不能继续提交。不要从展示文本或当前已选话题推断目标来源。
3. 扩展 sendTopicText 的输入，明确 topic_id 和 reply_to，沿用聊天级互斥和结果待确认门禁。接受回包前仍核对 chat/topic；未知结果保留文字与回复目标，不能自动重发。
4. 可发送目录话题增加气泡回复入口、目标条与取消；消息链接入口继续只读。先实现整条回复，不做跨话题、局部引用、投票选项或 checklist 任务回复。
5. 新增核心检查：同聊天不同话题拒绝、目标被删/权限变化、异步切换、双击提交、错误回包、未知结果、两话题草稿隔离、仅回复目标的上限保留。原生验证两话题回复目标、取消、提交后清理、其他草稿不变和只读入口。

附件阶段复用现有系统选择、沙箱复制、protect 文件与上传更新，但草稿/引用计数必须带话题维度；发送前核对具体媒体权限和话题状态，未提交文件才可清理，已提交及结果未知文件保留。首版先单附件，不能把主聊天 sendAttachment 直接调用后声称话题附件已接通。

每个完整交付仍须核心/严格类型/项目/TL、三个 SDK/HAP/ELF、最终包原生与哈希绑定后再更新版本记录。真实账号、ARM64 运行和鸿蒙 6.1/平板验收独立记录。

