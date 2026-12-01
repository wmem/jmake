# G1 独立验收与审阅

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

完整 CLI/Graph 尚待交付，因此没有 P1 PASS。尚未开展 ACK/IPC 断连、主进程/Ninja/runner 分别被杀、恢复中二次中断、并发 clean、裸 Ninja 导出执行与相对 depfile 特殊路径验证；这些是既有 P1 合同覆盖缺口，不能由基础 fixture 通过替代。
