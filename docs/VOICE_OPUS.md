# Ogg/Opus 语音兼容验证

0.66.0 / code 67 已完成验收。普通合成语音201的45秒、单声道48kHz Ogg/Opus在HarmonyOS 7 x86_64模拟器实际播放/暂停通过，保护语音202的AAC/M4A也通过；另校正发出/定时语音的收听方向门禁和卡片文案。

使用本地FFmpeg从已有原创低音量测试音music103转码，移除继承元数据；不是人声、不是下载来的Telegram消息。生成脚本 [generate-voice-fixture.py](../scripts/generate-voice-fixture.py)、[生成记录](../dist/voice-opus-fixture-0.66.0.json) 和宿主probe只证明文件生成及宿主解码，不能替代HarmonyOS播放器。新资源131189字节，SHA-256 `ba057c041cc6d49df07a2da7504fa501f4f6ab4399bf98c1f6c274d0dbc08294`。任何重新生成都须重新绑定对应构建与运行证据。

796核心/273TL/严格类型项目、最终三包SDK/HAP/ELF及30项本包原生检查通过。新增资源头/MIME/尺寸一致性与发出/定时/未知方向专项。语音缓存仍按聊天分组；旧0.65的AAC包与原生目录保留。驱动通过显式 -PrimaryVoiceFormat opus 选择Ogg远端名、原始资源与codec标记，默认aac保持旧版验收可复现。

核对[固定TDLib实现](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/td/telegram/MessagesManager.cpp#L17048)：发出、定时或未发出消息的open_message_content不会更新收听状态。本版预检先拒绝非明确收到/定时消息，合成transport也保持无更新；发出卡片改“接收方已/未收听”，避免理解为自己的收听状态。专项先复现旧版多发一次open请求，失败日志voice-outgoing-receipt-failed-0.66.0.log保留，修后全测通过；这部分只有核心模拟与SDK检查，没有发出语音原生/真实账号结论。真实TDLib旧版已忽略这类open，旧合成行为与真实库有差异。

验收先核对0.65的103项完整基线报告及其SHA，再独立跑本包语音18/真实本地库12、4组像素和两文件哈希；6张PNG完整性/哈希通过，公共语音页已复看。首轮截图发现45.007秒被显示成46秒，改用四舍五入并新增45秒标签检查，重建三包、在final-run2目录重新跑完整专项；首轮证据保留。旧基线的103项不加进本包30项。[总报告](../dist/runtime-tests/Harmogram-0.66.0-validation.json)与[交付索引](../dist/LATEST_VALIDATED.json)绑定最终三包SHA。方向门禁与文案修正的核心/原生边界如上。结论只覆盖该Opus/Ogg样本与保护AAC样本，其他声道/采样率/长时/损坏文件、真实账号网络和ARM64物理设备另验。包均未签名。
