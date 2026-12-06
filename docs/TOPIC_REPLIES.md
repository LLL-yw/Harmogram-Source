# 同话题消息回复

0.55.0 / code 56 完整交付。目录内可发送的话题增加“回复”入口、回复目标条、取消和引用预览；消息链接入口、关闭/隐藏话题继续只读。仅整条同话题回复，不支持跨话题/跨聊天、局部引用、投票选项或 checklist 任务。

TopicReply 在选择时和 MessageSender 提交前分别重新读取 getMessage/getMessageProperties，严格核对 chat_id、message_id、typed messageTopicForum、明确 can_be_replied 和消息无 sending_state；前后检查当前授权/作用域、论坛类型和权限。任何预检失败都不调用 sendMessage，错误归一为 TopicReplyUnavailable；界面要求重新选择目标，保留正文，不误记为结果不确定。已经提交但结果未知则保留目标和正文、锁重试，沿用明确确认入口。sendMessage 同时携带 topic_id 和 reply_to，不使用主聊天草稿或云话题草稿。

回复目标属于最多 50 份 chat/topic 内存草稿，嵌套快照复制，只有回复目标的草稿也不可逐出。跨话题返回保留正文与目标；取消只移除目标；接受回包只清提交的草稿。编辑/删除更新使受影响目标失效，不能静默变为普通发送；退出授权清理所有目标，旧异步结果不能复活。失败与迟到响应、权限变化、上限保护和两话题隔离均有核心检查。

目标摘要去控制字符并限制长度；消息不可保存、保存未知或服务器属性新增保护时按隐私内容处理，ForumPanel 在发布目标前先更新窗口来源要求。消息引用预览显示两行并带左侧标记，可发送气泡保留伸缩边界、方向和时间。回复选择时关闭发送/编辑入口，返回受忙碌状态门禁保护。

核心检查合计 688 项（原预检候选 8 项，本轮整合新增 8 项），246 处生产 TL 静态核对、严格类型/项目和三种 SDK/HAP/ELF 通过。77 本包原生：回复 14、发送 14、自动保护 10、只读话题 10、系统音乐隐私 14、气泡 3、真实本地库 12；另有 7 组像素审计、18 张 PNG 完整性/哈希。见 [总报告](../dist/runtime-tests/Harmogram-0.55.0-validation.json)、[回复截图](../dist/runtime-tests/topic-replies-0.55.0-final/topic-reply-submitted.png)。本批无原生失败轮，截图已查看。离线资料、消息和账号为合成；实际 ArkUI、AVSession 和真实本地 TDLib 分别验收，不能等同真实账号收发。ARM64、物理设备和鸿蒙 6.1/平板未运行。三个包未签名。

后续附件接续：共享当前账号使用的 AttachmentFiles，给话题草稿增加单附件/说明/回复与最多 6 份保留；发送前持久 protect，未知结果和上传文件不能释放。未提交的替换/移除文件可回收；迟到选择器结果只回收自己的新文件，不能覆盖另一话题。附件发送必须明确 typed topic，并按 photo/video/document 的当前媒体权限核对。ForumReader 需处理 pending→succeeded ID 与文件进度，避免将“请求已提交”显示为已上传。范围设计见 [接续](TOPIC_COMPOSER_NEXT.md)。
