# 模拟器真实 TDLib 与本地诊断

0.42.0 / code 43，2026-10-17。真实 OHOS x86_64 TDLib 已在模拟器加载、回调和关闭，独立离线包与 ARM64 包保留；真实账号登录与网络收发尚未验证。

## 构建与架构隔离

固定 TDLib c15d3f5a5de6e3ba5839822c451152e5e18bb700（源码报告 1.8.68），复用本地已校验的 OpenSSL 3.5.9、zlib 1.3.2 和 OHOS SDK。两阶段生成与交叉编译保留，只新增显式 Abi 参数，默认仍为 arm64-v8a。x86_64 使用独立依赖、编译器包装、build/dist 和日志目录；依赖元信息必须同时匹配 OHOS target、ABI、同一 SDK 与 PIC，随后审计所有 archive 成员架构。

```powershell
./scripts/build-ohos-deps.ps1 -Abi x86_64 -Jobs 2
Import-Module 'D:\Vs_install\Common7\Tools\Microsoft.VisualStudio.DevShell.dll'
Enter-VsDevShell -VsInstallPath 'D:\Vs_install' -SkipAutomaticLocation -DevCmdArguments '-arch=x64 -host_arch=x64'
$tdlibHostCompiler = (Get-Command cl).Source
./scripts/build-tdlib.ps1 -Abi x86_64 -Jobs 2 `
  -SdkNativePath 'E:\DevEco Studio\sdk\default\openharmony\native' `
  -TdlibSourcePath ./native-deps/sources/td-c15d3f5a `
  -OpensslRoot ./native-deps/deps/openssl-3.5.9-ohos-x86_64 `
  -ZlibRoot ./native-deps/deps/zlib-1.3.2-ohos-x86_64 `
  -HostToolsPath ./native-deps/host-tools `
  -HostCCompiler $tdlibHostCompiler -HostCxxCompiler $tdlibHostCompiler
```

成功后才产生 distribution 和来源清单，显式复制经过审计的 libtdjson.so 至 entry/libs/x86_64 并保存清单。新增 emulatorlive product：构建命令 `./scripts/build-hap.ps1 -Target emulatorlive`，产物后缀 x86_64-tdlib。原 emulator product 继续排除 TDLib，后缀 x86_64-demo；default 排除 x86_64，继续生成 ARM64 包。打包审计检查每个库的实际 ELF 架构，live 包必须含 TDLib，demo 包不得含 TDLib。三个包使用同一 bundle，安装会替换当前版本。

## 本地诊断范围

欢迎页“检查 TDLib”启动一个独立、尚未配置的客户端。先设置日志级别，再读取授权状态、版本与精确固定提交号，等待 native close/destroy 和回调队列收尾完成后才显示成功。原生桥也在接收业务请求前排队请求静默日志。检查不接受或发送 API 凭据、号码、密码、数据库路径或 setTdlibParameters；未初始化账号数据库，不据此声称网络或登录可用。

单次并行调用共用一个检查，后续检查重新创建客户端。错误详情不直接回显，响应畸形、版本不合规、提交不符或非初始授权状态不能通过。请求超时不重放；取消与关闭失败不能报告成功，关闭失败后该诊断实例要求重启。欢迎页与连接共用 busy 门禁，并先等待现有服务关闭；页面离开时取消诊断。

含库包仍可启动 DemoTransport 离线演示。诊断成功不切换到真实账号，演示中的发送仍是合成消息。真实登录需要用户自己的 API 凭据和适用的网络环境；真机 ARM64 仍需签名和独立验收。

## 最终验证与边界

新增 9 诊断专项，全套 519 核心、严格类型/项目、225 处生产 TL、三种 HAP 的双架构 SDK/ELF 与 26 本包原生通过（真实库 12、离线头像 10、缺库回退 4）。OpenSSL/zlib 与 TDLib 主机生成、601 个目标步骤均完成并审计；错误 ABI 输入被拒绝。头像只在标记变化时更新，优化后的最终包完整回归通过。

实际库报告 1.8.68 与固定完整提交，三轮创建/关闭、含库包中的离线发送、断开后再次检查均通过。首轮脚本未滚动到范围说明；第二轮多按返回键离开应用，两处均只修正测试步骤，以同一最终 HAP 完整重跑通过。截图已检查。见 [总报告](../dist/runtime-tests/Harmogram-0.42.0-validation.json)、[真实库结果](../dist/runtime-tests/native-tdlib-0.42.0-final/native-tdlib-after-demo.png)、[缺库回退](../dist/runtime-tests/native-unavailable-0.42.0-final/missing-library-fallback.png)、[构建来源](../dist/native-provenance/tdlib-x86_64-0.42.0.json)。三包哈希绑定在总报告，所有包未签名；只有 x86_64 运行。

另有 5 项宿主桥接故障检查通过：600 更新保序与队列反压、关闭等待回调、环境销毁、超时及缺库/符号。旧 MinGW 无线程支持，SDK Clang 与当前 MSVC 标准库不兼容，最终用 MSVC 和仅测试单元的注册属性兼容宏运行；没有改动生产桥接或 HAP。见 [宿主复现](../entry/src/main/cpp/tests/README.md)、[结果](../dist/runtime-tests/native-lifecycle-0.42.log)。这 5 项不计入 519 核心或 26 原生，日志哈希另列总报告。

真实 Telegram 账号、网络登录、真实消息、ARM64 运行、鸿蒙 6.1 和用户的两台真机/平板均未验。无汇编 OpenSSL 与长期收发/后台性能仍需实测，不以本地元数据检查替代这些验证。
