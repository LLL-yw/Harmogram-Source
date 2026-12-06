# 下一项：独立创建定时文字

2026-10-22设计与核心准备记录。独立创建与原生存储/UI尚未实现，不计入已交付功能。121自定义时间、122本地状态筛选和123独立存储诊断已完成固定包验收，接续实施创建服务。现有[改期](SCHEDULED_RESCHEDULING.md)和[自定义时间](SCHEDULED_CUSTOM_TIME.md)只修改已存在的队列项，不能当作创建。

## 已核对的固定源

TDLib1.8.68/c15d3f5a，td_api.tl6232–6268/6415/12584–12592：sendMessage返回Message，options.scheduling_state必须明确SendAtDate；null是立即发送。secret、付费消息、频道私信、实时位置和自毁消息不能定时。inputMessageText.clear_draft必须false以保留普通草稿；sending_id只是不持久关联号，only_preview返回假消息不能算真正队列证明。首版不用重复、上线时或视频处理中状态，不发送相册/媒体/回复/话题或特殊消息。

MessageSendOptions.cpp41–76会把date<=TDLib当前时间+10秒转换为立即发送，未来上限367天。客户端继续采用更严格的3分钟之后、30天内，并且核对、保护标记写入回读、最终权限复查后重新读取TDLib时钟与本机elapsed，不能把早先打开日期轮的时间直接送出。网络或底层处理异常仍须按实际队列回读处理，不能凭本机时间到达声称已投递。

重复字段的TL说明提到只在send/forward请求非零；但固定MessagesManager.cpp23828–23829对edit调用get_message_schedule_date(...,true)，23843–23853明确比较并传递重复周期。因此既有改期保留原重复是按实际固定实现核对；不要仅凭该通用注释把改期周期清零。真实服务器行为仍待验，创建首版固定0，不增加Premium设置。

## 服务与提交保护

1. ScheduledTextCreation独立actor和私有草稿，不委托普通MessageSender，不合入ChatStore历史、普通回复/编辑或自动已读。fresh Ready账号、mode、目标与成员发送权限、付费/特殊范围、完整队列和typed长度上限；第一阶段仅明确加入且可发基本文字的普通群，不把私聊/频道/论坛权限互相推断。
2. 输入仅普通文字、独立日期/时间，校验Unicode/长度和固定SendAtDate；正文完整保留，预览有界。review绑定账号/目标/权限/完整文本/计划时间/队列revision，60秒有效，后台、授权变化和关闭清空正文与本地计划，屏幕来源在显示前保守绑定。
3. 独立ScheduledSubmissionJournal及ASSET submission/diagnostic用途，命名空间与投票、文件夹分开；每个Ready账号/mode最多一个未确认创建。最小记录只存operation、owner/mode、必要固定chatId、系统随机token和时间，不存正文/计划时间/名称。严格1023字节、写入精确读回，锁定/损坏/未知不能当不存在；旧token不能清新标记，不过期自动清理，不跨进程声称原子锁。
4. 确认先reserve并回读，再fresh全部权限/时钟/有效期，单次sendMessage：完整显式options、scheduling_state非空、repeat0、clear_draft:false、topic/reply/markup为空、禁止付费与preview。发送前任何失败都按确切标记处理；已派发后错误/回执丢失保留未知门禁，禁止自动重试或按同名/正文/时间猜成功。
5. typed Message回执可能仍是pending/local scheduled ID，不能立即宣称服务器已排队。只有原请求关联的真实发送成功和确切服务器scheduled ID、账号/目标/全文/时间一致，以及完整队列回读可证明新增该ID且其他队列项保留；丢失关联或部分回读不解锁。即使本地回读成功，也不声称未来实际投递/跨设备同步完成。
6. 正常进程重启恢复独立门禁，不恢复私有正文、不自动发送；人工检查实际队列后分两步清理当前标记，不能按文本匹配重建关联。ASSET诊断另立purpose，不能清生产或旧投票/文件夹记录。

## 验收顺序

先核心竞态/协议与最小存储容量和异常，再真实ASSET诊断正常进程重启、接入创建/确认/未知恢复与生产保护。保持两普通草稿、回复、所有既有定时项/主列表位置。Demo生成独立scheduled事件和确切ID，必须真正走新入口；不能预制一个最终状态假装完成创建。原生合成、真实TDLib本地诊断、真实账号/网络调度、ARM/真机分别记录。

已新增未打包的ScheduledSubmissionJournal核心准备：独立sendScheduledText/mode/owner命名空间、每账号一个未知标记，存确切chatId/token/createdAt而不存文字或计划时间；1023字节预算、entropy接口、读回/旧token清理与静态进程内串行。14项核心专项通过，包含两个实际旧投票/文件夹journal的跨用途保留；全量准备日志单列，不能放入122固定构建。尚未新增RPC生产调用、原生ASSET适配/诊断、服务接入或创建页面。MIC仍不采集，剪贴板不操作，不购买额度/重置券、不新增定时任务。

123已完整交付独立ASSET适配/诊断（1586核心、65本包原生、15实际查看截图和三包），见[SCHEDULED_SUBMISSION_STORAGE](SCHEDULED_SUBMISSION_STORAGE.md)。旧文中的“尚无适配/诊断”属于此前核心准备状态。源码另新增未打包ScheduledCreationProof及20专项：普通群精确权限/费用/发送者/自动删除门禁、完整正文、原请求pending关联、服务器scheduled ID及完整队列只新增一项证明；尚无actor/RPC接入，不计入123 SDK或1586核心。
