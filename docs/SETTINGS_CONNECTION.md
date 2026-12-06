# 设置、代理与附件回收（0.9.0）

后续 0.10.0：链接/扫码结果共用预览确认、重复导入去重、编辑时明确关闭的 TDLib 语义已接入；本轮设置 19 项回归再次通过，见 [PROXY_LINKS.md](PROXY_LINKS.md)。本文保留 0.9.0 的实现和历史验收。

2026-10-14。设置页面延续原生玻璃界面，可从欢迎页和会话列表打开；已启动连接的登录页也提供入口，代理操作不依赖账号已登录。普通本地偏好目前只有“新消息自动滚动”，默认开启，仅在已处于消息底部时生效；使用 HarmonyOS Preferences 保存到本机。

## 代理实现

`ProxyService.ts` 持有同一个 `TdClient`，接入 SOCKS5、HTTP（CONNECT/仅 HTTP）与 MTProto 的添加、编辑、启用、关闭、移除、测速及刷新。每次修改后读取列表；并发操作被限制，停止时清除私有配置并丢弃迟到响应。修改或查询失败后清除未知列表状态，先刷新再继续，避免超时后自动重复添加。

接口字段依据固定的 TDLib `c15d3f5a` 本地源码：`addProxy/editProxy` 接受嵌套的 `proxy` 和 `comment`，返回 `addedProxy`；`pingProxy` 接受 `proxy` 对象，不能照搬旧接口的 `proxy_id`。MTProto 密钥限制依据 `td/mtproto/ProxySecret.cpp/.h`（16 字节、dd 前缀或 ee 前缀，域名负载最多 182 字节）；当前表单接受十六进制。域名/常规 IPv4/IPv6、端口和认证长度在本地校验。

列表快照不包含用户名、密码或密钥；编辑时按需取得副本，离开页面清空表单。TDLib 原始错误可能带认证内容，界面改用不回显秘密的失败提示。真实配置交给已有的加密 TDLib 数据库，本机 Preferences 不另存代理凭据。凭据存储的真机和真实账号行为待验。

离线 `DemoProxies` 只模拟配置与 123 ms 延迟，不建立 socket；页面明确标记“测速为模拟数值，退出后重置”。启用代理配置不是网络连通证明；真实模式显示 TDLib 连接状态。

## 附件清理边界

回收范围只含应用私有 `files/outgoing` 中持久登记的“从未提交”文件。创建/编码之前保存允许回收的文件名，当前准备和草稿持有文件不会回收；将源路径提交给 TDLib 前，必须先持久移除回收资格。保存保护记录失败则阻止发送；保存后再次检查连接、当前会话与发送权限。

提交被接受、结果不确定、超时后移除、重启后仍保留源文件。旧版本文件、未知文件、损坏或丢失登记均保守保留；不依据最多 6 个聊天缓存窗口推断全局引用。清理不碰 TDLib 数据库、接收缓存、媒体演示缓存或用户导出目录，不递归删除。附件登记上限 512 项，目录限额仍为 512 MiB。

未提交附件选择仍是本次进程的状态，重启后可以回收其文件，不承诺恢复附件草稿。已上传源文件的完整引用回收、TDLib 接收缓存中心、空间限额设置、自动清理和大文件压力测试属于后续工作。

## 验证与复现

109 项核心测试、严格 TypeScript、项目配置及 110 处生产 TDLib 请求/构造器字段核对通过。新增 14 项测试覆盖代理校验、三类型协议与离线操作、并发/停止、错误秘密保护、持久化回收名单、提交保护失败和发送超时后的源文件保护。

最终两架构 SDK 构建与 HAP/ELF 审计通过，未签名。ARM64：39,965,163 字节，含真实 TDLib，SHA-256 `a10216dbc289acdd5c80e7eea56eac9a181e6a8f1e3b5f7fd7644879810d8f3e`；x86_64：3,495,064 字节，不含 TDLib，SHA-256 `ffcb06ff4d8664654b05b20671e3a7830aec71a3f378c0d1fd4ef61842ec6533`。

19 项设置/代理 UI 与实际文件断言通过，见 [验收报告](../dist/runtime-tests/settings-0.9.0-20261014-final-run3/validation.json)。偏好跨进程保存、空地址校验、SOCKS5 添加、HTTP 编辑/启停、模拟测速和确认删除均通过。未提交文件进程中受保护，重启后实际回收；旧版本文件全部保留。已提交的 129 字节文件重启和清理后 SHA-256 相同，为 `76345376fda915bc3bc1dabad3074ddf72c20b7ed158fb8ab2de597785deac9d`。

真实 UI 发现并修复：键盘遮住保存按钮，增加输入控制器的“完成输入”；固定 ID 的 ForEach 行复用使关闭代理仍显示“已启用”，改为可见字段指纹更新行。中间包与失败运行记录保留为历史；Harmogram 标签 E/F 日志为空，只代表该过滤条件。

最终回归：39 项原生附件/实际文件断言和 16 项草稿/重试 UI 断言通过，与设置 19 项合计 **74 项**，均绑定上面两包，见 [总报告](../dist/runtime-tests/Harmogram-0.9.0-validation.json)。照片解码、8 秒 H.264 视频播放/暂停、Documents 导出/再选入发送、附件跨聊天保留、草稿回复和重试均通过。文件选择器一项过早截图已保留，等待实际“最近/浏览/完成/已选”控件后单独重验，不改变产品或包哈希；重验说明位于附件目录的 `picker-recheck.json`。代理 MTProto 的协议和校验由核心测试覆盖，界面 CRUD 主要实测 SOCKS5/HTTP；真实 MTProto 网络待验。

```powershell
npm test
npm run typecheck
npm run check
node scripts/check-tdlib-api.mjs
./scripts/build-hap.ps1 -Target emulator
./scripts/build-hap.ps1 -Target default
./scripts/test-settings-emulator.ps1
node scripts/validate-settings-runtime.mjs
./scripts/test-attachments-emulator.ps1 -Version 0.9.0 -OutputDirectory dist/runtime-tests/attachments-0.9.0-20261014-final
node scripts/validate-attachments-runtime.mjs dist/runtime-tests/attachments-0.9.0-20261014-final
./scripts/test-composer-emulator.ps1 -Version 0.9.0 -OutputDirectory dist/runtime-tests/composer-0.9.0-20261014-final
node scripts/validate-composer-runtime.mjs dist/runtime-tests/composer-0.9.0-20261014-final
node scripts/validate-release-0.9.mjs
```

真实代理响应、真实 Telegram 账号/收发、ARM64 真机、HarmonyOS 6.1/平板、Asset Store、弱网和长期运行均不能由离线代理或 x86_64 演示证明。模拟器验证只在明确的离线包上运行。
