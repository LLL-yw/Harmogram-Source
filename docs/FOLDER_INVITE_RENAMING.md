# 共享邀请链接名称编辑

0.137.0/code138本地完整验收，远端状态另看交付记录。独立名称操作层和页面，0–32字或清空；保留确切URL、关联ID完整顺序及所有其他链接/原文件夹配置。fresh账号/目录/完整链接/元数据/邀请适用权限，六并行与500来源沿用只读层，60秒独立核对后单次RPC，typed回执与完整回读一致才成功。未知结果不自动重放，关闭/后台/换号/来源变化清除私有状态，整个编辑页保持屏幕保护，不持久保存URL或输入。

固定TDLib的editChatFolderInviteLink同时接受chat_ids，且会自动将普通群升级，所以本版拒绝关联普通群、秘密或未知来源，仅允许既有超级群/频道，并fresh调用getChatsForChatFolderInviteLink核对当前邀请权限。演示A含普通群14用于拒绝边界；B调整为仅超级群12，测试名称和清空成功。未创建/撤销/加入/复制/分享链接，无真实账号/网络/ARM真机结果。

21新增核心和Service-Demo草稿/历史/成员保留通过；首次Service测试被正确的普通群阻断，保留日志并调整B样例。全量1844核心/445TL/严格类型项目、三SDK-HAP-ELF、54本包原生与17实际原图通过。

[操作层](../entry/src/main/ets/core/FolderInviteRenaming.ts)、[页面](../entry/src/main/ets/ui/FolderInviteRenamePanel.ets)、[核心专项](../tests/folder-invite-renaming.test.mjs)。固定接口依据项目内官方TDLib c15d3f5a的td_api.tl，普通群升级限制直接来自该固定接口说明。

构建源 `881f934a67da716c7ad60dbf9e612ce5236a8624`，893原始跟踪文件三SDK前后一致，源码 [CI40196916245](https://github.com/LLL-yw/Harmogram/actions/runs/40196916245) 通过。原生21名称编辑/21目录回归/12未配置真实本地TDLib=54；17原图全部实际查看和像素/SHA核对，9黑/8普通。编辑页内容受保护截图不可见，实际DOM检查核对文字、返回修改、原名单数量与完整可见底部确认；不将黑屏当作内容视觉质量验证。首次核心Service夹具失败保留，不计通过；最终包首次三SDK和三个原生组均通过。精确竞态、未知回执、过期和权限变化仅核心，本轮没有冷启动未知改名结果持久恢复测试。

[总报告](../dist/runtime-tests/Harmogram-0.137.0-validation.json)、[交付索引](../dist/LATEST_VALIDATED.json)。
