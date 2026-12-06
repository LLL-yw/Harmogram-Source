# TDLib 接入构建记录

本流程先构建本机生成工具与鸿蒙依赖，再交叉编译 TDLib。签名和设备连接不参与这些编译步骤；真实登录和设备回调仍需后续实机验证。

## 已完成结果：2026-10-12

TDLib 本机生成器与 OHOS arm64 目标均构建成功，目标编译完成 599 个步骤。[0.2.0 HAP](../dist/Harmogram-0.2.0-arm64-unsigned.hap) 已包含 `libtdjson.so`，离线演示入口保留。包仍未签名、未进行设备运行或真实账号测试。

审计结果：`ELF64/AArch64`，`SONAME=libtdjson.so`，动态依赖仅 `libc++_shared.so` 与 `libc.so`；四个 legacy JSON 客户端导出均存在，没有 RPATH/RUNPATH/TEXTREL。OpenSSL/zlib 静态链接进入 TDLib。HAP 内 C++ runtime 的哈希与同 SDK 的审计 bundle 一致。

气泡和键盘避让修复后，当前包大小 38,329,071 字节，SHA-256 `c2186c9cd7f0d781dceaeb5802f9cee8a35810291364b2d887b1cad878eea135`。[TDLib 构建来源](../dist/native-provenance/tdlib-0.2.0.json) 与 [HAP 元信息](../dist/Harmogram-0.2.0-arm64-unsigned.manifest.json) 一并保存。原始依赖运行目录：`native-deps/build/tdlib-c15d3f5a5de6-20261012-020302-7f91828f`。模拟器验证采用另一个不含 TDLib 的 x86_64 演示包，见 [EMULATOR.md](./EMULATOR.md)。

唯一 TDLib 平台源码适配是关闭 SDK 没有提供的可选 pthread CPU 亲和性接口。补丁只应用到构建副本；线程创建、收发、数据库与协议逻辑保持原实现。补丁文件见 [tdlib-ohos-affinity.patch](../scripts/patches/tdlib-ohos-affinity.patch)。

## 固定输入

版本和下载哈希记录在 [native-sources.json](../scripts/native-sources.json)。

| 输入 | 版本 / 来源 | 用途 |
| --- | --- | --- |
| TDLib | [官方固定提交 c15d3f5a](https://github.com/tdlib/td/tree/c15d3f5a5de6e3ba5839822c451152e5e18bb700) | 目标协议库，与现有 legacy JSON bridge 对应 |
| OpenSSL | [3.5.9 LTS 官方发布](https://openssl-library.org/source/) | OHOS arm64 PIC 静态 libcrypto/libssl |
| zlib | [1.3.2 官方发布](https://zlib.net/) | OHOS arm64 PIC 静态 libz |
| GNU gperf / make | 3.1 / 4.4.1，GNU 官方源码 | 仅在 Windows 开发机生成和构建，不装入 HAP |
| Perl 辅助模块 | 同版本 Perl 5.38.2 源码与固定 CPAN 模块 | 补齐 Git 精简 Perl 缺少的构建模块，系统 Perl 保持原样 |

当前机器有 Visual Studio `D:\Vs_install`（MSVC 19.44）、Git Bash 和 MinGW 4.9。旧 MinGW 仅编译 gperf；TDLib 的 C++17 生成器使用现代 MSVC。所有构建输出和辅助工具均在 `native-deps` 下。

## 准备与编译依赖

PowerShell 7，工程根目录：

```powershell
./scripts/prepare-native-sources.ps1
./scripts/build-native-host-tools.ps1 -VisualStudioPath 'D:\Vs_install'
./scripts/build-ohos-deps.ps1
```

准备脚本校验固定源码包的 SHA-256，已有目录不会被重置。复现完整源码时可从新的工程副本开始。原始 TDLib checkout 保持固定提交且没有已跟踪修改。

依赖构建使用实际 SDK `E:\DevEco Studio\sdk\default\openharmony\native`。OpenSSL 的配置为 `linux-aarch64`、静态 PIC、内置 provider，当前禁用汇编；没有使用 Android 或 Windows 的密码库替代品。该配置未做实机性能测量。

Windows 适配限定于构建流程：Perl 模块来自真实发行版，`MSYS2_ENV_CONV_EXCL=PERL5LIB` 防止 native make 将模块路径改成错误分隔符；生成的 Makefile 归档命令改为唯一的 LLVM 响应文件，避免 Windows 命令行长度限制。上游 OpenSSL 源文件没有修改。

输出为 `native-deps/deps/openssl-3.5.9-ohos` 和 `native-deps/deps/zlib-1.3.2-ohos`。只有编译、安装及 archive 的 AArch64 检查通过后才写 `harmogram-native.json`。完整日志在 `native-deps/build/logs`。

## TDLib 两阶段构建

在当前 PowerShell 进程初始化 Visual Studio 环境，再调用已提供的构建脚本：

```powershell
Import-Module 'D:\Vs_install\Common7\Tools\Microsoft.VisualStudio.DevShell.dll'
Enter-VsDevShell -VsInstallPath 'D:\Vs_install' -SkipAutomaticLocation -DevCmdArguments '-arch=x64 -host_arch=x64'
$hostCl = (Get-Command cl).Source
./scripts/build-tdlib.ps1 `
  -SdkNativePath 'E:\DevEco Studio\sdk\default\openharmony\native' `
  -TdlibSourcePath './native-deps/sources/td-c15d3f5a' `
  -OpensslRoot './native-deps/deps/openssl-3.5.9-ohos' `
  -ZlibRoot './native-deps/deps/zlib-1.3.2-ohos' `
  -HostToolsPath './native-deps/host-tools' `
  -HostCCompiler $hostCl -HostCxxCompiler $hostCl -Jobs 2
```

脚本验证输入后，复制固定源码到独立运行目录：先构建并运行 Windows 生成器，再以 SDK 编译 OHOS arm64 tdjson。最终检查实际 ELF、SONAME、导出函数、动态依赖、RPATH 与文本重定位；成功时才发布 bundle 和 manifest。更详细的生命周期边界见 [NATIVE.md](./NATIVE.md)。

构建失败时，可使用相同参数并增加 `-ResumeBuildPath '<失败运行目录>'`。脚本会核对原提交、SDK、host 编译器及三个静态库哈希，复用已完成的任务；输入改变或成功的 distribution 已存在时不会继续覆盖。没有记录 build-inputs.json 的旧运行目录不能直接恢复。

## 打包与验收

从通过审计的 bundle 将 `libtdjson.so` 放入 `entry/libs/arm64-v8a`，保留对应来源与许可证。桥接使用的 C++ runtime 已由 Hvigor 打包，需核对它与 bundle 来自同一 SDK。随后运行 `scripts/build-hap.ps1` 并检查 manifest 中的 `tdlibIncluded`。

离线演示继续使用 DemoTransport，不调用真实协议库。接入完成后仍须分别验证：核心离线测试、新 HAP 中的动态依赖、签名后设备库加载、真实账号授权及文本收发。ELF/打包成功不是设备运行成功的证明。

本轮核心测试 26/26、严格 TypeScript 检查、离线演示和真实 TL 定义检查均通过。`node scripts/check-tdlib-api.mjs` 核对 35 个生产请求/构造位置；它是字段契约检查，不是运行时 RPC 测试。许可证与 SDK LLVM notice 已包含在 HAP 的 rawfile 资源中。
