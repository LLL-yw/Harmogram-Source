# 聊天与文件夹顺序

2026-10-22，0.117.0/code118完整交付。1515核心、388TL、严格类型/项目、三包SDK/HAP/ELF、164本包原生、68像素（12黑56普通）通过；68图全部实际查看并写SHA证明，validate --reviewed/record/index完成。详见[总报告](../dist/runtime-tests/Harmogram-0.117.0-validation.json)。源码可领先，完整交付以[索引](../dist/LATEST_VALIDATED.json)为准。

目录“创建文件夹/调整顺序”两项等宽排列。排序页显示完整文件夹名称及独立“聊天”主列表入口，以逐项上移/下移调整，独立核对后再确认。只发送完整确切ID排列和主列表位置，不改名称、成员、规则、图标或颜色，不创建、删除或退出聊天。自有目录元数据有独立scope，保护成员的来源例外不传递到排序页或返回后的实际成员。

ChatFolders.orderingCatalog新增归属账号的完整目录证明，含revision、FolderInfo副本、mainPosition和tags，旧creationCatalog形状保持不变。FolderOrdering独立actor从fresh getMe、该证明、typed getOption(is_premium)及再次账号/目录取得来源；所有updateChatFolders事件均计数，Info签名相同也使并发读取失效。review和confirm重新核对全目录、权限与60秒/时钟，完整排列含唯一Main哨兵0，发送时哨兵被剥离，仅作为main_chat_list_position位置，不能成为folder ID。

固定源TDLib1.8.68/c15d3f5a的td_api.tl要求非零Main位置仅Premium可用；DialogFilterManager.cpp的reorder_dialog_filters实际会把非Premium请求位置强制设为0。客户端不静默归位：fresh typed权限为false且用户候选Main非首位时，review拒绝并要求显式上移。权限来自typed option，不从头像或用户徽标推断；值异常/前后变化拒绝。Premium非零位置只有受控核心协议探针，未购买或真实验证Premium。

typed Ok后再次fresh读取，完整FolderInfo顺序、确切Main位置、tags保留和目录revision推进均须匹配才成功。Ok本身不代表同步成功；若目录不一致或回执丢失，保留未知状态，不自动重排。固定排列无创建式持久journal；退出/后台/授权变化清空私有名称和候选，pending阻止重复确认/重开，晚响应不能恢复旧页面。服务三个stop路径与一个suspend路径已接入。

Demo维护显式顺序和Main位置，getOption(is_premium)为false，重排后忠实强制Main=0；初始历史样例Main=1用于显式归位检查，不代表真实账号的合法非Premium目录。重排不改配置或聊天位置；创建追加新ID，移除仅目标ID并按其相对Main位置调整Main，reset回到原合成目录。22新增核心覆盖完整排列、Main哨兵、非法/重复/缺失ID、权限/账号/模式/时效/目录事件、错误回执与完整回读、并发/后台/晚响应、配置和成员/双草稿保留、重排后追加创建与生命周期。首个整合断言误比较每次请求不同的@extra，已改用完整规范化配置比较；没有放宽业务字段。

scripts/test-folder-ordering-emulator.ps1的19项和13截图通过，实际检查显式Main归位、放弃/保存/重新读取、保护成员⇄排序元数据、后续创建追加与只移除空文件夹、两个普通草稿。创建后目录若需滚动，以两份实际DOM合并有序ID并绑定comparedWith证据，不用单屏猜全目录。

三包未签名；ARM仅SDK/ELF；真实账号/服务器/跨设备/真机/ARM运行/鸿蒙6.1未验。没有麦克风、剪贴板、真实Premium购买、额度购买/重置或新定时操作。
