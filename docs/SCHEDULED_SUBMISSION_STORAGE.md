# 定时文字提交保护与独立存储诊断

2026-10-22，0.123.0/code124 已完成完整验收与交付索引更新。

新增 ScheduledSubmissionJournal，每个 Ready 账号和 demo/live 模式至多保留一条未确认的定时文字创建标记。仅存操作、账号、模式、确切目标、16 字节随机令牌与创建时间；不存正文、计划发送时间、聊天名称或普通草稿。不按时间自动过期，不按正文猜测成功，旧令牌不能清除新记录。静态串行队列只覆盖本应用 JS 进程，不声称多进程锁。

ScheduledSubmissionAssets 使用独立 `harmogram.scheduled-text.v1.MODE.OWNER` 命名空间，以完整 SHA-256 生成 diagnostic/submission 分开的 ASSET 别名。拒绝其他操作和不安全账号 ID；内容放入 SECRET，设置 DEVICE_FIRST_UNLOCKED，1023 字节预算按 UTF-8 计算。仅系统 24000002 表示确定不存在；锁定、异常记录数、损坏编码与未知错误均阻止继续。写入和精确清理都必须由 journal 读回确认；写入回执丢失不重试。

欢迎页新增折叠的独立诊断，需先主动读取才允许写入或清理。它只使用 demo/1000 的 diagnostic 区和固定合成目标，不访问 production 区。写入后显示完整合成目标/令牌/时间指纹，供不同进程精确比较。两个正常 force-stop/start 周期应验证标记与清空状态的保留；同时检查投票与文件夹诊断记录保留，并恢复本次测试开始时的存在状态。

本轮新增 22 项核心专项（journal 14、适配器故障模拟 8），全量 1586 核心、严格类型、项目与397处固定 TL 核对通过，三个 SDK/HAP/ELF 包已构建。适配器核心测试运行实际 ETS 逻辑并注入 OS API，不能当作真实原生存储证据。21项新原生检查、18项定时状态筛选/保护/双草稿、14项AVSession和12项真实本地TDLib，共65项本包原生通过。15张截图经像素检查并全部实际查看（2黑13普通），哈希绑定到总报告。首次状态文字滚出可见区域的等待失败已保留，修正脚本先滚动到状态文字，不更改包或放宽业务断言。

这一步没有接入创建服务、定时消息创建页面或 sendMessage；不是新增可用的定时发送功能。现有读取、取消、改期与离线演示继续保留。真实账号/调度/投递、ARM64运行、真机、系统锁定故障、突然断电与多进程并发未验。无麦克风、剪贴板、购买额度、重置券或新定时任务。

后续实现顺序见[创建设计](SCHEDULED_CREATION_NEXT.md)，完整交付以[索引](../dist/LATEST_VALIDATED.json)为准。

[本包总报告](../dist/runtime-tests/Harmogram-0.123.0-validation.json)、[三进程证据](../dist/runtime-tests/scheduled-storage-0.123.0-final/process-restarts.json)、[截图实际检查](../dist/runtime-tests/scheduled-storage-0.123.0-visual-review.json)。
