# Telegram X / TDLib 源码参考记录

研究日期：2026-10-11（Asia/Shanghai）。本记录只描述已查看的源代码和接口契约，并提出 Harmogram 的独立实现建议。未复制 Telegram X 的 Java/Kotlin 代码、资源或 Android 二进制。

## 来源与版本

从 [Telegram 官方应用页](https://telegram.org/apps) 的源码链接确认，Telegram X 的官方仓库为 [TGX-Android/Telegram-X](https://github.com/TGX-Android/Telegram-X)，TDLib 的官方仓库为 [tdlib/td](https://github.com/tdlib/td)。

本次通过只读 `git ls-remote` 获取分支 HEAD：

| 仓库 | 分支 | SHA | 用途 |
| --- | --- | --- | --- |
| Telegram X | main | `2258d6dbb5c2a163dd017a1607dce3b783292502` | 源码研究基线 |
| TDLib | master | `c15d3f5a5de6e3ba5839822c451152e5e18bb700` | 接口与类型契约研究基线 |

Telegram X 的下列五个文件均在浏览主分支后，再从固定 SHA 的原始源码核对关键实现。TDLib 的固定 SHA 头文件和 schema 也已查看。HEAD 编号不表示该版本已经成功编译、打包或运行于 HarmonyOS；生产依赖应另行选择、锁定并验证。

补充核对：TDLib 消息 ID 有内部类型位，不能用 `oldest_id - 1` 构造下一页游标。服务端 ID 左移 20 位后，减 1 可能变成非法 ID 并触发 400。Harmogram 使用返回的真实最老 ID 与 `offset=0`；对重叠页去重，锚点单条响应仍可重试，空页才结束。依据：[MessageId 布局](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/td/telegram/MessageId.h#L24-L55)、[合法性检查](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/td/telegram/MessageId.cpp#L105-L114)、[分页实现](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/td/telegram/OrderedMessage.cpp#L317-L409)。当前上游源码在真实锚点与 `offset=0` 的路径会跳过锚点，客户端不依赖是否重叠的假设。

## 已查看的 Telegram X 代码

| 源文件 | 已确认的行为 | Harmogram 独立实现建议 |
| --- | --- | --- |
| [TdlibChatList.java](https://github.com/TGX-Android/Telegram-X/blob/2258d6dbb5c2a163dd017a1607dce3b783292502/app/src/main/java/org/thunderdog/challegram/telegram/TdlibChatList.java) | 按 `(position.order, chat.id)` 降序排列；二分定位插入位置；分别通知新增、删除、移动；加载期间合并等待回调。 | 实体 Map 与列表 ID 索引分开；只通知变化行；每个列表最多一个分页请求。 |
| [MessagesLoader.java](https://github.com/TGX-Android/Telegram-X/blob/2258d6dbb5c2a163dd017a1607dce3b783292502/app/src/main/java/org/thunderdog/challegram/component/chat/MessagesLoader.java) | 检查 `contextId` 和当前 handler，丢弃过期回复；管理上下方向加载；相册跨分页边界时补取消息。 | 请求绑定账号、会话和页面 generation；分页按消息 ID 去重；媒体组装独立于单条消息缓存。 |
| [MessagesManager.java](https://github.com/TGX-Android/Telegram-X/blob/2258d6dbb5c2a163dd017a1607dce3b783292502/app/src/main/java/org/thunderdog/challegram/component/chat/MessagesManager.java) | 接近可见范围边界预取；根据底部位置决定新消息滚动；发送成功按旧 ID 替换；通过滚动补偿应对高度变化。 | 用户阅读历史时保留消息锚点；发送回复与推送合并；缩略图和文本尺寸变化后恢复同一锚点。 |
| [Tdlib.java](https://github.com/TGX-Android/Telegram-X/blob/2258d6dbb5c2a163dd017a1607dce3b783292502/app/src/main/java/org/thunderdog/challegram/telegram/Tdlib.java) | 会话位置先写入缓存再通知监听器；区分排序、来源和置顶等变化。 | 有序 reducer 先提交状态，再发布变化；将实体字段更新和列表移动分别表达。 |
| [TdlibMessageViewer.java](https://github.com/TGX-Android/Telegram-X/blob/2258d6dbb5c2a163dd017a1607dce3b783292502/app/src/main/java/org/thunderdog/challegram/telegram/TdlibMessageViewer.java) | 维护 viewport 与可见消息集合；批量调用 `viewMessages`；销毁时解除监听。 | 已读上报只覆盖实际可见消息；页面隐藏和离开会话时清理订阅；合并短时间内的可见消息上报。 |

以上是源码观察。右列属于设计建议，并非已经完成的优化或经测量的性能结论。

## 必须遵守的 TDLib 契约

[官方入门说明](https://core.telegram.org/tdlib/getting-started) 要求回复和更新按接收顺序处理。`updateNewChat` / `updateUser` 在相关 ID 返回应用前到达，应维护缓存，避免为每个列表行重复请求实体。会话顺序由 TDLib 的位置更新决定，不能仅按最后消息时间自行推算。

[固定版本 schema](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/td/generate/scheme/td_api.tl) 定义了以下边界：

- `loadChats` 经更新交付会话及位置；404 表示全部加载，成功响应本身不包含完整会话列表。
- `getChats` 仅供信息查询；持续维护列表应使用 `loadChats` 和更新流。
- `getChatHistory` 以消息 ID 降序返回；`from_message_id = 0` 从最新消息开始，下一页用最老消息 ID；返回量可小于 limit，短页不足以证明到底。
- `chatPosition.order` 是 int64；消息和会话 ID 是 int53。文本实体的 offset / length 使用 UTF-16 code units。

[JSON C 接口头文件](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/td/telegram/td_json_client.h) 规定 int64 序列化为字符串，int53 序列化为数字。排序 `order` 时应精确比较十进制字符串或采用经过验证的整数实现，不能先转 `number` 再相减。`@extra` 关联异步请求与回复。

接收函数不得被两个线程同时调用，回复和更新必须保持顺序。返回的字符串指针在后续 receive / execute 调用后失效；native 层交付到另一个线程前必须复制。关闭时应发送 `close` 并等待 `authorizationStateClosed`，随后释放客户端和回调资源。

## 本工程的 legacy JSON 桥接约束

为隔离实例生命周期，首版 native 桥接采用 `td_json_client_create` / `td_json_client_send` / `td_json_client_receive` / `td_json_client_destroy`。这个选择仅适用于锁定且含这些导出符号的 **TDLib 1.x**。

官方头文件明确标注旧 JSON 接口将在 **TDLib 2.0.0 移除**。该桥接不能宣称兼容 TDLib 2.x。升级前必须改用 `td_create_client_id` / `td_send` / `td_receive`，并设计统一接收线程、`@client_id` 账户路由及等待关闭的生命周期管理。相关决定依据 [官方 JSON 接口文档](https://core.telegram.org/tdlib/docs/td__json__client_8h.html)，仍需在实际构建依赖中检查 API 和符号。

## 相比参考实现优先改进的地方

1. **区分分页失败与末端。** 固定版本 `TdlibChatList.loadMore()` 将任意 `TdApi.Error` 作为末端。Harmogram 只应对 404 设置 exhausted，其他错误保留重试入口；加载状态在失败后仍必须释放。
2. **合并渲染通知，保持更新语义。** reducer 按原顺序处理每个更新，只将一帧内同一实体的 UI 通知合并。发送成功、删除和账户切换不能因节流被丢弃。
3. **控制跨语言和列表成本。** native 接收顺序不变，批量向 ArkTS 交付后顺序处理；更新实体 Map 并输出局部列表变更，避免每个文件进度事件复制所有会话或消息。
4. **提供有界历史窗口。** 历史消息保存在 TDLib 数据库，页面只保留当前窗口及缓冲；清理窗口时保留可重建的游标和滚动锚点。窗口大小和预取距离须由实机测量决定。

第 1 项来自代码与官方接口契约的直接对比。第 2 至 4 项是 Harmogram 的优化假设，尚无实机测量证明；应记录首屏耗时、滚动丢帧、桥接事件频率、内存与后台耗电后再调整。

## 不能直接移植的部分与授权

TGX 页面依赖 Android `View` / `Canvas` / `RecyclerView`，生命周期、通知、媒体与 native 桥接也依赖 Android API / JNI。其源码可用于理解行为，HarmonyOS NEXT 页面、系统集成及 N-API 桥接需独立实现；Android 编译产物不能视为鸿蒙原生库。

[TGX 自用预编译 TDLib 仓库](https://github.com/TGX-Android/tdlib) 的 README 注明该包仅面向 Telegram X，可能包含不稳定修改。Harmogram 应使用单独锁定并交叉编译的官方 TDLib，不能以该 Android Java 包已能工作推断鸿蒙可用。

| 来源 | 已核实的授权 | 当前处理 |
| --- | --- | --- |
| [Telegram X LICENSE](https://github.com/TGX-Android/Telegram-X/blob/2258d6dbb5c2a163dd017a1607dce3b783292502/LICENSE) 与核心文件头 | 主许可证 GPL-3.0，所查看文件头允许 GPL v3 或后续版本 | 只记录行为和接口分析，未引入其源码或资源。后续如复制/改写第三方代码，必须重新处理许可证、归属与分发要求。 |
| [TDLib LICENSE](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/LICENSE_1_0.txt) | Boost Software License 1.0 | 引入源码与构建依赖时保留适用许可证记录；其他 native 依赖需分别核对。 |

## 待验证

- 固定 TDLib 1.x 对所选 HarmonyOS SDK / ABI 的编译、链接和真机运行；本研究未执行这些验证。
- N-API 回调队列在快速退出、重新登录、多账户切换时是否保持顺序并释放资源。
- 小页、重叠页、临时消息 ID 替换、内容编辑/删除与迟到回复是否正确合并。
- ArkUI 的局部列表通知、组件复用、历史窗口及滚动锚点策略的实际效果。
- HarmonyOS 后台限制、推送、媒体格式与语音/视频通话需要单独实现和测试，不能从 TGX Android 路径直接推断支持状态。

