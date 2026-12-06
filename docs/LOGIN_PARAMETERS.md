# 初始化失败恢复

0.133.0/code134，2026-10-25。本轮修复 setTdlibParameters 拒绝后错误被同状态刷新清除、又无法原地重试的问题。原实现两项确定性回归均失败，失败日志保存在 dist/runtime-tests/login-parameters-0.132-before.log。

LoginParameters 独立管理初始化：首次进入等待参数状态只提交一次；同状态更新或普通“刷新登录状态”保留初始化错误，不自动重发。明确拒绝的 4xx（不含 408/429）允许“重新初始化”，先读取当前授权状态再决定提交；状态已前进则直接显示新步骤。并发重试合并为同一操作，提交时禁止重复点击与竞争刷新。原始 RPC 错误不显示在页面或状态快照中。

超时、发送异常、408/429、5xx 和异常确认进入结果未确认状态，只允许查询状态或返回关闭后重新连接。同状态刷新不能解除这项禁止重发的保护。Ok 只表示请求确认，继续等待实际授权更新；不伪造手机号页或登录成功。新授权更新、断开、关闭、取消和新连接使旧结果失效；旧初始化完成不能覆盖新步骤。

欢迎页新增“演示初始化重试”，完全使用独立合成 transport、固定演示参数与一次延时拒绝。普通离线演示与验证码演示保持原有行为。该入口不能验证真实凭据、数据库、账号或网络。

27 项新增核心检查全部通过，全量 1776 项核心、427 处 TL 核对、严格类型/项目及三个 SDK/HAP/ELF 构建通过。实际构建源为 9d52d87abaa1af8f039380f255781b7f26fc91a8，873 个跟踪文件在三次构建前后逐一核对原始字节一致；各包 manifest 记录源码提交、树和内容摘要。[构建源 CI](https://github.com/LLL-yw/Harmogram/actions/runs/40109482066) 通过。

本版原生 54 项：初始化恢复 12、验证码回归 16、账号退出/断开 14、真实本地 TDLib 诊断 12。11 张原始截图已完成像素审计与实际逐图查看。初始化专项验证错误保留、显式重试按钮、待处理时门禁、推进手机号/验证码/离线会话、取消与新离线连接隔离。精确并发注入、超时和其他未知结果仍仅核心验证；未把旧版其他功能检查累计到本版。

完整报告 dist/runtime-tests/Harmogram-0.133.0-validation.json，实际看图证明 same-version-0.133.0-visual-review.json，核验脚本 [validate-release-0.133.mjs](../scripts/validate-release-0.133.mjs)。原生日志只检查 Harmogram 标签 E/F 为空，不表示全系统无错误。

实现见 [初始化控制器](../entry/src/main/ets/core/LoginParameters.ts)，专项见 [核心检查](../tests/login-parameters.test.mjs)、[缺陷回归](../tests/login-parameters-regression.test.mjs) 和 [原生操作](../scripts/test-login-parameters-emulator.ps1)。真实 TDLib 仅未配置客户端的版本、提交、回调和关闭；配置后的真实数据库初始化、账号和网络、签名与 ARM64/手机/平板运行仍待用户参与。三个 HAP 均未签名。
