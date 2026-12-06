# 原始 GIF 原生预览

0.142.0/code143完成本地验收：1991核心、460处TL、三SDK/HAP/ELF、57同包原生和16实际原图（10保护黑/6其他）。真实账号/服务器/ARM与真机未验，三个包未签名。

入站和保存目录的image/gif改用独立GifViewer；MP4动图仍使用明确点击后的静音循环Video。实际ImageSource检查MIME/文件字节/帧数/尺寸，先挡住超限帧数再读取完整延迟数组；使用原生RGBA帧与ImageAnimator，初始暂停、明确播放/暂停/重新加载，后台暂停/离开释放。GIF收藏资源仍无消息来源和导出权限；原消息保存继续两次fresh检查，不因解码成功获得保存权限。自毁/秘密/未知格式媒体仍不能进入持久路径。

解码范围：压缩文件≤8MiB，原宽高≤4096，1–120帧，原全部帧像素≤32Mi像素；输出最长边512且RGBA总量≤32MiB，实际PixelMap行跨度/帧数/尺寸也必须核对。不是整个解码器进程峰值内存保证；native内部临时内存未测。延迟必须完整非负整数且≤10秒，0用100ms、过短正数最低20ms，周期≤10分钟。不支持或超限保留文件保存入口，不能部分解码并冒充完整动图。原文件不重编码，预览缩小会明确提示保存仍保留原文件。

GifDecodeLease独立持有完整batch，替换/关闭各释放一次；关闭时元数据仍未回则不开始解码，迟到解码结果一律释放，错帧数/实际内存不符在发布UI前拒绝。页面退出后迟到结果不能复活。GifDecoder在finally中释放ImageSource/文件句柄，逐项释放PixelMap；不在快照/日志输出用户图像像素或路径。

参考当前SDK ImageKit/ArkUI声明与[华为官方动图解码说明](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/image-animated-decoding-c)。当前22项新增核心（13预算/9租约）已过，首次全量1990在新增header前过；下一需全量1991、严格类型、三SDK以及实际模拟器。无真实账号/服务器/GIF搜索发送/收藏增删、ARM/物理设备、极端内存或后台长期测试；不采集MIC或剪贴板。

首源6e4534b的第一个SDK编译失败，尚无新HAP/原生：GifViewer的animation/width/height名称与CustomComponent基类方法冲突，GifFrames捕获unknown后直接throw也不符合ArkTS。已改playbackState/decodedWidth/decodedHeight及固定Error，保留SDK/source snapshot在superseded-0.142.0-6e4534b-sdk；核心1991已过，修后以新源完整重建。

第二SDK候选2dcb63c修重名时，文本替换把this.animationCanvas调用误改为playbackStateCanvas而声明未变，SDK拒绝编译，仍无HAP/原生。调用已恢复，原SDK/source另归档superseded-0.142.0-2dcb63c-sdk；不是平台或运行时错误，不混为已通过。

最终冻结源5d7753f的936文件三SDK前后一致，sourceCI41389099503实际1991+3契约/类型项目通过。GIF19/MP4动图13/普通视频13/未配置本地TDLib12=57原生通过。实际GIF ImageSource完整解码进入原生ImageAnimator，原生onStart/onRepeat/onPause回调、暂停后周期稳定、重新加载/后台清空/重开以及原消息后台暂停均已验证；精确迟到资源释放/超限畸形仅核心，未原生注入。16原图实际view/像素/SHA核对，10黑仅保护，GIF内容和完整控件bounds由DOM核对，不称黑屏内画面视觉通过。三包保存来源，真实账号/网络/ARM真机和全进程峰值内存未验。
