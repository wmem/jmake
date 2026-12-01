# Jmake 开发状态

2026-12-01：正式开发已由用户授权；本会话为唯一 Main，未创建替代 Main。G0/G1 已通过独立阶段门；当前 G2 C/Linux 与 P3 spm/模块加载并行，Main 启动依赖已具备的 DTC。工作目录是唯一正式仓库；父目录、旧工具和真实工程只读。

## 环境与执行权限

会话 01a2323b-58f3-7bb1-9e6c-0fb36dcce412 的 turn_context 显示 gpt-6.1-sol / high；service_tier 未暴露，用户已设置 Fast，不修改全局配置。Node 24.15.0、npm 11.12.1、Ninja 1.11.1；10 物理核。用户追加授权允许全部可用 SMT 逻辑 CPU；nproc/affinity 实测 20，首轮每个验证 jobs=2，当前轻量验证按实际需要分配，项目无额外 CPU 限额，可用全部 20 线程，仿真并发数量限制亦已由用户取消，按实际资源协调。无远程 push、系统包安装、宿主 insmod 或设备动作授权。

## 任务与下一动作

| ID | Owner / 分支 | 范围 | 状态 / 下一动作 |
| --- | --- | --- | --- |
| G0-BASE | Main / master | 阅读、配置核对、Git 基线、API v0 | 基线 2f680a2 已提交；依赖安装退出 0 |
| G1-GRAPH / G2-LINUX | /root/graph / g2/linux | 图/原生执行已交付，现做 Kbuild | G1完成；P2七项真实UML/宿主模块自测已过待提交 |
| G1-CLI / G2-C | /root/cli / g2/c | CLI已交付，现做C/ARM | G1完成；P2九项真实自测/主仓复跑已过，补边角 |
| G1-REVIEW / G2-REVIEW | /root/review / g1/review | 独立黑盒与A–E分类 | P1独立39/39已通过；现审P2/P3，不改实现 |
| G1-PLAN | Main / master | 公共类型、注册、实例选择与延迟规划 | 实现中 |

## 阶段门与未测

P1按批准范围通过，记录 docs/development/p1-acceptance.md；P2–P6、A01–A20的后续联调及DTC/FW/PY/TTY/CT尚未整体签收。Core 首批集成 c8a086a 已实现真实 CLI/图/原生 runner；主仓首轮30测试27通过3失败均已修，后续42/42+21图测试通过；独立30正式CLI全部通过，额外特殊路径边界继续复验。最先运行正式入口的输入集合增删、多输出缺件、Profile/依赖、Command 冲突和 Hook 负例。实机项须另获授权；实际目标 ABI 仍待验证；隔离 Ubuntu 6.8 源实际编出 release=6.8.12 的 UML linux/Module.symvers 和静态 BusyBox，rootfs 真启动及关机退出0。日志 evidence/kernel-prep/{build,boot}.log；尚未跑 CT2/CT3 Case/ABI。研发记录和证据按阶段更新，不用 P0 结果代签。

## 2026-12-02 可恢复检查点

- Main 当前实现：spm JS Installer/API 与 Lua桥，首批三组真实Git/Lua/旧CLI差分通过，尚未签P3。
- /root/cli 已复用 g2/c：@jmake/c 首提交9e5a387已合主仓；9项真实gcc/g++/ARM测试自测通过，Main复跑中。
- /root/graph 已复用 g2/linux：实际Kbuild模块实现中，使用准备好的UML树与实际目标树分别留证。
- /root/review 正在G1全套独立验收（30+额外转义fixture），保留每次A/B缺陷反例与修复复验，不重复派发。
- G0 edoc validate/outline/build已退出0，可打开 docs/jmake-review.html；随后随阶段报告继续重建。
- Core依赖流修复a6fb25c已通过8种真实特殊头路径首编/no-op/改头；主仓native/runner.c不得由其他Worker并发编辑。
- CPU/仿真无项目额外上限；guest准备已结束，当前编译预算可由两个实现Worker按-j4分配，必要时Main协调全部20线程。

2026-12-02 G1 阶段门：Reviewer 69a4f90 独立39/39、0skip，三A两B原反例全部关闭；Main当前全套94/94。下一动作：合Kbuild、P2-C补测并交独立审阅；扩展P3安装/旧spm差分；Main实现DTC数据/模板/托管生成。

2026-12-02 新批次：Main DTC 首实现（data worker/四标签/Command+Rule/实际C-H-SV）已自测11组，等待独立P4审阅。四个独立Git仓已建：packages/jmake-firmware 6c461bb、jmake-pyocd d66c55d、jmake-console eab574c、jmake-ctest 106f3f2（从只读cautest b9cce34直接导入原实现/测试/许可证，尚未适配）。/root/cli 在firmware feature分支实现，算法首轮与旧tag黄金件字节相同；/root/graph 暂先实现G3-PRESERVE真实final保旧，随后接CTest；/root/review独立P2/P3，已发现的安装取消新A由Main修ModuleManager/lock/context，等待原fixture复验。
