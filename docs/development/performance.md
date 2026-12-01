# P6 真实性能对照

主测采用 MCU cmlib `fc509b73302a752b094e80d2ff5166f183cbf29d` 的实际 core 子组件：base、algorithm、container、memory 共 18 个库实现文件及全部 24 个现有单元测试目标，合计 83 个原测试用例。每个目标沿用原 `test/ctest.lua` 和分组 `ctest.lua` 的源码、额外依赖和链接脚本。保留各目标独立编译的边界，冷构建实际产生 141 次编译和 24 次链接。

完整来源、原路径、逐文件 SHA-256、目标清册和差异在 `examples/performance/cmlib-core/manifest.json`。原工程只读；仅对复制快照操作。最初检查的 driver/cmoe cmlib 直接依赖 Linux 内核；MCU 完整 Linux 示例依赖旧 Addon/DTC 及无限启动循环。因此选择现有可运行 core 测试子组件，不将它称作完整 73 TU 固件或内核工程的测量。固定旧 Cautest C runtime `b9cce34100f903c82ea5b0356e5ae350846870b2` 和 MIT LICENSE 一同复制，两个工具共享极小的 registry/main 分派适配；原库及测试字节不改。适配不含 CTP/POSIX 隔离、Addon 或新 CTest 构建凭据，不能替代其验收。

## 协议与复跑

首次创建版本时在独立工作树执行 `node scripts/benchmark-prepare.mjs`。它核验快照、独立编译 Core 并 npm pack，在私有目录安装冻结 tarball，生成两个工具共用的源树与配置，再用 `-j2` 做功能冒烟。历史版本复跑执行 `node scripts/benchmark-prepare.mjs --frozen`，核验并安装已提交的 `frozen-core.tar.gz`，不重新构建 Core。随后执行 `node scripts/benchmark.mjs --smoke` 验证五场景。冒烟数据明确标记 `measurements:false`，不参与结果统计。

正式测量在 Main 协调暂停其它编译后单独运行 `node scripts/benchmark.mjs --rounds 5 --jobs 20`。两工具在同一主机、源路径、工具版本、20 逻辑 CPU affinity 下串行执行；逐轮交替 Jmake/Xmake 先后，均为普通默认日志级别。最初五轮遗留 Xmake `-v`，作为显式排除的 `verbose-pilot.json` / `verbose-pilot.tar.gz` 完整保留，不混入正式统计。Core 使用已安装的冻结 npm 包，不从正在变化的 Main dist 加载。报告同时记录 Core 原提交、tar SHA/完整内容清册、脚本提交及脚本哈希。环境继承相同，显式移除 CC/CXX/AR/LD/CFLAGS/CXXFLAGS/CPPFLAGS/LDFLAGS；直接 exec 真实 GCC，Xmake `build.ccache=false`，并设 `CCACHE_DISABLE=1`、`SCCACHE_DISABLE=1`。不复用隐藏对象或编译内容缓存。

每轮从原快照、`-O0` 开始，场景依次为：

| 场景 | 时钟外准备 | 实际预期工作 |
| --- | --- | --- |
| cold | 删除该工具全部输出；Xmake 也删除工程 `.xmake` | 141 编译、24 链接；包括正常 CLI 自动配置 |
| noop | 无改动 | 0 编译、0 链接 |
| single-source | 真实 `cm_crc.c` 追加注释 | 1 编译、1 链接 |
| public-header | 真实公共 `cm_def.h` 追加注释 | 60 编译、24 链接，由实际包含关系决定 |
| flags | 同时将实际优化参数 `-O0` 改为 `-O2` | 141 编译、24 链接 |

源码变化采用无语义注释来隔离增量成本，未将手造 TU 或 touch 样本冒充真实工程。时钟覆盖用户执行的整个 build CLI（spawn 前至 close），包括 Node/Xmake 启动、配置、图、编译和收尾。构建后运行 24 个 ELF，核对真实结果及定义符号，在时钟外完成。没有清 OS 页缓存、GCC 程序缓存或 Xmake 全局工具探测缓存，因此 cold 是项目输出/配置冷，主机缓存可热；不会称作冷机器。

## 参数与成本证据

共享语义参数是 `-m64 -std=gnu99 -O0/-O2 -g -Wall -Wextra -ffunction-sections -fdata-sections`，并同时显式添加 `-ffile-prefix-map=<共同源根>/=`，统一绝对/相对源 argv 产生的 `__FILE__` 字符串；四个 include 目录次序固定，无额外项目宏，链接 `-m64`，cm_export 保留实际 section 脚本。原生 C 仪器逐 argv 记录后直接 exec 同一 GCC，无每次编译 Node 启动。比较移除仅输出/depfile 参数、分离 include 语法并保留有序 flags/include；源 argv 按共同 cwd 解析到同一个真实文件（Xmake改写相对路径，Jmake保留绝对路径）。逐目标将真实 `.o` 映射回来源，比较有序链接输入和 flags。Xmake `-Wl,-T,script` 与 Jmake `-T script` 明确等义归一。源码、头文件、链接顺序、目标及实际运行值必须一致，差异中止本轮。

Ninja 仪器 fork/等待真实 Ninja 并保留原始起止时间，记录每个 Jmake 请求的 Ninja 时长。整个 CLI 减 Ninja 得到“引擎外侧成本”，包含启动、配置、图生成、恢复和 JS 收尾，不能误称纯图算法时间。另单列 `--plan --json` 只读校验与 `--generate --output ... --json` 图生成请求成本；它们不编译，生成会写图状态，二者不混入用户 build 数字。Ninja 进度逐动作拆分 CC/LINK、C metadata 和实例就绪动作，编译器查询/特征探测单列。Xmake 的编译/链接数来自同一原生仪器。

`evidence/g5-performance/scenario-smoke.json` 可直接读；完整原 argv、进程 stdout/stderr、逐目标结果与符号存入 `scenario-smoke.tar.gz`。正式结果在 [results.json](../../evidence/g5-performance/results.json)（毫秒原数组、中位数、四分位、最小/最大、动作数和负载）及 [runs.tar.gz](../../evidence/g5-performance/runs.tar.gz)。没有预设性能胜负阈值，异常按原结果分析。四独立包发行/消费测试由 Main 的 release 测试另行记录，未完成门不借性能冒烟签 PASS。

## 五轮实测结果

2026-12-02 01:26:48–01:27:54（Asia/Singapore），Main/Graph/Reviewer 暂停其它编译，逐个串行运行；主机一分钟 load 2.18–2.82，affinity 20。主测脚本提交 `5376337`，冻结 Core 提交 `ba50171`，GCC 13.3.0、Xmake 3.1.1+HEAD.3ba37a0、Ninja 1.11.1、Node 24.15.0。五轮主测及诊断都退出 0，每次两个工具实际 argv、链接对象次序、24 个 ELF 的原 83 case 结果及定义符号一致。中位数与范围如下，单位毫秒：

| 场景 | Jmake median [min, max] | Xmake median [min, max] | 编译 / 链接（双方每轮） |
| --- | --- | --- | --- |
| cold（输出及配置冷） | 793.7 [782.1, 841.5] | 2448.9 [2247.4, 2789.9] | 141 / 24 |
| cold（保留配置，仅清输出） | 789.1 [786.3, 805.7] | 1404.4 [1384.3, 1424.4] | 141 / 24 |
| noop | 380.6 [345.2, 394.8] | 332.7 [313.2, 349.7] | 0 / 0 |
| single-source | 381.8 [375.9, 396.9] | 363.7 [357.5, 374.1] | 1 / 1 |
| public-header | 514.2 [498.2, 529.1] | 924.7 [903.4, 1146.6] | 60 / 24 |
| flags | 1427.8 [1399.0, 1430.5] | 2538.8 [2268.0, 2575.9] | 141 / 24 |

Jmake 的 noop 中位数比 Xmake 多 47.8ms（14.4%），单源多 18.1ms（5.0%）；此工程的小增量没有全胜。公共头和参数变化下 Jmake 较快。输出及配置冷的差距包含 Xmake 自动配置，不能将该数值泛化为纯编译加速；保留配置、只清输出的补充五轮使其 cold 中位数从 2448.9 降为 1404.4ms。诊断脚本 `benchmark-configured.mjs` 提交 `5a7de29`，分别先做不计入统计的真实配置构建，保留 `.xmake` 后逐轮只删除该工具输出。Jmake 持久状态位于自己的输出根内，也随输出删除。两边共享主测后相同源树（仍含明确记录的无语义注释），实际工作仍为 141/24。完整数据在 [configured-cold.json](../../evidence/g5-performance/configured-cold.json) 和 [configured-cold.tar.gz](../../evidence/g5-performance/configured-cold.tar.gz)。

| Jmake 场景 | Ninja 内 median ms | Ninja 外 median ms | Ninja 动作 / metadata / ready |
| --- | --- | --- | --- |
| cold | 402.0 | 392.3 | 213 / 24 / 24 |
| noop | 6.4 | 374.3 | 24 / 0 / 24 |
| single-source | 37.3 | 344.5 | 26 / 0 / 24 |
| public-header | 169.8 | 344.4 | 108 / 0 / 24 |
| flags | 1050.4 | 372.8 | 213 / 24 / 24 |

各列独立取中位数，因此不强求相加等于整次中位数。no-op 的 0/0 编译链接并非零图动作：24 个实例就绪动作仍执行，真实 Ninja 花 6.4ms；绝大部分墙钟位于 Ninja 外。编译计数指组件 TU，另有启动查询/特征探测：Jmake 每请求两次 GCC 身份查询，Xmake cold/flags 每请求五次（含 `-S` 特征探测），其它场景为零，均包含在实际墙钟及原 argv 证据内。五次独立 `--plan --json` 中位 225.3ms [213.3,248.2]，五次 `--generate --output ... --json` 为 299.8ms [293.3,306.6]；这支持启动/配置/解析/图与状态处理占主要轻量请求成本的定位，未将两种 CLI 请求之差冒充精确函数耗时。原生 argv 仪器和 Ninja fork/等待有小幅观测开销，均保留在报告中，没有事后扣除；Xmake 的编译动作使用同一个 GCC 仪器。后续优化应单独量化这段成本并保持完整合同，本轮不改 Core 功能。

## 当前状态与边界

A：五场景真实功能冒烟通过。B：正式五轮和补充五轮全部完成并保留原数组/分布/动作/字节来源，全部两边运行值及 ELF 定义符号一致。C：工具/脚本/源码均固定并有清册，准备阶段 verbose pilot 显式排除且完整留存。D：完整原应用、内核驱动、设备和新 CTest 分派成本未由本子组件覆盖；四包发行门由 Main 另交。E：没有设备操作、系统安装、远程发布或向旧源码仓写入。本结果只覆盖批准的真实 core 子组件，不据此签完整固件/设备性能。
