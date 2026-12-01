# Jmake 实施决策

## I001 · 2026-12-01 · G0-BASE · 已获批准

用户本轮授权覆盖文档中“待启动”和“无 HEAD 待授权”的历史状态。仅在 work 开发、创建初始本地提交及隔离分支；四个 Git 包保留独立仓库，位置定为 work/packages/<name>（父仓忽略其内容）。不做远程发布。产品合同仍以 docs 的最终决策和本轮用户指令为准。

## I002 · 2026-12-01 · G1 · 实施选择

冻结 docs/development/p1-api.md 和 src/core/types.ts 为首批公共接口。Main 拥有类型、注册与实例规划；Worker A 拥有通用图/受管执行，Worker B 拥有 CLI/请求生命周期，Reviewer 独立建立黑盒证据。接口调整由 Main 通知后统一修改，不改变批准语义。

## I003 · 2026-12-01 · G0 · 配置可见性

当前 turn_context 真实值是 gpt-6.1-sol/high；未暴露 Fast。原生 spawn 可显式选模型/effort，未提供 service_tier；按用户最新授权继续，并逐个核对可见记录，未知值明确保留。未修改 Gateway 或全局配置。

## I004 · 2026-12-01 · 全阶段 · 用户追加授权

原合计 jobs≤10 物理核的限制取消。nproc 与进程 affinity 实测可用 20 个逻辑 CPU，Main 可统一分配全部 20；不允许每个并行 Worker 各开满 20。当前 Graph/CLI/Reviewer 各限 -j2，Main 轻量 TS/测试，后续内核构建按剩余预算分配。仿真任务最多 2 个不变。权限现为 unrestricted/never，已直接执行成功，无待批准管理任务。未修改父目录旧文档。
