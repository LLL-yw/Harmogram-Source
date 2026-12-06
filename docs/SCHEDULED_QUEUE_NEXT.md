# 定时队列后续工作与历史设计

2026-10-22更新：当前111完整交付，普通回执门禁105、独立队列/单条取消/保护交接109、文件夹名称110和本地队列筛选111已验。以下旧候选与“未实现”描述保留作历史，不是最新状态；请先看[HANDOFF](HANDOFF.md)、[当前范围](SCHEDULED_FILTER.md)和[索引](../dist/LATEST_VALIDATED.json)。创建/改期/立即发送仍未实现，需各自确认/未知结果保护与相册/同批转发联动范围。

2026-10-22接续：普通回执105已实现/待总验；只读队列106因合成ID碰撞不提升，107包含ID修复、只读队列与单条取消确认候选，1341核心/355TL通过、最终SDK和原生继续。以下为原设计，已实现范围见SCHEDULED_CANCELLATION与HANDOFF；创建/改期/立即发送尚未实现。

2026-10-21历史设计：0.104仅完成普通读流隔离候选，不能描述为已有定时队列或真实定时发送。固定源为TDLib 1.8.68/c15d3f5a，getChatScheduledMessages单个chat返回Messages，没有分页字段，按message_id递减返回；保留该顺序，不在首版按本机日期重排；editMessageSchedulingState返回Ok，messageProperties.can_edit_scheduling_state是更改时间前提，videoProcessing只能改为null（立即发送）。不能自行发明队列offset、日期范围或只凭Ok声明完成。

优先补普通发送回执边界。只读代码审查发现：MessageSender.sendContent目前验证message类型/chat/id/topic，然后mergeSent及decodeMessage；retryMessage验证单条结果后可能先删除普通旧ID。0.104 Store虽隔离定时内容，上层仍可能返回普通成功、清除输入，retry也可能先删除旧失败项。下一轮应在这些副作用之前明确拒绝非null scheduling_state；同审文字/附件/论坛委托、编辑/转发、requireReply/requireEdit/requireForward等getMessage门禁。PollCreation已有显式scheduling_state拒绝，不能假设其他入口同样齐备。此项仅代码审查发现的异常回执边界，尚未做真实服务器复现，不放入0.104已验范围。

队列首版以只读为界：独立ScheduledMessages actor与快照，在Ready、前台、未退出下fresh getMe绑定模式/账号；fresh getChat确认目标和保护状态；getChatScheduledMessages每项核验精确非零safe chat/message ID、同chat、非null状态、唯一ID，未知状态只显示未知，不能变成普通已发送。使用MessageSchedule描述三种已知状态，日期/重复周期只描述服务器返回，不授予Premium/在线状态/改期权限。不合入普通ChatStore消息窗口、主列表last-message、历史游标、自动已读或普通回复目标。

API无分页。实现本地有界读取/显示并明确截限，不能把短向量当分页终点或“加载更多”请求。每次刷新整体新scope；关闭、后台、账号切换和停止清除旧标题/行。队列相关更新最多标为需刷新，首版不自动发重复请求或在没有确认的情况下重放创建。显示前按实际chat和message保存限制绑定ContentScope，未知来源保守保护；展示普通文本/媒体类型时不自动下载，不添加普通消息操作菜单。

创建、改期、立即发送和取消各自独立确认。派发前fresh账号、fresh消息及messageProperties权限，计划必须与review的确切chat/id/state/范围一致；派发后读取实际队列/普通历史证明，不能把Ok、空结果或本机时间到了视作成功。整组相册/同批转发联动范围需在review明示。未确认创建需沿用最小提交标记和精确令牌机制，先验证容量与正常进程重启；不得自动重试造成重复消息，不能拿进程内Promise队列声称多进程或断电保证。

验收必须分别覆盖：合成只读队列；真实TDLib本地版本/回调/关闭；真实账号/网络调度；ARM64/真机和系统后台。后一组条件未具备，不以模拟器代替。保持普通/论坛两草稿和回复隔离；本轮无MIC、剪贴板、购买、重置券或新的定时任务。
