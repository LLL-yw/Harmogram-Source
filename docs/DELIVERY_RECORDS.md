# 已验证交付索引

[LATEST_VALIDATED.json](../dist/LATEST_VALIDATED.json) 只指向已通过完整版本验收的安装包，包含版本/code、总报告SHA、核心/TL/本包原生计数、各HAP哈希与运行范围、真实账号/ARM64/双系统测试标志。源码、已构建候选和完整交付可以处于不同版本，不能仅按AppVersion或最新修改时间决定交付。

顺序仍为核心/类型/配置/TL→SDK/HAP/ELF→必要模拟器验证/截图复核→validate-release生成版本总报告→record-local-release更新文档与索引。记录器重新核对每个HAP实际字节数/SHA、manifest哈希及版本/code与报告一致；先写完整临时索引再原子改名，不将写到一半的JSON作为当前交付。重复记录同一已验版本可刷新索引，低版本会在修改任何交付文档前被拒绝。

历史版本可单独运行对应validate-release复核，不要用record-local-release回退当前版本。已实测：0.64现有索引下，尝试记录0.63被拒绝，README与索引哈希保持不变；[失败预期日志](../dist/runtime-tests/release-index-older-rejected.log)保留，随后同版0.64包哈希核对与原子替换通过。此工具验证不是产品核心/原生测试，不增加那些计数。

每包原生计数只属于该包；例如格式跟进版可以引用先前完整功能基线报告及SHA，但不能把基线的原生项累加当作新包测试。三个安装包均未签名；ARM64构建通过与含库不代表运行过，真实账号/网络与合成演示、本地真库诊断分别记录。
