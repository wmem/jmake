# 可持续实施任务书：从 Core 到整体签收

**最终已确认**　P1–P6 完成 Core、C/Linux、spm、dtc、四个新 Git 工具和集成发行；P0 只提供可复现的技术证据。插件 Command/顶层配置/DTC 同步 include/CTest 构建凭据、Linux 版本调整以及 Firmware 以旧工具功能为基线均已确认，详见[最终决策](decisions.md)。**正式结果**　本地可验证软件范围已按阶段与最终发行独立审阅完成，环境E项保留，见[总体验收](../development/final-acceptance.md)。每项需独立保存真实环境、输入、命令、退出码、文件/状态、失败证据，不允许用原型 PASS 代签正式实现。开发执行组织历史见[实施组织记录](agent-orchestration.md)，正式开发已获用户授权，当前进度见[实施记录](../development/index.mdoc)。

以下任务表保留实施时的先后依赖与退出条件，是历史任务书。现行操作看指南，签名看 API 参考；阶段完成与环境缺口由正式验收页给出。

## 依赖与交付顺序

| 阶段 | 可先独立完成的工作 | 必须等什么，交给谁 |
| --- | --- | --- |
| P1 Core | 通用实例/文件图、Ninja、恢复、生命周期和结果模型 | 公共 Command、Task 与结果消费经决议后冻结面向 P2/P3/P4/P5 的合同。[逐包任务、命令、失败注入](p1.md) |
| P2 标准库 | 准备 C/ABI/工具链与 Kbuild fixture、取得两线版本树 | P1 的图、边身份、实例接口、所有权和预算；产出可供生成器、CTest 消费的真实命名文件 |
| P3 加载与 spm | npm/Git 隔离、锁/保护、Lua Hook 及差分可独立研制 | 接入依赖 P1 工程定位、Command 注册、ctx、互斥；单独 Git 文本扩展无需 P2。A01+C 工程要等 P2。[逐包任务与正反例](p3.md) |
| P4 DTC | 用旧 JS/xdtc 固定数据/模板向量、核定 D1/D2 | 接口接 P1；随发行的 use/command 需 P3 的加载合同；C/H 首次并行用 P2，SV 增量用公开图 |
| P5 四个新 Git 项目 | 固件黄金件与 C 读写、Python 后端离线样本、Linux PTY、测试协议/报告向量可分别准备 | 正式发行/install/use 需 P3。firmware 的托管输出、CTest 的 BuildProvider 需 P1。真实交叉镜像、驱动需 P2；真实 MCU 工作流需设备插件；涉及 DTC 的工程需 P4 |
| P6 总集成 | 先备环境、选代表性工程和相同 Xmake 参数、确定测量协议 | 在对应 P1–P5 门通过后合并真实报告；不把主机无设备或缺内核树解释为 PASS |

建议先贯通独立 Git 命令/规则样本，再开发 Firmware、Linux-only Console 与 Linux-only pyOCD，最后接入依赖构建结果、协议与资源系统较多的 CTest。阶段可以按已冻结 API 并行，但不能以不相关模块测试冒充整体签收。具体 Worker 分工和并发由用户审查[Agent 编排提案](agent-orchestration.md)执行；用户已授权当前Main持续开发。

## P2：用正式 GCC 与 Kbuild 检查规则库

| 工作包与输入 | 接口、输出与测试 | 退出门槛 |
| --- | --- | --- |
| P2-C　P1 图、混合 C/C++、生成头、同名源和静/动态库 | @jmake/c 的 binary/staticLibrary/sharedLibrary/gcc/replace 接公开 Target/Rule；做私有静态链接闭包、公共头及多 Profile、显式 ABI 冲突。对照真实 gcc/g++/ar argv、链接顺序、运行值与归档成员 | A01–A05/A07/A08；Profile 最后合并、flags 可追溯，删除源后 ar t 无旧成员，库私有编译属性不泄漏。普通 deps 与接口、产物角色分清 |
| P2-X　P1 进程/身份，ARM GCC 与 linker script | 同图 host 及交叉 binary（ELF，按需 bin/hex 用公开 objcopy Rule），公开工具路径、prefix、sysroot、显式 env；给每实例真实 compile_commands | A06/A18；读取 ELF 架构而非尝试在宿主运行。改脚本/工具版本/参数只动相关边，缺工具有名称与路径 |
| P2-D　GCC .d 和 Ninja，工程路径含空格、中文、美元、引号，长 argv/rsp | 首次并行生成头，改深层头，分别加删普通旧 mtime 输入，对比真实 .d、Ninja 依赖与再执行边 | A07/A08/A17；多层相对路径与特殊文件名均有正反例；不能只修一个临时目录前缀。无法表示的路径列实际限制待决 |
| P2-K　指定配置、源码/O= 和符号表 | @jmake/linux 的 kernelModule（建议）接受 kernelDir、既有 Kbuild 或生成描述、makeVars。固定独立 M，保留相对 include/subdir、MODPOST 和版本符号，原工程只读。两 Profile 交错；删除源、符号缺失与 KBUILD_EXTRA_SYMBOLS 正反例 | A11/A12；-j1 内层与外层预算有日志；.ko、release、vermagic、mtime 与源树前后状态可核；版本门按[三类内核对象](kernel.md)分别记录 |

## P4：DTC01–DTC12 的逐项出口

依赖和模块 API 见[DTC 规范](../spec/dtc.md)。先把 fixture 的输入树、模板、输出字节和失败位置固定，再接 Command/Rule。下面三包的测试都要通过正式工程入口。

| 工作包 | 单项证据 |
| --- | --- |
| P4-Data　入口、嵌套 include/ESM 与注入 API | DTC01 比对子先父后、数组/标量/类型错误；DTC02 校验读写、缺路径、重复、循环和跨请求隔离；DTC09 在工程/Task/插件查同一根，验证 queries 无写入，无 Lua/EJS/Action 和自动 Hook |
| P4-Template　旧等价 fixture、新 JS 标签和 debug 输出 | DTC03 四标签、跨块循环/条件、escape/raw 与错误；DTC04 同义 Lua/JS fixture 对 CRLF、独占行、Unicode、wrapper 逐字节比；DTC05 节点启用、匹配顺序、metadata 优先级、重复输出与两份 debug 文件；DTC11 相对/绝对/特殊字符路径，错误定位到模板行/节点 |
| P4-Graph　公共文件 Rule 接到真实消费者 | DTC06 修改深层 import/include、模板集增删和 wrapper；DTC07 首次 -j2 生成 C/H 后编译，no-op 与输出不变 mtime；DTC08 漏输出、异常及 SIGINT/SIGKILL、独立成功边复用；DTC10 双 Profile 的共享/历史 clean；DTC12 真实 C、头文件、SystemVerilog 产物与工程联调、增量计时及使用说明 |

## P5：四个新仓的项目出口

| 包、前置和公共接口 | 必测输入 | 签收结果 |
| --- | --- | --- |
| firmware；P3 Git、P1 Rule/可选 Command/API | 两版 APP、平台信息、产品键值、旧包、错误头、被中断发布 | [FW1–FW4](../spec/tools.md) 全部通过，有 C 对照、逐字节基线和更新失败后旧包可用的证据 |
| pyocd；P3 Git、Command/API/取消，镜像需 P1/P2 | **首版 Linux**：合法及越界 ELF/BIN、多探针、频率重试、读回失败、探针竞争，保留现有 Python worker 可用逻辑 | [PY1–PY4](../spec/tools.md) 分开签收离线注入与 Linux 实机；不需要 Windows/WSL 后端 |
| console；P3 Git、Command 前台标准流 | 同工程两组开发参数、冲突覆盖、非 TTY、两组 PTY 与异常退出 | [TTY1–TTY3](../spec/tools.md) 验 Linux raw，端口参数来源可查且不泄密；本地恢复与板侧控制状态分别检查 |
| ctest；P3 Git、P1 当前构建结果、P2 host/UML/MCU 产物 | **直接复制/改造原 cautest 的 JS/TS 核心、C Runtime 与测试能力**，移除 Xmake 适配和独立 CLI/配置，使用 jmake.js 顶层 ctest 和插件 Command；包含 Native/Kernel/Driver/MCU/System、Workflow/Case、GCOV/结果/资源/CTP 的完整回归 | [CT1–CT7](../spec/ctest.md) 分项签收，保留原功能；真 UML/Driver/MCU 分别实测，模拟协议不得替代设备或客体 |

配套 vs-xtpl 仍是独立编辑器扩展。用 JS 四标签样本验证高亮、补全、格式化和诊断；保留旧版给 Lua 用户。xmake-addons 留作旧工具索引，不作为第五个 Git 插件或新发行依赖。

## P6：可复跑的集成与发布记录

各新仓建议随实现交付单一可重放入口。以下是实际验收入口，版本、命令和退出状态见实施报告。各阶段可先检普通 fixture，再在授权环境中启用带版本/设备标签的单项。

```sh
node --test --test-concurrency=1 tests/acceptance/p2-c.test.mjs tests/acceptance/p2-linux.test.mjs
node --test --test-concurrency=1 tests/acceptance/p4.test.mjs
# 在四个新仓分别运行各自完整包回归
npm test
# Core仓在最终manifest对应发行物上复跑
npm run test:release
# 在一次性消费工程验证正式发行物
npm install --prefix "$sandbox" "$release_tgz"
"$sandbox/node_modules/.bin/jmake" -P "$fixture" install
"$sandbox/node_modules/.bin/jmake" -P "$fixture" build --list --json
"$sandbox/node_modules/.bin/jmake" -P "$fixture" build
```

P6 输入包含锁定的四包、独立安装目录/空缓存、Linux 内核组合、C/H/SV 生成、交叉固件与历史基准工程。先验证外部 Git 安装、裸图、独立调用、失败重试及不向上查项目，再在同一台机器比较 Xmake/Jmake 的冷、空、单源、公共头、参数变化；固定工具链、实际 flags、相同并发预算与输入（当前用户允许全部可用逻辑CPU，实测20），每组多轮列分布/中位数、执行动作数，拆分 Node/图和 Ninja 成本。输出包括打包 CLI、标准库/原生 runner 定位、手册示例复跑、完整 [A01–A20](evidence.md) 与 DTC/插件用例清册，每格记录版本、命令、产物、通过/失败原因。任何精确 ABI、特殊路径、真设备或性能门缺失均单列，只有用户明确批准的范围变更能改变退出标准。
