# 定时文字独立改期

2026-10-22。0.118.0/code119完整交付：1544核心、397处固定TL核对、严格类型/项目、三个SDK/HAP/ELF、104本包原生、32像素（8黑24普通）通过，32图全部实际view并写SHA证明，validate --reviewed/record/index完成。详见[总报告](../dist/runtime-tests/Harmogram-0.118.0-validation.json)。完整交付只以[索引](../dist/LATEST_VALIDATED.json)为准。

已存在的按日期定时文字可进入独立“调整发送时间”页面。三个快捷项为30分钟、2小时和24小时，每次均重新取得TDLib当前时间并核对来源；设备本地24小时制展示。先核对，再单次确认，返回调整或离开均不会提交。正文与原重复设置保留，普通会话草稿独立。首版不创建定时消息，不提供立即发送，真实投递与其他设备同步未验。

固定源码TDLib1.8.68/c15d3f5a的td_api.tl12796–12800声明editMessageSchedulingState同时可能影响同相册和成组转发消息，权限是messageProperties.can_edit_scheduling_state。MessagesManager.cpp23297和23825要求已存服务器定时消息，空状态会触发立即发送。因此客户端只支持本人普通文字、非相册/非转发/非话题/非特殊消息，严格按日期状态，完整队列中原时间唯一；无法排除批量范围时拒绝，不从can_be_edited推权限，不发送null。

MessageId.h/.cpp规定定时服务器ID编码为(send_date-2^30)*2^21+serverId*8+4。改期会改变ID（MessagesManager.cpp32265有删除并重新加入说明）。ScheduledMessageIdentity使用安全整数运算而非JS32位位运算，校验18位serverId、日期范围和低位标识；普通/待发送/本地ID不能冒充服务器定时ID。TDLib unix_time是OptionManager.cpp426的估计当前时钟，不是每次远程服务器往返。新时间须在该时钟3分钟后、30天内。

ScheduledRescheduling独立actor通过fresh账号、会话、原消息、专用权限、typed时钟、完整定时队列和再次账号/事件revision核对，绑定消息完整文本/实体/重复/保护来源及完整队列。完整队列最多1000项，total_count须等于本次向量、ID唯一且降序、每项身份与状态可确认，其他成员不进入UI快照。choose/review/confirm均fresh；确认有效期60秒，时钟回退、账号/模式/事件变化、队列变化或权限异常使计划失效。

确认仅发送固定旧ID与明确非空SendAtDate，保留repeat_period。typed Ok后根据同一serverId与新时间算出确切新ID，读取该新ID并核对整条消息，以及完整队列中仅旧ID替换新ID并重排；不靠文本、时间或条数猜成功。回执或回读不确认则清空正文/来源/计划，显示未知，不自动重试。后台、授权和退出清空，pending阻止重复确认，晚响应不能恢复旧页面；无需创建式journal。

改期页先取得独立unknown内容scope再释放隐藏父队列scope。每次fresh期间恢复保守保护，只有会话无保护且消息/权限均明确允许保存、当前及其他来源保护均false才释放。混合队列即使筛掉保护行仍保护所有已读来源；单独公开目标可解除隐藏队列保护，保护目标编辑/核对保持黑屏。返回队列或普通聊天重新绑定实际来源，没有自有元数据例外。

Demo仅chat3两条合成队列项升级为真实编码格式，保留server900公开消息与server899保护消息；其余历史普通形式ID仍可读取/取消，但不能获得改期资格。editMessageSchedulingState只改这条的时间和ID、发出定时删除/新消息事件，不创建普通消息。29新增核心含独立BigInt编码参照、fresh时钟/完整队列/批量拒绝/权限/竞态/隐私/未知不重试及TelegramService+Demo整合、双草稿与按新ID取消。

新原生脚本通过三个快捷时间、独立核对/返回调整/放弃/确认、DOM观察到的新ID及serverId解码、确切另一项保留、重新打开和下游取消、保护编辑/核对、旧样例资格限制、两个草稿和Main释放。新13图与同包回归19图均已像素审计并实际查看。旧queue文案断言失败已保留caption-probe证据，按版本精确检查新文案，未放宽产品行为。

所有业务合成，三包未签名；真实TDLib仅本地版本/回调/关闭诊断，ARM仅构建/ELF。真实账号、网络改期/投递/跨设备、ARM运行和Mate90ProMax/MatePad/鸿蒙6.1均未验；本轮没有麦克风或剪贴板操作。
