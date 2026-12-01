# Jmake 开发状态

2026-12-01：正式开发已由用户授权；本会话为唯一 Main，未创建替代 Main。当前 G0 → G1，P1 尚未签收。工作目录是唯一正式仓库；父目录、旧工具和真实工程只读。

## 环境与执行权限

会话 01a2323b-58f3-7bb1-9e6c-0fb36dcce412 的 turn_context 显示 gpt-6.1-sol / high；service_tier 未暴露，用户已设置 Fast，不修改全局配置。Node 24.15.0、npm 11.12.1、Ninja 1.11.1；10 物理核。用户追加授权允许全部可用 SMT 逻辑 CPU；nproc/affinity 实测 20，首轮每个验证 jobs=2，当前轻量验证按实际需要分配，项目无额外 CPU 限额，可用全部 20 线程，仿真并发数量限制亦已由用户取消，按实际资源协调。无远程 push、系统包安装、宿主 insmod 或设备动作授权。

## 任务与下一动作

| ID | Owner / 分支 | 范围 | 状态 / 下一动作 |
| --- | --- | --- | --- |
| G0-BASE | Main / master | 阅读、配置核对、Git 基线、API v0 | 基线 2f680a2 已提交；依赖安装退出 0 |
| G1-GRAPH | Worker A / g1/graph | 文件图、Ninja、原生 runner、互斥恢复和清理 | 运行中：/root/graph，.worktrees/graph；只修改图与执行器范围 |
| G1-CLI | Worker B / g1/cli | 定位/CLI、Command、Hook 请求执行器 | 运行中：/root/cli，.worktrees/cli；使用冻结 planner/graph 接口 |
| G1-REVIEW | 独立 Reviewer / g1/review | 黑盒 CLI fixture、A–E 审阅 | 运行中：/root/review，.worktrees/review；不实现被审代码 |
| G1-PLAN | Main / master | 公共类型、注册、实例选择与延迟规划 | 实现中 |

## 阶段门与未测

P1–P6、A01–A20、DTC/FW/PY/TTY/CT 均未签收。Core 首批集成 c8a086a 已实现真实 CLI/图/原生 runner；主仓首轮30测试27通过3失败，修复中。最先运行正式入口的输入集合增删、多输出缺件、Profile/依赖、Command 冲突和 Hook 负例。实机项须另获授权；实际目标 ABI 仍待验证；隔离 Ubuntu 6.8 源实际编出 release=6.8.12 的 UML linux/Module.symvers 和静态 BusyBox，rootfs 真启动及关机退出0。日志 evidence/kernel-prep/{build,boot}.log；尚未跑 CT2/CT3 Case/ABI。研发记录和证据按阶段更新，不用 P0 结果代签。
