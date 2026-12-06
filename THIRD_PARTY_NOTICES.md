# 第三方来源与声明

Harmogram 的 ArkTS 业务层和界面为独立实现。已参考的客户端设计包括 Homogram、TelegramHarmony、Wpixelgram 与 Telegram X；没有将这些参考仓库整体并入本仓库。具体研究记录保留在 `docs/`。

| 组件 | 固定来源或位置 | 随附声明 |
| --- | --- | --- |
| TDLib 1.8.68 | `tdlib/td`，提交 `c15d3f5a5de6e3ba5839822c451152e5e18bb700` | [Boost 1.0](docs/public/licenses/TDLib-Boost-1.0.txt) |
| OpenSSL 3.5.9 | `scripts/native-sources.json` 的来源及 SHA-256 | [原始 LICENSE](docs/public/licenses/OpenSSL-LICENSE.txt) |
| zlib 1.3.2 | `scripts/native-sources.json` 的来源及 SHA-256 | [原始 LICENSE](docs/public/licenses/zlib-LICENSE.txt) |
| HarmonyOS SDK LLVM 工具链及运行库 | 实际构建所用 SDK 包 | [SDK 原始 NOTICE](docs/public/licenses/HarmonyOS-SDK-LLVM-NOTICE.txt) |
| TypeScript 5.9.3 | `package-lock.json`，仅开发依赖 | 安装包内 `node_modules/typescript/LICENSE.txt` |

下载的依赖和参考源码保留在本地 `native-deps/`、`refs/`，不放入此仓库。TDLib 的鸿蒙适配补丁保留在 `scripts/patches/`，构建来源由 `scripts/native-sources.json` 固定。

发布含库 HAP 时，应同时附上这里的第三方声明与原始许可文本，区分实际运行依赖和只在构建主机使用的工具。没有 TDLib 的演示包也不等于没有 SDK 运行库。

Harmogram 项目整体许可证尚未选定；本文件不替代任何组件的许可，也不将参考项目的许可自动用于本项目。
