# 定时创建的原生自定义时间与草稿事件范围

2026-10-22，0.125.0/code126 已完整验收并记录，见[索引](../dist/LATEST_VALIDATED.json)。

普通群独立创建新增“选择日期与时间”。ScheduledLocalPicker 封装原生 DatePicker 和24小时 TimePicker，私有 selected seed 只在组件打开时初始化，回调仅更新独立 civil 字段；候选精确到分钟，页底固定“取消选择”和“使用此时间”。返回只关闭选择窗口，保留之前的正文和计划。应用只暂存日期，仍需独立核对与单次确认，不调用普通发送器。

prepareCustom 重新读取账号、群权限、完整队列和 TDLib 估计时钟，不写ASSET或计划；chooseDate 先复制并验证 civil 字段，再fresh来源，拒绝日历溢出、夏令时缺失/重复、期间或确认前的时区变化、已有队列同一时间碰撞、过期/回拨/窗口之外的时间。最终保留原请求关联、确切 scheduled server ID 和完整队列只增加一项的成功条件。既有改期也能读取新建消息的精确分钟，取消仍按新确切 ID。

事件来源进一步收窄：仅实际群 peer 或本群 scheduled 消息身份变化使旧确认失效，无关群、普通消息编辑/删除/发送成功保留独立草稿；目标权限、发送身份、自动删除和business管理变化会阻止旧确认。后台/授权变化仍清空独立正文和日期。该事件细分目前由受控核心测试验证，不冒充真实账号流量。

10项新增核心、全量1648/414处TL/严格类型/项目/三包SDK-HAP-ELF通过。18项新增原生通过；10图2黑8普通像素通过并全部实际查看，证据绑定SHA。实际日期轮“下一可见行”点击只改变日期，时间轮点击只改变时间，经五份稳定DOM再应用、核对并创建新server951消息，分钟整齐；两个旧项、两个普通草稿、独立改期入口和按新ID取消通过。手势验收限相邻行点击，未验证滑动甩动或原生系统时区切换。同包创建/unknown原生重启22、既有自定义改期18、筛选18、AVSession14和真实本地TDLib12也通过，共102本包原生；39图9黑30普通像素审计且全部实际查看，validate --reviewed/record完成。生产unknown恢复PID13686→16492，不与Demo队列内存重置混淆。

业务仍为合成离线，真实 TDLib 只本地元数据/回调/关闭另测；真实账号/网络/排队/投递/跨设备、ARM运行、真机/6.1、系统锁定故障/断电/多进程保证未验。三包未签名，无MIC/剪贴板、购买/重置或新定时任务。

[新增原生证明](../dist/runtime-tests/scheduled-create-custom-0.125.0-final/custom-creation-proof.json)、[10图实际检查](../dist/runtime-tests/scheduled-create-custom-0.125.0-visual-review.json)、[创建基础](SCHEDULED_TEXT_CREATION.md)。

[本包总报告](../dist/runtime-tests/Harmogram-0.125.0-validation.json)、[39图实际检查](../dist/runtime-tests/scheduled-create-0.125.0-visual-review.json)。
