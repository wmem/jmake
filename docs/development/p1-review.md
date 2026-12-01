# G1 独立验收与审阅

> 历史分批审阅：本页按当时提交保留初轮失败与后续复验。`67ab87d` 的局部交付结论不是当前状态；当前 Core 阶段已关闭，最终全仓为 257/257，见[总体验收](final-acceptance.md)。

Owner 为 G1-REVIEW，分支 g1/review。审阅仅改 `tests/acceptance/p1.test.mjs`、本页和 `evidence/g1-review/**`；实现由 Main/开发 Worker 交付。已读 decisions、p1、evidence、agent-orchestration、core、execution、commands、p1-api 和公开 types。任务声明模型为 gpt-6.1-sol/high；spawn 无 Fast 字段，服务档位没有可见回读，实际 tier 记 unknown。最新用户授权已取消 CPU/仿真额外上限；本测试为可复现性仍顺序执行，每次构建明确 `-j2`。

## 运行与保留证据

先在待验工作树执行 `npm run build`，再执行：

```sh
node --test --test-concurrency=1 tests/acceptance/p1.test.mjs
```

fixture 调用真实 `node bin/jmake.mjs`，不导入私有 Registry 或 P0 执行器。每项使用独立临时工程，保留工程目录；`evidence/g1-review/runs/<时间>/<用例>/result.json` 保存完整 argv、cwd、PID、退出状态、stdout/stderr 和纳秒 mtime，fixture 子目录保存工程配置。可设置 JMAKE_ACCEPTANCE_EVIDENCE 指定证据目录。失败断言照常失败，没有因缺实现而 skip 或伪造成功。

## 已固定的黑盒用例

| 范围 | 断言 | 原合同 |
| --- | --- | --- |
| 正式入口 | 无参数/全局帮助/版本不载入坏配置；cwd 不向上搜索；-P 可从外部执行；CommonJS 工程以 .mjs 加载；双入口指出双方 | core 导入配置、P1 包1 |
| 实例 | 默认、显式基础与名为 base 的 Profile 可区分；菱形去重；before/after 拓扑；未知 Profile 失败 | core 两阶段、A05/A10 |
| 增量 | argv 未变时增删旧 mtime 普通输入仍重建；no-op 不运行工具；无关边 mtime 保持 | execution Rule、A08 |
| 多输出 | 初次漏输出和历史成功后漏输出均失败；消费者未启动；修复后可恢复 | F02、A09 |
| 生命周期 | JSON plan 无 Hook/工具；普通 no-op 仍有 Hook；文件/after 失败兑现独立 after、阻断依赖 after | F01、A10/A18 |
| 请求结果 | Task 两次 build 的 requestId 不同；no-op 的本次文件/生命周期/角色确认成功 | p1-api、CT7 前置 |
| 失败结果/depfile | 历史旧产物不出现在失败实例的成功角色中；独立成功实例仍可消费；漏声明 depfile 在放行消费者前失败 | F01/F02、CT7 前置 |
| Command | 两包同名、Task 同名、Core 保留名均在 handler 前诊断；缺包帮助提示 install 且不准备模块 | CMD1–CMD4 |
| 清理/取消 | 历史已删目标可清理；保留来源和其他目标；路径重定向拒删；SIGINT=130 且重试保留独立成功边 | F02、A09/A17 |

CLI Owner 已确认 `build --list/--show/--plan/--generate` 的拼写；四种查询均验证无 Hook 和可解析 JSON。Command 包通过 `install.modules` 指向本地目录，并真实执行 `install`，不手工伪造就绪状态。另有独立规则库 fixture 核对带空格、引号和 `$` 的 argv、cwd、显式 env 与 order-only；图负例核对依赖环、重复生产者和输出别名。

## 首次审阅状态

目标 67ab87d 为 Registry 局部交付。其三项现有单测独立重跑通过；尚无 CLI/原生执行器完整交付，`npm run build` 在缺 `native/runner.c` 处退出 1，P1 仍未验收。这是交付进度记录，不将尚未提交的实现记作 PASS 或另行追加语义。

审阅分类遵循既定 A–E：A 合同缺陷阻断；B 实现质量问题须附严重度和证据；C 改进非阻断；D 新语义未经批准不得抬门；E 缺环境/权限的明确验收记 BLOCKED。首次边界检查及后续集成结果在本页追加。

| 项 | 分类/状态 | 合同、证据与影响 |
| --- | --- | --- |
| R1 旁支实例读取 | A，已修复并独立复验 | p1-api 规定 ctx.target 只读取已解析依赖。67ab87d 的 consumer 无 deps 仍可读取先选中的 sibling；`evidence/g1-review/registry-boundary.mjs` 预期拒绝但实际成功，原始失败见 registry-boundary-output.txt。d5acfe1 为默认/外部 ContextFactory 统一加依赖闭包约束。同一复现现 exit0，Registry 4 项与 modules 2 项单测独立重跑均通过。此结论仅覆盖该边界修复。 |
| R2 恢复晚于扫描 | A，已修复并独立复验 | c8a086a 正式 CLI 被 SIGKILL 后留下 pending 与 torn 输出；下一请求先执行 resolve，再在 prepareGraph 中恢复，因此 resolve 读到了未确认半成品。execution 明确要求“在新扫描前按上次 pending 的路径组作废未确认输出”。原始失败见 recovery-before-scan-c8a086a。b2595c6 将恢复移到请求锁内、扫描/准备 Hook 前；同一负例与独立全22项回归通过，见 independent-fixed.log。 |
| R3 clean 范围 | A，已修复并独立复验 | guide/requests 明确无参 clean 选择默认目标、--all-profiles 仅扩大所选目标。b2595c6 的无参 clean 删除了 default:false 目标，--all-profiles 报未知参数；clean-scope-b2595c6.log 保存两项失败。838a82c 修复后两项通过，并验证所有目标 default:false 时空选择不删除，见 clean-scope-fixed.log。 |
| R4 特殊 depfile 路径 | B，中严重度，已修复并独立复验 | 正式 GCC depfile 的头名 `inc/header '$.h`、源名带空格。首轮成功，但 no-op 重新编译，object mtime 改变。depfile-after-b2595c6.log 与 fixture 保存初次失败；depfile-diagnosis 记录 Ninja deps 实际解析结果和头文件更新后 object 字节变化。db44d32 使用原生 GCC Make 解析与 Ninja 依赖行流、原文件路径；独立同一反例通过，完整30项无skip通过，证据 independent-depfix。 |
| R5 反斜杠后空格解码 | B，中严重度，已修复并独立复验 | 对新 parser 扩展真实 GCC -MMD/-MP 样本，头名包含一个反斜杠和空格时，GCC 写出三个反斜杠后空格；逐字符 parser 解码成两个，导致 valid depfile 被拒绝。产物未放行，未观察坏结果；depfile-make-escapes 保留 GCC 原始 .d 和失败命令。a6fb25c 按连续反斜杠计数修复；同一独立反例通过，见 depfile-escape-fixed，完整39项通过。 |

## c8a086a 独立集成回归

独立工作树合并 c8a086a 后 `npm run build` exit0；16 项验收 14 PASS、2 FAIL、0 skip，原始日志为 `evidence/g1-review/independent-c8a086a.log`，每项配置/命令/状态在同名目录。失败为 `build a --list` 的过滤拼写（CLI Owner 接受此选择后正在支持，属于接口协调，不据此新增产品门槛），以及缺包声明变化未指出包名（commands 合同要求缺失模块与修复提示，Main 正在修复）。另增第17项恢复扫描顺序负例独立复现 R2。基础增量、多输出/depfile阻断、失败独立分支、Task请求结果、SIGINT恢复及历史清理正反例均真实执行通过。

另在相同集成目标通过正式 CLI 独立注入 Ninja、runner、writer SIGKILL，三项均 PASS，完整进程祖先链保留在 kill-components-c8a086a 各 fixture/observed-processes.json。故障请求非零，返回前 writer 已不存在，下一请求恢复完整多输出且独立成功边 mtime 保持。

另补两个正式入口场景通过：`--generate --output` 导出后从不同 cwd 直接 `ninja -f ... -j2`，确实生成产物且无任何 JS Hook；竞争 clean 等待正在写入的 build 完成，clean a 保留 b 共享引用，再 clean b 才删。命令/等待状态与产物见 independent-extra 及同名日志。

当前实现采用文件就绪标记/轮询和请求 journal，没有原型的 ACK/IPC 通知，因此不要求复现不存在的协议字段；本请求回调次数与已开始副作用的 unknown 语义按实际状态机独立验证。

## b2595c6 / 838a82c 复验

b2595c6 的独立 `npm run build` exit0，22 项正式 CLI 验收 22 PASS、0 skip，证据 independent-fixed。838a82c 的 clean 范围两项独立复验也通过。另对 after 写入副作用后 SIGKILL：原请求 journal 持久记录 unknown，新请求有独立记录，原 unknown 不回写；该项通过，证据 depfile-after-b2595c6。当前测试入口含26项，特殊 depfile 仍为明确失败，未对其 skip 或宣称全26项通过。

## 确认与恢复窗口、发行定位

另加三个确定性故障窗口，均通过，证据 fault-windows。fixture 现场编译隔离 LD_PRELOAD shim，在原生 runner 的 pending→confirmed rename 前及成功后、runner 返回 Ninja 前暂停；杀 CLI 后消费者均未运行，下次请求成功且独立边 mtime 保持。第三项在 Node 恢复 unlink 第一个 pending 输出后暂停，再杀 CLI，下一次重试完整收敛。仅修改测试工程的进程环境，不在产品实现添加故障钩子，shim 源码与显式环境记录在 fixture/命令证据内。

发行定位通过一次真实 `npm pack --ignore-scripts`，解包到隔离安装目录，使用解包出的 CLI 从独立工程构建成功、JSON version 正常；证据 packed-cli。没有全局安装或系统写入。当前测试共30项；上述结果不能替代尚待修复的 R4，完整同目标回归将在修复后执行。

## db44d32 独立集成回归

`npm run build` exit0；完整30项正式验收30 PASS、0 skip，包括R4原反例、所有恢复窗口和真实打包。Command fixture 还独立验证唯一 handler 只调用一次、configKey 原样交付、带空格选项及 `--` 参数、JSON stdout；失败预期必须为CLI正常非零退出，不能由超时/外部信号假通过。新增第31项暴露 R5，仍需修复复验；不以此前30项通过签收尚待修复的 parser 边界。

## G1 最终独立结论

在独立工作树验证 db44d32 的 Core 加 a6fb25c 修复（本地对应 HEAD 93582f4），`npm run build` exit0，以下命令 exit0，共39 PASS、0 FAIL、0 skip：

```sh
node --test --test-concurrency=1 tests/acceptance/p1.test.mjs tests/acceptance/p1-native-deps.test.mjs
```

其中31项为独立正式 CLI fixture，8项为 Main 的真实 GCC 路径样本在独立环境重跑。原始最终日志 `evidence/g1-review/final-a6fb25c.log`；31项独立 fixture 的配置、命令、显式环境、PID、输出与纳秒 mtime 在同名目录。8项 Main fixture 的断言与 stdout 保留在总日志；不将其归为独立设计的用例。运行均使用临时工程和真实 Ninja，真实打包使用隔离解包目录，无系统安装、设备或远程推送。

A类三项与B类两项均已修复并对原反例复验；当前未发现未关闭的G1阻断缺陷。G1/P1可按已批准合同放行。C类无新增必改建议，D类未以未批准新语义抬门；E类在本次Core/Linux仿真范围内无环境阻塞。此结论不签收P2/P3、真实硬件、内核业务集成或正式发布。模型/服务档位仍按上文如实记录，不由产品测试推定已验证Fast。
