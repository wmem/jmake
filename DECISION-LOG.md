# Jmake 实施决策

## I001 · 2026-12-01 · G0-BASE · 已获批准

用户本轮授权覆盖文档中“待启动”和“无 HEAD 待授权”的历史状态。仅在 work 开发、创建初始本地提交及隔离分支；四个 Git 包保留独立仓库，位置定为 work/packages/<name>（父仓忽略其内容）。不做远程发布。产品合同仍以 docs 的最终决策和本轮用户指令为准。

## I002 · 2026-12-01 · G1 · 实施选择

冻结 docs/development/p1-api.md 和 src/core/types.ts 为首批公共接口。Main 拥有类型、注册与实例规划；Worker A 拥有通用图/受管执行，Worker B 拥有 CLI/请求生命周期，Reviewer 独立建立黑盒证据。接口调整由 Main 通知后统一修改，不改变批准语义。

## I003 · 2026-12-01 · G0 · 配置可见性

当前 turn_context 真实值是 gpt-6.1-sol/high；未暴露 Fast。原生 spawn 可显式选模型/effort，未提供 service_tier；按用户最新授权继续，并逐个核对可见记录，未知值明确保留。未修改 Gateway 或全局配置。

## I004 · 2026-12-01 · 全阶段 · 用户追加授权

原合计 jobs≤10 物理核的限制取消。nproc 与进程 affinity 实测可用 20 个逻辑 CPU，Main 可统一分配全部 20；不允许每个并行 Worker 各开满 20。当前 Graph/CLI/Reviewer 各限 -j2，Main 轻量 TS/测试，后续内核构建按剩余预算分配。仿真任务最多 2 个不变。权限现为 unrestricted/never，已直接执行成功，无待批准管理任务。未修改父目录旧文档。

## I005 · 2026-12-01 · 全阶段 · 用户最新执行策略

用户再次明确“环境没有 CPU 限制，可以使用所有 CPU”。项目不设置额外 CPU 上限，使用实际可见全部资源（目前 20 逻辑 CPU）；Main 按任务负载统一安排，短小回归无需人为开满，单项大型编译可取得全部空闲 CPU。继续避免多个 Worker 同时各开满造成超卖，仿真最多 2 个不变。

## I006 · 2026-12-01 · 全阶段 · 用户最新授权

用户明确“仿真也没有限制”，覆盖 I004/I005 和初始授权中的仿真最多 2 个约束。CPU 与仿真均不设项目额外上限，Main 按环境实际资源、内存、磁盘与输出隔离协调并行。真实设备操作、宿主 insmod、系统安装和远程 push 的授权边界没有变化。

## I007 · 2026-12-01 · 全阶段 · 用户持续推进授权

用户要求环境阻塞时先完成可完成项；确需修改需求时给出建议、记录原/新/理由/影响并按建议推进。继续优先实现既定能力；不因环境缺口伪造 PASS，涉及真实设备/宿主操作/远程发布仍遵守具体授权边界。

## I008 · 2026-12-01 · Kernel 环境准备 · 实施选择

从批准的 Ubuntu/BusyBox Git HEAD 只读 archive 至 work/.cache/guest，以隔离源码副本和 O= 目录构建。实际 Ubuntu kernel.release 为 6.8.12，不用源码目录名冒充 Ubuntu -138 ABI。jobs14 的 kernel+modules、静态 BusyBox 已真实退出0；rootfs 真 UML 启动/关机退出0。保留脚本、配置、Module.symvers 和日志，后续用同树接 CT2/3。尚不签收实际 Case/ABI。

## I009 · 2026-12-02 · G1/P2 动态依赖 · 实施选择

Ninja 1.11.1 的 GCC depfile parser 把头文件名中的单引号拆开，导致 no-op 重编。不是改变文件名要求或目录前缀别名：原生 runner 读取 GCC Make 转义，转换为 Ninja 已支持的 deps=msvc 依赖行接口，以完整真实绝对路径记录 .ninja_deps。编译器 argv 不变、不逐边启动 Node、不默认内容 hash。真实含空格/单引号/美元头的首编、no-op、改头重编 fixture 已过；Reviewer 保留原反例独立复验。旧 .d 在工具启动前删除，防止成功退出却复用历史 depfile。

## I010 · 2026-12-02 · P3 API 写锁 · 合同修复

独立Reviewer实测spm维护API可绕过install持有的工程锁删除在途包。Main公开导出既有withProjectLock（同一ALS重入/原生flock），spm普通写API和Installer同样包住整个操作；只读list/status仍不写状态。当前根清单的依赖scope优先历史dev位，与旧xspm同义。另修Command返回字符串时--json必须JSON编码，防机器输出成为裸文本。均为已批准语义的缺陷修复，不改变产品能力。

## I011 · 2026-12-02 · FW4 通用保旧输出 · 实施中

Rule新增可选preserveOnFailure，默认false保持F02。Graph Worker实现原生完整备份提交、失败/恢复时幂等还原及显式失效代次，真实final文件仍在Core所有权/验证内。Firmware本身仍同目录临时生成和校验后原子发布。待中断窗口和独立审阅通过才签FW4，不用只托管staging绕过最终产物合同。

## I012 · 2026-12-02 · 公共插件执行锁 · 实施选择

公开根导出withProjectLock并不能让私有npm树中的插件凭空解析运行CLI的包。Context新增ctx.withProjectLock(fn)，供插件持同一可重入工程锁覆盖managed执行和后续inspect/receipt读取；无需插件私有导入或依赖Node父级偶然解析。字段由Main统一，默认写操作互斥语义不变。

## I013 · 2026-12-02 · CTest 自构建接入 · 实施选择

保留旧Native/Kernel/BusyBox/rootfs等构建算法，采用显式ctx.buildTransient(targets,refs?,options?)提供临时Target完整请求，避免重复default或要求额外配置入口；只在显式Step调用。Main统一实现，和原ctx.build同生命周期/结果/重入限制，临时声明不污染原Registry。当前成功实例metadata随结果交接，动态协议ID可放受管ctest-info角色。两组正式CLI实测覆盖正常/no-op/静态依赖/请求身份、默认一次、隔离、冲突/空映射、Hook递归与after失败无角色。未把ctx.managed成功充作完整请求。
