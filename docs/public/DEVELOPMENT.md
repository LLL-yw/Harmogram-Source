# 开发与构建

## 核心检查

使用 Node.js 24+，在仓库根目录执行：

```powershell
npm ci
npm test
npm run typecheck
npm run check
```

发布工具另有 `node scripts/check-release-export-0.131.mjs`，CI 同步执行。它用隔离的合成文件检查源码提交与包哈希导出、重复准备保留已发布记录、拒绝混用不同源码包；不编译 SDK、不登录账号或访问网络。

测试包含纯数据源、操作层、模拟传输、平台适配及构建入口的隔离检查。部分检查使用 PowerShell 7，因此 CI 配置为 Windows runner。这里不编译 ArkTS，也不启动鸿蒙模拟器。

0.131.0 的 Git 导出源码在独立目录完成 `npm ci`、1730 项测试、严格类型和项目检查。远端 [核心 CI](https://github.com/LLL-yw/Harmogram/actions/workflows/core.yml) 与本地结果分别记录，请核对对应提交。

0.132.0 新增登录前本地参数检查，构建源 `b3a106b` 的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/40094321667) 已通过。1749 项核心、426 处 TL、三个 SDK/HAP/ELF 构建与本轮 51 项原生/9 张实际截图通过；范围仅为登录准备、离线发送、离线验证码与真实本地库诊断，不表示真实账号已登录。源码与包对应关系随 Releases 的 BUILD_SOURCE.json 提供。

## 原生应用

0.142.0 原始GIF有界原生预览，源5d7753f的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/41389099503) 成功，1991核心/460TL/三SDK/57本包原生/16实际图（10黑）通过。原生ImageSource/PixelMap/ImageAnimator，手动开始、native循环/暂停回调、重载与后台/退出释放；收藏资源仍不能导出，原消息保存fresh检查。两次SDK重名/异常及误改调用失败保留，最终原生全过；峰值内存、真实账号/服务器/ARM真机未验，GIF搜索/发送/收藏增删未做。

0.141.0 入站动图与收藏目录，源148e178的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/41384285081) 成功；1969核心/460TL/三SDK-HAP-ELF/56本包原生/17实际原图（11黑）通过。明确MP4静音循环、暂停/后台、目录完整重查/筛选/保护预览，无收藏资源外部保存权限。原始GIF仅下载/文件选项；搜索/发送/收藏增删及真实账号/服务器/ARM真机未验或未做。原SDK对象展开编译失败和入站错误隐私预期分别归档，修后通过，父聊天保护保留。

0.140.0 关联名单调整已验：1931核心/455TL/三SDK/59同包原生/17实际图（9黑）。构建源534d2a8的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/41379516283) 通过；移除原生、添加/多目标核心。首次选择行未刷新失败独立保存，修后scope/勾选/enabled状态及旧行回调检查通过；结果未知仅连接内锁定。真实账号/服务器/ARM真机及冷启动未知恢复未验。

0.139.0 已有固定共享目录创建邀请链接，构建源 `56688f1` 的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/40889822573) 实际通过；1901核心/451TL/三SDK-HAP-ELF/59本包原生/17实际原图（9黑）通过。适用超级群/频道、typed限额、防普通群升级、独立确认和完整回读；未知结果当前连接内锁定新建。修正旧共享合成样例的非法规则，保留实际四成员；精确异常仅核心，非共享转换/真实账号/服务器/ARM真机仍待补验。

0.138.0 新增共享邀请链接独立撤销，构建源 `7644578` 的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/40838841389) 实际通过；1869核心/446TL/三SDK-HAP-ELF/55本包原生/16实际原图（9黑）通过。单条及最后一条链接确认撤销，保留其他链接、文件夹/已有聊天和两个草稿，未知结果不重试。精确异常仅核心；真实账号/服务器/ARM真机和新链接创建仍未验或未做。

0.137.0 独立共享链接名称编辑/清空，构建源 `881f934` 的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/40196916245) 通过；1844核心/445TL/三SDK-HAP-ELF/54本包原生/17实际原图（9黑）通过。原URL/关联名单/其他链接/草稿保留，普通群升级路径阻断；精确竞态与未知结果仅核心。真实账号/服务器/ARM真机和创建/撤销链接未验或未做。

0.136.0 固定新增核对页顶部排列/主次按钮和邀请条目scope绑定，构建源 `34eb3ba` 的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/40127960344) 成功；1823核心/442TL/三SDK-HAP-ELF/54本包原生/20实际原图（6黑）通过。旧条目回调竞态仅核心，模拟器未注入；账号/服务器/ARM真机/平板/字体缩放仍未验。

0.135.0 共享邀请链接只读目录/详情接入，构建源 `4937dbd` 的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/40125767172) 通过；本地1822核心/442TL/三SDK-HAP-ELF/53本包原生/19实际原图（6黑）通过。示例关联限定群组，列表顶部间隙40像素；两个被替代候选独立归档，不算最终验证。真实账号/网络/真机和链接创建编辑撤销未验或未做。

0.134.0 新增主列表/归档已加载会话选择器，构建源 `204c794` 的 [CI](https://github.com/LLL-yw/Harmogram/actions/runs/40119796995) 通过。本地 1802 核心、435 TL、三个 SDK/HAP/ELF、65 本包原生及 30 张实际原图通过；4 张受保护内容全黑。成员、固定配置分别回读，两个草稿与归档位置保留；共享管理和真实服务器未验。

0.133.0 的 [构建源 CI](https://github.com/LLL-yw/Harmogram/actions/runs/40109482066) 已通过；本地 1776 核心、427 处 TL、三个 SDK/HAP/ELF、54 项本包原生和 11 张实际截图通过。新增初始化失败恢复，明确拒绝后先核对授权再重试；超时或未知结果不能直接重放。业务与精确异常注入仍为合成，真实 TDLib 只未配置客户端的本地诊断。

1. 安装 DevEco Studio，并配置 HarmonyOS SDK、Native 工具链与 OHPM。
2. 在 IDE 打开仓库并同步 OHPM 依赖。`hvigorfile.ts` 使用 DevEco 内置的 HarmonyOS 插件。
3. 先构建 `emulator` 独立离线演示目标。真实账号入口还需要对应架构的 TDLib。
4. 真机安装需配置自己的应用标识、签名和设备。仓库中的 `com.example.harmogram` 是开发占位标识；不提交签名文件。

本机采用的构建入口：

```powershell
# 修改为自己的 DevEco 安装目录
./scripts/build-hap.ps1 -DevEcoHome 'E:\DevEco Studio' -Target emulator
./scripts/build-hap.ps1 -DevEcoHome 'E:\DevEco Studio' -Target default
./scripts/build-hap.ps1 -DevEcoHome 'E:\DevEco Studio' -Target emulatorlive
```

三个目标依次为 x86_64 离线包、ARM64 含库包、x86_64 含库包。含库目标需先准备相应的 `entry/libs/<ABI>/libtdjson.so`。它们和 SDK 不随源码上传；固定来源与补丁见 `scripts/native-sources.json`、`scripts/build-tdlib.ps1` 和 `scripts/patches/`。

已完整验证的版本禁止原地重建覆盖，先递增 AppScope 和 AppVersion。HAP、SHA-256、构建日志及版本范围在本地 `dist/` 生成；通过检查后再准备 Releases 资产。

## 本地验证与公开信息

- 离线演示、真实 TDLib 本地诊断、真实账号/真机结果分别记录。
- 使用自己的 Telegram API ID/API Hash，不提交凭据、数据库或会话文件。
- `scripts/prepare-github-release.mjs` 从已验证索引生成公开摘要和本地发布资产清单；它不会创建远端仓库或发布 Release。
- SDK 编译、模拟器和真机检查需要相应环境，GitHub 核心 CI 不代表这些结果。

## 许可

项目整体许可证尚未选定。依赖来源与随包声明见根目录 `THIRD_PARTY_NOTICES.md` 及 `docs/public/licenses/`。
