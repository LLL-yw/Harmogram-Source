# 现有鸿蒙 Telegram 项目参考记录

研究日期：2026-10-11（Asia/Shanghai）。本记录用于 Harmogram 的独立设计，不含上述项目的源码、资源或二进制。

## 本次证据边界

已查看公开仓库页面、根目录清单、README 和三个项目的部分核心源码。Homogram 固定于 `fb9aaaa7209164c96a7ef70dc312515e9cd40774`，TelegramHarmony 固定于 `31af11b6f63e7e40c447dd4274b421b800016193`，Wpixelgram 固定于 `965ba4e04ef6effbd0267c71954e83f3693002be`；已核对它们是 commit SHA。核查范围包括 native 入口、消息服务及聊天状态的部分路径，**没有完成全仓库审计、构建或真机测试**。下文区分源码可观察行为、README 声称与待核实事项，不能把功能勾选或发布包的存在等同于功能完整、稳定或可直接复用。

| 项目 | 页面已核实 | README 声明与验证范围 |
| --- | --- | --- |
| [HomoArk/Homogram](https://github.com/HomoArk/Homogram) | 根目录包含 `common/base`、`features/home`、`products/phone`、`.gitmodules` 与 `LICENSE`；GitHub 显示 Apache-2.0。另有公开 [HomoArk/homogrape](https://github.com/HomoArk/homogrape) native 仓库。 | README 声明 HarmonyOS 5、ArkTS/ArkUI 与 Rust，并明确功能不完整。实际 Cargo/native 入口确认使用 grammers 与异步 N-API；Backend 未读，未确认功能和持久化的实际边界。 |
| [ForestBook/TelegramHarmony](https://github.com/ForestBook/TelegramHarmony) | 根目录包含 `common/signalkit`、`core`、`entry`、`docs`；页面显示一条提交；当前根目录清单未见标准 `LICENSE`。 | ArkTS/ArkUI、自研 SignalKit 与 Service Locator；声称完整 MTProto 2.0 Layer 214、登录、文本/媒体、跨 DC 下载与持久化。README 也描述 Mock 服务及固定测试验证码。未确认生产启动路径是否注册真实协议服务，不能把 Mock 页面认作在线客户端。 |
| [1055235342/Wpixelgram-for-HarmonyOS](https://github.com/1055235342/Wpixelgram-for-HarmonyOS) | 默认分支为 `master`，根目录包含 `entry`、`products/pc` 与 `img`；当前根目录清单未见标准 `LICENSE`。 | README 声明 ArkTS + TDLib + AVPlayer/XComponent、多类消息、大屏分栏及 SDK 6.1.0(23)，并说仍在改善同步、媒体和性能。已读 bridge/CMake 与 ArkTS 接收相关方法，确认同步轮询及释放路径缺口；消息列表、媒体播放完整性及实际性能尚未验证。 |

页面清单与提交数量均是研究时观察，后续可能变化。源码核查尽可能固定 commit SHA；README 和待核查入口的分支链接仍可能变化。

## 具体文件与下一步核对入口

| 文件入口 | 证据状态 | 应核对的内容 |
| --- | --- | --- |
| [Homogram README.md](https://github.com/HomoArk/Homogram/blob/dev/README.md) | 已读仓库页面的 README 内容 | native 构建说明、功能边界与依赖说明。 |
| [Homogram .gitmodules](https://github.com/HomoArk/Homogram/blob/fb9aaaa7209164c96a7ef70dc312515e9cd40774/.gitmodules) | 已读并取得 gitlink 固定 SHA | native 指向 homogrape；Cargo 本地补丁及异步入口见文末源码观察。 |
| [Homogram LICENSE](https://github.com/HomoArk/Homogram/blob/dev/LICENSE) | 文件存在；GitHub 识别为 Apache-2.0，正文未读 | 引入代码前保存许可证正文、NOTICE、文件头与依赖许可证，单独核实 native 子模块授权。 |
| [TelegramHarmony README.md](https://github.com/ForestBook/TelegramHarmony/blob/main/README.md) | 已读 | 功能声明与 Mock/真实服务的区别；其“许可证”段落只说学习研究目的。 |
| [TelegramHarmony ServiceLocator.ets](https://github.com/ForestBook/TelegramHarmony/blob/main/core/services/src/main/ets/ServiceLocator.ets) | 路径来自 README 结构；未核实文件存在与正文 | 服务注册边界、是否混用 Mock 与真实服务、订阅销毁。 |
| [TelegramHarmony AppState.ets](https://github.com/ForestBook/TelegramHarmony/blob/31af11b6f63e7e40c447dd4274b421b800016193/entry/src/main/ets/app/AppState.ets) | 已读固定版本正文 | 全局授权状态与重置逻辑；该文件不是启动服务注册入口，不能据此确认真实服务是否接入。 |
| [TelegramHarmony ChatViewModel.ets](https://github.com/ForestBook/TelegramHarmony/blob/31af11b6f63e7e40c447dd4274b421b800016193/entry/src/main/ets/viewmodel/ChatViewModel.ets) | 已读固定版本全文 | 三秒轮询、历史分页、发送追加与销毁；具体结果见下节。 |
| [TelegramHarmony RealMessageService.ets](https://github.com/ForestBook/TelegramHarmony/blob/31af11b6f63e7e40c447dd4274b421b800016193/entry/src/main/ets/services/RealMessageService.ets) | 已取得正文，重点核查 fetchMessages/sendMessage/sendMedia 及媒体失败路径 | 实际 MTProto 请求、媒体失败回退与日志；没有全面审计 TL 解析或协议安全性。 |
| [TelegramHarmony Signal.ets](https://github.com/ForestBook/TelegramHarmony/blob/main/common/signalkit/src/main/ets/Signal.ets) | 路径来自 README 结构；未核实文件存在与正文 | 订阅生命周期、错误传播、线程及销毁语义；不能仅凭名称假定与 SwiftSignalKit 等价。 |
| [Wpixelgram README.md](https://github.com/1055235342/Wpixelgram-for-HarmonyOS/blob/master/README.md) | 已读 | TDLib/native 与媒体架构声明、SDK、配置方式及学习/非商业限制。 |
| [Wpixelgram napi_init.cpp](https://github.com/1055235342/Wpixelgram-for-HarmonyOS/blob/965ba4e04ef6effbd0267c71954e83f3693002be/entry/src/main/cpp/napi_init.cpp) | 已读全文及同目录 CMakeLists.txt | 同步接收、客户端释放、原始 JSON 日志与预编译依赖来源；具体证据见文末。 |
| [Wpixelgram TdlibService.ets](https://github.com/1055235342/Wpixelgram-for-HarmonyOS/blob/965ba4e04ef6effbd0267c71954e83f3693002be/entry/src/main/ets/common/service/TdlibService.ets) | 已取得全文并核查接收/分发/关闭周边 | 定时器生命周期与 native 接收调用；没有审计所有平台 API 与业务方法。 |

表中标为未读的文件仅是核查入口，不是实现证据。Homogram 的真实子模块路径已核实；README 中其他配置和依赖步骤仍需构建验证，不能直接作为已证明可运行的配方。

## TelegramHarmony 的源码观察及对应设计

以下限定于上述固定提交和已读方法，不代表项目所有启动路径的行为，也没有量化实机影响。

| 已读行为 | 对 Harmogram 的处理 |
| --- | --- |
| `ChatViewModel.startPolling()` 每三秒触发历史请求；`pollNewMessages()` 只追加 ID 大于当前最新 ID 的消息。该路径本身不处理旧消息编辑或删除。 | 由 TDLib 更新流同步处理新消息、编辑和删除，16ms 合并 UI 通知，不以定时拉取历史替代协议更新。 |
| 构造视图模型及轮询收到消息后调用整个聊天的已读方法，不检查视口。 | 按实际可见消息 ID 合并上报已读，并在页面隐藏或切换会话时取消待上报批次。 |
| `destroy()` 停止定时器并销毁 Signal 订阅；直接 `await fetchMessages()`、发送和历史加载之后的状态写入没有销毁标志或 generation 校验。存在请求完成后继续写入旧模型的风险。 | 业务层与页面分别校验客户端/会话 generation，拒绝迟到结果；对应切换、关闭场景已用假 transport 测试。 |
| 历史加载会为整段已有消息重建 ID Set 和数组；全部返回重复消息时即设置没有更多。该视图模型没有历史窗口上限。 | 使用按 ID 去重的有界消息窗口；锚点重复页保持可重试，只有空页认定耗尽，并区分窗口上限与服务器无历史。 |
| `RealMessageService.sendMedia()` 的图片/视频/文档上传失败会回退为本地媒体消息；`sendMediaReal()` 捕获失败也返回本地对象。方法成功返回本地对象不能作为服务器确认。 | 当前媒体明确显示未实现；后续必须区分发送中、失败和服务器确认，真实 transport 的错误不会切换到离线演示。 |
| `RealMessageService.sendMessage()` 将完整消息正文写入 `console.info`。 | 不记录原始 TDLib JSON、消息正文、验证码或会话密钥；设备联调还需检查所有平台日志。 |

这些观察支持具体设计取舍，不证明 Harmogram 已达到更高帧率、更低耗电或完整功能。TDLib 与直接 MTProto 的消息 ID 表示也不同，不能把另一项目的整数游标算法直接移植到 TDLib。

## 授权与可复用程度

- **Homogram：** 主仓库明确展示 Apache-2.0，是三个项目中授权信息最清楚的参考候选；具体模块、资源和 native 子模块仍需逐项核对。可以研究其 ArkTS/native 分层与构建方法；本工程当前没有引入代码。
- **TelegramHarmony：** 根目录未见标准许可证，README 的学习研究声明不足以推导出复制、修改或分发授权。适合公开阅读、比较设计，暂不复制 SignalKit、协议实现或页面代码。
- **Wpixelgram：** 根目录未见标准许可证；README 明确写个人学习与开源交流、不用于商业用途。公开可见不等于获得通用开源许可，不能未经作者明确授权就移植 bridge、页面或资源。Harmogram 的 TDLib bridge 应按官方接口独立实现。

这些是本次页面核查的工程处理结论，不是对作者权利或完整许可证状况的法律判断。若后续实际复用，先固定版本并取得适用授权及第三方归属记录。Telegram X 与 TDLib 的授权和源码证据另见 [TGX_REVIEW.md](./TGX_REVIEW.md)。

## 对 Harmogram 的路线建议

优先使用 **ArkTS/ArkUI + 自有 N-API bridge + 独立交叉编译的官方 TDLib**。Wpixelgram 的已读代码展示了同类接入方式；Harmogram 按官方接口独立实现，重点完善后台接收、关闭和日志处理。鸿蒙 ABI 和运行效果仍需本工程的设备验证。Homogram 的 Rust/grammers 路线可作为备选研究对象；自行补全更新一致性、数据库、媒体与协议版本维护的工作量需要另行核实。当前不以未经审计的 ArkTS MTProto 代码作为协议底座。

继续核查与优化的边界如下。它们是后续检查项；已确认的局部源码行为单独列在前后源码观察中，**没有实机性能或完整安全审计结论**。

1. **native 生命周期与有序更新：** 一个接收循环、复制 TDLib 返回字符串后再跨线程交付、N-API 回调有界排队、关闭后停止旧事件、等待授权关闭后释放。Harmogram 已写入 bridge 并做 host 模拟测试，真实 N-API 环境、队列压力和设备关闭行为仍待验证。
2. **会话索引与排序：** 按 TDLib 位置增量维护实体 Map 和会话 ID 索引；`order` 使用精确 int64 比较，避免转 `number` 丢精度；普通实体变化不应重建和排序整个列表。
3. **历史分页与迟到回复：** 会话/账号 generation 防止旧请求写入新页面；真实消息 ID 游标、去重、失败可重试；发送成功按旧 ID 替换。限制 UI 历史窗口并保留滚动锚点。
4. **媒体事件成本：** 文件进度只更新相关消息，合并同一帧的 UI 通知，保持协议更新原顺序；播放器释放、下载取消、缓存上限及后台暂停分别验证。
5. **持久化与安全：** API 配置模板并不证明会话密钥安全；检查数据库加密参数、密钥保存、日志脱敏及账户退出清理。不得将真实账号或凭证用于 Mock 测试。

首屏耗时、滚动丢帧、桥接事件频率、内存和后台耗电都需 DevEco/真机测量。鸿蒙 native 编译、媒体播放、推送与后台保持不能由 README 功能列表或 Android 实现推断。本次研究尚未完成上述实机验证。

## 补充：Homogram 与 Wpixelgram 的实际源码观察

补充读取固定于 Homogram `dev` commit `fb9aaaa7209164c96a7ef70dc312515e9cd40774`、native 子模块 commit `a5e9a5815a7a9b7824d1719716e7df6afd1c00d3`，以及 Wpixelgram `master` commit `965ba4e04ef6effbd0267c71954e83f3693002be`。通过 raw.githubusercontent.com 按上述 SHA 读取下列文件；仍未构建、运行或测量。

### Homogram / homogrape

- [dev .gitmodules](https://github.com/HomoArk/Homogram/blob/fb9aaaa7209164c96a7ef70dc312515e9cd40774/.gitmodules) 已读，native 子模块路径是 `features/home/src/main/native/homogrape`，URL 是 `git@github.com:HomoArk/homogrape.git`。GitHub 文件树将它固定在上述 native commit，不能以独立 native 主分支替代。
- [Cargo.toml](https://github.com/HomoArk/homogrape/blob/a5e9a5815a7a9b7824d1719716e7df6afd1c00d3/Cargo.toml) 明确 `crate-type = ["cdylib"]`，依赖 `napi-ohos` / `napi-derive-ohos` 1.1.6，以及 HomoArk fork 的 `grammers-client`、`grammers-session`、`grammers-mtproto` 等。其有效 `[patch]` 将 grammers crates 改为仓库外的本地相对路径。这是可观察的构建可重现性风险：新 checkout 需要这些目录，或在验证补丁作用后独立整理依赖；本次未检查 Cargo.lock，也未证明能直接构建。
- [src/lib.rs](https://github.com/HomoArk/homogrape/blob/a5e9a5815a7a9b7824d1719716e7df6afd1c00d3/src/lib.rs) 使用 `#[napi] pub async fn` 暴露登录、验证码、密码、退出、加载会话、历史、发送、转发、媒体下载等入口；注册 chat/message/upload callbacks，入口转发给 `tg::Backend`。`run()` 使用 Tokio spawn，`stop()` 调用 abort handler。这确认了实际 async native 桥接骨架，并不能证明 Backend 的状态一致性或功能已通过测试。
- `run()` 的检查、spawn、设置 handler 分为多个 await 操作；是否可被并发调用重复启动，需要 Backend 的原子性和调用路径进一步核查，当前不定性为漏洞。账户退出、取消任务、回调解除以及缓存保留同样尚未审查。

### Wpixelgram

- [CMakeLists.txt](https://github.com/1055235342/Wpixelgram-for-HarmonyOS/blob/965ba4e04ef6effbd0267c71954e83f3693002be/entry/src/main/cpp/CMakeLists.txt) 导入 `../../../libs/${OHOS_ARCH}/libtdjson.so`，将 `napi_init.cpp` 编为 `tdlib_bridge` 并链接 hilog/N-API/tdjson。它展示的是预编译库消费方法，不提供本次已核实的 TDLib 交叉编译来源、版本和构建配方；不能据此证明库 ABI 或依赖兼容。
- [napi_init.cpp](https://github.com/1055235342/Wpixelgram-for-HarmonyOS/blob/965ba4e04ef6effbd0267c71954e83f3693002be/entry/src/main/cpp/napi_init.cpp) 已读全文，使用 `td_json_client_create/send/receive`。`ReceiveNativeUpdate` 在 N-API 同步调用内、持有全局客户端 mutex 时执行带 timeout 的 receive，然后创建 ArkTS 字符串。`BridgeInit` 导出 create/send/receive/video proxy start/stop，未见 destroy 导出或 `td_json_client_destroy` 调用。这是该文件可确认的释放缺口；影响及跨页面使用方式尚未实机验证。同步 receive 也会占用当前调用线程并阻挡同 mutex 下发送/视频下载请求，应改为独立接收线程和有界回调队列。
- [TdlibService.ets 第 671 行](https://github.com/1055235342/Wpixelgram-for-HarmonyOS/blob/965ba4e04ef6effbd0267c71954e83f3693002be/entry/src/main/ets/common/service/TdlibService.ets#L671) 已取得全文并核对接收/分发/close 周边。`startPolling()` 默认每 100ms 运行，单次最多 20 次同步 `receiveNativeUpdate(clientId, 0.02)`；空结果提前退出，所以不能把 400ms 当作每轮必然耗时，但所有调用都在定时器回调线程串行执行。没有保存该 setInterval 的返回值，所获取全文没有 clearInterval；[close 第 809 行](https://github.com/1055235342/Wpixelgram-for-HarmonyOS/blob/965ba4e04ef6effbd0267c71954e83f3693002be/entry/src/main/ets/common/service/TdlibService.ets#L809) 仅发送 close。定时器停止、等待 `authorizationStateClosed` 与 native 释放需要完整补齐，尚未测量对 UI 帧率的实际影响。
- native `SendNativeRequest` / `ReceiveNativeUpdate` 用 `%{public}s` 记录原始请求/响应；ArkTS 第 681 行再次输出原始响应。即使该服务另有发送日志脱敏函数，native 的完整 JSON 输出仍绕过它，可能记录登录、消息或配置中的敏感数据。这是明确源码观察；Harmogram 应仅记录类型、请求编号与脱敏错误。
- native 视频代理使用固定 localhost 端口 19090，每次 accept 创建 detached thread；`g_video_sessions` 仅以 file ID 为键，URL 也只有 file ID。多账号作用域、代理停止/线程回收、请求上限及 HTTP Range 解析需另行验证，当前只将其作为值得避免直接复制的复杂模块，不声称完成了安全审计。

因此 Wpixelgram 可参考其 TDLib 与 ArkUI/媒体连接位置，但当前已读 bridge 不宜原样复用。Homogram 的 async Rust 入口提供另一种跨语言方式；其协议 Backend 尚未读，不能据此评价与 TDLib 在完整同步、可靠性或耗电方面的优劣。许可证未知部分仍保持前述处理。
