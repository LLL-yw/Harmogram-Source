# 离线 HAP 构建与设备验收

电脑模拟器另有 x86_64 离线演示包，构建命令为 `./scripts/build-hap.ps1 -Target emulator`。启用系统组件并重启后，鸿蒙 7 Mate 90 Pro Max 模拟器已成功启动，未签名的 x86_64 包已安装运行。中英文演示消息发送、输入清空、摘要更新、会话切换和消息保留均通过实际 UI 核对；气泡和键盘避让修复也已验证。ARM64 包安装被 ABI 检查拒绝。详见 [EMULATOR.md](./EMULATOR.md)。

## 当前版本：0.151.0，非共享文件夹首次邀请

2026-11-04：2118 核心、504 处 TL 核对、双架构 SDK/HAP/ELF 与 53 项本包原生检查通过。见 [范围](FOLDER_FIRST_INVITE_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.151.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.151.0-x86_64-demo-unsigned.hap)：11,525,158 字节，SHA-256 `69b14d76728875095a78f5209962765a282dee158116a3bd72774d67fa2ff6dd`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.151.0-x86_64-tdlib-unsigned.hap)：50,117,766 字节，SHA-256 `7b5fff3e8dc8a31cd2c4f92e21875b37c669b5399a64df38a83eaf28d3ddfad3`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.151.0-arm64-unsigned.hap)：47,995,241 字节，SHA-256 `b4469c50832684aa79476a14b6d57ff8a64ca59e92265762182ee2504c53fe02`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.150.0，首个邀请转换校验基础

2026-11-04：2090 核心、491 处 TL 核对、双架构 SDK/HAP/ELF 与 38 项本包原生检查通过。见 [范围](FOLDER_FIRST_INVITE_PROOF.md)、[总报告](../dist/runtime-tests/Harmogram-0.150.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.150.0-x86_64-demo-unsigned.hap)：11,410,335 字节，SHA-256 `7ce97bfb0f86a75c52d065aaa66f48ce01f7bb0e67b385458183737544a8b1f2`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.150.0-x86_64-tdlib-unsigned.hap)：50,002,943 字节，SHA-256 `dcce6d93782fc55feb5dbe87a28fcf44092f15b9a769e5560029069dbe970a39`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.150.0-arm64-unsigned.hap)：47,880,418 字节，SHA-256 `21aded000a8e12dd4f8963440f3f542184f67191511182c8fbb16d6974da2636`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.149.0，动图发送页布局

2026-11-04：2075 核心、490 处 TL 核对、双架构 SDK/HAP/ELF 与 32 项本包原生检查通过。见 [范围](SAVED_ANIMATION_SEND_LAYOUT.md)、[总报告](../dist/runtime-tests/Harmogram-0.149.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.149.0-x86_64-demo-unsigned.hap)：11,384,272 字节，SHA-256 `868962db038ee032d5c77f6af3291941a44fa754b48eea3225b0e9fd790cae54`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.149.0-x86_64-tdlib-unsigned.hap)：49,976,880 字节，SHA-256 `63e93e92d618c4d5161bba7a63ca7e148f050e935ca3049ee2ae65750c9dcd80`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.149.0-arm64-unsigned.hap)：47,854,355 字节，SHA-256 `d7662cc685f89f5bd4ed145fc144d6a90ca3ed265ead6e785b0e75806acb2490`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.148.0，收藏MP4动图发送

2026-11-04：2075 核心、490 处 TL 核对、双架构 SDK/HAP/ELF 与 88 项本包原生检查通过。见 [范围](SAVED_ANIMATION_SENDING.md)、[总报告](../dist/runtime-tests/Harmogram-0.148.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.148.0-x86_64-demo-unsigned.hap)：11,374,910 字节，SHA-256 `bab881a2f7572bc485e9665b055290450f89dbea9d250e1428f40afbfb03995e`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.148.0-x86_64-tdlib-unsigned.hap)：49,967,518 字节，SHA-256 `7dafa8f2f3d523ddabf2442d639ecc51cb2f1db41b21e4b7afbe35aa3cb364c6`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.148.0-arm64-unsigned.hap)：47,844,997 字节，SHA-256 `e54796eb335c62f1340385fb4e50a3b853de66ed4224ec7e3434855c23d56a2b`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.147.0，动图发送基础与提交提示

2026-11-03：2056 核心、478 处 TL 核对、双架构 SDK/HAP/ELF 与 27 项本包原生检查通过。见 [范围](ANIMATION_SENDING_FOUNDATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.147.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.147.0-x86_64-demo-unsigned.hap)：11,265,210 字节，SHA-256 `47d0f09e33c078adcf34510d106c8810bc7db075d98a74a72c89e0ba33581e25`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.147.0-x86_64-tdlib-unsigned.hap)：49,857,818 字节，SHA-256 `c9bcef16f7fd5b57823c866e4d26153932140c33da1aeba2fa38ed386f4e97f7`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.147.0-arm64-unsigned.hap)：47,735,293 字节，SHA-256 `66e97417aae5de530afe5cdb4b67dfbd8c49ec57748c7d5635a0939a9ce1bcca`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.146.0，从原消息添加收藏动图

2026-11-03：2041 核心、474 处 TL 核对、双架构 SDK/HAP/ELF 与 73 项本包原生检查通过。见 [范围](SAVED_ANIMATION_ADDITION.md)、[总报告](../dist/runtime-tests/Harmogram-0.146.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.146.0-x86_64-demo-unsigned.hap)：11,256,346 字节，SHA-256 `a45e01045f0c085cb1d93e25782d95d4f96a517f093f0fc57197cb7e2da53905`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.146.0-x86_64-tdlib-unsigned.hap)：49,848,954 字节，SHA-256 `c4e37036cb3db98e7b3aa461d96784bb76c3c4033b1c39577cad9757aa28ac62`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.146.0-arm64-unsigned.hap)：47,726,429 字节，SHA-256 `e2e965a6cd1a633edf9a7510c65ce4b6ccb898535177a467cb804302bfdbde96`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.145.0，收藏确认布局与长名下载修复

2026-11-03：2026 核心、466 处 TL 核对、双架构 SDK/HAP/ELF 与 58 项本包原生检查通过。见 [范围](SAVED_ANIMATION_LAYOUT.md)、[总报告](../dist/runtime-tests/Harmogram-0.145.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.145.0-x86_64-demo-unsigned.hap)：11,195,039 字节，SHA-256 `6563448cac35edb9e9bf4d77cdb40650e92e4e006c10788fcc9d734570f886df`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.145.0-x86_64-tdlib-unsigned.hap)：49,787,647 字节，SHA-256 `27342117a33cb570cd2dba9cda2740e2b0b8fa26163750f2f8f8f8b52d8e2f38`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.145.0-arm64-unsigned.hap)：47,665,126 字节，SHA-256 `f04293a5e31d57becc425370f1cc309c62a89e1fc50e72e036b4a0681c35ea65`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.144.0，保存的动图取消收藏

2026-11-03：2023 核心、466 处 TL 核对、双架构 SDK/HAP/ELF 与 55 项本包原生检查通过。见 [范围](SAVED_ANIMATION_REMOVAL.md)、[总报告](../dist/runtime-tests/Harmogram-0.144.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.144.0-x86_64-demo-unsigned.hap)：11,186,255 字节，SHA-256 `8ed318916e284c6f4d1a7fdfb1fd55e4c5c3c32f9317dbf4871933b7fedd452b`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.144.0-x86_64-tdlib-unsigned.hap)：49,778,863 字节，SHA-256 `3e35eadf204f1a50e844a964caf616d72062430f702b923141a1bf2f67a323de`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.144.0-arm64-unsigned.hap)：47,656,342 字节，SHA-256 `813179402c0c4a674bdf281576ca191d541db53c3c7519ce471d99017c39dae1`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.143.0，动图消息搜索与共享媒体导航

2026-11-02：2012 核心、461 处 TL 核对、双架构 SDK/HAP/ELF 与 54 项本包原生检查通过。见 [范围](ANIMATION_SEARCH_LIBRARY.md)、[总报告](../dist/runtime-tests/Harmogram-0.143.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.143.0-x86_64-demo-unsigned.hap)：11,152,570 字节，SHA-256 `b884e8ea39d23533cb972d6484fff7315a61f31d044c7c5bac617f19522e56c0`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.143.0-x86_64-tdlib-unsigned.hap)：49,745,178 字节，SHA-256 `42333a901ec4df6d3a55fced7e31fa5ca786bc609f2cc786d4b5a646b322d831`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.143.0-arm64-unsigned.hap)：47,622,653 字节，SHA-256 `70309440671f6133d42827fb1c1624f21bc1b120fc2157efcb2f851d6937c9c1`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.142.0，原始GIF有界原生预览

2026-11-02：1991 核心、460 处 TL 核对、双架构 SDK/HAP/ELF 与 57 项本包原生检查通过。见 [范围](GIF_PREVIEW.md)、[总报告](../dist/runtime-tests/Harmogram-0.142.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.142.0-x86_64-demo-unsigned.hap)：11,134,303 字节，SHA-256 `a640645be7d753888e4484eaa95ef3c3397f2f1f281f1ada12dcca3248b8bd54`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.142.0-x86_64-tdlib-unsigned.hap)：49,726,911 字节，SHA-256 `ffd386bd0116a85ecfb8b2d92a86d1647d1e31e94c2e15ae3326721913aec53f`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.142.0-arm64-unsigned.hap)：47,604,390 字节，SHA-256 `1b39e835a5e0399ab8c32c4db4ad5ca195370186108bfd59bd48d1e67815d710`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.141.0，入站动图与保存的动图目录

2026-11-02：1969 核心、460 处 TL 核对、双架构 SDK/HAP/ELF 与 56 项本包原生检查通过。见 [范围](ANIMATIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.141.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.141.0-x86_64-demo-unsigned.hap)：11,052,256 字节，SHA-256 `1cd90e848f2dcaf58ee89f93a48239ba0ff672694b023953d6d6ed2549ba7a75`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.141.0-x86_64-tdlib-unsigned.hap)：49,644,864 字节，SHA-256 `1be95ec769424c8c7fc00ff3aa69204aa433e464f21692b737396611622c6ac3`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.141.0-arm64-unsigned.hap)：47,522,343 字节，SHA-256 `177b75c284651d25cd8f06f7ec5ff1df64fd238b620d44c36ebd97b93d738dc9`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.140.0，共享邀请链接关联会话编辑

2026-11-02：1931 核心、455 处 TL 核对、双架构 SDK/HAP/ELF 与 59 项本包原生检查通过。见 [范围](FOLDER_INVITE_ASSOCIATIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.140.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.140.0-x86_64-demo-unsigned.hap)：10,951,017 字节，SHA-256 `00fe40a77f0ef8f75f480dfda373fcc24bd2ec83c691e2e224073f8fea84e488`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.140.0-x86_64-tdlib-unsigned.hap)：49,543,621 字节，SHA-256 `1bdc0cf50de3d0073091d4aff74e232662af8058ec46c4a0a1a9e2015c614a0f`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.140.0-arm64-unsigned.hap)：47,421,100 字节，SHA-256 `30e64f93e6f706380b9acb9ce60905418b9603b1af0440e5eb361f59d8757c0c`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.139.0，已有共享文件夹创建邀请链接

2026-10-29：1901 核心、451 处 TL 核对、双架构 SDK/HAP/ELF 与 59 项本包原生检查通过。见 [范围](FOLDER_INVITE_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.139.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.139.0-x86_64-demo-unsigned.hap)：10,840,434 字节，SHA-256 `0db2ccb0e34b146ccff103b3266fa817f3c208f408363f108f92c51e930f2825`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.139.0-x86_64-tdlib-unsigned.hap)：49,433,038 字节，SHA-256 `219ea9e6b70159f3d43acf75b1c1c07ee663804731edaf58870d42e57a63ec0e`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.139.0-arm64-unsigned.hap)：47,310,521 字节，SHA-256 `e561a83740e081decade77a1a45b6cd5dbfcc4d3a92780079462f93b797bea30`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.138.0，共享邀请链接独立撤销

2026-10-29：1869 核心、446 处 TL 核对、双架构 SDK/HAP/ELF 与 55 项本包原生检查通过。见 [范围](FOLDER_INVITE_REVOCATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.138.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.138.0-x86_64-demo-unsigned.hap)：10,734,253 字节，SHA-256 `f5b1b08c90fbdd57648af02172606870ad33b653f26427b7c8fda08f69c14dbc`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.138.0-x86_64-tdlib-unsigned.hap)：49,326,857 字节，SHA-256 `4ae2317384febd4cc768b28ace832ee0e1cf34b56c9c8b8e36cb658f28d93e70`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.138.0-arm64-unsigned.hap)：47,204,340 字节，SHA-256 `2901955e1293a8aa51a3292e4d56818cffaa66d71d1855effeae142dc2c0f540`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.137.0，共享邀请链接名称编辑

2026-10-25：1844 核心、445 处 TL 核对、双架构 SDK/HAP/ELF 与 54 项本包原生检查通过。见 [范围](FOLDER_INVITE_RENAMING.md)、[总报告](../dist/runtime-tests/Harmogram-0.137.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.137.0-x86_64-demo-unsigned.hap)：10,655,055 字节，SHA-256 `bd72bc156b1591f3b8f7055cb951bb9397ffb63ab10fad7a1d689cbc8c785a61`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.137.0-x86_64-tdlib-unsigned.hap)：49,247,659 字节，SHA-256 `47cab87853d09f950a830508386df41f2e13a540741b0d19094d81f431f0100c`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.137.0-arm64-unsigned.hap)：47,125,138 字节，SHA-256 `b98bfb96dc772a9e9a9946f78824372318f561543053b9cd8d2195ea1eba4985`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.136.0，文件夹核对页与邀请条目绑定

2026-10-25：1823 核心、442 处 TL 核对、双架构 SDK/HAP/ELF 与 54 项本包原生检查通过。见 [范围](FOLDER_UI_REFINEMENTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.136.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.136.0-x86_64-demo-unsigned.hap)：10,566,192 字节，SHA-256 `684e3fe3ea39f8c7f4905492080def695788fcd1e2834d6bb5c9318c3866b193`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.136.0-x86_64-tdlib-unsigned.hap)：49,158,796 字节，SHA-256 `32d71c8feff74f6a81509e7246d5e351cc9a95ac506e35f52bdcf92ce085f067`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.136.0-arm64-unsigned.hap)：47,036,275 字节，SHA-256 `dc6f737697770d1c6e7f4d24483f83107b596491c31ec42a887e8bea6d0f7857`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.135.0，共享文件夹邀请链接只读目录

2026-10-25：1822 核心、442 处 TL 核对、双架构 SDK/HAP/ELF 与 53 项本包原生检查通过。见 [范围](FOLDER_INVITE_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.135.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.135.0-x86_64-demo-unsigned.hap)：10,565,543 字节，SHA-256 `59b2037606ce94a3207bbfc4c29fd82432622a48aed22b3682da132ded5660dd`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.135.0-x86_64-tdlib-unsigned.hap)：49,158,147 字节，SHA-256 `c74dee4da2d68fdfd018f5df36b8d923dcaf18c7313e6e390d57638d48a97e7e`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.135.0-arm64-unsigned.hap)：47,035,630 字节，SHA-256 `a719a7d69e5aa17c923e77c4a3b30999cb2d80828299c820ca41b4b250ecd4d7`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.134.0，固定名单新增会话与选择器

2026-10-25：1802 核心、435 处 TL 核对、双架构 SDK/HAP/ELF 与 65 项本包原生检查通过。见 [范围](FOLDER_FIXED_ADDING.md)、[总报告](../dist/runtime-tests/Harmogram-0.134.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.134.0-x86_64-demo-unsigned.hap)：10,463,260 字节，SHA-256 `56add846bca0d4917619470b7a16a5b47808c4ce68061316dfc35e2c45f34abd`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.134.0-x86_64-tdlib-unsigned.hap)：49,055,864 字节，SHA-256 `d1391346e5ed5705e66e05d0caaa18998a663303163944552e1554d598268a31`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.134.0-arm64-unsigned.hap)：46,933,347 字节，SHA-256 `76236d68218a9a5113db5d1c054ee0de50283d8cb17aaaf10840446359177fec`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.133.0，初始化失败恢复与登录回归

2026-10-25：1776 核心、427 处 TL 核对、双架构 SDK/HAP/ELF 与 54 项本包原生检查通过。见 [范围](LOGIN_PARAMETERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.133.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.133.0-x86_64-demo-unsigned.hap)：10,329,855 字节，SHA-256 `5bbed439f24f68e0a31db780fec662fb9f6b42500bffb31894030771d80e3202`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.133.0-x86_64-tdlib-unsigned.hap)：48,922,459 字节，SHA-256 `66fffe3d600bcb9627d05d6277c0073f05a2db8c94ed7205e00bb9d4c8dbca3a`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.133.0-arm64-unsigned.hap)：46,799,942 字节，SHA-256 `bd8e90e97294200a99cea48887bd6141e4acfb4d2221470d16b343408f0bd214`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.132.0，登录前本地准备与参数保护

2026-10-24：1749 核心、426 处 TL 核对、双架构 SDK/HAP/ELF 与 51 项本包原生检查通过。见 [范围](LOGIN_PREPARATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.132.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.132.0-x86_64-demo-unsigned.hap)：10,296,814 字节，SHA-256 `af689688e0e185a82a655e08a51948def5b32f9068269bb43376aac163540dd4`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.132.0-x86_64-tdlib-unsigned.hap)：48,889,418 字节，SHA-256 `a52fe996b356948cff639e600a180a9eed7f0d2aafd0314a85ecf0209f1c1635`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.132.0-arm64-unsigned.hap)：46,766,901 字节，SHA-256 `35ab2b45622fef2cad83b058b943d439c24e6521c96559566100c846a5ac7b9a`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.131.0，同版本验收与源码安装包绑定

2026-10-24：1730 核心、426 处 TL 核对、双架构 SDK/HAP/ELF 与 137 项本包原生检查通过。见 [范围](RELEASE_0.131_VALIDATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.131.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.131.0-x86_64-demo-unsigned.hap)：10,283,412 字节，SHA-256 `279a6c3c8aeb8b9ada415154a9086f641b424febff35fe4b0171c1cfc4ed2c7c`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.131.0-x86_64-tdlib-unsigned.hap)：48,876,016 字节，SHA-256 `e00260cefc6614bf303435e12360903f77e95e0bed867d6e6ef791e28dda49e0`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.131.0-arm64-unsigned.hap)：46,753,499 字节，SHA-256 `532415603334f5ed4926ee021111cc2b039ca43a5bb3f1c96a6969045ccedd93`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.128.0，固定置顶完整顺序与单次核对

2026-10-23：1711 核心、426 处 TL 核对、双架构 SDK/HAP/ELF 与 59 项本包原生检查通过。见 [范围](FOLDER_PIN_ORDERING.md)、[总报告](../dist/runtime-tests/Harmogram-0.128.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.128.0-x86_64-demo-unsigned.hap)：10,275,856 字节，SHA-256 `65b175271ddc6a590f6d3e9a16ab501ca9716cbb23743a57bd1762811e9ac25f`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.128.0-x86_64-tdlib-unsigned.hap)：48,868,460 字节，SHA-256 `f8e30324489a34fbe2d615e8143149536b5671b28f866aaec45d8a85ea666151`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.128.0-arm64-unsigned.hap)：46,745,939 字节，SHA-256 `70a479e1e02ef4edfac956e24cff7ddd23232095775fa88dfb58cc6b6fc0b5ec`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.127.0，固定名单单项编辑与独立确认

2026-10-23：1702 核心、426 处 TL 核对、双架构 SDK/HAP/ELF 与 85 项本包原生检查通过。见 [范围](FOLDER_FIXED_EDITING.md)、[总报告](../dist/runtime-tests/Harmogram-0.127.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.127.0-x86_64-demo-unsigned.hap)：10,261,160 字节，SHA-256 `4a2a5f20a62942f543cfc93f6744425a8cda49c7a61088ed180ab49fc993685c`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.127.0-x86_64-tdlib-unsigned.hap)：48,853,764 字节，SHA-256 `1558461360703f408d7ffd84257a97d523108ef48410761cff70273806837e39`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.127.0-arm64-unsigned.hap)：46,731,243 字节，SHA-256 `8d4b84679fe7a5b41e2af1936836b77135fe26af7c53a80fe6b9b465bfd1aef9`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.126.0，文件夹固定名单浏览与来源筛选

2026-10-22：1670 核心、419 处 TL 核对、双架构 SDK/HAP/ELF 与 96 项本包原生检查通过。见 [范围](FOLDER_FIXED_LISTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.126.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.126.0-x86_64-demo-unsigned.hap)：10,144,765 字节，SHA-256 `377a7e550b1dcd821c2932049082afabf2cda03f1af3807b725d7dc7384f1b97`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.126.0-x86_64-tdlib-unsigned.hap)：48,737,369 字节，SHA-256 `e503ca8b6b44ed00459e03dea8ad48d160cbd90da468f3e9340b8332db58ec64`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.126.0-arm64-unsigned.hap)：46,614,852 字节，SHA-256 `dc85ecffe103dcf9edf62da3843dd8b15c1e3ffbeaa0ff41b4d8fc50bfceaaba`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.125.0，定时创建自定义日期与草稿事件作用域

2026-10-22：1648 核心、414 处 TL 核对、双架构 SDK/HAP/ELF 与 102 项本包原生检查通过。见 [范围](SCHEDULED_CREATE_CUSTOM_TIME.md)、[总报告](../dist/runtime-tests/Harmogram-0.125.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.125.0-x86_64-demo-unsigned.hap)：10,048,734 字节，SHA-256 `1cbf202ee06e56f11e889e96c96dbc05b6f81c913389cb3112c97c5d9d648ba1`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.125.0-x86_64-tdlib-unsigned.hap)：48,641,338 字节，SHA-256 `a4f404e92d515d00d6b213fb689b3b695e6320aee761d7f68b96a47403b6a3c5`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.125.0-arm64-unsigned.hap)：46,518,817 字节，SHA-256 `9d8f8b9451641ad0f5068679e5311ebd71dd5784e0d92a195abd7c2e5de3ab05`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.124.0，普通群独立定时文字创建与未知结果恢复

2026-10-22：1638 核心、414 处 TL 核对、双架构 SDK/HAP/ELF 与 119 项本包原生检查通过。见 [范围](SCHEDULED_TEXT_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.124.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.124.0-x86_64-demo-unsigned.hap)：9,992,827 字节，SHA-256 `ce1118416f6dcaca321334d2bfc7b9de741ab04c280f1ff7e1ef75ce9ce5d70d`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.124.0-x86_64-tdlib-unsigned.hap)：48,585,431 字节，SHA-256 `f2385f100e40d761da1fd444dbd04ebd808570828872d2af90f294c3219b51b5`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.124.0-arm64-unsigned.hap)：46,462,914 字节，SHA-256 `215074c068e3983bd7b8a0a4613611de2f4c0d4cbb6cd1007c50ada094293e9d`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.123.0，定时文字提交保护与独立ASSET诊断

2026-10-22：1586 核心、397 处 TL 核对、双架构 SDK/HAP/ELF 与 65 项本包原生检查通过。见 [范围](SCHEDULED_SUBMISSION_STORAGE.md)、[总报告](../dist/runtime-tests/Harmogram-0.123.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.123.0-x86_64-demo-unsigned.hap)：9,813,718 字节，SHA-256 `a01c4d440a8d3a4ce79908fa6a06ac019b9d4c2592a67d1e55e4b1b49ff6cf9c`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.123.0-x86_64-tdlib-unsigned.hap)：48,406,322 字节，SHA-256 `19d3e5196bb60ad8c4ad56c9651549ceab79f03fc39d0d47ad4b0d8b81aabc75`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.123.0-arm64-unsigned.hap)：46,283,805 字节，SHA-256 `b4986604e43ec03eff3d096d68df3af799d3c56f4181e7ccb6e7b51c2dee3b43`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.122.0，定时队列状态筛选与组合查询

2026-10-22：1564 核心、397 处 TL 核对、双架构 SDK/HAP/ELF 与 140 项本包原生检查通过。见 [范围](SCHEDULED_STATE_FILTER.md)、[总报告](../dist/runtime-tests/Harmogram-0.122.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.122.0-x86_64-demo-unsigned.hap)：9,754,984 字节，SHA-256 `30796e6f297c48534da38fc0da1940c6bf7215b3ca0ce36201a7e0043db607bb`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.122.0-x86_64-tdlib-unsigned.hap)：48,347,588 字节，SHA-256 `013521010a302af230a2aeab8d42e95bc2c61d4e7253c6c4051d24c0f0e20968`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.122.0-arm64-unsigned.hap)：46,225,071 字节，SHA-256 `00e143a451871a5173abde1d5a191d0539beb50ef05060f7769acb088865dcc5`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.121.0，原生日期时间选择与页底固定操作

2026-10-22：1558 核心、397 处 TL 核对、双架构 SDK/HAP/ELF 与 122 项本包原生检查通过。见 [范围](SCHEDULED_CUSTOM_TIME.md)、[总报告](../dist/runtime-tests/Harmogram-0.121.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.121.0-x86_64-demo-unsigned.hap)：9,746,344 字节，SHA-256 `1615b463e16d4dc5745ecd73b53aa7876d47223c3fb753fbae7ac4f3d74537e1`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.121.0-x86_64-tdlib-unsigned.hap)：48,338,948 字节，SHA-256 `5409ad922f3a28fdb29eedf5164355514f378a574c35d233232ec56e07bd0044`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.121.0-arm64-unsigned.hap)：46,216,431 字节，SHA-256 `ad601e8a16508137be9aeb5e9343c718bd4ea674c81d44f3f6e3a3d7839ce5a1`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.118.0，现有定时文字改期与精确新消息身份回读

2026-10-22：1544 核心、397 处 TL 核对、双架构 SDK/HAP/ELF 与 104 项本包原生检查通过。见 [范围](SCHEDULED_RESCHEDULING.md)、[总报告](../dist/runtime-tests/Harmogram-0.118.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.118.0-x86_64-demo-unsigned.hap)：9,704,182 字节，SHA-256 `29518b94a7275c1ef604e8d6ad5ecea76cebcf6b10afccbcca0a638893366a56`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.118.0-x86_64-tdlib-unsigned.hap)：48,296,786 字节，SHA-256 `dd64c4b1ef593f3163dfe0409b59ea08b18d6c932ab8376f4406203407025d06`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.118.0-arm64-unsigned.hap)：46,174,265 字节，SHA-256 `85be4d383924fd4d95e79363565ee5a82286562426968401ff812d4db77ad068`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.117.0，文件夹排序与主聊天列表位置确认

2026-10-22：1515 核心、388 处 TL 核对、双架构 SDK/HAP/ELF 与 164 项本包原生检查通过。见 [范围](FOLDER_ORDERING.md)、[总报告](../dist/runtime-tests/Harmogram-0.117.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.117.0-x86_64-demo-unsigned.hap)：9,587,686 字节，SHA-256 `21827ffe92184753788335c7acdf6b0a015b44ee5ce721b049effd58fe503e2e`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.117.0-x86_64-tdlib-unsigned.hap)：48,180,290 字节，SHA-256 `142322533f8891d24c8f1a1d651951f13d3aabb365444efc3d752dc8d4360b16`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.117.0-arm64-unsigned.hap)：46,057,769 字节，SHA-256 `15e2d6a301c21a5a86f068c29369f8349d2488b6680a1d32f894cd2c0dff0069`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.116.0，独立类型范围编辑与成员刷新

2026-10-22：1493 核心、385 处 TL 核对、双架构 SDK/HAP/ELF 与 145 项本包原生检查通过。见 [范围](FOLDER_TYPE_RULES.md)、[总报告](../dist/runtime-tests/Harmogram-0.116.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.116.0-x86_64-demo-unsigned.hap)：9,497,763 字节，SHA-256 `960ecd974059f588ff7ed4e1c89adf38c655716ff8fa6f9809908d943f8885b3`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.116.0-x86_64-tdlib-unsigned.hap)：48,090,367 字节，SHA-256 `8d7df458633135dbc1a1276f97381658287209593bb7859ee33567cf0e7f8055`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.116.0-arm64-unsigned.hap)：45,967,846 字节，SHA-256 `03cc869fac6c9301c035c1d9b9afac8b444017dc845aad3a4bdbce2967a24ac1`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.115.0，仅移除文件夹与独立范围确认

2026-10-22：1468 核心、381 处 TL 核对、双架构 SDK/HAP/ELF 与 127 项本包原生检查通过。见 [范围](FOLDER_DELETION.md)、[总报告](../dist/runtime-tests/Harmogram-0.115.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.115.0-x86_64-demo-unsigned.hap)：9,396,040 字节，SHA-256 `1889acf020529bcd784fb6f91a970e15c87b35d86d57270a1035be9c06410102`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.115.0-x86_64-tdlib-unsigned.hap)：47,988,644 字节，SHA-256 `e106234b5ddae726839d41eae621e0ec2364b3dbbfedd88a3dbc9e0bafac2616`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.115.0-arm64-unsigned.hap)：45,866,127 字节，SHA-256 `3bab4a4b0c797568dec5e378603f5985248f82b14af1d45249d92548866c0127`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.114.0，文件夹状态规则编辑与操作栏整理

2026-10-22：1448 核心、378 处 TL 核对、双架构 SDK/HAP/ELF 与 109 项本包原生检查通过。见 [范围](FOLDER_STATE_RULES.md)、[总报告](../dist/runtime-tests/Harmogram-0.114.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.114.0-x86_64-demo-unsigned.hap)：9,316,933 字节，SHA-256 `406f08bea53179f97b95299d9a4bfc13395c1ba84a5b50965dd73db15dce73a6`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.114.0-x86_64-tdlib-unsigned.hap)：47,909,537 字节，SHA-256 `200032ec0e7a0cfed59efea7dc989191113ebd39d6cab1cef63a431613b9aaf8`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.114.0-arm64-unsigned.hap)：45,787,016 字节，SHA-256 `71b277fa50f44b76e9fc5fcc0ed9829abe7331ccc75e3d39709b11dfa007e610`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.113.0，聊天文件夹创建与未知结果恢复

2026-10-22：1427 核心、374 处 TL 核对、双架构 SDK/HAP/ELF 与 108 项本包原生检查通过。见 [范围](FOLDER_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.113.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.113.0-x86_64-demo-unsigned.hap)：9,216,594 字节，SHA-256 `ae6be4756118856c93194e6b6b53865682cc29416eb9a21e12ccde302884723b`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.113.0-x86_64-tdlib-unsigned.hap)：47,809,198 字节，SHA-256 `dbf68e8ad0705458d519401e79f8e85704c02b759ee02230d6ea3f3314c673c2`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.113.0-arm64-unsigned.hap)：45,686,677 字节，SHA-256 `f801d331e489be261728bc969d0c56bbe4541171f81d6c8e17997eae0fa1a04d`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.112.0，文件夹创建最小提交保护与独立存储诊断

2026-10-22：1394 核心、366 处 TL 核对、双架构 SDK/HAP/ELF 与 77 项本包原生检查通过。见 [范围](FOLDER_SUBMISSION_STORAGE.md)、[总报告](../dist/runtime-tests/Harmogram-0.112.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.112.0-x86_64-demo-unsigned.hap)：9,080,436 字节，SHA-256 `8b57964d57b6cca031c8baf0657433fbaa0e89dc5a1be2508d5d128589096797`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.112.0-x86_64-tdlib-unsigned.hap)：47,673,040 字节，SHA-256 `d7e72785d62f95516ab6c5d6cbc985f48ecd71a0fadfefebe53313820b82da52`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.112.0-arm64-unsigned.hap)：45,550,519 字节，SHA-256 `2955155c8055a1a250ba97b59c28ec4e380f796e468d7df50ea26368e6b39a4a`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.111.0，定时预览本地筛选与错误提示整理

2026-10-22：1370 核心、366 处 TL 核对、双架构 SDK/HAP/ELF 与 72 项本包原生检查通过。见 [范围](SCHEDULED_FILTER.md)、[总报告](../dist/runtime-tests/Harmogram-0.111.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.111.0-x86_64-demo-unsigned.hap)：9,025,973 字节，SHA-256 `b2fe88b602753b6d6893cbf87ab87b627b1cb1b9a58d67eeddf60587a30f49db`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.111.0-x86_64-tdlib-unsigned.hap)：47,618,577 字节，SHA-256 `695a2596390b03de0827c20e46bd29339b1021e29bd9bd409c1fb72b67e02b4f`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.111.0-arm64-unsigned.hap)：45,496,056 字节，SHA-256 `d590ed7caf81b17b16b8500200f5949a9c08bbc015a6f330673297f1634fff9e`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.110.0，文件夹重命名确认与完整规则回读

2026-10-22：1370 核心、366 处 TL 核对、双架构 SDK/HAP/ELF 与 78 项本包原生检查通过。见 [范围](FOLDER_RENAME.md)、[总报告](../dist/runtime-tests/Harmogram-0.110.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.110.0-x86_64-demo-unsigned.hap)：9,013,361 字节，SHA-256 `428dc2b074b42626f0080ceeec054b99a3b871c09bf47ed00ad1c81506b4325b`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.110.0-x86_64-tdlib-unsigned.hap)：47,605,965 字节，SHA-256 `e53def1b2b34e5f37b5606e7121e0950c98e698e5006a96daa163b51e7bbfe38`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.110.0-arm64-unsigned.hap)：45,483,444 字节，SHA-256 `b8c64571a382ac48892aedfc60e08f39e83b70609dcf45aeef1b5c66fdb17188`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.109.0，定时队列与取消页保护交接

2026-10-22：1349 核心、355 处 TL 核对、双架构 SDK/HAP/ELF 与 73 项本包原生检查通过。见 [范围](SCHEDULED_PRIVACY_HANDOFF.md)、[总报告](../dist/runtime-tests/Harmogram-0.109.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.109.0-x86_64-demo-unsigned.hap)：8,916,623 字节，SHA-256 `fee7dfa6adba79e2f3082ad1ac45b068f62d9ea4a8ffd672f72a12f85ed328bb`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.109.0-x86_64-tdlib-unsigned.hap)：47,509,227 字节，SHA-256 `7633f54a6685f9871089934f4d956d9ddfcfc597fb273d0be9f08a580108b666`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.109.0-arm64-unsigned.hap)：45,386,710 字节，SHA-256 `3cee489982e8843c547373cd3b0f3b445284d6de9f5a00427df33195fbc3c0d7`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.105.0，普通回执确认边界

2026-10-22：1298 核心、346 处 TL 核对、双架构 SDK/HAP/ELF 与 66 项本包原生检查通过。见 [范围](ORDINARY_RECEIPTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.105.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.105.0-x86_64-demo-unsigned.hap)：8,757,354 字节，SHA-256 `980c420cea81c641cd9503a8e02f6f7f66b2582a7174d4ea2b73f3e8b2057d37`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.105.0-x86_64-tdlib-unsigned.hap)：47,349,958 字节，SHA-256 `8fd443b95bc1ff3dd7d87f1a80b5f77b71ae4b40cc6f5b76cb2a961c0b623c22`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.105.0-arm64-unsigned.hap)：45,227,437 字节，SHA-256 `e51904040c30d0dd224e15b536a9961756adf148cdd4b19c75b7441564a91900`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.104.0，普通消息与定时流隔离

2026-10-21：1279 核心、346 处 TL 核对、双架构 SDK/HAP/ELF 与 63 项本包原生检查通过。见 [范围](SCHEDULED_ISOLATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.104.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.104.0-x86_64-demo-unsigned.hap)：8,754,350 字节，SHA-256 `764e1b6fea1e8c5950a912895ca211979410616461ab2507dcc0d39937081af2`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.104.0-x86_64-tdlib-unsigned.hap)：47,346,954 字节，SHA-256 `dde75ec7e7e119397da734cbb351c422fbcfadc0b11151fc5837d1dffde10b99`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.104.0-arm64-unsigned.hap)：45,224,433 字节，SHA-256 `aa534255662e1da8c3fb9c0bf1a2ebad5d9baaee38ba1d61261f3aad0d2ced71`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.103.0，只读文件夹规则说明

2026-10-21：1260 核心、346 处 TL 核对、双架构 SDK/HAP/ELF 与 55 项本包原生检查通过。见 [范围](FOLDER_RULES.md)、[总报告](../dist/runtime-tests/Harmogram-0.103.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.103.0-x86_64-demo-unsigned.hap)：8,744,656 字节，SHA-256 `9e1a4725dcd3d7268a80fe26613d22b07f3bec4dc08084d76539ea89c0605b4a`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.103.0-x86_64-tdlib-unsigned.hap)：47,337,260 字节，SHA-256 `12b8a5577ccfe65a7bd061307f84fa688bbd295a46c7b72c7c673c40b8aff6f6`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.103.0-arm64-unsigned.hap)：45,214,739 字节，SHA-256 `6de9c700c870945b3e6cdee1575557313b6586fa07d7a22db8c6b71724cc4f6c`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.102.0，返回原文件夹与筛选恢复

2026-10-21：1247 核心、346 处 TL 核对、双架构 SDK/HAP/ELF 与 58 项本包原生检查通过。见 [范围](FOLDER_RETURN.md)、[总报告](../dist/runtime-tests/Harmogram-0.102.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.102.0-x86_64-demo-unsigned.hap)：8,725,947 字节，SHA-256 `8fbdae826d6f2e9745d042edaa05784de10ba964bf7f9a13e39c1425fd3fd57a`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.102.0-x86_64-tdlib-unsigned.hap)：47,318,551 字节，SHA-256 `62b4d3cce87125f3197de97debfd0af2005d41337c53b0847f5a208de518a503`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.102.0-arm64-unsigned.hap)：45,196,030 字节，SHA-256 `f1697c2b62b34c8bba2a5117368f8ebb5171c8332df1bde44e8c23aea8668265`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.101.0，文件夹本地筛选与圆角卡片

2026-10-21：1239 核心、346 处 TL 核对、双架构 SDK/HAP/ELF 与 58 项本包原生检查通过。见 [范围](FOLDER_FILTER.md)、[总报告](../dist/runtime-tests/Harmogram-0.101.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.101.0-x86_64-demo-unsigned.hap)：8,711,116 字节，SHA-256 `f83c8ef8dc88218bb8d764dff8723bc989a5b4cef14c8c5b6e5552715128d0fb`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.101.0-x86_64-tdlib-unsigned.hap)：47,303,720 字节，SHA-256 `c2f785d594b3d3d4d2cd9c0f61fb26a24cafd9e1f5979b7c4a9e36787703e042`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.101.0-arm64-unsigned.hap)：45,181,203 字节，SHA-256 `f7117c151bb0087785308d0354e2570065325ca5c3e324d7d6e539293570b62c`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.100.0，只读聊天文件夹与独立成员浏览

2026-10-21：1239 核心、346 处 TL 核对、双架构 SDK/HAP/ELF 与 59 项本包原生检查通过。见 [范围](CHAT_FOLDERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.100.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.100.0-x86_64-demo-unsigned.hap)：8,697,589 字节，SHA-256 `a22bdad0333019893639d0dfd6ff9abe22f4ffbca020cdf5a02b2e0f2f17b2c5`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.100.0-x86_64-tdlib-unsigned.hap)：47,290,193 字节，SHA-256 `3a55a7f40ff5a99f39d09bf9e6eb26f1c8dd1a57c462e2b3c237375067487759`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.100.0-arm64-unsigned.hap)：45,167,676 字节，SHA-256 `2c93ffd004296756bfdd8dae84f0a6b659321b70199a043e73cb027426156c1f`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.99.0，作者可选改票与撤回的测验

2026-10-21：1208 核心、338 处 TL 核对、双架构 SDK/HAP/ELF 与 71 项本包原生检查通过。见 [范围](REVOTABLE_QUIZ.md)、[总报告](../dist/runtime-tests/Harmogram-0.99.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.99.0-x86_64-demo-unsigned.hap)：8,577,758 字节，SHA-256 `e6428c3564cd987bfa162719b3b11c667b9585872d184b5228216b21a716a141`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.99.0-x86_64-tdlib-unsigned.hap)：47,170,362 字节，SHA-256 `2af04034b7ee6ca1a27ceda05a134dae185d30fc9530138e67ea67871e693bdd`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.99.0-arm64-unsigned.hap)：45,047,841 字节，SHA-256 `1ad3541772b2d247d5b60435a0354962f1f5715cdd879b821d5cb5723b6b3502`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.98.0，待核对提交与测验状态界面优化

2026-10-21：1191 核心、338 处 TL 核对、双架构 SDK/HAP/ELF 与 72 项本包原生检查通过。见 [范围](POLL_STATUS_UI.md)、[总报告](../dist/runtime-tests/Harmogram-0.98.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.98.0-x86_64-demo-unsigned.hap)：8,576,459 字节，SHA-256 `52ba5f222f30f628eaa1aa5e1b4e543aaf02109db5f8370ec913e7c2de1bef08`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.98.0-x86_64-tdlib-unsigned.hap)：47,169,063 字节，SHA-256 `5b0f52948d071234126c83c0ff7a703e22a935670af13f865fddbcb8db0e9830`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.98.0-arm64-unsigned.hap)：45,046,542 字节，SHA-256 `a956eb4fb73305978134d4e3e83872de3103a8402894f405fb065bfef6efbe4a`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.97.0，投票提交保护与正常进程重启恢复

2026-10-21：1191 核心、338 处 TL 核对、双架构 SDK/HAP/ELF 与 88 项本包原生检查通过。见 [范围](POLL_SUBMISSION_RECOVERY.md)、[总报告](../dist/runtime-tests/Harmogram-0.97.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.97.0-x86_64-demo-unsigned.hap)：8,570,577 字节，SHA-256 `df73081450465a0f8164a65eaad4991003c0e85a2968ea2cd0759d9a3dbb00c8`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.97.0-x86_64-tdlib-unsigned.hap)：47,163,181 字节，SHA-256 `360398fd1a8431f222bb8a9298749d8f409c0e2918da9999b5ae8790dd7ea0b5`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.97.0-arm64-unsigned.hap)：45,040,660 字节，SHA-256 `a4966108502a1e79aeabde3546c621f4ea16453bd20a835ecfd80bfd4af8adf9`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.96.0，原生提交保护存储与正常进程重启诊断

2026-10-21：1169 核心、337 处 TL 核对、双架构 SDK/HAP/ELF 与 79 项本包原生检查通过。见 [范围](POLL_SUBMISSION_STORAGE.md)、[总报告](../dist/runtime-tests/Harmogram-0.96.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.96.0-x86_64-demo-unsigned.hap)：8,554,895 字节，SHA-256 `b2997ac2f21d094604f68bcffe38a850a7dad9375e48d4ad401eefe49627b36f`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.96.0-x86_64-tdlib-unsigned.hap)：47,147,499 字节，SHA-256 `039bfe7068ee00495f0ee5c19f7f322be90f5d1d77bd6177a9df496db209c92a`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.96.0-arm64-unsigned.hap)：45,024,982 字节，SHA-256 `96945f2e0e5a7fd85adbc68acdc31e2c63e6fb7b87a7d67ee865f94ccedd261f`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.95.0，多正确答案测验创建与作答

2026-10-21：1144 核心、337 处 TL 核对、双架构 SDK/HAP/ELF 与 99 项本包原生检查通过。见 [范围](MULTIPLE_QUIZ.md)、[总报告](../dist/runtime-tests/Harmogram-0.95.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.95.0-x86_64-demo-unsigned.hap)：8,499,090 字节，SHA-256 `4a584114a54bc80bff4ac269950d77bae7f896ec20fc8bc278f6059e7c161003`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.95.0-x86_64-tdlib-unsigned.hap)：47,091,694 字节，SHA-256 `105588f03a411b191b6bf8865ddb6a0a0cf43710fbb609e60642b74317cb7dff`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.95.0-arm64-unsigned.hap)：44,969,177 字节，SHA-256 `163cff86417af40a9b8bfdbebd3fd586770ebaf7ba503f3eaa9cec193bfe4eab`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.94.0，参与者资料与清晰时间显示

2026-10-21：1128 核心、337 处 TL 核对、双架构 SDK/HAP/ELF 与 83 项本包原生检查通过。见 [范围](POLL_VOTER_PROFILES.md)、[总报告](../dist/runtime-tests/Harmogram-0.94.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.94.0-x86_64-demo-unsigned.hap)：8,491,338 字节，SHA-256 `bb318865a73201853991f5acbb33b0d81e8e8e3cc8d6e0d834f5b7a81a98a4aa`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.94.0-x86_64-tdlib-unsigned.hap)：47,083,942 字节，SHA-256 `3dade6d0919e94806ef054d9c4af9eaecd6f222e5837db96a3978b8cbffcb4c0`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.94.0-arm64-unsigned.hap)：44,961,421 字节，SHA-256 `20defc2701da208b57a1391a3669b9967827d9eb197ceebc641a99b2752fafee`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.93.0，单选测验创建与正确答案核对

2026-10-21：1118 核心、337 处 TL 核对、双架构 SDK/HAP/ELF 与 87 项本包原生检查通过。见 [范围](POLL_QUIZ_CREATION.md)、[总报告](../dist/runtime-tests/Harmogram-0.93.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.93.0-x86_64-demo-unsigned.hap)：8,480,516 字节，SHA-256 `b6e31150f03a99cbe0c73ff4a47f48d7f7c9770cbd05cbd78370e0421d978c56`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.93.0-x86_64-tdlib-unsigned.hap)：47,073,120 字节，SHA-256 `a390dd0520efb888ff981b6af71f4b5145b3226e926e78e4de857c34ef74c642`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.93.0-arm64-unsigned.hap)：44,950,599 字节，SHA-256 `9148922a560ee46dbb8790057ab812056b36e89d319190cc35e2cf68341a22de`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.92.0，清晰格式状态与有界长预览

2026-10-21：1100 核心、334 处 TL 核对、双架构 SDK/HAP/ELF 与 78 项本包原生检查通过。见 [范围](COMPOSER_FORMAT_LAYOUT.md)、[总报告](../dist/runtime-tests/Harmogram-0.92.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.92.0-x86_64-demo-unsigned.hap)：8,456,610 字节，SHA-256 `b22f31cfa156f8121086adbb2668766f0857723168a24beee2d1f23c5921141f`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.92.0-x86_64-tdlib-unsigned.hap)：47,049,214 字节，SHA-256 `c6bf2182ba5a657a4d885f37f42f8d4ce575cd62e0a687a8b8ccbaf1d0b64f26`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.92.0-arm64-unsigned.hap)：44,926,697 字节，SHA-256 `44f9e87a5479a67e854f595a16a35194cb5637fb870246c1490a48158cdd4bbd`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.91.0，公开投票参与者与分项名单

2026-10-20：1100 核心、334 处 TL 核对、双架构 SDK/HAP/ELF 与 96 项本包原生检查通过。见 [范围](POLL_VOTERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.91.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.91.0-x86_64-demo-unsigned.hap)：8,444,528 字节，SHA-256 `6d5eef2b12b6d217f92bec71850a721c610938b1ac639305ea98e1bc0b95ac41`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.91.0-x86_64-tdlib-unsigned.hap)：47,037,132 字节，SHA-256 `3f41038fc12a7ca92ea5e88f6df2c88eb20e07bac50ab1a64de72426f47f151a`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.91.0-arm64-unsigned.hap)：44,914,611 字节，SHA-256 `5b96ba0c80745d32aba622623e445b1c058a8888f3205a8288f3210b5c5e955c`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.90.0，可折叠引用编辑与发送

2026-10-20：1078 核心、331 处 TL 核对、双架构 SDK/HAP/ELF 与 84 项本包原生检查通过。见 [范围](EXPANDABLE_QUOTE_AUTHORING.md)、[总报告](../dist/runtime-tests/Harmogram-0.90.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.90.0-x86_64-demo-unsigned.hap)：8,344,988 字节，SHA-256 `bb731efaf1b133ff155aa19b9ab5e95cb84e9d481923fe80b7c12a2ebae79996`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.90.0-x86_64-tdlib-unsigned.hap)：46,937,592 字节，SHA-256 `499b48f69c44b378d52a7ed120863999985a9529b8257b091a9d6783283d9d7b`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.90.0-arm64-unsigned.hap)：44,815,075 字节，SHA-256 `938eafa8a565de1996db499bafb68a0fe8a4673c3a4a16e6c1e67f454d5e39ad`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.89.0，可折叠引用与独立展开状态

2026-10-20：1066 核心、330 处 TL 核对、双架构 SDK/HAP/ELF 与 70 项本包原生检查通过。见 [范围](EXPANDABLE_QUOTES.md)、[总报告](../dist/runtime-tests/Harmogram-0.89.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.89.0-x86_64-demo-unsigned.hap)：8,340,761 字节，SHA-256 `9e0a770ca84aff2f79e330aad2173439153cdf564c430fc9e4f8915bfb11c416`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.89.0-x86_64-tdlib-unsigned.hap)：46,933,365 字节，SHA-256 `79f67ae8db154d8e3d7704fdf9a160425a05a282d7b77d4fbde847aa9f1b53ab`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.89.0-arm64-unsigned.hap)：44,810,848 字节，SHA-256 `924851520527a9f26b7d5c242a9cd490055bb7e3a9cd0c1bff65976290c2f11f`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.88.0，富文本引用与无损混排卡片

2026-10-20：1062 核心、324 处 TL 核对、双架构 SDK/HAP/ELF 与 97 项本包原生检查通过。见 [范围](BLOCK_QUOTE.md)、[总报告](../dist/runtime-tests/Harmogram-0.88.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.88.0-x86_64-demo-unsigned.hap)：8,328,406 字节，SHA-256 `7523af2ac87f7d2020cb6e0bc2173de672dd5fc56a1b031f9f210472625e26b0`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.88.0-x86_64-tdlib-unsigned.hap)：46,921,010 字节，SHA-256 `6d28e7b277ac6aefd2d6e127f06bf5e68e8da5358a535195dda68cd6e5b07440`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.88.0-arm64-unsigned.hap)：44,798,489 字节，SHA-256 `5c878147190d0c559424ef3e8691d59cce8c12c65355f2361ebb7ec8f7694814`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.85.0，拥有权限的投票结束确认

2026-10-20：1006 核心、309 处 TL 核对、双架构 SDK/HAP/ELF 与 63 项本包原生检查通过。见 [范围](POLL_CLOSING.md)、[总报告](../dist/runtime-tests/Harmogram-0.85.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.85.0-x86_64-demo-unsigned.hap)：8,172,669 字节，SHA-256 `bdf0db75149f0210c2951b3726fbe0d3f73622acff68d5544df82b7d8901be77`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.85.0-x86_64-tdlib-unsigned.hap)：46,765,273 字节，SHA-256 `a2f2a929b3c57280ced07f11cdce9f8b69bab8a32376a3fc146c3cac32a2a138`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.85.0-arm64-unsigned.hap)：44,642,756 字节，SHA-256 `d8bb5777723606ec84ac64a45fe043c50811b440d84e0d01490a6b1c5d07bcfd`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.84.0，普通投票确认、改票与撤票

2026-10-20：989 核心、305 处 TL 核对、双架构 SDK/HAP/ELF 与 62 项本包原生检查通过。见 [范围](POLL_VOTING.md)、[总报告](../dist/runtime-tests/Harmogram-0.84.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.84.0-x86_64-demo-unsigned.hap)：8,100,657 字节，SHA-256 `6fee50614a6a0725317da6501ec93cde144ed233e57617704119f29e3cbf0953`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.84.0-x86_64-tdlib-unsigned.hap)：46,693,261 字节，SHA-256 `1e003e7d08579a252cb814654e5e5ad41cd84b61224a518af7a1309ec50ae105`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.84.0-arm64-unsigned.hap)：44,570,744 字节，SHA-256 `c63c3fb0dbda06a88a7d473dcc547eab6b79f6b5a560fe3f686b7194b1632e07`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.83.0，只读投票与测验卡片

2026-10-20：966 核心、302 处 TL 核对、双架构 SDK/HAP/ELF 与 61 项本包原生检查通过。见 [范围](POLL_READONLY.md)、[总报告](../dist/runtime-tests/Harmogram-0.83.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.83.0-x86_64-demo-unsigned.hap)：7,990,854 字节，SHA-256 `ef806731252f2253c6fc13a6d0be083c29b050e12ff87a22cb0e6cbf7fa23a9e`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.83.0-x86_64-tdlib-unsigned.hap)：46,583,458 字节，SHA-256 `ffdefe9c90ca8b61fdab676992b9aa3dd4f2c1ae5af738db5a41046ab4899527`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.83.0-arm64-unsigned.hap)：44,460,941 字节，SHA-256 `b65c0624456166efc80a205a4f4692fe7a32d624aef722b39f91547a94524447`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.82.0，代码块与语言标注

2026-10-20：946 核心、292 处 TL 核对、双架构 SDK/HAP/ELF 与 65 项本包原生检查通过。见 [范围](BLOCK_CODE.md)、[总报告](../dist/runtime-tests/Harmogram-0.82.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.82.0-x86_64-demo-unsigned.hap)：7,920,479 字节，SHA-256 `8660a4bc222293b9eccb7de3bed228920b84c9c1edcaa43e5d335f4b257806bc`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.82.0-x86_64-tdlib-unsigned.hap)：46,513,083 字节，SHA-256 `8ff0e369acf12c3c8a597574352100991ee94a59ee7359bbac78a126b6dd64d2`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.82.0-arm64-unsigned.hap)：44,390,562 字节，SHA-256 `d261e2903f42a1d9c177e447fbd991be986f52cff183ab5931a1b7d4498c6b02`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.81.0，私聊已读时间与格式反馈

2026-10-19：931 核心、289 处 TL 核对、双架构 SDK/HAP/ELF 与 57 项本包原生检查通过。见 [范围](MESSAGE_READ_DATE.md)、[总报告](../dist/runtime-tests/Harmogram-0.81.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.81.0-x86_64-demo-unsigned.hap)：7,873,821 字节，SHA-256 `dc28a8cabc72def8fa1417be81a7482b7b065d7c1b1e05e8e85ec830ccfbee31`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.81.0-x86_64-tdlib-unsigned.hap)：46,466,425 字节，SHA-256 `3dfecb24f79898806a08a4302d2d230e274897c2b33af69094c2a8760f072707`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.81.0-arm64-unsigned.hap)：44,343,904 字节，SHA-256 `84738bb6561ef22ba7f2bee974f668479ffd299bbadacae1991f2d8d80ce18d3`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.80.0，行内等宽代码与格式草稿

2026-10-19：914 核心、287 处 TL 核对、双架构 SDK/HAP/ELF 与 61 项本包原生检查通过。见 [范围](INLINE_CODE.md)、[总报告](../dist/runtime-tests/Harmogram-0.80.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.80.0-x86_64-demo-unsigned.hap)：7,847,974 字节，SHA-256 `fd764222eb419725ab5b018121a280652defcd415c54c2bcdf27168db27820da`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.80.0-x86_64-tdlib-unsigned.hap)：46,440,578 字节，SHA-256 `2f90923ab0df109706e2ee4147133ec98345807ea9e4ada7416a87b638b50197`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.80.0-arm64-unsigned.hap)：44,318,057 字节，SHA-256 `cfb73a44ab90a1c56a7e5b0e60e431dc469acb0a58349bdac8086141e4616435`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.79.0，转发选项、语音方向与同文件队列

2026-10-19：906 核心、285 处 TL 核对、双架构 SDK/HAP/ELF 与 73 项本包原生检查通过。见 [范围](VOICE_FORWARD_QUEUE.md)、[总报告](../dist/runtime-tests/Harmogram-0.79.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.79.0-x86_64-demo-unsigned.hap)：7,843,765 字节，SHA-256 `f30ad32fb676745861089814f85837ba595f4e17d0d7511f812baa4dccb1cf76`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.79.0-x86_64-tdlib-unsigned.hap)：46,436,369 字节，SHA-256 `54799d772687fc5d718e36d34524ecbdf7134d78fde03949359d8b80fd629a40`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.79.0-arm64-unsigned.hap)：44,313,848 字节，SHA-256 `1fa98712cf1e36c7be34bc3ff9239e0fc5b29178b5602248bda0d65757650e79`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.77.0，单话题已读确认与目录刷新

2026-10-19：883 核心、285 处 TL 核对、双架构 SDK/HAP/ELF 与 67 项本包原生检查通过。见 [范围](FORUM_TOPIC_READS.md)、[总报告](../dist/runtime-tests/Harmogram-0.77.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.77.0-x86_64-demo-unsigned.hap)：7,821,973 字节，SHA-256 `df10fd51da22ec19efc79e91d4beedc630b44221988441c4a3736f39dc9fcdf6`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.77.0-x86_64-tdlib-unsigned.hap)：46,414,577 字节，SHA-256 `45d4911d582feafd2ea67c7ce1c447de848f89edbc2179f1f6b7a2e2e0cd99e7`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.77.0-arm64-unsigned.hap)：44,292,056 字节，SHA-256 `bf4fddc2bbd1d9a51d55da9c7ec8baf0bac3a50abea66747f98a138a745d833a`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.76.0，录音文件链、准备门禁与真实计时

2026-10-19：868 核心、280 处 TL 核对、双架构 SDK/HAP/ELF 与 74 项本包原生检查通过。见 [范围](VOICE_SHORT_RECORDING.md)、[总报告](../dist/runtime-tests/Harmogram-0.76.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.76.0-x86_64-demo-unsigned.hap)：7,758,118 字节，SHA-256 `955f4cd81a5315302c280571fe3cb0b6e9ee25d5e692289bae545d9e830094d0`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.76.0-x86_64-tdlib-unsigned.hap)：46,350,722 字节，SHA-256 `4e31c973469ee710e960b134d3280b86558433c11cef864261c728b32481229c`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.76.0-arm64-unsigned.hap)：44,228,201 字节，SHA-256 `3d37c1c8c6819067ef9c82beda3c8b5a3f15cc626752c49c4a05aae3990b8e02`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.73.0，论坛管理无关更新隔离

2026-10-19：860 核心、280 处 TL 核对、双架构 SDK/HAP/ELF 与 41 项本包原生检查通过。见 [范围](FORUM_UPDATE_SCOPE.md)、[总报告](../dist/runtime-tests/Harmogram-0.73.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.73.0-x86_64-demo-unsigned.hap)：7,735,258 字节，SHA-256 `7018c1068d51424ea8d3a8f2fa64fef71644de89dcb94d45736e075c8ca593f2`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.73.0-x86_64-tdlib-unsigned.hap)：46,327,862 字节，SHA-256 `008b815ee44dc8858ce62164f731d7bed6e338030abe1220ad31863e91619054`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.73.0-arm64-unsigned.hap)：44,205,341 字节，SHA-256 `40e9adc5a4bf6da1f1f4f60316a80e8d7354503974f11f52eaabea23d75da968`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.72.0，音频与语音播放进度链接

2026-10-19：858 核心、280 处 TL 核对、双架构 SDK/HAP/ELF 与 69 项本包原生检查通过。见 [范围](MEDIA_PROGRESS_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.72.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.72.0-x86_64-demo-unsigned.hap)：7,734,632 字节，SHA-256 `606eaae26c1f0298e583c557e125df11874c6e21405e8ca4c5544b86dd875af1`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.72.0-x86_64-tdlib-unsigned.hap)：46,327,236 字节，SHA-256 `fd552590f79498aa361d1a075a878583f8fac682dae9f64c93eebb17cce15f04`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.72.0-arm64-unsigned.hap)：44,204,715 字节，SHA-256 `f4c51ad8e05f42da5e6e7bcf4da2b31a89eeb91b9c45dfa0392479cb0e4f55a1`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.71.0，语音消息时间定位、收听状态与播放归属

2026-10-19：847 核心、275 处 TL 核对、双架构 SDK/HAP/ELF 与 112 项本包原生检查通过。见 [范围](VOICE_TIMESTAMPS.md)、[总报告](../dist/runtime-tests/Harmogram-0.71.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.71.0-x86_64-demo-unsigned.hap)：7,683,136 字节，SHA-256 `bf54aa7ff3b6edef967b565e9fa63a90bf58799a2e20bc0ed75f10eb18238184`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.71.0-x86_64-tdlib-unsigned.hap)：46,275,740 字节，SHA-256 `8f7b47ee8946970252a377f673e1eb4c0bf5d0792c1ce50d8fd023977ce354df`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.71.0-arm64-unsigned.hap)：44,153,223 字节，SHA-256 `d705d33b4eb28cf51ff44423ca8d1f193675562d32d3a5bb5995e5f7a3e8ce44`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.70.0，录音页离线闭环、试听隐私与时间链接兼容

2026-10-19：837 核心、275 处 TL 核对、双架构 SDK/HAP/ELF 与 109 项本包原生检查通过。见 [范围](RECORDER_DEMO.md)、[总报告](../dist/runtime-tests/Harmogram-0.70.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.70.0-x86_64-demo-unsigned.hap)：7,664,756 字节，SHA-256 `5d0ac2f6c4700fbc5f387cff309444eb6551bd129a5f4639cb09cb2892933cca`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.70.0-x86_64-tdlib-unsigned.hap)：46,257,360 字节，SHA-256 `89ea00af6cde517df91753cb1603e36f4c5df9bd6967110c29dfb356e696088c`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.70.0-arm64-unsigned.hap)：44,134,843 字节，SHA-256 `3e8a320f54c7e93923ab1631f82ad9e14312f47f498e38afe041f72a89b5e7af`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.67.0，语音倍速与系统速度一致性

2026-10-19：810 核心、273 处 TL 核对、双架构 SDK/HAP/ELF 与 99 项本包原生检查通过。见 [范围](VOICE_SPEED.md)、[总报告](../dist/runtime-tests/Harmogram-0.67.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.67.0-x86_64-demo-unsigned.hap)：7,549,094 字节，SHA-256 `9fbd010df92bf25d9c4768b69b681ce5eb3260187e01c96d5c4001e707eb13bf`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.67.0-x86_64-tdlib-unsigned.hap)：46,141,698 字节，SHA-256 `a363b4c838ab590fdef879093d83b341f37735a2efdd2bb174309f35a8a1a351`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.67.0-arm64-unsigned.hap)：44,019,181 字节，SHA-256 `5059ea1fe116cbf7eb0a7385dad3f2f9feeeb7482d2deb15153fc175dd8a30b3`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.66.0，Ogg/Opus语音兼容验证

2026-10-18：796 核心、273 处 TL 核对、双架构 SDK/HAP/ELF 与 30 项本包原生检查通过。见 [范围](VOICE_OPUS.md)、[总报告](../dist/runtime-tests/Harmogram-0.66.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.66.0-x86_64-demo-unsigned.hap)：7,519,319 字节，SHA-256 `447814e2ab75af9cdd7723c194896e2ef0f1aad15289e1de4721c3bf4de50ec4`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.66.0-x86_64-tdlib-unsigned.hap)：46,111,923 字节，SHA-256 `dc4b4a4cf9b1c2d16bb4a75acbbeda3524fbe4da3f8ac34e87408ca8ee048d88`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.66.0-arm64-unsigned.hap)：43,989,402 字节，SHA-256 `13568b838c9a5e1035897720b3ef5a6f4f6f71b06d9d868417e21cb311efe0fc`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.65.0，语音消息播放、波形与收听状态

2026-10-18：794 核心、273 处 TL 核对、双架构 SDK/HAP/ELF 与 103 项本包原生检查通过。见 [范围](VOICE_PLAYBACK.md)、[总报告](../dist/runtime-tests/Harmogram-0.65.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.65.0-x86_64-demo-unsigned.hap)：7,387,042 字节，SHA-256 `3f4738b003feba6a02241f3acad3b895d68e863bab75a657f489e12aa86e53ee`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.65.0-x86_64-tdlib-unsigned.hap)：45,979,650 字节，SHA-256 `146ea797bf8459aedd5c426c11789d53240fc8aa97c0f9a53d461fec5c8e233d`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.65.0-arm64-unsigned.hap)：43,857,129 字节，SHA-256 `c2d144c9b30a3bd4c83c392da113b21d25fb24c33df8722a2df6406b32b143f4`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.64.0，独立论坛话题搜索

2026-10-18：776 核心、269 处 TL 核对、双架构 SDK/HAP/ELF 与 72 项本包原生检查通过。见 [范围](TOPIC_SEARCH.md)、[总报告](../dist/runtime-tests/Harmogram-0.64.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.64.0-x86_64-demo-unsigned.hap)：7,332,738 字节，SHA-256 `4baefa635251f911ec656c6f7473963550e4a7963ba43e5dbe4e2e588f1827c8`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.64.0-x86_64-tdlib-unsigned.hap)：45,925,346 字节，SHA-256 `a7304c84420c0e7141bd430ba9a1f23d3e50827039e055ed85eae93e3a4f8c91`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.64.0-arm64-unsigned.hap)：43,802,825 字节，SHA-256 `c283a488d68bbf97ebc0efe4868dc85c4f8fd181eecf42e4a7e9fdff968282dc`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.63.0，聊天内按发送者搜索

2026-10-18：770 核心、268 处 TL 核对、双架构 SDK/HAP/ELF 与 102 项本包原生检查通过。见 [范围](SEARCH_SENDERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.63.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.63.0-x86_64-demo-unsigned.hap)：7,315,619 字节，SHA-256 `1e6ee001888d3efceaf95144ea2743500ee078a9959514dc7c4f2bc99cce91bd`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.63.0-x86_64-tdlib-unsigned.hap)：45,908,227 字节，SHA-256 `605f939b2e93beebda3a4b05c05681a9deac0e7629305f188e519fa1721459c7`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.63.0-arm64-unsigned.hap)：43,785,706 字节，SHA-256 `0616314f6e3cbb60857e9ace39948945f177e7245c655bbcff7c7e1e1f531eca`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.62.0，视频倍速和音乐玻璃界面

2026-10-18：758 核心、261 处 TL 核对、双架构 SDK/HAP/ELF 与 90 项本包原生检查通过。见 [范围](PLAYBACK_CONTROLS.md)、[总报告](../dist/runtime-tests/Harmogram-0.62.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.62.0-x86_64-demo-unsigned.hap)：7,246,891 字节，SHA-256 `67e0a2c6358b18efd81fcb60ca10eef717571cb643d937db6c21e728b24df85e`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.62.0-x86_64-tdlib-unsigned.hap)：45,839,495 字节，SHA-256 `1f459349fc077ba46706342304e6d10476581b88c0656a847d4b5dbfd0b7ab4b`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.62.0-arm64-unsigned.hap)：43,716,974 字节，SHA-256 `d54fdf681bb437d1f71839193803d027d85e50b00fc32d1427476c5d24200623`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.61.0，媒体时间戳链接与独立文件状态

2026-10-18：758 核心、261 处 TL 核对、双架构 SDK/HAP/ELF 与 99 项本包原生检查通过。见 [范围](AUDIO_TIMESTAMPS.md)、[总报告](../dist/runtime-tests/Harmogram-0.61.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.61.0-x86_64-demo-unsigned.hap)：7,224,105 字节，SHA-256 `5a28205fa0ff6a8dc24dc03d4d2b3ad9603d1a37bf1c76122af22027690f10e2`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.61.0-x86_64-tdlib-unsigned.hap)：45,816,709 字节，SHA-256 `c5cecea1d4faf52bfff2f989e61d60fd1d7e8fd31a149b184a37a6c44e3fbc9c`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.61.0-arm64-unsigned.hap)：43,694,188 字节，SHA-256 `3ad0dd9ff4c1fcfd38342257b1f115e2abe416c7b9fefe8367a3b6ce56d8f884`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.59.0，搜索聊天身份与管理状态修复

2026-10-18：736 核心、261 处 TL 核对、双架构 SDK/HAP/ELF 与 78 项本包原生检查通过。见 [范围](SEARCH_IDENTITIES.md)、[总报告](../dist/runtime-tests/Harmogram-0.59.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.59.0-x86_64-demo-unsigned.hap)：7,133,385 字节，SHA-256 `906ccb4aedebd429f964bb6451d4659d662bc214f3d25b876209c9962a286ce2`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.59.0-x86_64-tdlib-unsigned.hap)：45,725,989 字节，SHA-256 `fddf8bd47f843414d56e02fe01a36e283395b0b59d50c8e4af4661f4b823a28b`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.59.0-arm64-unsigned.hap)：43,603,468 字节，SHA-256 `b8754d21696587b0ae2fadf55aff0f6c6958fd58e2457c175c6ded8344746af9`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.58.0，群频道照片与媒体卡片设计

2026-10-18：724 核心、253 处 TL 核对、双架构 SDK/HAP/ELF 与 83 项本包原生检查通过。见 [范围](CHAT_PHOTOS.md)、[总报告](../dist/runtime-tests/Harmogram-0.58.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.58.0-x86_64-demo-unsigned.hap)：7,094,732 字节，SHA-256 `8b6d8e28b9172790dad899f7a3bfc498d70ee8242696332d7a9068135a95e3fa`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.58.0-x86_64-tdlib-unsigned.hap)：45,687,336 字节，SHA-256 `e5108de682eae53ecac88ddc5f558449c475cd234a210550255b0d759650689b`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.58.0-arm64-unsigned.hap)：43,564,815 字节，SHA-256 `67b02a1079c43510268454071617522c7aa6ccad30cde97229c483c6b975eda8`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.57.0，话题创建、改名与关闭重开

2026-10-18：716 核心、253 处 TL 核对、双架构 SDK/HAP/ELF 与 76 项本包原生检查通过。见 [范围](TOPIC_MANAGEMENT.md)、[总报告](../dist/runtime-tests/Harmogram-0.57.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.57.0-x86_64-demo-unsigned.hap)：7,072,729 字节，SHA-256 `93f7ba26a782676e9f8c3632308324b9dfd7ac7d110efa42b0fb939e6b5499ea`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.57.0-x86_64-tdlib-unsigned.hap)：45,665,337 字节，SHA-256 `d046028fc995492810f8801906c3d0c95ec00e844ded9acf90c171ca6b4ed324`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.57.0-arm64-unsigned.hap)：43,542,816 字节，SHA-256 `b461fe57f9076d1bbc9cf9b5db3acd0f38df4b25f6e8a3c16a73d7eea9bd9a13`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.56.0，话题单附件与媒体查看

2026-10-18：702 核心、246 处 TL 核对、双架构 SDK/HAP/ELF 与 79 项本包原生检查通过。见 [范围](TOPIC_ATTACHMENTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.56.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.56.0-x86_64-demo-unsigned.hap)：6,981,987 字节，SHA-256 `fdbc2516cd123f6307efb4ff869df2d0866461e7538019af058d5992f6e36fc9`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.56.0-x86_64-tdlib-unsigned.hap)：45,574,591 字节，SHA-256 `13f43d726b77c8874924e7da28c56d328cf7a438692a3e5a03781c934d95754e`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.56.0-arm64-unsigned.hap)：43,452,070 字节，SHA-256 `92563116ebae49fded47aeccad17c250d9dd9776e04992b8669fdc8808acedda`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.55.0，同话题回复与独立回复草稿

2026-10-18：688 核心、246 处 TL 核对、双架构 SDK/HAP/ELF 与 77 项本包原生检查通过。见 [范围](TOPIC_REPLIES.md)、[总报告](../dist/runtime-tests/Harmogram-0.55.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.55.0-x86_64-demo-unsigned.hap)：6,923,782 字节，SHA-256 `72b957112bc0a480869e6ee8012723145bbd8cf0f01f76928c239a5ff9227e2b`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.55.0-x86_64-tdlib-unsigned.hap)：45,516,386 字节，SHA-256 `9935ada92dca0a5353fbe17116260178ac5495544a3441dd56fe6b34fa375248`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.55.0-arm64-unsigned.hap)：43,393,865 字节，SHA-256 `c355b6a28659ca41d7932a6b37ec24e5ce6ac0c2e45bb110a41a8081df914dd5`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.54.0，系统音乐隐私与话题气泡

2026-10-18：672 核心、244 处 TL 核对、双架构 SDK/HAP/ELF 与 63 项本包原生检查通过。见 [范围](SYSTEM_MUSIC_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.54.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.54.0-x86_64-demo-unsigned.hap)：6,898,644 字节，SHA-256 `728e018a58d46ec0205cce933d198d9280f2bbb76f022309e5d4993065c8cbf3`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.54.0-x86_64-tdlib-unsigned.hap)：45,491,252 字节，SHA-256 `cbb5ee79788ef0aa66627504cb9800b60d66c4da50b704ef1a16dd53949f29bf`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.54.0-arm64-unsigned.hap)：43,368,731 字节，SHA-256 `8f948e803207a9da9816dc088575ca2d3b27c79eecb0a21d86227fbf1e6944d6`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.53.0，话题文本发送与独立草稿

2026-10-18：654 核心、244 处 TL 核对、双架构 SDK/HAP/ELF 与 46 项本包原生检查通过。见 [范围](TOPIC_TEXT.md)、[总报告](../dist/runtime-tests/Harmogram-0.53.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.53.0-x86_64-demo-unsigned.hap)：6,852,189 字节，SHA-256 `eccf20a8df964ae30d8744ea8e346b1ff2ca721f51c72d71eba1f23b919a468a`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.53.0-x86_64-tdlib-unsigned.hap)：45,444,797 字节，SHA-256 `3b99f5a951d61c066bc41e996379bf5cecdeffc62f54010826988eb03d66d932`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.53.0-arm64-unsigned.hap)：43,322,276 字节，SHA-256 `8bc9c6f90af906aa4c78fe38ccaede7d8fdf586a40c59a94586379acd12cbb4d`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.52.0，论坛话题目录与名称搜索

2026-10-18：639 核心、239 处 TL 核对、双架构 SDK/HAP/ELF 与 45 项本包原生检查通过。见 [范围](FORUM_TOPICS.md)、[总报告](../dist/runtime-tests/Harmogram-0.52.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.52.0-x86_64-demo-unsigned.hap)：6,809,445 字节，SHA-256 `ebb5dcb575ad36d082b20ae5ae398c57dd67ed5882610ab59afda38b4ef37fe7`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.52.0-x86_64-tdlib-unsigned.hap)：45,402,049 字节，SHA-256 `7e973e7ed0f96e39cf7fe66ec7787a8f5fe625d68524cbbcc65c3021c750df3a`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.52.0-arm64-unsigned.hap)：43,279,528 字节，SHA-256 `a18338d81d77b440222994c3e998cabee3f0db56d07c44f71d292b77cce4f24c`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.51.0，自动内容屏幕保护

2026-10-18：626 核心、238 处 TL 核对、双架构 SDK/HAP/ELF 与 42 项本包原生检查通过。见 [范围](AUTOMATIC_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.51.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.51.0-x86_64-demo-unsigned.hap)：6,716,541 字节，SHA-256 `98add0223c8a46684876db67d24775ef5cbfaf82a150c7fd90c6866055b3a24c`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.51.0-x86_64-tdlib-unsigned.hap)：45,309,149 字节，SHA-256 `a22a5616784b811f0b187d32e158d9800d0a610d3261179ad6091cac3c114d18`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.51.0-arm64-unsigned.hap)：43,186,628 字节，SHA-256 `8efd3b16b2a70a25837f7dd34acdcb4820668de68918e435263954e8cb1f6eec`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.50.0，手动屏幕隐私保护

2026-10-18：615 核心、238 处 TL 核对、双架构 SDK/HAP/ELF 与 32 项本包原生检查通过。见 [范围](SCREEN_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.50.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.50.0-x86_64-demo-unsigned.hap)：6,686,138 字节，SHA-256 `2349ca68d48fa2076cc572f025f975a7191f4e5aea4d2f06050c6ed2aa81d76d`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.50.0-x86_64-tdlib-unsigned.hap)：45,278,742 字节，SHA-256 `ec7313ee77718eb35aa0256490b7d30c943c552345e42e3f67d347e58bcd83db`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.50.0-arm64-unsigned.hap)：43,156,221 字节，SHA-256 `72e56f677dda41da98f0ef2d7a756831ef1f85ae295b33bfae62ba1143373cc9`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.49.0，独立论坛话题阅读

2026-10-17：609 核心、238 处 TL 核对、双架构 SDK/HAP/ELF 与 35 项本包原生检查通过。见 [范围](FORUM_READER.md)、[总报告](../dist/runtime-tests/Harmogram-0.49.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.49.0-x86_64-demo-unsigned.hap)：6,656,958 字节，SHA-256 `43c0093175c95978a01cba92325e34d8c9e9cb1064321fc50016f02944e4fa5f`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.49.0-x86_64-tdlib-unsigned.hap)：45,249,562 字节，SHA-256 `536a9598a2fdb7237db1c5cc99a07fa35d3ac90f9a35d7fbdeeb1464d9d11124`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.49.0-arm64-unsigned.hap)：43,127,041 字节，SHA-256 `8a84f341a7d2ea8d81c7a25ea280ce17624798bf5377aa63447b7efcb6883c68`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.48.0，消息深链预览与原文定位

2026-10-17：601 核心、236 处 TL 核对、双架构 SDK/HAP/ELF 与 35 项本包原生检查通过。见 [范围](MESSAGE_DEEP_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.48.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.48.0-x86_64-demo-unsigned.hap)：6,569,636 字节，SHA-256 `99e6a0d5adcddd6bd186b3d7e7778ac8acb0c7da956113b43f3147e3988de64d`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.48.0-x86_64-tdlib-unsigned.hap)：45,162,240 字节，SHA-256 `d3d2e19f0b6255b3948f5dcade5d5f453e117bb12af00b5b02b49ecba3044a81`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.48.0-arm64-unsigned.hap)：43,039,719 字节，SHA-256 `12f7a9371d33726404044e0056f049571705c14666c2f3c8e386c563c6434e0a`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.47.0，账号退出与授权状态刷新

2026-10-17：590 核心、232 处 TL 核对、双架构 SDK/HAP/ELF 与 42 项本包原生检查通过。见 [范围](ACCOUNT_SESSION.md)、[总报告](../dist/runtime-tests/Harmogram-0.47.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.47.0-x86_64-demo-unsigned.hap)：6,483,192 字节，SHA-256 `c1cd82de6d4e26aff595cf16872aa8237d66a367ca4489318da3fd93b6fb5a7c`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.47.0-x86_64-tdlib-unsigned.hap)：45,075,796 字节，SHA-256 `bf3329de7a74b682687ce1f080a49563e8e82a92f4aea13f834d0d1ea29f2516`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.47.0-arm64-unsigned.hap)：42,953,275 字节，SHA-256 `6c5ede5173914128fa9658eada8257f37f822593dc19a2e56964202476b018d4`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.46.0，群头像身份与资料卡片设计

2026-10-17：574 核心、228 处 TL 核对、双架构 SDK/HAP/ELF 与 34 项本包原生检查通过。见 [范围](GROUP_AVATARS.md)、[总报告](../dist/runtime-tests/Harmogram-0.46.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.46.0-x86_64-demo-unsigned.hap)：6,406,129 字节，SHA-256 `e76ff4a672a568dd3a1243f4e58b3ce13163bb841d88d657d25d261ea076b2da`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.46.0-x86_64-tdlib-unsigned.hap)：44,998,737 字节，SHA-256 `2ff7e626edfb2271073d0cc8346330f8b516723bd26f9dcc2af58ad11832f336`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.46.0-arm64-unsigned.hap)：42,876,216 字节，SHA-256 `c1e4edf6a9cae2ece2e9211e297b2093eb0594f639d7ef12f5ba3b1ea8daf28c`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.45.0，群与频道资料身份标记

2026-10-17：571 核心、228 处 TL 核对、双架构 SDK/HAP/ELF 与 21 项本包原生检查通过。见 [范围](GROUP_IDENTITY.md)、[总报告](../dist/runtime-tests/Harmogram-0.45.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.45.0-x86_64-demo-unsigned.hap)：6,377,471 字节，SHA-256 `9c30d4bfaab1d3e1e0a484495a5b7b44b64fde6615e222739a61dfb6c278110b`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.45.0-x86_64-tdlib-unsigned.hap)：44,970,075 字节，SHA-256 `0b8e6a28218a65ce7475cac05c62feb6d9aefb3398326f2c56120a10968dd90c`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.45.0-arm64-unsigned.hap)：42,847,554 字节，SHA-256 `efbbe50c7fcef28ed0fd0a27203056fe4ced57d3863172464af33a9246df35ba`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.44.0，登录验证码方式与重发

2026-10-17：563 核心、228 处 TL 核对、双架构 SDK/HAP/ELF 与 43 项本包原生检查通过。见 [范围](LOGIN_CODES.md)、[总报告](../dist/runtime-tests/Harmogram-0.44.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.44.0-x86_64-demo-unsigned.hap)：6,365,815 字节，SHA-256 `1afe85c89f3eaadc492bfc780cfef637cf7bb984b4930b001f06010ad67cfb56`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.44.0-x86_64-tdlib-unsigned.hap)：44,958,419 字节，SHA-256 `819fb589bf1b4f65b785340c9af8f8ee34ec753a496bbd4c383a32ad2df80a8f`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.44.0-arm64-unsigned.hap)：42,835,898 字节，SHA-256 `3a923eeb91582f82ac924fd680efe2dada9177095d25af553cd6ffbabd52666f`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.43.0，接收消息中的网页预览卡片

2026-10-17：535 核心、225 处 TL 核对、双架构 SDK/HAP/ELF 与 37 项本包原生检查通过。见 [范围](WEB_PREVIEWS.md)、[总报告](../dist/runtime-tests/Harmogram-0.43.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.43.0-x86_64-demo-unsigned.hap)：6,285,995 字节，SHA-256 `6c5cbb1f70b58f19c72cabe2a376c10caf31a29d689b462a4ff56254ed528484`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.43.0-x86_64-tdlib-unsigned.hap)：44,878,603 字节，SHA-256 `ccfe0b89cc8789c36c66c17726fdf5d317145f353d50a382857d8c2ce1f2a11a`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.43.0-arm64-unsigned.hap)：42,756,082 字节，SHA-256 `c7d8671ca5f0fd0a8088f073c742a8b6a14985cd52cdfe05ea90b34e81619174`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.42.0，模拟器真实 TDLib 与本地诊断

2026-10-17：519 核心、225 处 TL 核对、双架构 SDK/HAP/ELF 与 26 项本包原生检查通过。见 [范围](EMULATOR_TDLIB.md)、[总报告](../dist/runtime-tests/Harmogram-0.42.0-validation.json)。

- [x86_64 演示 包](../dist/Harmogram-0.42.0-x86_64-demo-unsigned.hap)：6,249,777 字节，SHA-256 `659837be14c76b5f9bc37dddd644eefbc4920f569843b36f594205772525f323`，无 TDLib，已原生离线运行，未签名。
- [x86_64 TDLib 包](../dist/Harmogram-0.42.0-x86_64-tdlib-unsigned.hap)：44,842,385 字节，SHA-256 `75b469f2eab9d9ce39837fbfde42e8ded1a9adddf122b21d89359d46301e554f`，含 TDLib，已本地加载/回调/关闭检查，未签名。
- [ARM64 包](../dist/Harmogram-0.42.0-arm64-unsigned.hap)：42,719,864 字节，SHA-256 `3cc0f8a4502caaf4448e34c29dcc9cbfef8b5c2c671e3901af1e1ee85d55aec3`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.41.0，用户头像身份小标

2026-10-17：510 核心、221 处 TL 核对、双架构 SDK/HAP/ELF 与 10 项本包原生检查通过。见 [范围](AVATAR_IDENTITY.md)、[总报告](../dist/runtime-tests/Harmogram-0.41.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.41.0-x86_64-demo-unsigned.hap)：6,230,298 字节，SHA-256 `9470fd0c250c394d51ec0b8d1fc777026418fb0da76817b7e6f7f60973291e03`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.41.0-arm64-unsigned.hap)：42,700,401 字节，SHA-256 `04ba5f37060c5e3e14c14cd24ca5975584223480bd74a7dcd4475287c5332e70`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.40.0，手机号可见与号码查找隐私

2026-10-17：505 核心、221 处 TL 核对、双架构 SDK/HAP/ELF 与 15 项本包原生检查通过。见 [范围](PHONE_PRIVACY.md)、[总报告](../dist/runtime-tests/Harmogram-0.40.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.40.0-x86_64-demo-unsigned.hap)：6,217,157 字节，SHA-256 `0c7fb5853cb2b65dea982b215d5fca4c545aaab34bb7929232e55b7e1dd3e34c`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.40.0-arm64-unsigned.hap)：42,687,256 字节，SHA-256 `126e3367c8ae61d188f6d67e4bc71f3abc8ad30e9b7fbedf8544c5280951d23f`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.39.0，用户资料与身份标记

2026-10-17：486 核心、213 处 TL 核对、双架构 SDK/HAP/ELF 与 26 项本包原生检查通过。见 [范围](PEER_PROFILES.md)、[总报告](../dist/runtime-tests/Harmogram-0.39.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.39.0-x86_64-demo-unsigned.hap)：6,100,252 字节，SHA-256 `90072cbd5917bdeacff145e2bf379078f7713e775a050849c0b0e7a1eab8c276`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.39.0-arm64-unsigned.hap)：42,570,355 字节，SHA-256 `f42f1218e7941d1e1dbe636312de31cafea50616802be214ac2902e6781063cc`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.38.0，屏蔽列表与用户屏蔽

2026-10-17：462 核心、210 处 TL 核对、双架构 SDK/HAP/ELF 与 31 项本包原生检查通过。见 [范围](MESSAGE_BLOCKING.md)、[总报告](../dist/runtime-tests/Harmogram-0.38.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.38.0-x86_64-demo-unsigned.hap)：6,013,150 字节，SHA-256 `ed7c24a9ed2968556ff9bb8580567a48c9e9fd74eaf800e5043e70ce08d1e814`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.38.0-arm64-unsigned.hap)：42,483,253 字节，SHA-256 `c7ca5e44dcf9af748019811d96ed09e0cbcc4bed0794ec7c1303dd4f7b11a0c7`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.37.0，个人资料与基础用户名

2026-10-17：440 核心、194 处 TL 核对、双架构 SDK/HAP/ELF 与 36 项本包原生检查通过。见 [范围](SELF_PROFILE.md)、[总报告](../dist/runtime-tests/Harmogram-0.37.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.37.0-x86_64-demo-unsigned.hap)：5,870,754 字节，SHA-256 `f1e366bbeaa9b85f6b05fde7881312121266be9d53a0c45ef7582d96f52ae412`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.37.0-arm64-unsigned.hap)：42,340,857 字节，SHA-256 `39be334ab6257bcdc59311ab5d2a4ff47ad48820a39e532d662b2fb321dd5c4e`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.36.0，登录设备与会话撤销

2026-10-17：418 核心、184 处 TL 核对、双架构 SDK/HAP/ELF 与 30 项本包原生检查通过。见 [范围](ACCOUNT_DEVICES.md)、[总报告](../dist/runtime-tests/Harmogram-0.36.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.36.0-x86_64-demo-unsigned.hap)：5,733,542 字节，SHA-256 `d38112ec9069acd40640538256e882cf23ee6ef0933f21e1e722234195dc07b6`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.36.0-arm64-unsigned.hap)：42,203,645 字节，SHA-256 `3515ecc3534c974f46b09fff15f4a09e23ab82eba5ac2f88caf3b4cfb240a5a2`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.35.0，服务消息与引用导航

2026-10-17：399 核心、179 处 TL 核对、双架构 SDK/HAP/ELF 与 25 项本包原生检查通过。见 [范围](SERVICE_MESSAGES.md)、[总报告](../dist/runtime-tests/Harmogram-0.35.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.35.0-x86_64-demo-unsigned.hap)：5,600,520 字节，SHA-256 `d00e16c5e3a0aa3e9d854b9cf906fe30ec01c3f09cd31e81605117602bbda2db`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.35.0-arm64-unsigned.hap)：42,070,623 字节，SHA-256 `10c8b29e5cfb07d88f5f12f41af6e874f59dbc5755e6faf078b37b7c8660aae3`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.34.0，消息链接与媒体预览对比度

2026-10-16：376 核心、174 处 TL 核对、双架构 SDK/HAP/ELF 与 22 项本包原生检查通过。见 [范围](MESSAGE_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.34.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.34.0-x86_64-demo-unsigned.hap)：5,545,299 字节，SHA-256 `aa94ecab390080cce0b05de33ea3cfcd99acc83eeb38145852a5de2810592526`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.34.0-arm64-unsigned.hap)：42,015,398 字节，SHA-256 `1a3d7443411bc0909265f280ecf6b34def213fa4997ae57be116d47f68f08627`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.33.0，媒体保存与内容保护

2026-10-16：368 核心、174 处 TL 核对、双架构 SDK/HAP/ELF 与 24 项本包原生检查通过。见 [范围](CONTENT_EXPORTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.33.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.33.0-x86_64-demo-unsigned.hap)：5,504,372 字节，SHA-256 `3b989ececd856d8bd2e1dd2b153ba744c31aa8a68e6798e62a43a1aa0becebfe`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.33.0-arm64-unsigned.hap)：41,974,471 字节，SHA-256 `b5decc4b772c9eb73de97a023b3038b852d185fbebfee81422690377bd1a4126`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.32.0，文字格式

2026-10-16：365 核心、174 处 TL 核对、双架构 SDK/HAP/ELF 与 27 项本包原生检查通过。见 [范围](TEXT_STYLES.md)、[总报告](../dist/runtime-tests/Harmogram-0.32.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.32.0-x86_64-demo-unsigned.hap)：5,485,078 字节，SHA-256 `bd08325edb2cf840afb4f94d2c87e8697f54e917f99a9f2119408109aec48a44`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.32.0-arm64-unsigned.hap)：41,955,177 字节，SHA-256 `8376c668ddeca96be60bb32baf4ba3ac5975b5ca0a18cb73950689bdadb2f98e`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.31.0，输入与录音状态

2026-10-16：347 核心、170 处 TL 核对、双架构 SDK/HAP/ELF 与 23 项本包原生检查通过。见 [范围](CHAT_ACTIVITY.md)、[总报告](../dist/runtime-tests/Harmogram-0.31.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.31.0-x86_64-demo-unsigned.hap)：5,423,927 字节，SHA-256 `3e7faa94551f8f9a313f5f3b96ed83c1d6644962d7012ff37a248506b5a0796c`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.31.0-arm64-unsigned.hap)：41,894,030 字节，SHA-256 `7af3626ffafb8ee112e1f97791766217c21f5059c4e28fc6058e0b723acac127`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.30.0，消息多选与批量操作

2026-10-16：335 核心、168 处 TL 核对、双架构 SDK/HAP/ELF 与 29 项本包原生检查通过。见 [范围](MESSAGE_SELECTION.md)、[总报告](../dist/runtime-tests/Harmogram-0.30.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.30.0-x86_64-demo-unsigned.hap)：5,383,470 字节，SHA-256 `66b15bc6ccdf1984c33a7e07e0667bcdefe9fdcce9b732cd0e21c13f47864ffb`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.30.0-arm64-unsigned.hap)：41,853,569 字节，SHA-256 `4ed68b48e3c30487b6d6a6c20716bbbbd6dcb583f7544741a6088841dcb81275`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.29.0，回应成员与分页

2026-10-16：323 核心、164 处 TL 核对、双架构 SDK/HAP/ELF 与 26 项本包原生检查通过。见 [范围](REACTION_MEMBERS.md)、[总报告](../dist/runtime-tests/Harmogram-0.29.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.29.0-x86_64-demo-unsigned.hap)：5,303,073 字节，SHA-256 `2e76b87ab8e8b88afa03449f5e87174ee1f24325505cb9ecad3941fac996533d`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.29.0-arm64-unsigned.hap)：41,773,172 字节，SHA-256 `6d1a2b17592138e8d5a6b93f3e277fc6275a04d939f6680339aa00f8851a95ca`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.28.0，普通表情回应与键盘滚动

2026-10-16：315 核心、161 处 TL 核对、双架构 SDK/HAP/ELF 与 24 项本包原生检查通过。见 [范围](REACTIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.28.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.28.0-x86_64-demo-unsigned.hap)：5,244,138 字节，SHA-256 `7b5e1a356122909984789385f07f9f03b522d12676ee8cef31a01382157bb76c`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.28.0-arm64-unsigned.hap)：41,714,241 字节，SHA-256 `918b69620c56ed11d4fe24fbc87f25d61a401b3c284177df44636778b3c44b92`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.27.0，消息置顶与列表

2026-10-16：304 核心、153 处 TL 核对、双架构 SDK/HAP/ELF 与 20 项本包原生检查通过。见 [范围](MESSAGE_PINS.md)、[总报告](../dist/runtime-tests/Harmogram-0.27.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.27.0-x86_64-demo-unsigned.hap)：5,126,318 字节，SHA-256 `5c7a0e580631c8cec5758bf1c76a14b04060c0695a6290bad2a74f389078ac97`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.27.0-arm64-unsigned.hap)：41,596,417 字节，SHA-256 `ebb30f2e235f7f88268594b35c9620ff8eb817a6d81b8f6aa0a37e9d82e2126c`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.26.0，历史与会话管理

2026-10-16：292 核心、149 处 TL 核对、双架构 SDK/HAP/ELF 与 15 项本包原生检查通过。见 [范围](CHAT_HISTORY.md)、[总报告](../dist/runtime-tests/Harmogram-0.26.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.26.0-x86_64-demo-unsigned.hap)：5,027,776 字节，SHA-256 `9e6fd73770985f072cf532184b1f6ba3bf9e67919e8bed8fc009534eafe6767e`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.26.0-arm64-unsigned.hap)：41,497,879 字节，SHA-256 `39ba2d10828e504c881074b49f9446991ab382e83a23970c608e6b9c3447d599`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.25.0，批量已读与手机聊天标题

2026-10-16：281 核心、146 处 TL 核对、双架构 SDK/HAP/ELF 与 23 项本包原生检查通过。见 [范围](CHAT_BULK_READ.md)、[总报告](../dist/runtime-tests/Harmogram-0.25.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.25.0-x86_64-demo-unsigned.hap)：4,990,227 字节，SHA-256 `ded1875db9c7efc84c92cd7809786a51fefead56d3484cecc3f7e33e81c296d6`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.25.0-arm64-unsigned.hap)：41,460,326 字节，SHA-256 `10caaabf35fd5cd597e2c1a1e2bae5151d025dfa7ff8b513269bd15f21fc6bf3`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.24.0，返回最新消息

2026-10-16：271 核心、143 处 TL 核对、双架构 SDK/HAP/ELF 与 10 项本包原生检查通过。见 [范围](LATEST_MESSAGES.md)、[总报告](../dist/runtime-tests/Harmogram-0.24.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.24.0-x86_64-demo-unsigned.hap)：4,959,234 字节，SHA-256 `b87941ea866e19c95ec22ae46bd50c90177c04ef45c1b700a15654ce158b666a`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.24.0-arm64-unsigned.hap)：41,429,337 字节，SHA-256 `19557a35f50dd1249f11e2445a554b189fb6fea26855320b27b337f2be752f39`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.23.0，归档与取消归档

2026-10-16：264 核心、142 处 TL 核对、双架构 SDK/HAP/ELF 与 14 项本包原生检查通过。见 [范围](CHAT_ARCHIVE.md)、[总报告](../dist/runtime-tests/Harmogram-0.23.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.23.0-x86_64-demo-unsigned.hap)：4,944,105 字节，SHA-256 `b86f8447851772fa616794355d11dcf117a6462a407047473e83d8bdd9faceba`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.23.0-arm64-unsigned.hap)：41,414,208 字节，SHA-256 `fc063df70553fed1fc4689e23174250c80506bce515fe866287e7f70230fc4b4`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.22.0，聊天通知与静音

2026-10-16：254 核心、139 处 TL 核对、双架构 SDK/HAP/ELF 与 13 项本包原生检查通过。见 [范围](CHAT_NOTIFICATIONS.md)、[总报告](../dist/runtime-tests/Harmogram-0.22.0-validation.json)。

- [x86_64 包](../dist/Harmogram-0.22.0-x86_64-demo-unsigned.hap)：4,914,242 字节，SHA-256 `fbd2922b080bb74e5177187d3825b2fa656edf249371d506d1d6bff6dff28614`，无 TDLib，已原生离线运行，未签名。
- [ARM64 包](../dist/Harmogram-0.22.0-arm64-unsigned.hap)：41,384,345 字节，SHA-256 `73bb5c5f74b3def7d16ffb91af29eb73a5f02eb486b486e4dd98fb6897470cdc`，含 TDLib，未运行，未签名。

真实账号、ARM64、6.1/平板仍待验。

## 历史版本：0.20.0，手动未读标记

2026-10-16：245 核心、138 处 TL 核对、严格类型/项目检查、双架构 SDK/HAP/ELF、9 项本包原生检查通过。见 [范围](CHAT_UNREAD.md)、[总报告](../dist/runtime-tests/Harmogram-0.20.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.20.0-arm64-unsigned.hap)：41,353,305 字节，SHA-256 `806808a9367ed6ff70dd7ee285f70ee34c09f51ec492c20a972c1f646030a124`，含 TDLib，未签名、未运行。
- [x86_64 包](../dist/Harmogram-0.20.0-x86_64-demo-unsigned.hap)：4,883,206 字节，SHA-256 `059fb1ba80c8f42ff3ce944d5cf70a1f4bc45d6ee1d28203d4829e70154cb4e9`，无 TDLib，未签名、已原生离线运行。

真实账号标记同步、ARM64、6.1/平板仍待验。

## 0.19.0，独立 Telegram 联系人

2026-10-16：239 核心、137 处 TL 核对、严格类型/项目检查、双架构 SDK/HAP/ELF、9 项本包原生检查通过。见 [范围](CONTACTS.md)、[总报告](../dist/runtime-tests/Harmogram-0.19.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.19.0-arm64-unsigned.hap)：41,340,726 字节，SHA-256 `233b37df87d9185dced1fedfa5b01c49ddd577589b03dd8c23e4ab5ee7f4a19f`，含 TDLib，未签名、未运行。
- [x86_64 包](../dist/Harmogram-0.19.0-x86_64-demo-unsigned.hap)：4,870,627 字节，SHA-256 `d628ef3602727f7c6275763445aa6aca35984d2b653bb1dda968e04d852caaeb`，无 TDLib，未签名、已原生离线运行。

真实联系人同步/ARM64/6.1/平板仍待验，未申请设备通讯录权限。

## 0.18.0，会话置顶操作

2026-10-16：233 项核心测试、137 处 TL 核对、严格类型/项目检查、双架构 SDK/HAP/ELF、10 项本包原生检查通过。见 [范围](CHAT_PINS.md)、[总报告](../dist/runtime-tests/Harmogram-0.18.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.18.0-arm64-unsigned.hap)：41,316,911 字节，SHA-256 `56ddc2e7b78b386822ae8ece940432ca769b5a40ee6265e86d0a34cc39970583`，含 TDLib，未签名、未运行。
- [x86_64 包](../dist/Harmogram-0.18.0-x86_64-demo-unsigned.hap)：4,846,812 字节，SHA-256 `7b7a2396ffba2b1610e0d1a4763b05ff56918a267e16ce041e8e9acb8856a147`，无 TDLib，未签名、已原生离线运行。

真实 Telegram 置顶同步/持久化/限额、ARM64、6.1/平板仍待验。

## 0.17.0，下载缓存管理

2026-10-16：225 项核心测试、135 处 TL 核对、双架构 SDK/HAP/ELF 审计、41 项本包原生检查通过（缓存 22、媒体库回归 19）。范围见 [CACHE.md](CACHE.md)、[总报告](../dist/runtime-tests/Harmogram-0.17.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.17.0-arm64-unsigned.hap)：41,298,254 字节，SHA-256 `5c5af65b94c55d6596a922e516a6bfa98501fa7e521657c6af1507aab2474d37`，含 TDLib，未签名、未运行。
- [x86_64 包](../dist/Harmogram-0.17.0-x86_64-demo-unsigned.hap)：4,828,155 字节，SHA-256 `f9562ba450f7e1f1e5164121cd9cec99f652f6e9a91eeaf0f7dbb1fad9fb4f42`，无 TDLib，未签名、已原生离线运行。

真实账号缓存、ARM64、加密数据库、6.1/平板仍待验。

## 0.16.0，共享媒体与相册二维码

2026-10-16：211 项核心测试、128 处 TL 核对、两架构 SDK/HAP/ELF 审计、36 项本包原生检查通过（媒体库 19、相册码 17）。见 [范围](SHARED_MEDIA.md)、[总报告](../dist/runtime-tests/Harmogram-0.16.0-validation.json)。0.15.0 候选未完成，由本包接续修复。

- [ARM64 包](../dist/Harmogram-0.16.0-arm64-unsigned.hap)：41,201,466 字节，含 TDLib，未签名、未运行。SHA-256 `c3dfdfc2ab9d09afef713a98433925773be38dbb018115a3b6d7bc8631b34836`。
- [x86_64 包](../dist/Harmogram-0.16.0-x86_64-demo-unsigned.hap)：4,731,363 字节，无 TDLib，未签名、已原生离线运行。SHA-256 `83f9a2363613eab08ac78b3542f68ec9ff8fe159592467df08a209b9b0c3efd3`。

真实账号/网络、ARM64、6.1/平板、物理相机和长期后台仍待验。

## 0.14.0，音乐循环/随机与队列

2026-10-16：188 项核心测试、128 处生产 TL 核对、严格类型/项目检查、两架构 SDK 构建及 HAP/ELF 审计通过。40 项本包原生检查（模式/队列 16、基础音乐/系统媒体 24），详见 [MUSIC_MODES.md](MUSIC_MODES.md)、[总报告](../dist/runtime-tests/Harmogram-0.14.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.14.0-arm64-unsigned.hap)：40,943,317 字节，含 TDLib，未签名、未运行。SHA-256 `d8f10427bb802ca11318c78b6adebddaefacb0ad6ddd1a17508088396a8a848c`。
- [x86_64 包](../dist/Harmogram-0.14.0-x86_64-demo-unsigned.hap)：4,473,218 字节，离线原生运行，未签名、无 TDLib。SHA-256 `0734885d1fe5520ab5496b57a541339fa4568f6dd157705e091bdb29f7d24774`。

实际 AAC 循环完成事件、系统展开面板循环按钮、AVSession 状态、控制中心播控、短时 Home 和释放通过。仍需签名真机、真实账号/网络、6.1/平板、锁屏/耳机/长期后台。SDK 保留能力/兼容 API 与未签名提示。

## 0.13.0：搜索筛选与公开聊天发现

2026-10-15：173 项核心测试、128 处生产 TL 字段核对、严格类型/项目检查、两架构 SDK 构建/HAP/ELF 审计通过。38 项本包原生检查：筛选/发现 19、搜索/已读回归 19，详见 [SEARCH_DISCOVERY.md](SEARCH_DISCOVERY.md)、[总报告](../dist/runtime-tests/Harmogram-0.13.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.13.0-arm64-unsigned.hap)：40,917,411 字节，含 TDLib，未签名、未真机运行。SHA-256 `ed391e23c00788324fa1932a6d9c54146627a0a4be4d76bbf9964ea46cff8acd`。
- [x86_64 演示包](../dist/Harmogram-0.13.0-x86_64-demo-unsigned.hap)：4,447,312 字节，不含 TDLib，未签名，在 5557 模拟器运行。SHA-256 `9629e8310fff60b8c04520ccd4e7c213265d8c993a33dbca00c4b14c81836317`。

修复公开资料返回时同值回调误清搜索结果、嵌套发现页未传递加入成功提示，以及日期输入后搜索不收起键盘。构建日志保留能力/兼容 API 和未签名提示。真实 Telegram/代理、ARM64 运行、6.1/平板和扫码相册仍未验；音乐平台代码本轮未改动，原生播控沿用下述 0.12.0 历史验证。

## 0.12.0：消息搜索、系统音乐播控与已读提示

2026-10-15：157 项核心测试、116 处生产 TL 字段核对、严格类型/项目检查、两架构 SDK 构建/HAP/ELF 审计通过。43 项本包运行时断言通过：搜索/已读 19、实际 AAC/系统媒体 24，详见 [SEARCH_MUSIC_READ.md](SEARCH_MUSIC_READ.md)、[总报告](../dist/runtime-tests/Harmogram-0.12.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.12.0-arm64-unsigned.hap)：40,825,952 字节，含 TDLib，未签名、未真机运行。SHA-256 `1f418f885fb96e976a43f851371d004878718b98646fc995fdfada14916bf34d`。
- [x86_64 演示包](../dist/Harmogram-0.12.0-x86_64-demo-unsigned.hap)：4,355,853 字节，不含 TDLib，未签名，已在原 5557 模拟器运行。SHA-256 `4a7cc08b6315e96b5748efd5e102a9d8556d615355fc58b1347fe6e1acf04cea`。

系统 AVSession 元数据及控制中心播放/暂停/上下曲、AVPlayer 解码/跳转、短时 Home 后续播与停止清理已验。Telegram 搜索/已读数据为模拟；真实账号/网络、ARM64、6.1/平板、锁屏/实体耳机和长期后台待验。增加 `audioPlayback` 后台模式与 `KEEP_BACKGROUND_RUNNING`，仅实际音乐播放时申请任务。SDK 保留设备能力/兼容 API 与未签名提示。

## 0.11.0：外部链接接收与暂存

2026-10-15：134 项核心测试、111 处生产 TL 字段核对、严格类型/项目检查、两架构 SDK 编译及 HAP/ELF 审计通过。本轮 31 项运行时断言通过（链接 23、草稿/重连 6、系统 URI 拒绝匹配 2），范围见 [INCOMING_LINKS.md](INCOMING_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.11.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.11.0-arm64-unsigned.hap)：40,089,066 字节，含 TDLib，未签名、未真机运行。SHA-256 `9f014262f91ac51a23f9cd06c0819191e3194d87da49bb0d6dd79c16d15a13af`。
- [x86_64 演示包](../dist/Harmogram-0.11.0-x86_64-demo-unsigned.hap)：3,618,967 字节，不含 TDLib，未签名，已在原 5557 模拟器离线运行。SHA-256 `b343ca1714daa3f145096137b7b633cd198daf47b8fa10c6be575f492f6a7ae1`。

`tg://` 使用未指定应用的系统隐式冷/热启动；HTTP(S) 只验证指定 bundle、未指定 Ability 的匹配，不表示浏览器默认处理或已验证 App Linking。核心测试覆盖未登录门禁，运行时只验欢迎页暂存及离线会话。真实账号/代理网络、ARM64、6.1/平板与系统扫码相册仍待验。SDK 保留设备能力、兼容 API 与未签名提示。

## 0.10.0：代理链接和共享扫码预览

2026-10-15 完成本批记录：123 项核心测试、111 处生产 TL 字段核对、严格类型/项目检查、两架构 SDK 编译/HAP/ELF 审计通过。本轮 64 项运行时检查通过（链接导入 13、实际粘贴 5、设置/文件 19、联系人/群聊/系统相机 27），另 1 项系统扫码相册打开待验，未计入通过数。范围与限制见 [PROXY_LINKS.md](PROXY_LINKS.md)、[总报告](../dist/runtime-tests/Harmogram-0.10.0-validation.json)。

- [ARM64 包](../dist/Harmogram-0.10.0-arm64-unsigned.hap)：40,040,286 字节，含 TDLib，未签名、未真机运行。SHA-256 `9dc6fd71b27e631082ce98ebfcdbe1540ee67f9fe961546df7fce7c549803e6a`。
- [x86_64 演示包](../dist/Harmogram-0.10.0-x86_64-demo-unsigned.hap)：3,570,183 字节，离线模式，不含 TDLib，未签名。SHA-256 `8b35f22bd58a6cefb36cd74b96ba4c52ca5838aeb61a3e2a94a00091c9becc1f`。

恢复的测试目标为 `127.0.0.1:5557`，Mate 90 Pro Max / HarmonyOS 7 / API 26 / x86_64 / 1320×2848。原生系统相机打开，图库控件存在但自动点击没有打开相册；原因尚未确认。真实代理、账号/网络、ARM64、物理识码和 6.1/平板仍待验。历史包与报告保留；SDK 仍有设备能力、兼容 API 和未签名提示。

## 0.9.0：设置、代理与安全附件回收

2026-10-14：109 项核心测试、110 处生产 TL 字段核对、严格类型/项目检查和两架构 SDK 编译/HAP/ELF 审计通过。设置/代理 19 项模拟器与实际文件检查通过，包含偏好重启持久化、代理启停状态、未提交附件回收及已提交文件 SHA-256 保护，见 [SETTINGS_CONNECTION.md](SETTINGS_CONNECTION.md)。

- [ARM64 包](../dist/Harmogram-0.9.0-arm64-unsigned.hap)：39,965,163 字节，含 TDLib，未签名、未真机运行。SHA-256 `a10216dbc289acdd5c80e7eea56eac9a181e6a8f1e3b5f7fd7644879810d8f3e`。
- [x86_64 演示包](../dist/Harmogram-0.9.0-x86_64-demo-unsigned.hap)：3,495,064 字节，不含 TDLib，未签名、已在离线模拟器运行。SHA-256 `ffcb06ff4d8664654b05b20671e3a7830aec71a3f378c0d1fd4ef61842ec6533`。

SDK 保留设备能力、兼容 API 与未配置签名提示。真实代理、真实账号/网络上传、ARM64 和 6.1/平板仍待验；测试中的代理配置与延迟均为离线合成。

最终总计 74 项本包运行时检查通过（设置 19、附件 39、草稿/重试 16），报告与哈希见 [0.9.0 验证总报告](../dist/runtime-tests/Harmogram-0.9.0-validation.json)。消息操作的 0.8.0 历史 26 项记录继续保留，不计入本轮 74 项。

## 0.8.0：单附件发送与视频准备修复

2026-10-13：图片/H.264 MP4/文件选择、沙箱准备、说明/回复、分类型群权限、每聊天附件保留、上传状态与文档保存已接入。95 项核心测试、99 处生产 TL 字段核对、严格类型/项目检查和两架构 SDK 编译/HAP/ELF 审计通过。

- [ARM64 包](../dist/Harmogram-0.8.0-arm64-unsigned.hap)：39,803,020 字节，含 TDLib、未签名。SHA-256：`23594786c41e09da2b7beb328dc83404b46426c2dffdf4d295e43cc5a2b53dd0`。
- [x86_64 包](../dist/Harmogram-0.8.0-x86_64-demo-unsigned.hap)：3,332,917 字节，不含 TDLib。SHA-256：`0d15dfe86be6a40378b88034febad2b22ff06cfae42f1632991c400cdeae37af`。

新增 `libattachmentmeta.so`，使用后台 AVSource 读取视频编码，两架构编译/链接与审计通过。修复后 x86_64 包通过 39 项附件/文件断言、26 项消息和 16 项草稿回归，共 81 项；实际文件往返 SHA-256 一致。三份报告绑定当前两包，见 [总报告](../dist/runtime-tests/Harmogram-0.8.0-validation.json)。早期审批问题已恢复，失败记录保留。普通真机仍需签名；真实账号/网络上传、ARM64、系统图库实际选择结果和 6.1/平板待验。范围见 [OUTGOING_MEDIA.md](OUTGOING_MEDIA.md)。

## 0.7.0：草稿/发送/连接架构

2026-10-13：输入控制、草稿同步、发送与重试、单连接所有权拆入核心层。跨会话文本/回复保留、草稿列表预览、复杂草稿保护、冲突选择和失败消息重试已接入。84 项核心测试、91 处生产 TL 字段核对、严格类型与项目检查通过；本轮原生验证记录见 [COMPOSER_SESSION.md](COMPOSER_SESSION.md)。

- [ARM64 包](../dist/Harmogram-0.7.0-arm64-unsigned.hap)：39,637,272 字节，含 TDLib，未签名、未真机运行。SHA-256：`2218da0bd58c56ccd2fbf9cc724cd61a20c1c8e9a1bccebc7f5c9ea230188fd8`。
- [x86_64 演示包](../dist/Harmogram-0.7.0-x86_64-demo-unsigned.hap)：3,167,275 字节，不含 TDLib。SHA-256：`025ea74aad0d9598edc2389157d125e7bcfc3df5ac745414f96053fdd8422947`。

两包 SDK 构建及 HAP/ELF 审计通过；最终 x86_64 包已安装，42 项 UI 断言（26 项消息操作 + 16 项草稿/重试）通过。仍有设备能力、兼容 SDK 和未配置签名提示。真实账号、云端草稿、重启恢复、HarmonyOS 6.1/ARM64 真机运行尚未验证。旧版本记录保留。

## 0.6.0：常用消息操作

2026-10-13：回复、文本编辑、删除范围确认、转发、系统复制与多行输入已接入。核心测试 66 项、生产 TL 字段核对 78 处、本轮模拟器 26 项 UI 断言通过，详见 [MESSAGE_ACTIONS.md](MESSAGE_ACTIONS.md)。

- [ARM64 包](../dist/Harmogram-0.6.0-arm64-unsigned.hap)：39,539,094 字节，含 TDLib，未签名、未真机运行。SHA-256：`30da7f8527a33fcc89b9b89db946a59877e8df3eff16cb3da67ee5a0e2c5bd77`。
- [x86_64 演示包](../dist/Harmogram-0.6.0-x86_64-demo-unsigned.hap)：3,069,097 字节，已安装验证，不含 TDLib。SHA-256：`e420e0c9a7949a27d30a2c9105cbf00a3953ba423ec81f30db5f43d1f6929a9d`。

最终证据：`dist/runtime-tests/messages-20261013-run3/validation.json`。下文保留旧版记录。

## 0.5.0：群聊与扫码联系人

2026-10-13：群类型、发送者身份/头像、成员列表/@、资料/权限、邀请/创建群和扫码联系人入口已实现。官方 Telegram 源码参考与实际验证范围见 [GROUPS_QR.md](./GROUPS_QR.md)。核心测试 56 项、生产 TL 字段核对 68 处通过；最终模拟器的 28 项群聊/扫码 UI 断言通过。

- [ARM64 包](../dist/Harmogram-0.5.0-arm64-unsigned.hap)：39,408,446 字节，包含真实 TDLib，未签名、未真机运行。SHA-256：`4416be8cd83a2dc5b6b8cb6216755575427cd714faaf38ea9bbfd3e5e3581bd6`。
- [x86_64 演示包](../dist/Harmogram-0.5.0-x86_64-demo-unsigned.hap)：2,938,445 字节，已安装并做最终回归，不包含 TDLib。SHA-256：`77fb7aef5972d439f76144e87554de2d460bf49f33da646a6793d250e87b1d71`。

两包均完成 SDK 编译与 HAP/ELF 审计。真实扫码结果、相册图片识别、真实 Telegram 账号、真机/HarmonyOS 6.1 和论坛独立话题尚未验证或实现。系统相机/相册界面的打开与取消已实测；离线演示明确使用模拟扫码结果。最终报告位于 `dist/runtime-tests/social-20261013-final/validation.json`。

## 0.4.1：气泡按内容适配

2026-10-12：气泡取消固定宽度，由 ArkUI 测量文字与时间/状态的实际大小；长消息达到上限后换行，高度随行数增长。媒体卡片保留有界宽度。当前鸿蒙 7 手机模拟器的 17 项实际边界和媒体入口检查通过，见 [DESIGN.md](./DESIGN.md)。

- [ARM64 包](../dist/Harmogram-0.4.1-arm64-unsigned.hap)：39,078,344 字节，包含真实 TDLib，未签名、未真机运行。SHA-256：`0a4b64b01ff38ac7c035eb61efcb1f6e019f5fe14d137c4b25ca342ae2142056`。
- [x86_64 演示包](../dist/Harmogram-0.4.1-x86_64-demo-unsigned.hap)：2,608,347 字节，已在模拟器安装验证，不包含 TDLib。SHA-256：`9776e201c71dd84c0059b86807c02e8199332930728a6e7cd56426746181da5f`。

两包 SDK 构建及 HAP/ELF 审计通过，严格类型与项目配置检查通过。真实群聊、真机、HarmonyOS 6.1、系统字号缩放和宽屏运行仍待验证。下文保留历史构建记录。

## 0.4.0：沉浸光感与玻璃播放器

2026-10-12：ARM64 包 39,075,387 字节，包含真实 TDLib；x86_64 离线包 2,605,390 字节。两包均未签名，SDK 构建与架构审计通过。当前模拟器包已实际安装，22 项玻璃界面/播放器观察断言通过，见 [DESIGN.md](./DESIGN.md)。

target SDK 已升至 `26.0.0`，compatible SDK 保留 `5.0.0(12)`。启用模块沉浸材质配置，新增 API 以能力与版本守卫控制，保留磨砂回退。HarmonyOS 6.1、MatePad 与 Mate 真机仍待实测。

ARM64 SHA-256：`d93458bd4adb4983e9f6061f7eea639dea0ec6ac91ee280cb0d10349f49ac31b`。模拟器 SHA-256：`d4aa83f1d626c48cc810241021d77b1027cada00a98ec45ee79feb3f0806daab`。

## 0.3.0：媒体浏览与下载

2026-10-12 已导出 `dist/Harmogram-0.3.0-arm64-unsigned.hap`（39,005,940 字节，包含真实 TDLib）和 `dist/Harmogram-0.3.0-x86_64-demo-unsigned.hap`（2,535,939 字节，离线模拟器包）。两包均完成 ArkTS/C++ 构建和 ZIP/ELF 架构审计，尚未签名。

x86_64 包已在当前 HarmonyOS 7 镜像直接安装，图片、视频和保存流程通过 19 项运行时断言；ARM64 包尚未在真机运行。详细范围见 [MEDIA.md](./MEDIA.md) 与 `dist/runtime-tests/media-20261012/validation.json`。模拟器镜像的免签名安装行为不代表普通真机也能免签名。

ARM64 SHA-256：`e117657d30f778282b99119b801be004c4083f0cde00b91c05a1b0b74d006eee`。模拟器 SHA-256：`b8617f0f070ed48276969469442836ef2e06127d84d2048fc1d25418ab229b5b`。

构建命令：`./scripts/build-hap.ps1 -Target default` 与 `./scripts/build-hap.ps1 -Target emulator`。下文保留历史构建记录。

## 0.2.0：首次包含 TDLib

2026-10-12 新增 [Harmogram-0.2.0-arm64-unsigned.hap](../dist/Harmogram-0.2.0-arm64-unsigned.hap)，气泡和键盘避让修复后重新构建，当前 38,329,071 字节（约 36.55 MiB）。[包元信息](../dist/Harmogram-0.2.0-arm64-unsigned.manifest.json) 为 `tdlibIncluded=true`、`signed=false`、`deviceTested=false`。离线演示入口保留；真实登录与收发尚未实测。

真实 TDLib 的交叉编译、动态依赖与 HAP 内导出检查已通过。构建细节见 [TDLIB_BUILD.md](./TDLIB_BUILD.md)。下文保留首次 0.1.0 离线构建记录；签名和设备验收步骤同样适用于 0.2.0。

## 初始版本：0.1.0，离线包

2026-10-12 已在本机完成真实 HarmonyOS SDK 编译和 HAP 打包。当前包是 **debug、arm64、未签名、未包含 TDLib** 的开发包；普通 HarmonyOS 真机需要匹配设备的调试签名才能安装。

本次产物：[Harmogram-0.1.0-arm64-unsigned.hap](../dist/Harmogram-0.1.0-arm64-unsigned.hap)，1,647,022 字节；[SHA-256](../dist/Harmogram-0.1.0-arm64-unsigned.hap.sha256) 与 [真实包元信息](../dist/Harmogram-0.1.0-arm64-unsigned.manifest.json) 一并保存。构建脚本已实际运行通过。

## 本机已验证环境

| 项目 | 实际值 |
| --- | --- |
| DevEco Studio | `E:\DevEco Studio`，26.0.0 |
| SDK | `E:\DevEco Studio\sdk\default`，26.0.0.105 / API 26 |
| Node / Hvigor | 24.14.1 / 6.26.8，使用 IDE 内置工具 |
| Native | `sdk\default\openharmony\native`，OHOS arm64 |
| 工程 API 声明 | 当前 target `26.0.0`，compatible `5.0.0(12)` |
| 应用标识 | `com.example.harmogram`，开发占位标识 |

当前 DevEco 要求使用它内置的编译 SDK。工程不再显式写 compileSdkVersion，交由工具链选择。最低与目标 API 声明不能替代设备兼容性测试；两台设备的实际 API 和运行结果将在连接后记录。

## 命令行复现

在 PowerShell 7 中，从工程根目录运行：

```powershell
./scripts/build-hap.ps1 -DevEcoHome 'E:\DevEco Studio'
```

脚本使用 IDE 的 Node/OHPM/Hvigor，同步本地依赖、构建并校验包内容，在 `dist` 导出未签名 HAP、SHA-256 与元信息记录。日志位于 `dist/build-logs`。工具链首次初始化可能需要网络获取其包管理器；当前应用没有远程 OHPM 依赖。脚本不会安装设备应用或配置签名。

原始输出为 `entry/build/default/outputs/default/entry-default-unsigned.hap`。包内检查通过：

- `module.json`，入口为 EntryAbility。
- `ets/modules.abc`、`resources.index` 和页面资源。
- `libs/arm64-v8a/libharmogram.so` 与 `libc++_shared.so`。
- 初始 0.1.0 没有 `libtdjson.so`；0.2.0 已打包该库，等待设备运行验证。

## 签名后安装与验收

在 DevEco Studio 打开 `E:\Harmogram`，按 [华为自动签名说明](https://developer.huawei.com/consumer/cn/doc/HarmonyOS-Guides/ide-signing-auto) 配置 HarmonyOS 调试签名。连接并授权调试设备，或使用官方支持的设备注册方式后，再生成与该设备匹配的已签名 HAP。签名配置与证书保存在本地。

脚本导出的是未签名包；签名完成后通过 IDE 的 Run 安装已签名构建，或使用 IDE 输出的 `*-signed.hap`。不要把给未签名文件改名作为签名步骤。

首轮只验收离线演示，不需要 Telegram 账号或 API 凭据：

1. 启动应用并进入“离线演示”，确认会话列表、搜索和聊天页面可用。
2. 发送演示文本、加载历史、返回并重新打开会话；确认不会出现重复或串会话消息。
3. 在手机和 MatePad 分别测试竖屏/横屏、单栏/分栏、输入法弹出和消息滚动。
4. 切换前后台、关闭并重新启动；记录卡顿、崩溃与异常日志。

鸿蒙 6.1 与 7 的兼容性目前未实测。通过离线验收后，在当前已接入 TDLib 的 0.2.0 版本验证真实账号的授权、双向文本收发、断网与重启恢复。
