# 下一项：语音倍速与系统速度一致性

历史接续设计，已在0.67实现并验收，见 [实际范围](VOICE_SPEED.md)。以下保留原设计，不另外增加能力或测试计数。优先在当前已下载语音上支持1×、1.5×、2×；原生速度集合依SDK/设备能力显示，不把未支持的1.5×假装成功。录音发送另起一项，不能从现有播放结果推导麦克风/编码/上传可用。

本机SDK已核对：media.AVPlayer.setSpeed(PlaybackSpeed)返回void，prepared/playing/paused/completed可用，通过speedDone回调确认实际枚举；AVSession有setSpeed事件与AVPlaybackState.speed数值字段。不能把调用setSpeed返回当确认，也不能把枚举编号当成速度倍数。

建议在MusicBackend增加可选速度操作，MusicEvent发布已确认倍率；MusicPlayer仍串行执行并用epoch隔离旧曲回调。语音保存本连接内期望倍率，换下一条时在prepared后、自动播放前应用；切回音乐用音乐自己的默认倍率，不把语音速度带给歌曲。暂停时改速保持暂停，失败保留先前确认速度与播放资源，给局部错误，避免误报整文件无法播放。

MusicSession为每次请求绑定当前AVPlayer实例和请求代次，等待speedDone并有超时；停止/换曲取消等待，旧回调不能恢复新曲速度。系统setSpeed命令走相同入口，AVSession.speed只发布实际确认值。来源隐私标题/assetId、窗口保护租约、连续任务与收听状态逻辑不因改速变化。

核心验证应覆盖枚举/倍率映射、暂停改速、准备期间取消、连续多次请求、旧曲回调、失败保持旧速度、语音/音乐切换及系统命令；不写只复述按钮排列的测试。原生分别用已验证的Ogg/Opus与AAC样本，确认speedDone与AVSession服务状态，配足够长墙钟采样验证位置推进（原生时间回调有秒粒度，0.5×的短采样曾误测为0），再验证暂停/停止和保护标题不泄露。真实账号/耳机/锁屏/真机仍分别记录。
