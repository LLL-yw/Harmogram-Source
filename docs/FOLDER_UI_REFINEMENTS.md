# 文件夹核对页面与链接条目绑定

0.136.0/code137本地完整验收，远端发布状态另看交付记录。固定新增选择/核对卡片改为顶部排列，返回修改与重新选择使用浅蓝次要按钮，确认新增维持蓝色主操作，底部固定操作区保留。沿用圆角半透光感玻璃，不改配置/RPC或三种位置含义。新位置断言应用到旧135原始DOM失败，保存before证据；不将新要求追溯为旧版业务验收失败。

邀请链接行新增读取scope，ForEach键与点击回调绑定该行的scope，刷新后旧行不能用新scope打开另一条链接。新增核心模拟完整刷新换序，旧行被拒绝、新行正确读取；不是模拟器竞态注入。来源保护、锁定至关闭、完整fresh核对保持。

1823核心/442TL/严格类型项目、三包SDK-HAP-ELF、54本包原生、20实际原图通过。真实账号/服务器/ARM真机/平板/字体缩放未验。

实现：[新增页面](../entry/src/main/ets/ui/FolderFixedAddPanel.ets)、[邀请页面](../entry/src/main/ets/ui/FolderInvitePanel.ets)、[条目范围](../entry/src/main/ets/core/FolderInviteLinks.ts)、[专项](../tests/folder-invite-links.test.mjs)。

构建源 `34eb3ba0b28ade14a213638c204550d4035dceba`，887原始跟踪文件三SDK前后一致，源码 [CI40127960344](https://github.com/LLL-yw/Harmogram/actions/runs/40127960344) 成功。原生21邀请/21新增/12真实未配置本地TDLib=54，20原图全部实际查看和SHA像素核对，6黑/14普通；核对目标距文件夹名由717降至98像素，主确认/次要修改视觉层级已看图确认。旧条目回调竞态仅核心，模拟器未注入该竞态。ARM只构建，账号/网络/配置后原生数据库/平板/字体缩放未验。

[总报告](../dist/runtime-tests/Harmogram-0.136.0-validation.json)、[索引](../dist/LATEST_VALIDATED.json)。
