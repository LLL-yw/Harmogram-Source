# 功能架构与扩展边界

最近完整交付为 **0.151.0 / versionCode 152**。独立fresh完整来源事务，允许预期目录更新先于回执，严格一代共享转换及确切单条回读；服务邀请写门禁、连接内未知日志、合成后端与独立ArkUI确认。 见 [范围](FOLDER_FIRST_INVITE_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.151.0-validation.json)。

此前架构基础：FolderFirstInviteProof绑定账号/完整目录/原配置/全部来源/适用列表/限额/名称与选择顺序，只接受预期一代共享标志转换和确切单条回读，固定规则及数量解析共用。 见 [范围](FOLDER_FIRST_INVITE_PROOF.md)、[总报告](../dist/runtime-tests/Harmogram-0.150.0-validation.json)。

此前架构基础：ArkUI将目标选择与说明编辑分步呈现，沿用完整来源/权限事务及公共发送器，不更改动图发送协议或未知回执策略。 见 [范围](SAVED_ANIMATION_SEND_LAYOUT.md)、[总报告](../dist/runtime-tests/Harmogram-0.149.0-validation.json)。

此前架构基础：SavedAnimationSending负责账号/完整收藏/目标身份事务，复用MessageSender互斥和实际派发回调，DemoTransport构造独立合成messageAnimation，ArkUI提供目标选择和固定确认操作。 见 [范围](SAVED_ANIMATION_SENDING.md)、[总报告](../dist/runtime-tests/Harmogram-0.148.0-validation.json)。

此前架构基础：SavedAnimationContent按固定TDLib构造嵌套inputAnimation，MessageSender复用每聊天互斥并要求异步来源核对，SocialService明确动图权限，ArkUI区分准备与提交。 见 [范围](ANIMATION_SENDING_FOUNDATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.147.0-validation.json)。

此前架构基础：SavedAnimationAddition由Service持有生命周期，绑定原消息与完整目录；DemoTransport只调整收藏引用顺序，ArkUI独立确认页打开时暂停原播放器。 见 [范围](SAVED_ANIMATION_ADDITION.md)、[总报告](../dist/runtime-tests/Harmogram-0.146.0-validation.json)。

此前架构基础：确认详情Scroll与固定操作分开，异步提示再次核对页面/连接；DemoCacheName为演示下载、读取和移除提供统一有界ASCII缓存组件。 见 [范围](SAVED_ANIMATION_LAYOUT.md)、[总报告](../dist/runtime-tests/Harmogram-0.145.0-validation.json)。

此前架构基础：SavedAnimationRemoval绑定确认凭据、原账号与完整目录；Service持有事务生命周期，DemoTransport仅变更收藏引用，ArkUI提供独立确认与取消。 见 [范围](SAVED_ANIMATION_REMOVAL.md)、[总报告](../dist/runtime-tests/Harmogram-0.144.0-validation.json)。

此前架构基础：SearchOptions与SharedMedia接入独立animation分类；MediaPreviewGuard绑定原始消息、文件和权限，预览导航绑定渲染消息身份，防止旧回调操作新预览。 见 [范围](ANIMATION_SEARCH_LIBRARY.md)、[总报告](../dist/runtime-tests/Harmogram-0.143.0-validation.json)。

此前架构基础：GifDecodePolicy与GifDecodeLease持有完整资源，Native GifDecoder/ImageSource/PixelMap及独立GifViewer/ImageAnimator，回调绑定渲染epoch。源5d7753f绑定936文件、1991核心/460TL/三SDK/57原生/16实际图（10黑）；两次首SDK编译失败均归档且无HAP，最终全通过。像素保护不冒充GIF画面可视验收，native回调与DOM另验。 见 [范围](GIF_PREVIEW.md)、[总报告](../dist/runtime-tests/Harmogram-0.142.0-validation.json)。

此前架构基础：SavedAnimations独立actor与Service生命周期，AnimationMedia格式路由与Models严格解码/指纹，复用MediaCard/Downloads/MediaViewer/ContentExports。源148e178的926文件三SDK冻结，1969核心/460TL。首次SDK spread限制与原生错误隐私预期分别归档；不解除父聊天的既有内容保护。 见 [范围](ANIMATIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.141.0-validation.json)。

此前架构基础：FolderInviteAssociations独立actor与保护页，原URL/名称不变、独立名单提交、完整来源集合缩减/回读；普通群防升级，未知结果连接内锁定确切链接。912文件绑定534d2a8，1931核心/455TL/59本包原生/17实际图；原生仅关联移除，添加/多目标核心。 修正创建/关联选择行scope/勾选/enabled刷新，首次失败候选独立归档。 见 [范围](FOLDER_INVITE_ASSOCIATIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.140.0-validation.json)。

此前架构基础：FolderInviteCreation独立actor、全程保护页和typed数量策略，保留原链接顺序/配置/全部来源；只新增回执精确新URL。906文件绑定56688f1，1901核心/451TL/59本包原生/17实际图；精确异常仅核心。修正原共享合成样例的非法排除/筛选，实际四成员不变。 见 [范围](FOLDER_INVITE_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.139.0-validation.json)。

此前架构基础：FolderInviteRevocation独立actor和受保护页面，fresh完整账号/目录/配置/所有链接/来源，60秒确认计划、一次deleteChatFolderInviteLink及typed Ok与完整回读。899文件绑定7644578，1869核心/446TL/55本包原生/16实际图；精确异常仅核心。 见 [范围](FOLDER_INVITE_REVOCATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.138.0-validation.json)。

此前架构基础：FolderInviteRenaming独立于只读目录，通过完整读取证明与fresh适用权限保留确切URL/原名单，超级群/频道限定避免普通群升级。893文件绑定881f934，1844核心/445TL/54本包原生/17实际图；精确竞态与未知结果仅核心。 见 [范围](FOLDER_INVITE_RENAMING.md)、[总报告](../dist/runtime-tests/Harmogram-0.137.0-validation.json)。

此前架构基础：邀请行包含独立scope，渲染键和回调均使用原条目批次；完整fresh和保护锁定沿用。三包绑定34eb3ba的887文件，1823核心/442TL/54本包原生/20实际图；旧条目竞态仅核心，原生检查当前入口、布局、提交/返回和隐私。 见 [范围](FOLDER_UI_REFINEMENTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.136.0-validation.json)。

此前架构基础：FolderInviteLinks隔离只读RPC、完整链接/配置/账号/类型核对与最多六并行元数据；100链接/500来源界限，未知来源保守保护和显式详情隐私锁定。三包绑定4937dbd的885文件，1822核心/442TL/53本包原生/19实际原图，旧b6af/4a9候选单独归档不计最终通过。 见 [范围](FOLDER_INVITE_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.135.0-validation.json)。

此前架构基础：FolderFixedAdding独立连接已加载范围、fresh身份/位置、完整原配置、typed限额与单次提交；60秒确认和未知结果不重放。三包精确绑定204c794的879文件，1802核心/435TL/65本包原生/30实际原图通过，精确竞态和200项上限仅核心。 见 [范围](FOLDER_FIXED_ADDING.md)、[总报告](../dist/runtime-tests/Harmogram-0.134.0-validation.json)。

此前架构基础：LoginParameters以初始化周期和授权修订保护单次fresh-state重试，Ok等待实际授权更新，未知结果只读或关闭重连。三个SDK包绑定干净源9d52d87的873文件摘要，54本包原生与11实际图；精确竞态和超时门禁仅核心。 见 [范围](LOGIN_PARAMETERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.133.0-validation.json)。

此前架构基础：LoginPreparation 统一解析与服务层边界校验，纯检查结果不返回凭据，也不创建客户端或访问密钥。三个 SDK 包绑定干净源码 b3a106b 的 867 文件摘要，51 本包原生与 9 张实际图完成本轮授权入口回归；旧 137 项不累计为新版结果。 见 [范围](LOGIN_PREPARATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.132.0-validation.json)。

此前架构基础：FolderTypePanel/FolderStatePanel主操作位于滚动区外；TopicComposer仅由相关话题/权限元数据使预检失效。三个SDK构建前后比对859跟踪文件并在manifest记录sourceCommit/tree/worktreeSha256，与源码CI和包SHA关联；独立记录后续验收工具/说明提交。完整总验绑定137项本包原生及50张实际查看的原图。 见 [范围](RELEASE_0.131_VALIDATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.131.0-validation.json)。

此前架构基础：fixedPinnedPositionConfiguration重用完整配置/数量/无损门禁，仅作一个既有pin位移；FolderFixedEditing维护完整pinCount、原位及独立暂存，strict pin回读保留相对顺序。Demo只接受一个目标位移能解释的新顺序；UI固定底部确认，与筛选查询分离。 见 [范围](FOLDER_PIN_ORDERING.md)、[总报告](../dist/runtime-tests/Harmogram-0.128.0-validation.json)。

此前架构基础：FolderFixedConfiguration严格单目标from/to、数量/空/Main/无类型排除门禁；FolderFixedEditing六并发元数据、60秒review和单次editChatFolder及完整回读，非置顶仅集合比较、置顶顺序严格。独立ContentScope和Service生命周期，Demo明确既有类型样例。build-hap启动拒绝版本漂移/已验版本覆盖，5个真实入口隔离检查保持现有工件不变。 见 [范围](FOLDER_FIXED_EDITING.md)、[总报告](../dist/runtime-tests/Harmogram-0.127.0-validation.json)。

此前架构基础：FolderFixedChats最多500项、6并发元数据和两次完整配置/账号/目录核对；初次缓存更新只读重查一次。FolderFixedPanel用LazyForEach和KeyedDataSource，独立ContentScope绑定完整来源；返回fresh恢复原成员筛选。此包只读，编辑候选另行验证。 见 [范围](FOLDER_FIXED_LISTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.126.0-validation.json)。

此前架构基础：ScheduledLocalPicker封装私有一次性native seeds与civil回调，固定页底动作；ScheduledTextCreation新增非暂存prepareCustom/复制chooseDate和review/confirm时区门禁。事件绑定实际群peer与scheduled身份，普通消息流保持独立；继续使用production ASSET、原请求pending关联与完整队列确证。 见 [范围](SCHEDULED_CREATE_CUSTOM_TIME.md)、[总报告](../dist/runtime-tests/Harmogram-0.125.0-validation.json)。

此前架构基础：ScheduledCreationProof独立权限/完整正文/服务器身份/队列证明，ScheduledTextCreation持有私有草稿与不可重入提交、跨回执先后关联和未知恢复，production ASSET按账号/mode独立保留最小目标。创建子页与混合父队列分别持有保护来源，最终清理期间保护事件不恢复旧公开scope；普通MessageSender/草稿/历史/自动已读保持独立。 见 [范围](SCHEDULED_TEXT_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.124.0-validation.json)。

此前架构基础：ScheduledSubmissionJournal按mode/owner保留一个未确认目标并严格读回；ScheduledSubmissionAssets用完整SHA别名分离submission/diagnostic，SECRET/DEVICE_FIRST_UNLOCKED/1023UTF-8预算和系统CSPRNG，未知读取与回执丢失保守处理。独立诊断用完整合成标记指纹比较三进程，旧投票/文件夹区保留。 见 [范围](SCHEDULED_SUBMISSION_STORAGE.md)、[总报告](../dist/runtime-tests/Harmogram-0.123.0-validation.json)。

此前架构基础：ScheduledFilter独立纯函数按精确已知状态分类并与本地文字查询求交集，不改RPC、顺序、权限或来源scope。ArkUI横向选项条和本地状态生命周期，6新增核心与独立原生回归，原生日期/时间改期继续按完整队列与确切新ID验证。 见 [范围](SCHEDULED_STATE_FILTER.md)、[总报告](../dist/runtime-tests/Harmogram-0.122.0-validation.json)。

此前架构基础：LocalScheduledTime独立公历分钟解析与偏移映射，ScheduledRescheduling扩展fresh只读窗口和复制后的自定义选择，review/confirm重查本地时间绑定。原生DatePicker/TimePicker与独立来源保护，页底固定应用/取消，14新增核心；119初次编译与布局探测保留，120甩动后日期仍变化，121采用只在打开时初始化selected的单向回调，实际以相邻行点击及稳定DOM验证；完整交付只取121固定工件。 见 [范围](SCHEDULED_CUSTOM_TIME.md)、[总报告](../dist/runtime-tests/Harmogram-0.121.0-validation.json)。

此前架构基础：ScheduledRescheduling独立actor绑定完整来源与定时队列，专用权限及typed TDLib估计时钟，确认后核对encoded scheduled server ID迁移；Service生命周期与独立保守内容scope接入。ScheduledMessageIdentity安全整数日期/服务器ID编码，Demo真实格式合成事件与普通草稿隔离，29新增核心。 见 [范围](SCHEDULED_RESCHEDULING.md)、[总报告](../dist/runtime-tests/Harmogram-0.118.0-validation.json)。

此前架构基础：ChatFolders新增独立完整orderingCatalog证明，FolderOrdering actor以完整排列/Main哨兵与fresh typed权限核对，固定reorderChatFolders后完整目录回读；Service生命周期和独立元数据scope接入。Demo显式order/Main，创建追加与删除保留其他顺序，目录双等宽操作。 见 [范围](FOLDER_ORDERING.md)、[总报告](../dist/runtime-tests/Harmogram-0.117.0-validation.json)。

此前架构基础：FolderTypeConfiguration纯配置变换和FolderTypeRules独立actor，full source/fresh typed chosen cap/60秒review/固定ID edit与typed及全配置回读。Service生命周期与独立子scope接入；Demo仅显式已加入样例，固定包含优先，分离联系人/非联系人，机器人无虚构样例，类型排除旧位置清理。 见 [范围](FOLDER_TYPE_RULES.md)、[总报告](../dist/runtime-tests/Harmogram-0.116.0-validation.json)。

此前架构基础：FolderDeletion独立actor采用fresh账号/模式、完整配置与目录及事件revision指纹、60秒核对、固定ID deleteChatFolder和leave_chat_ids:[]；typed Ok后目录确切缺失且其他ID顺序保留。独立子scope先绑定未知再释放隐藏父scope，Demo只修改文件夹位置不动聊天。 见 [范围](FOLDER_DELETION.md)、[总报告](../dist/runtime-tests/Harmogram-0.115.0-validation.json)。

此前架构基础：FolderStateRules独立actor绑定账号/模式、目录和事件revision、完整配置指纹及60秒review，单次固定ID editChatFolder与完整读回；无自动重试或新增创建ID。FolderStatePanel先占用未知scope再释放隐藏父scope，元数据例外不传递到实际成员。Demo状态过滤仅用于显式合成成员读取，不作为远程权限或成员判断。 见 [范围](FOLDER_STATE_RULES.md)、[总报告](../dist/runtime-tests/Harmogram-0.114.0-validation.json)。

此前架构基础：FolderCreation使用已同步且fresh账号绑定的全目录ID/revision、typed动态限额、60秒review与单次RPC；Index分别显式注入独立folder/poll提交journal。reserve精确读回后再次preflight，typed新ID加完整getChatFolder回读后exact-token清理；unknown空表单与最小持久门禁、人工检查/双重确认恢复，不按同名或时间自动解锁。 见 [范围](FOLDER_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.113.0-validation.json)。

此前架构基础：FolderSubmissionJournal每账号只容纳一条未确认创建，独立FolderSubmissionAssets的diagnostic/submission alias与旧投票完全分开；新原生诊断只实例化diagnostic。精确owner/operation/token/time清理，未知结果不自动过期或重放，同JS进程队列不代表多进程或断电保证。 见 [范围](FOLDER_SUBMISSION_STORAGE.md)、[总报告](../dist/runtime-tests/Harmogram-0.112.0-validation.json)。

此前架构基础：本地筛选只改变视图与计数，ContentScope保持原actor全部来源，窗口保护不由过滤结果推断。取消保留独立确认/回读；Index只整理相同错误的显示，不清消息输入或更改成功条件。 见 [范围](SCHEDULED_FILTER.md)、[总报告](../dist/runtime-tests/Harmogram-0.111.0-validation.json)。

此前架构基础：FolderRename独立actor与二段确认；规范化固定ChatFolder字段，目录更新/身份/配置/时效防旧结果覆盖，未知提交不自动重试。子编辑页先绑定保护并fresh确认自有元数据，隐藏父成员scope后再释放，返回目录重读。 见 [范围](FOLDER_RENAME.md)、[总报告](../dist/runtime-tests/Harmogram-0.110.0-validation.json)。

此前架构基础：ScheduledMessages与ScheduledCancellation分别管理消息窗口和确认。子页面先绑定保守ContentScope，再释放隐藏父scope；返回父页面先重新读取并绑定来源。普通Store/已读/下载隔离，队列缺席证明与真实投递分开。 见 [范围](SCHEDULED_PRIVACY_HANDOFF.md)、[总报告](../dist/runtime-tests/Harmogram-0.109.0-validation.json)。

此前架构基础：MessageSender/Actions/Selection在普通副作用前核对精确来源和非定时回执，TopicReply拒绝定时来源；异常回执保持普通和论坛草稿边界。 见 [范围](ORDINARY_RECEIPTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.105.0-validation.json)。

此前架构基础：MessageSchedule单独描述固定TL定时状态；非null存在性决定普通流隔离，ChatStore在媒体/投票缓存与oldID移除前分流，Service/Search/Forum在页发布/游标推进前拒绝混流。Demo群15提供明确合成已知/未知状态更新。 见 [范围](SCHEDULED_ISOLATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.104.0-validation.json)。

此前架构基础：FolderRules严格解码既有getChatFolder描述数据，仅向快照暴露数量和中文标签；ChatFolders成员仍来自独立load/get与fresh位置证明，身份/目录/位置代次和防御复制隔离旧规则。UI默认收起，无新RPC。 见 [范围](FOLDER_RULES.md)、[总报告](../dist/runtime-tests/Harmogram-0.103.0-validation.json)。

此前架构基础：ChatFolders.restore先新scope fresh getMe读取目录，再按可见ID重开独立成员验证；Index仅保存同一服务的folder ID/query/target ID内存上下文，非来源目标与断开清除，返回先释放旧会话ContentScope。查询控制器在清除/导航/离开时结束编辑。 见 [范围](FOLDER_RETURN.md)、[总报告](../dist/runtime-tests/Harmogram-0.102.0-validation.json)。

此前架构基础：ChatFoldersPanel在独立目录/成员快照上做本地筛选，不改变actor成员/分页或新增RPC；ContentScope继续绑定全部已加载源，筛选结果目标沿用fresh身份/位置核对。显式圆角裁剪修正Button背景。 见 [范围](FOLDER_FILTER.md)、[总报告](../dist/runtime-tests/Harmogram-0.101.0-validation.json)。

此前架构基础：ChatFolders在启动前订阅目录，Ready fresh getMe绑定，独立chatListFolder load/get与四并发逐项位置回查；目录/位置/生命周期代次隔离，Store资料revision屏障和行发布前来源ContentScope。只读目录与跳转不改变普通草稿或Main/Archive分页。 见 [范围](CHAT_FOLDERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.100.0-validation.json)。

此前架构基础：沿用固定allows_revoting与独立多选标志，PollCreation明确布尔开关且不重置正确向量；PollVoting把已知可改测验接入现有签名/权限/时限/实时/完整回读链。UI动态说明可改与不可改，Demo严格按返回可见性隐藏撤回后元数据，不归一化多人百分比或推断评分。 见 [范围](REVOTABLE_QUIZ.md)、[总报告](../dist/runtime-tests/Harmogram-0.99.0-validation.json)。

此前架构基础：PollCreationPanel按unconfirmed状态聚合标题、错误和操作提示，Scroll顶部对齐；PollCard只读说明从已有闭合/已选/待定/权限字段派生，pollCanPrepare及真实提交保护链保持原逻辑。原生旧脚本按Version>=98附加精确标题与结束/已作答文案检查。 见 [范围](POLL_STATUS_UI.md)、[总报告](../dist/runtime-tests/Harmogram-0.98.0-validation.json)。

此前架构基础：Index显式注入submission purpose的PollSubmissionJournal/ASSET；PollCreation fresh getMe与client.synthetic绑定账号/模式，先保护再二次复查授权/权限/计划，匹配生成后清理，异步ack等精确令牌清理后才给空白表单。账号变化关闭旧scope，内存草稿按账号聊天绑定，持久文档不含问题/答案。 见 [范围](POLL_SUBMISSION_RECOVERY.md)、[总报告](../dist/runtime-tests/Harmogram-0.97.0-validation.json)。

此前架构基础：PollSubmissionJournal的最小文档通过PollSubmissionAssets接入ASSET SECRET，SHA256别名与purpose区分诊断/提交命名空间，CSPRNG16字节令牌，1023字节预算。PollStorageDiagnostic独立合成显式动作，不接入PollCreation；两次实际force-stop/start在三个不同PID下验证标记与清理读回。 见 [范围](POLL_SUBMISSION_STORAGE.md)、[总报告](../dist/runtime-tests/Harmogram-0.96.0-validation.json)。

此前架构基础：PollCreation规范correctIndices向量并保留旧单标量兼容，正确项删除重排/单选降级重选；PollVoting把不可改票测验的已知multiple布尔接入既有冻结/回读链，展示顺序不替代原始索引，隐藏答案与实际结果分离。 见 [范围](MULTIPLE_QUIZ.md)、[总报告](../dist/runtime-tests/Harmogram-0.95.0-validation.json)。

此前架构基础：PollVoters.user以已加载用户键、精确ID、来源scope与投票身份绑定，重新检查getMessage/getChat后才能返回资料目标；与分页独占，迟到读取不能越过后台/关闭/实时失效。Panel仅在同一AppSession/来源仍活动时导航，复用SocialPanel，不新增联系人或消息命令。 见 [范围](POLL_VOTER_PROFILES.md)、[总报告](../dist/runtime-tests/Harmogram-0.94.0-validation.json)。

此前架构基础：PollCreation在原权限/计划/未知结果门禁上扩展测验草稿，正确项跟随原始选项索引，移除正确项需重选；固定inputPollTypeQuiz携带formattedText解析。对TDLib隐藏的本地待发送答案保持未知，非空矛盾答案/解析拒绝，Demo按结果可见性隐藏答案并经既有投票回读显示结果。 见 [范围](POLL_QUIZ_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.93.0-validation.json)。

此前架构基础：Index按当前选区运行段计算视觉/行内代码激活，精确实体范围与语言确定块/引用模式；格式预览置于有界Scroll，MessageText继续保留全文和既有展开状态，权限与草稿命令保持原有服务实现。 见 [范围](COMPOSER_FORMAT_LAYOUT.md)、[总报告](../dist/runtime-tests/Harmogram-0.92.0-validation.json)。

此前架构基础：PollSummary显式收敛can_get_voters与公开/结果权限；PollVoters每页新查原消息/聊天、绑定选项身份与实时版本，按原始数组下标请求getPollVoters，原始返回条数推进offset，200身份/1000返回行封顶，页面/账号/后台变化隔离旧结果。 见 [范围](POLL_VOTERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.91.0-validation.json)。

此前架构基础：quoteText统一验证两类引用完整行/UTF16/非嵌套与实体预算，同范围相同类型切换移除、不同类型转换；Composer共用权限/草稿隔离，MessageText沿用三行与独立展开。 见 [范围](EXPANDABLE_QUOTE_AUTHORING.md)、[总报告](../dist/runtime-tests/Harmogram-0.90.0-validation.json)。

此前架构基础：messageTextParts识别ExpandableBlockQuote并保留整段内容；MessageText以来源/范围/正文为键保留最多16个本地展开状态，StyledText限定显示行数，带控件消息取消整条无障碍分组。 见 [范围](EXPANDABLE_QUOTES.md)、[总报告](../dist/runtime-tests/Harmogram-0.89.0-validation.json)。

此前架构基础：quoteText核对整行UTF16/嵌套/实体兼容范围并保留文字和样式；messageTextParts无损分段普通文字/代码/引用，MessageText与@Prop StyledText绘制引用及混排；ComposerController独立草稿/编辑链，服务限制秘密/未知聊天。 DemoTransport独立记录自己创建的投票ID，转发/复制他人投票不获得结束权限。 见 [范围](BLOCK_QUOTE.md)、[总报告](../dist/runtime-tests/Harmogram-0.88.0-validation.json)。

此前架构基础：PollClosing独立作用域与60秒时限，消息权限重查后stopPoll、读取同一投票关闭状态；PollClosePanel提供不可逆提示和明确确认，未知结果不自动重试，删除/后台/重复请求/新更新隔离。 见 [范围](POLL_CLOSING.md)、[总报告](../dist/runtime-tests/Harmogram-0.85.0-validation.json)。

此前架构基础：PollVoting独立范围/时限/单次请求与新鲜权限检查，setPollAnswer后getMessage精确读回；共享版本PollCache经confirmPoll接收查询结果，不伪造更新。PollVotePanel本地选择和公开确认，后台取消未提交选择，保留原草稿。 见 [范围](POLL_VOTING.md)、[总报告](../dist/runtime-tests/Harmogram-0.84.0-validation.json)。

此前架构基础：PollModels严格解析并隐藏非公开结果，500条PollCache接收不含chat_id的updatePoll覆盖主历史/搜索/论坛；Models与行指纹接入投票，PollCard只读显示，删除/快照/晚历史保持隔离。 见 [范围](POLL_READONLY.md)、[总报告](../dist/runtime-tests/Harmogram-0.83.0-validation.json)。

此前架构基础：BlockCode按UTF16及整行范围重建Pre/PreCode，排斥语义实体并保留外部样式；textParts将原文拆成无损正文/代码块，MessageText独立语言卡片呈现，ComposerController保持独立草稿/编辑链。 见 [范围](BLOCK_CODE.md)、[总报告](../dist/runtime-tests/Harmogram-0.82.0-validation.json)。

此前架构基础：MessageActions.readDate以精确消息/私聊类型/TDLib能力核对，查询回返后重查，前台授权/关闭门禁保护结果；MessageReadDate严格解析五种结果，Index按动作代次隔离并清空旧详情。 格式面板独立formatError，在成功、重开和重置时清理，避免格式冲突污染全页错误。 见 [范围](MESSAGE_READ_DATE.md)、[总报告](../dist/runtime-tests/Harmogram-0.81.0-validation.json)。

此前架构基础：TextStyles按UTF16段重建独立Code实体，替换选区视觉样式并合并相邻代码；语义实体冲突先拒绝，clear只拆所选代码，ComposerController沿用独立草稿/编辑和发送链。 见 [范围](INLINE_CODE.md)、[总报告](../dist/runtime-tests/Harmogram-0.80.0-validation.json)。

此前架构基础：MusicPlayer内部按文件/聊天/消息区分队列，选中来源的新元数据优先，shuffle/移动/移除保持消息身份；MusicPanel对重复文件显示序号和精确控制，AVSession仍只发布安全资产ID。DemoTransport重置新发出语音的合成接收方状态，ForwardOptions继续独立核对转发与副本权限。 见 [范围](VOICE_FORWARD_QUEUE.md)、[总报告](../dist/runtime-tests/Harmogram-0.79.0-validation.json)。

此前架构基础：ForumTopicReads隔离前台/授权/范围/过期和单次确认，使用messageSourceForumTopicHistory与精确话题消息ID，Ok后重新读取计数，前台丢失可恢复且不自动重放。ForumTopicReadPanel单独展示确认，ForumTopicsPanel返回时重读变更目录。 见 [范围](FORUM_TOPIC_READS.md)、[总报告](../dist/runtime-tests/Harmogram-0.77.0-validation.json)。

此前架构基础：VoiceRecording只接受后端测得的提前完成耗时，不用请求上限伪造已录时长；VoiceRecorder短录先prepare再显式确认，固定原生2秒上限并提供无路径/无音频的阶段诊断。AttachmentFiles.demoRecording用原创AAC经过同一缓存/元数据/托管入口验证，不冒充麦克风采集。 见 [范围](VOICE_SHORT_RECORDING.md)、[总报告](../dist/runtime-tests/Harmogram-0.76.0-validation.json)。

此前架构基础：ForumTopicManager按实际依赖筛选updateChatPermissions、当前supergroup与目标forumTopicInfo，而非任意同chat_id更新；提交前authority和topic签名重查保留。新确定性测试先复现旧实现失败，再核对无关与相关更新的两类行为。 见 [范围](FORUM_UPDATE_SCOPE.md)、[总报告](../dist/runtime-tests/Harmogram-0.73.0-validation.json)。

此前架构基础：MediaTimeLinks在生成前后核对消息、权限、聊天、媒体身份与URL回环；MusicPanel用播放代次和服务实例丢弃迟到结果，独立预览与复制动作并在复制前重新验证。DemoTransport明确synthetic来源；MessageDeepLink允许t加single并继续要求服务器非整相册回读。 见 [范围](MEDIA_PROGRESS_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.72.0-validation.json)。

此前架构基础：MessageDeepLinks严格分开audio/video/voice，保留outgoing/voiceListened并用有界事件序号合并opened竞态；LinkedAudioPanel复用语音卡片及收听回读。MusicPlayer.stopOwned与绑定实例/代次的清理回调隔离旧页面，来源/系统元数据保护不变。 见 [范围](VOICE_TIMESTAMPS.md)、[总报告](../dist/runtime-tests/Harmogram-0.71.0-validation.json)。

此前架构基础：VoiceRecording按source区分麦克风与样例提供者并隔离epoch，ready文件显式take转交，UI取消即失效。试听用opaque ID且systemMusicData只接受安全字符的公共标识。MessageDeepLink把合法时间形式转为固定TDLib支持的整数秒，保留目标签名与媒体重查门禁。 见 [范围](RECORDER_DEMO.md)、[总报告](../dist/runtime-tests/Harmogram-0.70.0-validation.json)。

此前架构基础：PlaybackRateAck为每个AVPlayer实例匹配speedDone，失败后退休该实例的速度请求；MusicPlayer串行并隔离epoch，按语音/音乐恢复偏好。MusicSession发布确认倍率、接收系统setSpeed并在API26声明支持集合，未知速度时暂停/解绑系统会话。 见 [范围](VOICE_SPEED.md)、[总报告](../dist/runtime-tests/Harmogram-0.67.0-validation.json)。

此前架构基础：语音播放/收听/保护沿用0.65，DemoVoice201用带明确MIME的Ogg/Opus资源，资源测试核对容器/头/尺寸，原生驱动用显式格式参数绑定不同缓存文件。版本验证先核验0.65完整基线，再单独校验本包格式回归与真实本地库。 收听预检先拒绝非明确收到/定时目标，合成行为与固定TDLib源码对齐。 见 [范围](VOICE_OPUS.md)、[总报告](../dist/runtime-tests/Harmogram-0.66.0-validation.json)。

此前架构基础：VoiceWaveform 有界解包TDLib5位波形，MediaCard/MusicPanel分离语音与音乐表现且共用串行播放器；VoiceReceipts实际播放后重查精确消息/文件及生命周期，再单次openMessageContent，只有TDLib更新收听标记；Models阻止临时内容进入持久媒体，StorageService加入VoiceNote缓存。 见 [范围](VOICE_PLAYBACK.md)、[总报告](../dist/runtime-tests/Harmogram-0.65.0-validation.json)。

此前架构基础：SearchOptions/MessageSearch 发送并复核 typed messageTopicForum；SearchPanel 的固定话题模式隔离全局和聊天发现；ForumPanel 重查话题历史后恢复焦点，TopicComposer 维持独立草稿，延时滚动按阅读 scope 防止旧页面操作。 见 [范围](TOPIC_SEARCH.md)、[总报告](../dist/runtime-tests/Harmogram-0.64.0-validation.json)。

此前架构基础：SearchOptions 持有复制的 typed sender，MessageSearch 发送精确 sender_id 并复核回包；SearchSenders 合并有界当前成员与已加载来源、串行四并发补充资料并隔离关闭/授权；SearchSenderPanel 管选择取消，SearchPanel 维护清空/更换/范围语义。 见 [范围](SEARCH_SENDERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.63.0-validation.json)。

此前架构基础：MediaViewer 用字符串 currentProgressRate 与 API 能力检查选择速度，原生 seek 回调显示实际位置且不重复应用初始时间；AppSession 音乐面板显示期租约避免嵌套完整页与根迷你栏重叠，MusicPanel 使用统一玻璃控件与次要队列操作。 见 [范围](PLAYBACK_CONTROLS.md)、[总报告](../dist/runtime-tests/Harmogram-0.62.0-validation.json)。

此前架构基础：MessageDeepLinks 统一精确视频/音频复核；LinkedVideo/AudioPanel 保留媒体与独立返回作用域；MusicPlayer.selectPausedAt 在实际加载时长确认后 seek 而不自动播放；ChatStore.fileIds 批量通知及显示期文件租约支持历史窗口外媒体。管理已确认提交后的读取失败保持结果待确认。 见 [范围](AUDIO_TIMESTAMPS.md)、[总报告](../dist/runtime-tests/Harmogram-0.61.0-validation.json)。

此前架构基础：SearchIdentities 串行批次/四并发补基础 peer 资料，带 TTL 和搜索/授权/旧响应隔离，SearchChatHeading 订阅 Store 并复用头像；ForumTopicManager 同步确认后的表单字段。 见 [范围](SEARCH_IDENTITIES.md)、[总报告](../dist/runtime-tests/Harmogram-0.59.0-validation.json)。

此前架构基础：ChatPhoto 严格解码小图并限制自动下载，ChatStore 按 chat ID 保存照片引用、投影最新文件并防旧响应，GroupAvatar 处理原生解码回调并独立叠加身份标记，文档卡片使用紧凑布局。 见 [范围](CHAT_PHOTOS.md)、[总报告](../dist/runtime-tests/Harmogram-0.58.0-validation.json)。

此前架构基础：ForumTopicManager 单次表单带 TTL/原始指纹，读取和提交前重查 chat/supergroup/topic，提交后独立回读确认；ForumTopicManagerPanel 与目录/阅读点击区域隔离，服务退出清理管理状态。 见 [范围](TOPIC_MANAGEMENT.md)、[总报告](../dist/runtime-tests/Harmogram-0.57.0-validation.json)。

此前架构基础：TopicComposer 按话题保留单附件并限制六份，共享 AttachmentFiles，MessageSender 先 protect 后提交 typed topic；ForumReader 合并文件和发送 ID 更新，ForumPanel 复用 MediaCard/Viewer 与独立隐私作用域。 见 [范围](TOPIC_ATTACHMENTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.56.0-validation.json)。

此前架构基础：TopicReply 在选择及 MessageSender 提交前重新读取消息和属性，TopicComposer 保留独立回复目标与失效状态，ForumPanel 发布摘要前同步隐私来源；消息链接保持只读。 见 [范围](TOPIC_REPLIES.md)、[总报告](../dist/runtime-tests/Harmogram-0.55.0-validation.json)。

此前架构基础：SystemMusicMetadata 合并并串行提交最新元数据，MusicSession 使用本会话控制器核对并随手动/来源保护变化更新，消息来源保守策略统一应用于窗口，ForumPanel 使用有界自适应气泡。 见 [范围](SYSTEM_MUSIC_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.54.0-validation.json)。

此前架构基础：TopicComposer 独立保存 chat/topic 草稿并核对最新话题和作用域，MessageSender 使用 typed topic 并验证同一目标回包，ForumPanel 按目录/只读入口开放编辑，未知结果保持草稿并等待显式检查。 见 [范围](TOPIC_TEXT.md)、[总报告](../dist/runtime-tests/Harmogram-0.53.0-validation.json)。

此前架构基础：ForumTopics 对已确认的论坛超级群使用官方三字段分页游标，保留 int64 order 和作用域/实时版本保护，ForumTopicsPanel 持有保护租约并复用 ForumPanel 只读历史。 见 [范围](FORUM_TOPICS.md)、[总报告](../dist/runtime-tests/Harmogram-0.52.0-validation.json)。

此前架构基础：ContentProtection 以账号拥有者和页面租约汇总聊天三态保护信息，ChatStore 同步通知保护更新，旧响应/旧租约不能解除新需求，窗口协调和根视图门禁共享手动保护基础。 见 [范围](AUTOMATIC_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.51.0-validation.json)。

此前架构基础：ContentWindowPolicy 汇总需求并串行设置窗口，PrivacyWindow 对系统 API 回读验证，EntryAbility 绑定窗口生命周期，Index 统一隐藏未确认的正文和浮层，SettingsPanel 提供当前进程的显式开关。 见 [范围](SCREEN_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.50.0-validation.json)。

此前架构基础：ForumReader 单独校验话题元数据与历史归属，以作用域和更新版本保护异步结果；MessageDeepLinks 重查话题目标后由 ForumPanel 展示，关闭阅读器返回链接预览，不改主聊天与草稿。 见 [范围](FORUM_READER.md)、[总报告](../dist/runtime-tests/Harmogram-0.49.0-validation.json)。

此前架构基础：MessageDeepLink 只解析固定官方格式与明确参数，MessageDeepLinks 由 TDLib 重新分类并读取实际 chat/message/topic，使用作用域和删除版本保护预览；确认再次读取目标后复用原文定位，MessageLinkPanel 与各入口共享同一服务。 见 [范围](MESSAGE_DEEP_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.48.0-validation.json)。

此前架构基础：AccountLogout 用限时单次确认绑定 getMe 身份，提交前重查授权和账号，区分请求确认与 Closed 完成；TelegramService 冻结所有账号业务并拒绝晚到更新，Index 清理旧页面、链接和播控；授权刷新以版本保护状态并合并请求，普通 stop 保持不调用 logOut。 见 [范围](ACCOUNT_SESSION.md)、[总报告](../dist/runtime-tests/Harmogram-0.47.0-validation.json)。

此前架构基础：GroupAvatar 以 chatId 订阅 Store 的聊天资料更新，经 GroupAvatarIdentity 严格解析群来源；复用时清理旧标记，仅更新变化的身份。Index 接入主/归档共用行与标题，SocialPanel 使用现有 GlassStyle 的能力检测与回退显示资料卡片。 见 [范围](GROUP_AVATARS.md)、[总报告](../dist/runtime-tests/Harmogram-0.46.0-validation.json)。

此前架构基础：GroupIdentity 严格绑定 typed supergroup 的 ID、频道类型与 verificationStatus；ChatStore 提供独立基本资料快照，SocialService 订阅重解码，SocialPanel 优先显示警告并沿用原成员权限。 见 [范围](GROUP_IDENTITY.md)、[总报告](../dist/runtime-tests/Harmogram-0.45.0-validation.json)。

此前架构基础：LoginCodes 以挑战版本与单次操作门禁串行提交、读取和重发，区分已确认与不明确结果；TelegramService 拒绝旧授权快照覆盖实时更新，Index 仅在等待时调度本地计时，LoginCodePanel 使用明确的输入类型，DemoLoginTransport 与真实 N-API 传输隔离。 见 [范围](LOGIN_CODES.md)、[总报告](../dist/runtime-tests/Harmogram-0.44.0-validation.json)。

此前架构基础：MessageUrl 统一 HTTP 地址规则，MessageWebPreview 严格解码消息内元数据，Models/Store/历史/搜索/渲染指纹保留或移除卡片；WebPreviewCard 沿用原消息重查和链接确认，忽略可伪造的 display_url 与跳过确认标志。 见 [范围](WEB_PREVIEWS.md)、[总报告](../dist/runtime-tests/Harmogram-0.43.0-validation.json)。

此前架构基础：固定源码两阶段构建扩展到显式 ABI，依赖与输出隔离；emulatorlive 生成含真实 TDLib 的 x86_64 包，emulator 继续排除 TDLib，default 排除 x86_64。TdlibDiagnostics 仅创建未配置客户端读取固定来源并等待清理，打包审计覆盖 HAP 内实际库的架构、导出、SONAME 与依赖。 见 [范围](EMULATOR_TDLIB.md)、[总报告](../dist/runtime-tests/Harmogram-0.42.0-validation.json)。

此前架构基础：AvatarIdentity 只消费已解码身份并优先显示警示，UserAvatar 订阅缓存且 Watch 用户 ID 以清理复用残留，私聊列表/标题复用真实头像下载和标记；无任何认证来源推断。 见 [范围](AVATAR_IDENTITY.md)、[总报告](../dist/runtime-tests/Harmogram-0.41.0-validation.json)。

此前架构基础：PhonePrivacyRules 严格解析首条匹配与默认拒绝规则，PhonePrivacy 管理独立字段版本、实时覆盖和单次限时确认，修改前重读账号与规则并原样保留例外前缀；PhonePrivacyPanel 接入设置和嵌套返回。 见 [范围](PHONE_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.40.0-validation.json)。

此前架构基础：PeerProfiles 按资料作用域关联 user/full-info/status 更新并保护异步顺序，UserIdentity 严格解码来源/时间/生日，Int64 复用于设备和第三方元数据；SocialPanel 分离身份标记与详细资料，Unknown 用户操作被界面和模型阻止。 见 [范围](PEER_PROFILES.md)、[总报告](../dist/runtime-tests/Harmogram-0.39.0-validation.json)。

此前架构基础：MessageBlocking 使用单次有界确认与实时状态覆盖，未知范围不能创建操作，分页与元数据请求有界；BlockModels/Store/SocialService 传播私聊限制，消息发送和两种转发守住同一目标状态。BlockingPanel 复用到设置、资料、联系人和搜索返回链。 见 [范围](MESSAGE_BLOCKING.md)、[总报告](../dist/runtime-tests/Harmogram-0.38.0-validation.json)。

此前架构基础：SelfProfile 统一读取当前用户/FullInfo/服务器简介限制，独立字段基线与实时更新防止覆盖，用户名检查验证私聊身份并在保存时重查；ProfilePanel 维护单独输入、丢弃选择和用户名作用范围确认。 见 [范围](SELF_PROFILE.md)、[总报告](../dist/runtime-tests/Harmogram-0.37.0-validation.json)。

此前架构基础：AccountDevices 在内存中保存有界设备快照与 5 分钟单次确认，精确保留 int64 字符串，执行前重读身份与目标集合，结果不明不自动重试。DevicesPanel 接入设置返回栈；AppVersion 与安装包一致性由项目检查验证。 见 [范围](ACCOUNT_DEVICES.md)、[总报告](../dist/runtime-tests/Harmogram-0.36.0-validation.json)。

此前架构基础：ServiceMessageText 通过统一 applyMessageContent 保留到历史/实时/搜索路径；ServiceMessages 重查事件与目标，验证 peer 身份，取消过期导航，不自动入群。AppSession 串行系统栏主题并通知根背景。 见 [范围](SERVICE_MESSAGES.md)、[总报告](../dist/runtime-tests/Harmogram-0.35.0-validation.json)。

此前架构基础：MessageLinks 做有界 UTF-16 目标提取和协议/域名校验，选择与确认均核对原消息；Telegram 复用预览队列，网页由 UIAbilityContext.openLink 显式派发。媒体预览自带深色背景。 见 [范围](MESSAGE_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.34.0-validation.json)。

此前架构基础：ContentExports 核对原消息/属性/聊天身份与保存许可、文件及有效期；平台所有媒体保存路径统一在选取目标前和写入前重查。 见 [范围](CONTENT_EXPORTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.33.0-validation.json)。

此前架构基础：TextStyles 按 UTF-16 边界事件分段，MessageText 以原生 Span 显示；Composer 格式与原草稿/编辑缓冲隔离，内容更新和旧历史覆盖共用实体提取。 见 [范围](TEXT_STYLES.md)、[总报告](../dist/runtime-tests/Harmogram-0.32.0-validation.json)。

此前架构基础：ChatActivity 将临时成员活动和输入广播独立建模：32 成员预算、4 秒节流、5.5 秒过期，typing/cancel 串行，消息与草稿不依赖活动请求成功。 见 [范围](CHAT_ACTIVITY.md)、[总报告](../dist/runtime-tests/Harmogram-0.31.0-validation.json)。

此前架构基础：MessageSelection 将固定 ID 快照、4 个权限工作线程、一次确认和关闭隔离独立建模；转发按 ID 递增提交并逐条归类结果，删除由更新驱动。 见 [范围](MESSAGE_SELECTION.md)、[总报告](../dist/runtime-tests/Harmogram-0.30.0-validation.json)。

此前架构基础：ReactionMembers 先重读能力，getMessageAddedReactions 40 条请求、4 并发资料解析、200 条预算；筛选与游标独立、关闭隔离。回应按钮优先长按，气泡文字保留消息菜单。 见 [范围](REACTION_MEMBERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.29.0-validation.json)。

此前架构基础：ReactionModels 解码有界普通/自定义/付费计数；MessageReactions 仅提交普通 emoji，互动更新驱动 Store/搜索及界面，保护迟到快照和输入底部意图。 见 [范围](REACTIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.28.0-validation.json)。

此前架构基础：MessagePins 管理权限与范围、置顶条快照代次和独立有界置顶搜索；ChatStore/MessageSearch 消费置顶事件并防止迟到快照覆盖近期状态。 见 [范围](MESSAGE_PINS.md)、[总报告](../dist/runtime-tests/Harmogram-0.27.0-validation.json)。

此前架构基础：ChatHistoryActions 以最新 getChat 能力与限时确认控制 deleteChatHistory，提交前重新校验；仅消费 TDLib 删除/位置更新，保留失败的不确定性。 见 [范围](CHAT_HISTORY.md)、[总报告](../dist/runtime-tests/Harmogram-0.26.0-validation.json)。

此前架构基础：ChatBulkRead 保存单次 80 聊天确认快照，4 工作者固定消息锚点提交；手动标记修订号隔离新意图，计数仅从更新同步。 见 [范围](CHAT_BULK_READ.md)、[总报告](../dist/runtime-tests/Harmogram-0.25.0-validation.json)。

此前架构基础：returnToLatest 读取真实 0 锚点，以修订号替换窗口并保留更新；共享在途请求，递增导航代次隔离旧分页，维持 Composer 状态。 见 [范围](LATEST_MESSAGES.md)、[总报告](../dist/runtime-tests/Harmogram-0.24.0-validation.json)。

此前架构基础：ChatArchive 独立分页及目标资格检查；ChatStore 分别保存主/归档 int64 位置和置顶。ChatPins 按实际列表发送，所有移动只按服务器位置更新呈现。 见 [范围](CHAT_ARCHIVE.md)、[总报告](../dist/runtime-tests/Harmogram-0.23.0-validation.json)。

此前架构基础：ChatNotifications 复制完整已同步设置，仅修改所选项；预览变更扣除剩余秒数，不延长既有静音，ChatStore 用独立更新确认状态。 见 [范围](CHAT_NOTIFICATIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.22.0-validation.json)。

此前架构基础：`ChatUnread` 提交手动标记意图，ChatStore 用独立服务器事件更新标记，保持 unread_count 与出站回执水位独立，见 [CHAT_UNREAD.md](CHAT_UNREAD.md)。联系人目录复用 SocialService，40 个 ID/页、最多 4 个资料并发、去重/安全 ID 过滤，目录最多 200 位并明确本地筛选范围，见 [CONTACTS.md](CONTACTS.md)。`ChatPins` 只提交主列表置顶意图，`ChatStore` 接收 authoritative position 更新排序/徽标；按会话隔离在途请求并保留草稿，见 [CHAT_PINS.md](CHAT_PINS.md)。新增 `StorageService` 管理 TDLib 缓存统计/确认计划，MediaDownloads 对清理加互斥保护，平台演示只删除已知原创缓存文件，见 [CACHE.md](CACHE.md)。新增 `SharedMedia` 独立服务器搜索、文件状态共享、月份/分页与预览导航；`AlbumQrReader` 管理图片识码隔离，平台层完成 PhotoPicker、SaveButton 与局部 QRCode 快照回退。见 [SHARED_MEDIA.md](SHARED_MEDIA.md)、[ALBUM_QR.md](ALBUM_QR.md)。`MusicPlayer` 新增四种模式、随机轨迹、队列移动/移除与暂停保持；`MusicSession` 发布系统模式并区分循环切换与精确目标命令，见 [MUSIC_MODES.md](MUSIC_MODES.md)。搜索/发现、公开资料确认及已读架构保留，见 [SEARCH_DISCOVERY.md](SEARCH_DISCOVERY.md)、[SEARCH_MUSIC_READ.md](SEARCH_MUSIC_READ.md) 和 [PROGRESS.md](PROGRESS.md)。

## 分层与数据流

```mermaid
flowchart TB
  UI[ArkUI 页面与组件] --> Composer[ComposerController 输入、回复、编辑]
  UI --> Search[MessageSearch 查询/游标/迟到更新隔离]
  Search --> Client
  UI --> Discovery[ChatDiscovery 已有/公开聊天与资料预算]
  Discovery --> Client
  UI --> Music[MusicPlayer 队列与串行命令]
  Music --> MusicSession[MusicSession AVPlayer/AVSession/音频连续任务]
  UI --> Actions[MessageActions 消息权限与操作]
  UI --> Social[SocialService 群聊、成员、联系人]
  UI --> Downloads[MediaDownloads 下载任务]
  UI --> Proxies[ProxyService 登录前代理管理]
  UI --> Import[ProxyImportController 解析与明确确认]
  Import --> Proxies
  Proxies --> Client
  Composer --> Drafts[DraftService 草稿与同步冲突]
  Composer --> Sender[MessageSender 文本发送与失败重试]
  Files[AttachmentFiles 系统选择、沙箱准备] --> Composer
  Files --> Retention[AttachmentRetention 未提交文件回收登记]
  Sender --> Retention
  Retention --> Preferences[LocalSettings 非敏感偏好与持久化登记]
  Actions --> Client[TdClient 请求关联、超时、停止隔离]
  Social --> Client
  Downloads --> Client
  Drafts --> Client
  Sender --> Client
  Client --> Transport[NativeTransport / DemoTransport]
  Transport --> Bridge[C++ N-API Bridge 与官方 TDLib]
  Client --> Service[TelegramService 授权、导航、更新分发]
  Service --> Store[ChatStore 顺序更新、缓存、墓碑]
  Service --> Drafts
  Store --> DataSource[KeyedDataSource 稳定 ID 与合并通知]
  DataSource --> UI
  Drafts --> Composer
  Composer --> UI
  Platform[AppSession 与 Ability] --> Host[SessionHost 单连接所有权]
  Platform --> Inbox[IncomingLinks 内存队列、分类与授权门禁]
  Inbox --> UI
  Host --> Service
```

箭头表示调用或通知关系。`TelegramService` 创建并持有同一连接的 store、composer、drafts、sender、actions、social、downloads 与 proxies；功能服务共享同一 `TdClient`。`SessionHost` 串行关闭旧连接后才启动新连接，平台层通过它访问当前会话。

`core/*.ts` 负责业务规则、协议 JSON 解码和可测试状态。平台 `.ets` 提供密钥、文件、扫码、窗口与生命周期适配。页面消费有类型的快照并管理显示、滚动、对话框和原生输入焦点；媒体/菜单布局进一步拆组件属于后续工作。

`DemoTransport` 替代传输边界，生成合成聊天、草稿和失败消息，不访问 Telegram。`NativeTransport` 经 `libharmogram.so` 动态加载真实 TDLib。C++ 在后台线程接收事件，业务按接收顺序提交；只合并界面通知，不跳过协议事件。核心测试读取同一生产源码。

## 模块职责

以下路径相对于 `entry/src/main/ets/`。

| 模块 | 职责与边界 |
| --- | --- |
| `core/SessionHost.ts` | 单连接替换、关闭串行、过期连接请求取消；不代替系统后台运行或多账号管理 |
| `core/TelegramService.ts` | 授权、导航、历史游标、会话加载、可见已读、业务服务装配；单实例单次启动，停止后使用新实例 |
| `core/ComposerController.ts` | 每聊天输入快照、回复、独立编辑缓冲、提交隔离；编辑不写成普通聊天草稿 |
| `core/DraftService.ts` | 草稿读写、防抖、版本校验、错误保留、冲突选择；复杂草稿保留并阻止覆盖 |
| `core/MessageSender.ts` | 文本/单附件校验、分类型权限、单会话提交、失败重试；超时不自动重新发送 |
| `core/ProxyService.ts`、`core/DemoProxies.ts` | 嵌套代理配置、串行修改与刷新、停止隔离、去除错误中的秘密；离线配置和延迟为模拟 |
| `core/ProxyLinks.ts`、`core/ProxyImportController.ts` | 官方链接解析、去除歧义与单次解码、秘密隐藏的预览快照、确认才保存、取消/并发/停止隔离 |
| `ui/ProxyImportPanel.ets` | 设置与扫码入口共享的预览/确认页、密码输入、系统 ScanKit；不处理外部系统 URI 注册 |
| `core/AttachmentRetention.ts`、`platform/LocalSettings.ets` | 持久化未提交文件允许回收名单、当前持有排除、提交前保护；未知/旧文件保留 |
| `ui/SettingsPanel.ets` | 登录前代理入口、配置表单、连接状态、本机滚动偏好与安全回收；代理列表键包含可见状态指纹 |
| `core/OutgoingAttachment.ts`、`platform/AttachmentFiles.ets` | 附件校验与嵌套 TL 构造；系统选择、沙箱复制/JPEG 编码；视频元信息配合独立后台 AVSource 检查；清理仅限未提交的自有文件 |
| `../cpp/attachment_meta.cpp` | 独立 N-API promise 模块、后台 AVSource 编码探测；复制/关闭 FD，最多 2 任务、64 轨道；不依赖播放表面 |
| `core/MessageActions.ts` | 消息权限、回复目标检查、编辑/删除/转发；操作前重新查询权限 |
| `core/SocialService.ts` | 用户/群资料、成员与角色、联系人、链接/扫码；具体范围见 [GROUPS_QR.md](GROUPS_QR.md) |
| `core/IncomingLinks.ts` | 一个活动预览、四个待处理项；精确 URI 去重、连接/授权门禁、通用拒绝提示；快照不含 URI |
| `core/SearchOptions.ts`、`core/MessageSearch.ts` | 当前/所有聊天消息类型、全局聊天类型与本地日期区间校验；两类游标、200 条预算、迟到编辑/永久删除保护 |
| `core/ChatDiscovery.ts` | 已有/公开聊天双查询、chat ID 去重、部分失败、最多 80 个结果/4 个资料读取并发、停止隔离与资料版本保护 |
| `ui/SearchPanel.ets` | 原生筛选、消息/聊天模式、已知聊天打开、公开资料嵌入预览及返回保留；复用联系人/加入确认 |
| `core/ReadReceipt.ts` | 发送状态优先、私聊已读/群有人已读/频道发布/收藏夹保存；使用单调出站已读水位 |
| `core/MusicPlayer.ts` | 四模式、100 首队列、200 步随机轨迹；移动/删除不重载其他当前曲，暂停移除保持暂停；换曲/停止 generation 隔离 |
| `platform/MusicSession.ets` | AVPlayer/焦点/FD、AVSession 元数据/loopMode、循环切换/精确目标/上下曲/播放控制，真实播放的音频连续任务与清理 |
| `core/MediaDownloads.ts` | 下载进度、取消、重试；上传由 TDLib sendMessage 管理，尚无独立上传队列、统一缓存清理或流式播放 |
| `core/ChatStore.ts` | 会话排序、消息去重/版本、删除墓碑、临时发送 ID 替换；实体与元数据预算尚不完整 |
| `core/TdClient.ts` | `@extra` 关联、20 秒超时、128 个在途请求上限；停止时拒绝待处理请求并隔离旧回调 |
| `ui/KeyedDataSource.ets` | 稳定键、局部插入/删除/交换/刷新；仅存 UI 投影 |
| `platform/AppSession.ets` | Ability/页面共用的 host、窗口与播放器暂停；不承诺后台保活 |
| `platform/KeyVault.ets` | 系统随机数据库密钥与 Asset Store；读取失败不生成替代密钥覆盖已有数据库 |
| `pages/Index.ets` | 登录、列表、聊天、宽屏布局和交互适配；普通草稿/回复/编辑业务状态由核心层管理 |
| `../cpp/harmogram.cpp` | 256 个事件的有界队列、保序反压、异步关闭与环境清理 |

## 状态与正确性约束

- 搜索不通过当前缓存伪造远程结果；仅用户提交查询，关闭/新查询丢弃旧回包。按返回游标分页，原消息定位替换窗口并保留在途实时更新/永久删除；搜索页面不自动上报命中消息已读。
- 筛选变更立即作废原结果；分页保持原参数。聊天内搜索拒绝不支持的全局日期/聊天类型字段。公开发现不触发添加联系人或加入，取消资料预览仍保留查询。
- 出站已读水位不被迟到快照回退，失败/待发优先。普通已发送不表示送达设备，群已读不表示所有成员已读。
- 音乐资源独立于 UI，系统控制与应用按钮共用 MusicPlayer。仅实际播放且 AVSession 就绪才申请后台任务；暂停/停止释放，错误/中断不自动强行恢复。视频打开先暂停音乐，断开/销毁等待资源清理。
- 外部 Want 只入队。用户查看前不替换设置/媒体/社交/消息操作页；新请求不覆盖活动确认。原始 URI 仅本次进程使用，重启不恢复，拒绝登录/OAuth/支付及未支持参数。
- 普通输入由 `DraftService` 按 chatId 保存。切换聊天取消临时编辑并恢复目标聊天草稿；输入、实体和普通回复一起保存，UTF-16 实体范围随编辑调整。
- 草稿防抖 500ms，每聊天只有一个保存请求在途。回包只确认相同 revision；迟到加载不覆盖新输入。发送不直接清除云草稿，确认消息身份后才清除对应本地版本并显式提交清空。
- 本地草稿仍脏时收到不同同步内容，会提供“使用同步草稿”与“保留当前草稿”。录音、效果、复杂引用等不支持的草稿不会被空文本自动覆盖；云端与重启恢复仍需真实账号验收。
- 发送超时保留输入并提示先查看记录。仅确认为可重试的失败消息调用 `resendMessages`；同消息共享重试请求，权限、等待秒数、身份/回复/付费条件重新检查。
- 附件源文件在 TDLib 请求之前持久移出可回收名单；保护保存失败阻止发送，等待保存后再次检查会话和权限。清理只处理从未提交且本次无持有者的登记文件，已提交/未知/旧文件保留。
- 代理修改串行执行，结束后读取完整列表。失败清除未知状态并要求刷新，停止隔离迟到响应；可观察快照不包含认证秘密，错误不回显上游认证内容。
- host 等待旧客户端关闭后才启动新客户端；关闭失败阻止再连接。service 共享启动/停止在途操作，generation 隔离旧响应。停止前最多等待 1.5 秒保存草稿，强制终止不能保证保存完成。
- `chatPosition.order` 按 JSON int64 十进制字符串精确排序，ID 使用 TDLib int53 数字约定。
- 历史按真实最老 ID 分页；空页才耗尽，短页继续。实时编辑/永久删除优先于迟到历史，发送成功先到时不复活旧临时 ID。
- 消息窗口最多每聊天 300 条、最多 6 个窗口。草稿、聊天实体与编辑/删除元数据尚无统一回收预算，窗口上限不等于完整内存治理。
- 滚动保存消息 ID 锚点，可见消息批量上报已读；后台取消未提交批次。真实大量历史、前后台重报和大字号/宽屏仍待设备联调。

## 后续功能接入方式

| 下一项 | 接入点 | 应有验收 |
| --- | --- | --- |
| 媒体发送完善 | 单附件已接入；继续媒体相册/队列、按引用缓存回收和转码 | 最终原生单附件/实际网络验收，取消/进度、弱网、恢复、文件一致性 |
| 连接与代理完善 | 链接/扫码导入及 0.11.0 URI 路由已接入；继续真实网络恢复与完整设置 | 实际代理可达、断网恢复、配置保存与敏感值保护 |
| 外部链接/通知路由 | Ability 解析输入，独立路由服务定位聊天/消息 | 冷/热启动、未授权暂存、缓存外消息定位 |
| 归档/搜索/论坛话题 | 0.13.0 已补消息类型/全局日期与聊天类型、已有/公开发现；继续发送者/话题筛选、搜索历史、归档及 topic 窗口/草稿键 | 搜索真实网络、话题隔离与归档列表 |
| 多账号 | 显式账号作用域与数据库/密钥目录隔离，再扩展 host 策略 | 旧请求/通知隔离、目录不交叉、恢复一致性 |

表中已接入的基础与待补扩展分列。早期审批额度问题已恢复；仍需签名后的 ARM64 加载、授权、双向文本/媒体、文件一致性和重启恢复的真实账号闭环。音乐音频连续任务不替代消息推送，通知渠道必须独立实现/验收。

性能验收使用相同设备、账号数据量和网络，记录首屏时间、滚动帧时间、峰值/稳态内存、前后台一致性、弱网与关闭恢复。当前没有实机性能测量，测试目标与结果分别记录。
