# Windows 鸿蒙模拟器

## 2026-10-12 实测结果

已通过 Computer Use 进入 DevEco Studio 的设备管理器，并尝试启动本机的 `Mate 90 Pro Max` 虚拟设备。用户自行处理首次使用协议、下载镜像和完成设备配置。

- DevEco Studio 26.0.0；模拟器工具 26.0.0.402。
- 镜像：HarmonyOS 7.0.0.107，API 26.0.0，`phone_all_x86`，实际设备配置 `hw.cpu.arch=x86_64`。
- 设备配置：1320 × 2848、540 DPI、4 核、4 GB RAM。
- 启动窗口短暂出现后退出。设备日志记录 `Hyper-V not enabled.`、`HYPER_V_ERROR`、`00801001`；尚未进入鸿蒙桌面。
- 本机 Windows 11 家庭版中文版，Intel Core Ultra 7 155H。只读检查发现 BIOS 虚拟化、SLAT、VM Monitor 扩展已开启/支持，但 `HypervisorPresent=false`，`VirtualMachinePlatform` 和 `HypervisorPlatform` 的 `InstallState=2`（未启用）。

首次启动排查时未修改 Windows 功能、启动配置或重启电脑。下述用户授权操作已启用两个系统虚拟化组件，待用户重启后重新测试；仅凭组件开启不能宣称模拟器已运行。Windows 家庭版不包含完整 Hyper-V 角色，当前可用的两个平台组件是否足以运行这版模拟器，仍需实测。不要使用非官方脚本强行安装家庭版未提供的 Hyper-V 角色。

用户随后授权启用两个平台组件并自行稍后重启。已准备 `scripts/enable-emulator-virtualization.ps1`，仅启用这两项和必需父组件，使用 `-NoRestart` 并记录前后状态。首次管理员启动被 Windows 返回“操作已被用户取消”，脚本未执行；首次失败结果位于 `dist/system-setup/virtualization-20261012-061412-2bbc1192.launcher.json`。

用户明确要求重试，并自行完成 UAC 授权。2026-10-12 14:21（Asia/Shanghai）管理员脚本执行成功：`VirtualMachinePlatform`、`HypervisorPlatform` 均从 `Disabled` 变为 `Enabled`，`restartNeeded=true`、`automaticRestart=false`、`error=null`。结果位于 `dist/system-setup/virtualization-20261012-062027-80ac36c5.json`，同名 `.log` 包含 DISM 记录。电脑未自动重启；等待用户自行重启后再尝试启动模拟器及 ARM64 包加载测试。

日志路径：`C:\Users\30977\AppData\Local\Huawei\Emulator\deployed\Mate 90 Pro Max\Log\Emulator.log`。

## 离线演示包

新增独立 `emulator` product/target，编译 x86_64 N-API 桥和 C++ 运行库，过滤 ARM64 库。该目标沿用应用页面与 DemoTransport，不包含 TDLib，只能用于离线演示。

```powershell
./scripts/build-hap.ps1 -Target emulator
```

构建产物：`dist/Harmogram-0.2.0-x86_64-demo-unsigned.hap`，对应 `.sha256` 和 `.manifest.json` 记录实际包内容。构建脚本校验每个包内原生库都是 ELF64、little-endian、X86-64 共享对象，并确认模拟器演示包不包含 TDLib。

DevEco 构建、HAP 内容/架构审计、`npm run check` 和 `npm run typecheck` 均通过。`signed=false`、`tdlibIncluded=false`、`deviceTested=false`。包已在模拟器安装、启动并查看欢迎页、会话列表和聊天历史；没有真机运行记录。

## 重启后的实测

用户重启后，两项 Windows 功能处于启用状态，`HypervisorPresent=true`。模拟器成功启动；设备日志出现 `Guest OS Boot Completed!!`，HDC 端点为 `127.0.0.1:5555`。

首先测试既有 ARM64 0.2.0 包。guest 的 `uname -m`、`const.product.cpu.abilist` 均返回 `x86_64`。安装返回 `9568347`、`install parse native so failed`，并明确指出设备 ABI 不匹配，因此这版镜像没有自动兼容该 ARM64 包。该失败发生在安装阶段，未加载 ARM64 TDLib。

x86_64 未签名演示包随后安装成功，`aa start -a EntryAbility -b com.example.harmogram` 成功，并实际打开欢迎页、4 个会话与演示聊天历史。发现窄屏接收气泡中的文字超出边界，已明确气泡宽度、设置内容左对齐，重新构建并重装后复查通过。同一布局修复也已构建进入 ARM64 包。

用户自行处理小艺输入法协议后，使用模拟器内置 `uitest uiInput` 输入中英文混合文本并发送。发现默认 OFFSET 键盘避让会把聊天标题推到屏幕外，已切换到 RESIZE，重新构建、重装并复查键盘和标题同时可见。

最终 x86_64 包为 1,859,070 字节、SHA-256 `7d837a36dc05f3983284222f0201cc88e1f8e03315c43862d49f89bb4662f9b0`。发送后的完整文本只出现一次、状态已发送、输入框清空，列表摘要更新；切换到 Telegram X 演示聊天无该消息，返回原聊天后仍保留一条。实际 UI 布局的 9 项断言均通过。最终 Harmogram 进程的 E/F 日志查询没有输出，进程映射查询此前返回 Permission denied。实际证据保存在 `dist/runtime-tests/emulator-20261012`；报告绑定当前包哈希。气泡和键盘避让修复均已同步构建进入 ARM64 包。

## 重启后的操作

1. DevEco 欢迎页“更多操作 → 设备管理器”，或工程窗口 `Tools → Device Manager`。
2. 在 `Mate 90 Pro Max` 对应行点击绿色运行按钮，等待鸿蒙桌面启动。
3. 用 SDK 的 `hdc list targets` 确认出现设备后，再安装 x86_64 演示包并启动 `com.example.harmogram / EntryAbility`。
4. 在 Harmogram 中进入“离线演示”，检查会话列表、进入聊天和发送演示文本。

华为入门文档说明模拟器调试无需配置签名；本次已通过未签名 x86_64 包安装实测。镜像架构本身不能证明所有版本都不支持 ARM 转译，但这次 ARM64 包确实被当前镜像的 ABI 检查拒绝。模拟器中的真实登录下一步需编译 x86_64 TDLib；已生成的 ARM64 包可在签名后进行真机联调。

参考：[华为创建模拟器](https://developer.huawei.com/consumer/cn/doc/doccenter-deveco-studio/ide-emulator-create)、[华为开发入门与签名说明](https://developer.huawei.com/consumer/cn/develop-novice-guide/)、[Microsoft Hyper-V 安装要求](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/get-started/install-hyper-v?pivots=windows-client)。

## 0.3.0 媒体体验

当前模拟器已安装 `Harmogram-0.3.0-x86_64-demo-unsigned.hap`，最终 SHA-256 为 `b8617f0f070ed48276969469442836ef2e06127d84d2048fc1d25418ab229b5b`。进入离线演示的“鸿蒙开发交流”可下载实际图片、视频，打开预览/播放器，保存到文件选择器指定位置。最终镜像的媒体运行断言 19 项通过，核心测试 36 项通过，具体范围与失败修复见 [MEDIA.md](./MEDIA.md)。

复核保存的真实观察：`node scripts/validate-media-runtime.mjs`。重新构建模拟器包：`./scripts/build-hap.ps1 -Target emulator`。该包没有 TDLib，仅用于离线验证；真实网络媒体功能需 ARM64 真机或另行编译 x86_64 TDLib 后验证。
