# Harmogram 原生 TDLib bridge

`entry/src/main/cpp` 是独立实现的 HarmonyOS N-API 模块，生成 `libharmogram.so`。ArkTS 从该模块导入 `start`、`send`、`stop`、`isAvailable`；声明包位于 `cpp/types/libharmogram`。开发环境需要 DevEco Studio 的 HarmonyOS SDK 与 C++ 工具链。

## 运行模式与接口

```ts
import nativeBridge from 'libharmogram.so';

if (nativeBridge.isAvailable()) {
  nativeBridge.start((event: string) => {
    // 在这里把 event 交给同步 reducer，按顺序解析并应用更新。
    // 回调不要抛异常，不要输出原始私密事件。
  });
  nativeBridge.send(JSON.stringify({ '@type': 'getAuthorizationState' }));
  // 页面/客户端生命周期结束时，等待数据库关闭与 native 清理。
  await nativeBridge.stop();
}
```

正式客户端不要记录登录码、密码或原始私密消息。`send` 接受 UTF-8 JSON 请求，最大 1 MiB，不接受嵌入的 NUL。TDLib 的业务错误通过 `onEvent` 返回，由 ArkTS 根据 `@extra` 与对应请求关联。`send` 返回表示请求已提交，不表示 Telegram 已成功处理。

没有 `libtdjson.so` 时，CMake 仍能构建 bridge；`isAvailable()` 返回 `false`，`start()` 抛出 `TDLIB_UNAVAILABLE`，应用可以使用明确标注的本地演示模式。`isAvailable` 仅检查加载与必需符号，不证明网络、API 凭据、数据库或服务可用。一个 ArkTS 环境一次启动一个客户端，重复 `start` 会抛错；重复 `stop` 返回同一进行中的 Promise。重启之前必须等待 `stop` 完成。

## 接收、反压与关闭

接收循环在单独 native 线程调用 `td_json_client_receive`，没有 UI 定时器或 ArkTS 轮询。返回的 TDLib 字符串在下一次 `receive` 之前复制到自有内存。线程安全函数的队列上限是 256 个事件；队列满时保留当前事件并等待消费，不继续拉取后续更新，正常运行不会静默丢弃事件，保持 TDLib 更新顺序。队列按事件数量限制，单个 JSON 更新的大小仍由 TDLib 决定。

`stop()` 将关闭意图交给接收线程，由它发送 TDLib `close` 并继续接收直到 `authorizationStateClosed`。C++ 销毁与等待都在后台执行，Promise 在 native 清理完成且已入队事件被消费后结束。关闭/投递超过 15 秒会记录 `TDLIB_CLOSE_TIMEOUT`，在后台执行销毁并拒绝 Promise；已停止的客户端不能继续发送。TDLib 的 `destroy` 是不可取消的外部调用，若第三方二进制自身挂起，Promise 会继续等待，但不会阻塞 ArkTS UI 线程。生产版本需要实机压力测试关闭路径与数据库恢复。

ArkTS 回调必须同步、按顺序应用更新且不能抛出异常。回调错误会终止投递并导致 `stop` 拒绝；它不是可以跳过的业务事件。应用环境销毁时，cleanup hook 在同一同步门禁内撤销事件通道并唤醒反压等待；后台线程之后只做 native 清理，不访问已销毁的 `napi_env`。环境已经退出的事件无法再交付，这个退出边界与关闭超时属于显式终止，不保证更新交付。

## 接入真实 TDLib 二进制

1. 从 [TDLib 官方仓库](https://github.com/tdlib/td) 固定一个经过验证的 commit，保留其许可证及构建信息。使用 HarmonyOS arm64 工具链交叉编译，按照 [TDLib 官方构建说明](https://github.com/tdlib/td#building) 准备 OpenSSL、zlib 等依赖。Android 的同名 `.so` 不能假定可在 HarmonyOS NEXT 加载。
2. 将真实 `libtdjson.so` 放入 `entry/libs/arm64-v8a/libtdjson.so`。一并提供它所有非系统的 `DT_NEEDED` 动态依赖；依赖必须针对同一 HarmonyOS ABI 编译。核对 ELF 架构、最低系统版本、可加载符号与 `DT_SONAME`，避免把 `libtdjson.so.1.x` 简单改名后留下无法解析的版本依赖。
3. 用 DevEco 的 SDK `llvm-readelf` 检查：`llvm-readelf -h -d -Ws libtdjson.so`。应为 AArch64 ELF，并导出 `td_json_client_create`、`td_json_client_send`、`td_json_client_receive`、`td_json_client_destroy`。HAP 中必须打包 bridge、TDLib 与所有依赖。`dlopen` 使用固定名 `libtdjson.so` 与 `RTLD_NOW`，任何缺失依赖都会在可用性探测时失败。
4. 用自己的 [Telegram API 凭据](https://my.telegram.org) 与应用私有数据库目录启动真实客户端。确保网络权限与适用网络配置已就绪，并在测试账号上验证完整授权、会话、收发文本和重启恢复。

ARM64 TDLib 已交叉构建并随安装包打包，尚未运行；不能据编译结果声称真机或账号可用。CMake 不在链接阶段依赖 TDLib，独立演示构建仍可在不含 TDLib 时使用。x86_64 主库与本地诊断的接续状态见 [模拟器 TDLib](EMULATOR_TDLIB.md)。

## 可执行的交叉编译流程

`scripts/build-tdlib.ps1` 提供两阶段构建，默认锁定研究基线 `c15d3f5a5de6e3ba5839822c451152e5e18bb700`。2026-10-12 已完成本机生成和 OHOS arm64 编译/审计，复现见 [TDLIB_BUILD.md](./TDLIB_BUILD.md)。脚本不会下载源码/依赖、切换外部 checkout、修改 SDK，或自动覆盖 `entry/libs`。默认创建新的 build/dist 运行目录；可用 `-ResumeBuildPath` 校验原输入后继续失败的构建，成功 distribution 不覆盖。

TDLib 的难点是 **生成工具在开发机运行，目标库在 HarmonyOS 运行**。[固定版本 CMake](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/CMakeLists.txt) 提供 `TD_GENERATE_SOURCE_FILES=ON` 与 `prepare_cross_compiling`；交叉编译分支不会自动执行 schema 与 MIME 生成。脚本先用 `git archive` 导出固定源码到工作区副本，然后在副本上以本机 C++17 编译器和 gperf 构建并运行生成器，再调用 SDK `ohos.toolchain.cmake` 构建 arm64 `tdjson`。不能用目标平台编译出的生成器在 Windows 上运行。

该固定版本的生成模式跳过根项目的 OpenSSL 查找，并在进入 tdutils 前强制 `TDUTILS_USE_EXTERNAL_DEPENDENCIES=OFF`；[tdutils CMake](https://github.com/tdlib/td/blob/c15d3f5a5de6e3ba5839822c451152e5e18bb700/tdutils/CMakeLists.txt) 因此不查找 zlib/OpenSSL。host 阶段不要求安装这两个 host 库，也没有传入任何 OHOS archive；依赖根目录和静态库参数只传给 target 阶段。更换 TDLib commit 时需要重新核对该约定。

先准备以下真实输入：

- 安装含 CMake、Ninja、Clang、llvm-readelf 的 HarmonyOS native SDK，路径应指向 `native/`；版本与应用 SDK 一致。
- 准备官方 TDLib 本地 Git checkout，HEAD 等于指定完整 SHA，且没有已跟踪文件的改动。脚本不联网，缺少该 commit 时需要先在独立步骤获取。
- 准备开发机能执行的 gperf 与 C++17 编译器。默认在 `HostToolsPath` 或其 `bin/` 找 clang/clang++；也可显式指定 `HostCCompiler` / `HostCxxCompiler`。MSVC 需要在已初始化的 Developer PowerShell 中运行。本次 host bridge 测试所用 MinGW 4.9.2 **不满足 TDLib 的 C++17 要求**。
- 单独使用同一个 HarmonyOS SDK、`--target=aarch64-linux-ohos` 和 SDK sysroot 构建 OpenSSL/zlib 的 **PIC 静态库**。输入布局为 `include/`、`lib/` 或 `lib64/` 下的 `libssl.a`、`libcrypto.a`、`libz.a`。OpenSSL 的 Configure/Perl/make 与 SDK 适配随版本不同，本脚本不伪装自动完成这一步；先完成并核对这些依赖的真实 OHOS 构建。不能提供 Android NDK 或 Windows 同名库。

每个依赖根目录需有 `harmogram-native.json`，记录实际构建来源，示例：

```json
{
  "target": "aarch64-linux-ohos",
  "abi": "arm64-v8a",
  "positionIndependent": true,
  "sdkNativePath": "E:\\DevEco Studio\\sdk\\default\\openharmony\\native",
  "provenance": "填写实际源码版本、构建命令与配置；只在完成 OHOS PIC 构建后创建记录"
}
```

脚本验证元数据、同一 SDK 路径与 archive 的 AArch64 架构，并在最终链接时验证符号和依赖。这个来源记录不是 ABI 证明：同架构的 Android archive 也可能通过架构检查，所以必须保留真实 OHOS 构建记录，并完成后续真机验证。

```powershell
pwsh ./scripts/build-tdlib.ps1 -Help
pwsh ./scripts/build-tdlib.ps1 `
  -SdkNativePath 'E:\DevEco Studio\sdk\default\openharmony\native' `
  -TdlibSourcePath C:\sources\td `
  -OpensslRoot C:\deps\ohos\openssl `
  -ZlibRoot C:\deps\ohos\zlib `
  -HostToolsPath C:\tools\host `
  -ValidateOnly
```

将这些示例路径替换为实际路径。检查输入后移除 `-ValidateOnly` 才会执行构建；可用 `-Jobs 2` 降低并行内存开销。失败日志保留在对应 build 目录，不发布成功的 manifest。

目标 wrapper 使用 [官方 OHOS 工具链参数](https://github.com/openharmony/docs/blob/master/zh-cn/application-dev/napi/build-with-ndk-overview.md) 与 `c++_shared`，保持与应用 native 库一致。它在工作区内去掉 `tdjson` 的版本化 SONAME，生成真正的 `SONAME=libtdjson.so`，并把验证过的 commit 写入生成的 `GitCommitHash.cpp`；没有简单改名版本化 `.so`。链接后检查 AArch64、四个 legacy 动态导出、SONAME、RPATH 和 `DT_NEEDED`，从同一 SDK 收集需要的 C++ runtime。出现未知额外依赖时明确失败，需检查和适配，不能宣称已打包完整。

成功后打印 `native-deps/dist/<run>/arm64-v8a`，包含真实库；同目录的 `manifest.json` 记录 commit、依赖来源、SDK、动态依赖与库文件 SHA256。检查 TDLib/OpenSSL/zlib/SDK runtime 的适用许可证和打包要求后，将 bundle 中的库放入 `entry/libs/arm64-v8a`，用 DevEco 构建 HAP，再用测试账号验证加载、授权、收发和关闭。脚本没有取代这一步的实际系统验证。

## 为什么暂用 legacy JSON 接口

[TDLib 官方 C JSON 接口文档](https://core.telegram.org/tdlib/docs/td__json__client_8h.html) 仍描述 `td_json_client_*`，但明确指出旧接口计划在 TDLib 2.0 移除。第一版使用其显式 client create/destroy 语义，方便隔离每个客户端的 native 生命周期，并兼容现有常见构建。这个选择是过渡方案，不是长期固定协议：升级到移除这些符号的 TDLib 前，必须迁移到 `td_create_client_id`、`td_send`、`td_receive` 与相应关闭语义。

实现依据是 TDLib 的 C ABI 约定与 [OpenHarmony Node-API 官方接口说明](https://github.com/openharmony/docs/blob/master/zh-cn/application-dev/napi/napi-data-types-interfaces.md)，bridge 不复制其他 Telegram 客户端源码。

## 本次验证范围

已核对 C JSON ABI、单线程 receive 限制、返回字符串生命周期及 HarmonyOS N-API 接口。`cpp/tests/native_lifecycle_test.cpp` 使用明确隔离的 host shim 模拟 N-API 与 TDLib；以本机 MinGW `g++ 4.9.2`、C++14、`-Wall -Wextra -Wpedantic -pthread` 编译无警告，五组检查通过：缺库/缺符号与 Closed 解析、600 个更新的顺序及满队列反压、关闭等待最终回调、队列满时环境清理、关闭超时报错与销毁。正式项目仍使用 C++17。

这些 host 测试没有连接 Telegram，也不验证 HarmonyOS N-API 的设备调度器或模块加载。2026-10-11 记录时工作机尚未发现可用 SDK；2026-10-12 已完成真实 native 编译及未签名 HAP 打包，新增证据见下节与 [BUILD.md](./BUILD.md)。设备上的无 TDLib 探测、缺依赖报错、重启、队列压力、关闭过程中页面退出和环境销毁仍待验证。host 复现方式见 `cpp/tests/README.md`。

交叉编译脚本完成 PowerShell AST 语法检查、`-Help` 执行与“缺失 SDK 时失败且不创建输出”的检查。由于 SDK、host C++17/gperf、OHOS OpenSSL/zlib 尚未配置，host codegen、target 配置、真实 ELF 审计和真机加载均未实际执行。

## 2026-10-12：实际 HarmonyOS Native SDK 编译

在用户已安装的 `E:\DevEco Studio` 中定位到可用 Native 工具链：

- Native SDK：`E:\DevEco Studio\sdk\default\openharmony\native`。包元数据为 API **26**、platformVersion `26.0.0`、version `26.0.0.105`；此前示例中的 SDK 12 路径只是占位路径，实际构建与依赖需要使用选定的同一 SDK。
- CMake/Ninja：`native\build-tools\cmake\bin`，CMake `3.28.2`。
- Clang/llvm-readelf：`native\llvm\bin`，OHOS Clang `15.0.4`。
- 工具链文件：`native\build\cmake\ohos.toolchain.cmake`。

使用此工具链对 `entry/src/main/cpp` 执行了实际 Debug 配置、编译和链接，参数包含 `OHOS_ARCH=arm64-v8a`、`OHOS_PLATFORM=OHOS`、`OHOS_STL=c++_shared`、C++17。已修复首次编译发现的头文件问题：该 SDK 不提供 `napi/native_node_api.h`，`napi/native_api.h` 已包含模块注册接口，因此删除多余 include，并同步 host shim。

实际产物为 `native-deps/build/bridge-api26/libharmogram.so`，大小 **599,512 字节**。SDK 的 `llvm-readelf` 确认 ELF64/AArch64、`SONAME=libharmogram.so`，动态依赖仅为 `libace_napi.z.so`、`libc++_shared.so`、`libc.so`，没有 TDLib 的链接时依赖。编译/链接通过；唯一编译警告是 SDK 自带 `--gcc-toolchain` 参数的 unused-argument 提示。SDK 头文件标注 TSFN 接口始于 API 10、environment cleanup hook 始于 API 11。

调整 shim 后重新构建并执行 host 生命周期测试，之前五组检查全部通过。本节记录 bridge 单独编译时的范围；随后已完成 TDLib 接入，见下节。HAP 安装、设备上的模块加载/回调/关闭或真实 TDLib 工作是否正常仍待实机验证。

## 2026-10-12：TDLib 接入 0.2.0

已从官方固定提交完成 Windows 生成器与 OHOS arm64 `tdjson` 交叉编译，静态链接真实 OHOS OpenSSL 3.5.9 / zlib 1.3.2。SDK 不提供可选 pthread 亲和性 API，因此在构建副本关闭该能力；保留其他线程、数据库和协议代码。CMake 的 Windows 路径、多个 Git 可执行文件选择与失败构建恢复也已做实际修复。

实际 ELF 的 SONAME、四个 JSON 客户端导出、动态依赖、RPATH/TEXTREL 检查通过。协议库已放入 `entry/libs/arm64-v8a` 并通过 0.2.0 HAP 打包，包内 strip 后的导出与依赖再次核对通过，C++ runtime 与 SDK bundle 哈希一致。源码/依赖版本、复现步骤、日志及 provenance 见 [TDLIB_BUILD.md](./TDLIB_BUILD.md)。

离线演示和原有业务层保持同一架构，核心测试及离线命令行演示通过。当前没有设备连接，没有真实账号凭据；未验证设备上的库加载、授权、网络收发、关闭、断网恢复、鸿蒙 6.1/7 兼容性与性能。
