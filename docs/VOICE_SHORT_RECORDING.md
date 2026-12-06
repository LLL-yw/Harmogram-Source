# 短录门禁与录音文件诊断

0.76.0/code77本轮范围完整交付：868核心/280TL/严格类型项目/三包SDK-HAP-ELF、74本包原生（文件样例20、门禁8、倍速20、音乐隐私14、真库12）和9组像素通过；准备门禁截图已实际复看，validate/record/索引完成。[总报告](../dist/runtime-tests/Harmogram-0.76.0-validation.json)。本范围不包含麦克风保存成功，完整交付以 [索引](../dist/LATEST_VALIDATED.json) 为准。

用户明确授权了一次最多3秒的本地麦克风测试，不发送音频。0.74在配置回读门禁前停止，未生成录音；公开OpenHarmony实现的JS配置组装未输出maxDuration，不能伪造回读值。0.75改为先prepare、单独确认才start，实际系统dump在确认前显示本应用PID、prepared状态、maxDuration=2和48kHz单声道；随后唯一一次确认，UI出现录音，之后保存失败。缓存/托管录音已清理，caption保留，原始文件未留下，不能验证其实际时长/编码、试听或物理主机麦克风路由。该失败原样记录在 [部分报告](../dist/runtime-tests/microphone-short-0.75.0-partial.json)，不计入后续通过数。不能把原生配置上限当作实际AAC时长证据。

0.76没有再次采集。新增两个核心用例修正计时：录音中意外提前停止不能把请求的两秒填成实际已录时长；start尚未回返时，仅接受后端测得的有效耗时，未知/无效耗时按不足一秒处理。后端用真实started事件计时，文件输出使用读写FD和停止后的同步刷新，并记录有限阶段/数字错误码/元数据；不写SDK原始错误消息、路径或音频。具体停止、释放、关闭、元数据/复制失败位置留待新授权采集确认，尚不能宣称保存问题已修复。

离线“体验演示语音（不录音）”现在把同一原创AAC先写录音缓存，再调用真实fromRecording；仍标注原创测试音和没有使用麦克风。该路径验证缓存名/普通文件检查、托管登记/复制、原生元数据、真实AVPlayer/AVSession预览、取消/Home/移除/独立合成发送及SHA，能够单独排除基本文件交接路径，不能排除原生录音输出特有问题。

准备门禁需要单独“开始2秒短录”；后台、取消、离页先拒绝待决确认，再释放native recorder及临时文件。新原生检查只prepare，不点确认，实际dump和阶段诊断均证明未start；等待时保持0秒。第一次采集的一次性标记保留，不能自动重试。用户随后明确选择“先推进其他功能，不再录音”，继续不录音工作。

固定SDK的maxDuration单位和停止事件见本地media声明；实现对照 [AVRecorder NAPI源码](https://github.com/openharmony/multimedia_player_framework/blob/master/frameworks/js/avrecorder/avrecorder_napi.cpp) 和 [RecorderServer配置与dump](https://github.com/openharmony/multimedia_player_framework/blob/master/services/services/recorder/server/recorder_server.cpp)。在线master仅用于定位实现差异，当前设备行为以实际dump/包/失败现场为准。

三个包未签名，仅x86模拟器运行；真实账号/上传/网络、ARM64/6.1/平板/真机与完整麦克风录制保存仍待验。真实本地TDLib仅元数据/回调/关闭，并非账号可用证明。

