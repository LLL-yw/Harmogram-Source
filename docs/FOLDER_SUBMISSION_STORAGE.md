# 文件夹创建的最小提交保护与存储诊断

2026-10-22，0.112.0/code113。此阶段只实现独立 journal 和 ASSET 适配器/诊断页，**尚未实现或接入文件夹创建 UI/RPC**。正式创建仍待后续的非空范围、fresh 数量限制、独立确认、typed ID 与完整配置回读。完整交付状态以[索引](../dist/LATEST_VALIDATED.json)和[总报告](../dist/runtime-tests/Harmogram-0.112.0-validation.json)为准。

`FolderSubmissionJournal` 在每个 mode/account 下只允许一条未知创建标记，不按名称区分或重试。持久记录只有版本、操作 createChatFolder、模式、账号以及随机令牌/时间；没有文件夹名称、成员 ID、规则、草稿。逻辑 namespace 为 `harmogram.folder-creation.v1.<mode>.<userId>`，与投票完全分开。没有超时自动解锁、旧标记淘汰或按同名目录自动认领。

每次 reserve 先读取旧记录，CSPRNG 生成 16 字节令牌，再写入和精确读回；clear 需要当前模式/账号、操作、确切令牌及时间一致，并同样完成写入/读回。读、锁定、损坏、熵、写入或读回失败均拒绝确认。写入已提交但响应丢失时仍报错，后续显式读取能发现标记，不能因此自动再创建。旧页面令牌不能清掉同一时间戳的新尝试。输入和返回值均复制，两个 journal 实例的 Promise 队列覆盖同一 JS 进程内服务替换；不保证多进程锁、底层原子性或断电落盘。

`FolderSubmissionAssets` 使用 ASSET SECRET、DEVICE_FIRST_UNLOCKED、UTF-8 严格解码与 1023 字节上限。alias 仅含独立 `harmogram.folder.<diagnostic|submission>.v1` 前缀和逻辑 namespace 的 SHA-256。只有 ASSET 24000002 被当作不存在；其他错误不会当成空记录。清理用最小 `pending:null` 文档加回读，保留账号/操作 envelope。正式区适配器可用但未接入产品创建流程，本版本只实例化 diagnostic。

欢迎页需显式展开“本地文件夹存储诊断”，首次与每次进程重启都必须先读，之后才可写/清。只操作 demo/1000 的独立合成标记，不发网络请求，不显示随机令牌或账号标识。诊断页明确提示尚未接入创建。旧投票诊断和正式投票 journal 不改源码、不改命名空间。

24 项新增核心测试覆盖最小字段、损坏/未知字段/跨账号、熵与容量、失去响应、读回不符、旧令牌、同进程并发和投票逻辑存储隔离。锁定/损坏/容量错误由注入存储模拟，不能称为真实 ASSET 锁屏故障测试。

原生检查已通过：文件夹存储17项、旧投票存储14项、改名20项、AVSession14项和真实TDLib本地12项。两轮 force-stop/start、三不同PID、写后与清后恢复、投票诊断标记保留及基线恢复由 DOM/PID 记录核对；它只证明正常应用进程重启，不证明突然断电。13张普通截图均通过像素核验并实际view_image复看，截图/PID/DOM与HAP SHA绑定，validate --reviewed、record与索引更新完成。总计1394核心、366 TL、77本包原生，双架构三包SDK/HAP/ELF通过。

录音和剪贴板均不使用，真实账号/服务器未验；真实 TDLib 只做版本/提交/回调/关闭的本地诊断。三包未签名，仅 x86_64 运行，ARM64 仅构建/ELF，真机和鸿蒙6.1未验。下一步见[创建设计](FOLDER_CREATION_NEXT.md)。
