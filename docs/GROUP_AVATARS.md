# 群头像身份与资料卡片设计

0.46.0 / code 47。群和频道的列表行、聊天标题及资料页统一使用 GroupAvatar；正式认证显示蓝色勾，诈骗/假冒显示红色警告，双警告的可访问性文本保留两种风险，警告优先于矛盾的认证。

组件使用 chatId 读取当前 chat.kind、peerId 与独立基本群资料，避免与相同数字 ID 的用户串用身份。未知资料和基本群不显示认证；监听 Store 聊天更新、销毁时释放，切换聊天立即重新解析。没有逐行主动 RPC 或新增头像下载；当前仍是渐变文字头像，群照片和第三方群认证未实现。

列表和归档共用行渲染，标题与资料使用同一组件，资料页新增大头像信息卡、成员/角色标签、独立简介和邀请二维码卡。查看成员保持主操作，邀请联系人为浅色次操作，退出使用单独浅红区并保留原有两次确认。聊天列表的扫码/建群/联系人入口合并为轻量玻璃操作区，选择态边框更明确；现有消息气泡与权限规则保持。

卡片复用 GlassStyle：系统支持时启用原生沉浸材质，否则使用可读底色、模糊和边框。模拟器画面不能代表物理设备的光感交互效果。群头像入口已覆盖主/归档共用列表、会话标题与资料；搜索结果头像不是本轮范围。

新增 3 项核心整合覆盖用户/群 ID 冲突、频道分类变化、警告标签、撤销后晚到快照及返回值隔离。全套 574 核心、228 处 TL、严格类型/项目与三种双架构 SDK/HAP/ELF 通过。34 项本包原生包括新头像/卡片 13、群资料回归 9、真实 TDLib 生命周期 12，无失败轮；截图已检查。可查看 [列表](../dist/runtime-tests/group-avatars-0.46.0-final/channel-list.png)、[资料卡片](../dist/runtime-tests/group-avatars-0.46.0-final/channel-profile-cards.png)、[警告与用户隔离](../dist/runtime-tests/group-avatars-0.46.0-final/warning-title-user-isolation.png)。

模拟器材质探测返回 nativeMaterial=true，原始 state=1、level=0 只作为 [能力日志](../dist/runtime-tests/glass-material-0.46.0.log) 记录，不代表真机光感效果已验。最终检查结果和 HAP 哈希以 [本版总报告](../dist/runtime-tests/Harmogram-0.46.0-validation.json) 为准；所有账号与身份资料合成，真实账号、ARM64、鸿蒙 6.1 与平板待验，三个包均未签名。
