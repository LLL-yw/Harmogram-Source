# 批量已读与手机聊天标题

0.25.0 / code 26。主列表与归档的“已读”按钮仅针对当前列表、名称筛选中的已加载聊天。先显示候选/本次数量及可能发送已读回执，取消或系统 Back 不提交。每次最多 80 个聊天、4 个并发工作者；没有同步到有效已发送消息锚点的真实未读聊天跳过，不用默认 ID 代替。

预览固定各聊天的消息 ID，确认只 viewMessages 至该锚点，source 为 messageSourceChatList、force_read 为 true；不是读取执行时的新末尾。新的更晚消息不在快照内。只有手动标记而没有真实未读时，只清手动标记；预览后新加的手动标记按修订号保护。失效/取消/替换/已消费确认不能复用，关闭阻止未开始的任务；移出原列表的目标跳过，部分失败分别统计。

界面显示“已提交/失败/跳过”，实际数量/标记等 updateChatReadInbox、updateChatIsMarkedAsUnread，不本地清空计数或修改出站回执。演示使用真实合成消息 ID 的未读集合，明确分开读请求与更新；演示初始化消息按实际 ID 排序，最后消息锚点与历史一致。

手机聊天标题和状态独立于工具行，完整显示 Telegram X 群名，状态限制单行；群资料/搜索/媒体仍可点击。原生首轮发现列表切换后筛选键盘遮挡下方聊天，增加独立输入控制器，在批量预览/切换列表时收起输入，重建后完整验收。

新增 10 项核心测试，全套 **281 核心、146 处 TL 核对、严格类型/项目检查、双架构 SDK/HAP/ELF 通过**。HarmonyOS 7/API 26/x86_64/默认密度/1320×2848/5555，最终 **23 项本包原生检查通过**：批量/标题 13，返回最新回归 10。确认/取消/Back、筛选手动项、主/归档范围、真实未读数、空筛选、草稿保留与标题截图已验。见 [总报告](../dist/runtime-tests/Harmogram-0.25.0-validation.json)、[批量报告](../dist/runtime-tests/chat-bulk-read-0.25.0-final-run2/validation.json)、[最新回归](../dist/runtime-tests/latest-messages-0.25.0-final/validation.json)。原生 Check 现在必须返回单个 Boolean，避免多个表达式被数组真值误判。

首轮失败证据保留在 chat-bulk-read-0.25.0-final，旧候选 SHA 不算最终包。最终 ARM64 SHA-256 `10caaabf35fd5cd597e2c1a1e2bae5151d025dfa7ff8b513269bd15f21fc6bf3`，x86_64 `ded1875db9c7efc84c92cd7809786a51fefead56d3484cecc3f7e33e81c296d6`。两包未签名，仅后者运行。真实 Telegram 已读回执/网络、ARM64、6.1/平板仍待验；不是全账号一键全部已读，也未实现推送。
