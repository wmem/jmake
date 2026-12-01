# 原型证据与正式验收索引

本页区分历史 P0 技术证据与正式产品验收。范围沿革见[决策记录](decisions.md)，原研究见[验证记录](research.md)。**原 A12 中的 6.6.157 强制精确版本要求已经获用户批准取消**；历史 P0 BLOCKED 记录仍保持原貌。正式 A01–A20 当前结果已汇总于[总验收矩阵](../development/acceptance-matrix.md)和[软件总验收](../development/final-acceptance.md)，本页保留原型与阶段索引，不用早期状态代替最终软件门或设备边界。

P0 在 10900k 上回答了六个技术可行性问题。本页引用已存在的 2026-12-01 记录；当时的机制调查没有重跑 P0 或执行正式 CLI；后续正式命令与本轮文档读者验证另有记录。原型中存在的 helper 参数、文件布局和测试专用返回码不能作为正式 API。

## P0 实际证明了什么

环境为 i9-10900K（10 物理核），Linux 7.0.0-44-generic x86_64，Node v24.15.0、npm 11.12.1、Ninja 1.11.1、GCC/G++ 13.3.0、GNU Make 4.3、Git 2.43.0、Xmake v3.1.1+HEAD.3ba37a0。该 Linux 版本是主机内核，Kbuild 验证有独立准备树。

| 项与状态 | 实际观察 | 仍须复验 |
| --- | --- | --- |
| P0.1 PASS | -j1/-j2、请求内闭包和单 Ninja -k0 在菱形/双 Profile/no-op 下兑现 after；重复 ACK 不重复执行，取消收束，裸图独立 | 正式 Task、入口与错误对象，长回调及进程中断 |
| P0.2 PASS | 裸 Ninja 可放行缺失输出或复用半成品；按边 pending/确认、原生执行器与监护使相应正例通过 | 正式所有文件边、互斥、depfile 和恢复窗口 |
| P0.3 样本 PASS | 真实 C/C++、静态私链、公共生成头、同名源、响应文件、旧 mtime 输入集合增删、历史清理 | Ninja 1.11.1 拆分过含单引号的 GCC depfile 路径；样本通过已知目录别名修正，一般特殊文件名、相对 depfile 与长参数仍未闭合 |
| P0.4 样本 PASS | 工程隔离 npm、真实 Git prepare、npm/本地包、空缓存 checkout、污染父包与传递缺件的正反例 | alias、复杂 peer/optional、私有服务、新机器和正式发行包 |
| P0.5 PARTIAL | 真实 **6.6.0** 双 Profile、既有/生成 Kbuild、共享符号表、外层 -j2 内层 -j1 通过；旧任务指定 **6.6.157 BLOCKED**，严格检查返回 77 | .157 的历史缺口不再是最终必过条件；新版需对真实目标 Kbuild 内核与 UML/BusyBox 客体分别完整验收，见[内核规范](kernel.md) |
| P0.6 边界 PASS | 子先父后真实 Xmake Lua、失败重试、首次成功写旧锁、移 ref 普通不漂移、显式更新及旧 CLI 对照 | 完整 xspm 工作区/分支/no-dev/选择性更新、离线与删除保护差分 |

同机 24 个微型 GCC 对象、`-j2`、五次冷输出中位数为直调 113.41 ms、原生 runner 118.04 ms，约增加 4.1%。96 个 touch 的对应中位数为 35.08 ms、51.88 ms，轻边相对开销更高。该基准未含图生成或请求级监护启动，无法换算成真实工程相对 Xmake 的速度。详细数组和 syscall 计数保存在原证据中。

## A01–A20 由谁给出正式证据

下列阶段是主要交付/复核地点，同一项可能需要联调。历史P0状态不覆盖当前正式结果；进度见[实施记录](../development/index.mdoc)。

| 项 | 正式验收要回答的问题 | 责任 |
| --- | --- | --- |
| A01 最小工程 | 单配置 install → build，普通用户得到可运行的 C/C++ 程序 | P2/P3，P6 联验 |
| A02 通用核心 | 去除标准库后，独立规则包仍通过公开 API 编译、链接和生成 | P1，P3 装包 |
| A03 参数 | 覆盖与 replace 的来源能否对应实际 argv | P2 |
| A04 依赖与 ABI | 静态私链、动态库、编译接口隔离、明显 ABI 冲突 | P2 |
| A05 Profile | 基础、默认、显式、双实例及依赖选择是否一致 | P1/P2 |
| A06 工具链 | 本机与 ARM GCC 同图，缺工具有定位 | P2 |
| A07 生成文件 | 首次并行 C/H、depfile、同名及增删源 | P1/P2 |
| A08 增量 | no-op、命令、工具、脚本、集合变化、缺输出与归档成员删除 | P1/P2 |
| A09 恢复 | 多输出和中断不能放行坏结果，可复用独立成功边 | P1 |
| A10 Hook | 一次请求的次数、拓扑、no-op、失败、取消、查询及结构化结果 | P1 |
| A11 并行 | 统一调度、jobs/pool、工程互斥、嵌套预算 | P1/P2 |
| A12 Kbuild（已批准修订） | 针对实际目标内核真实构建 .ko，验证 M/Profile 隔离、符号错误、release/vermagic、依赖和增量；不再强制 6.6.157 | P2，P6 复核 |
| A13 模块 | 三种来源、两工程隔离、父包拒绝、间接依赖与本地重备 | P3 |
| A14 安装 | 锁恢复/更新、保留键、冲突、失败重试及无下载查询 | P3 |
| A15 spm | 原锁与 Lua 兼容、开发/递归依赖、工作区保护与恢复 | P3 |
| A16 扩展 | 独立包提供 API/Rule/Task/Installer；扩展为同一公开 Command、命令冲突、无隐式 Hook | P1/P3 |
| A17 路径与清理 | 当前目录/-P、特殊路径、共享与已删目标的安全清理 | P1，P3 共锁 |
| A18 IDE/诊断 | 查询、JSON、失败定位及每实例真实编译数据库 | P1/P2，P3 安装查询 |
| A19 性能 | 同条件真实工程与 Xmake 多轮构建对照 | P6 |
| A20 发行 | 全新环境、全局安装、插件/原生资源定位及 quickstart | P3 预验，P6 签收 |

## 如何回到决议和实际记录

以下路径均相对 **work 仓库根**。它们属于工作树外只读资料，离线 HTML 不内嵌这些仓库。章节号用于核对决议，文件名用于在 10900k 定位原始证据。

| 查什么 | 只读来源 |
| --- | --- |
| 用户模型、Rule、Profile、路径及参数 | `../DESIGN.md` 第 3–10 节；`../DESIGN-REVIEW.md` D01–D08，特别是 D04/F01、D02/F05、D06 |
| 谁覆盖了早期范围 | `../DESIGN.md` 第 13 节、`../DESIGN-REVIEW.md` D11、`../HANDOFF.md` 第 15 节；旧 D10 的 P4 集成对应新 P6 |
| 反例及历史讨论 | `../DESIGN-AUDIT.md` 第 3、4、6、7 节。F01/F05 的“待批准”和早期 xdtc 方向须按后续决定阅读 |
| P0 命令、退出码、开销和限制 | `../P0-REPORT.md` 第 2–9 节、`../prototypes/p0/EVIDENCE.json`、`../prototypes/p0/README.md` |
| P1–P6 交付与新增验收 | `../IMPLEMENTATION-PLAN.md` 第 1–4 节、`../DTC-DESIGN.md` 第 1、6、7 节；DTC01–DTC12 和各插件差分为额外验收 |
| 旧 spm 工作区与 Hook 的事实 | `../../xmake/xspm/modules/xspm/main.lua`、`../../xmake/xspm/tests/`，配合原审核第 4.1 节 |

本轮用户方向对旧 DTC/外部工具的覆写，包括 CTest 新项目和 Linux-only console，统一列于[修订对照](decisions.md)。阶段验收新增 CMD、FW、PY、TTY、CT 编号；[实施任务书](stages.md)把各项分配到正式入口。

## 复查文档本身

在 work 根可用 edoc 3.1.1（IR 2.0）执行以下命令。评审版在临时镜像中运行这三步，将 HTML 发布到 docs/jmake-review.html；复跑入口与实测见[本次研究](research.md)。validate 检查正文依赖与内部引用；outline 展示层次顺序；build 生成可离线打开的单文件 HTML。打开首页，沿使用手册进入快速开始，再从开发任务书进入 P3 和证据页，可检查导航、代码示例和状态表是否正确呈现。文档构建不调用 Jmake 或 P0。

```sh
EDOC_WORKERS=2 edoc validate --format text
edoc outline --depth 2 --format text
edoc build --format html --workers 2
```
