# CTest 如何从一次构建取得可以测试的产物

jmake-ctest 是独立测试插件，在工程 jmake.js 的 ctest 对象中配置，通过 `jmake ctest` 或公开 API 使用。Core 提供通用构建结果，插件在确认本次完整请求及所需实例、角色成功后，才授权测试运行；不能从旧产物路径推断成功。

插件覆盖 Native、Kernel、Driver、MCU、System、Workflow、CTP3、报告、日志、失败收集、资源释放和覆盖率。分类筛选只作用于 Job，不改变 Workflow、Suite/Case 或执行器；原框架移植及后续不兼容调整通过迁移记录说明，不维护独立 cautest.config.mjs 或旧独立 CLI。历史来源与批准过程见[研究记录](../plan/research.md)和[决策记录](../plan/decisions.md)，具体使用从插件 README 进入。

## 枚举 Job 时不构建

jmake.js 静态导出普通 ctest 对象，通过延迟调用的 `jobs(factory)` 获取已安装模块提供的 API。列举和计划只构造 Job 描述，不启动 build、测试、客体、探针或串口。Suite/Case/参数化/Fixture、超时、错误分类、Workflow、报告及资源清理仍由测试插件负责；Core 只提供通用构建与成功状态。

当前 Job 分类只有 `scope`、`tags`、`environment`。旧 `level/collections/testEnvironment` 已由插件 0.2.0 的分类重构移除，不再是现行配置；默认范围和环境保护也按新规则执行。完整迁移表和精确签名以插件的 `docs/usage/reference/selection.md`、配置参考和 TypeScript 声明为准，Core 不另维护一套筛选实现。

```javascript
export const ctest = {
    jobs(factory) {
        return [
            factory.native({id: "math", artifact: {target: "math-tests:debug", role: "executable"}}),
            factory.system({id: "report", steps: [{program: "node", args: ["check-report.mjs"]}]})
        ]
    }
}
```

工厂参数里的 role 是生产目标实际导出的名称。`jmake ctest --list` 仅列两个 Job，`jmake ctest math` 先取 debug 实例的 executable，再运行；完整选项见jmake-ctest包内docs/usage/commands.md。`check-report.mjs` 仅在执行 report 时启动。未知 Job、重名、缺必填项应在占用资源前报错。

## BuildProvider 和 receipt 的交接

命令可接受 target:profile 简写，在工厂层先归一为结构化实例引用；重复指定且不一致的 Profile 须报错。插件 BuildProvider 在构建步骤内调用公开 `ctx.build(refs, options)`；具体参数结构见插件当前 BuildProvider 文档，主规范不另定第二套签名。正常 build 必须完成 F01 生命周期；选择显式 Profile 或已解析的默认实例，取消随父请求传播，不能在 Hook/Installer 中递归。产物写入 handoff 前核对以下条件。

1. 得到本次请求的 ID、工程根、构建根及解析后的实例，检查请求总体、实例生命周期、可达生产边和所需角色的物理成功状态。no-op 可签发，复用须经本请求确认。同 Profile 同上下文同批次可合并构建；并发请求共享结果要有明确取消归属，当前复用限定在同一执行批次。避免持有 CLI 工程互斥锁后再等待一个自行取同锁的子 CLI。
2. 对角色生成 receipt，记录 requestId、实例、role/绝对路径/大小、必要的工具/运行上下文，并携带生产者给出的 protocolBuildId。可附源文件、调试符号、覆盖率副产物。Core 只提供通用状态，协议字段由测试插件/目标提供。按角色唯一、上下文一致、可访问常规文件校验；不能从 mtime、旧 ELF 或文件 hash 猜本次成功/握手身份。
3. 构建失败时，ctx.build 返回/抛出结构化失败结果用于报告；**该失败请求不签发可运行测试凭据**，即便 F01 中独立分支已经得到物理成功和 after。需要执行的独立 Job 可以另发起独立、完整成功的 build 请求。after 失败时，即使 ELF 文件存在也不得启动测试。取消应停止新 Step、关闭 transport/子进程、释放资源，并同时记录主失败及 cleanup 故障；不得用路径、旧 receipt 或文件 hash 代替本次构建成功。

旧依据 `../../xmake/cautest/src/artifacts/index.ts` 的 resolveArtifact/artifactBuildStep、`src/jobs/artifact.ts` 和 `src/adapters/xmake/build.ts`。旧 resolveArtifact 校验 schema、上下文、输出可访问性和可选协议 ID，不能获知当前 Jmake 请求。CTP 会话 `src/protocol/session.ts` 校验 HELLO buildId，以及预期存在时的 bootId（防止重连错会话）；MCU 复位后的 bootId 来自设备适配器。会话按 suiteId/caseId/paramId 枚举，并跟踪 executionId；协议目录、Case 编号与参数映射要能追溯到本次运行；握手错误、重复或错 executionId 及无结束事件都不能伪造 Case 通过。真实两端的身份、超时、分帧、错误/结束事件保留，文件路径或文件摘要不能替代。可以改变 JSON 结构；更改有在用端点的线协议需要配对的运行时与验证样本。

## 能力与签收样本

| 验收 | 输入与流程 | 通过门槛 |
| --- | --- | --- |
| CT1 Native | 主机 C 测试程序、过滤/参数化/空集合、失败 Case、覆盖率 note/data 与源映射 | 真编译运行，断言退出码、Case 数量/失败定位和覆盖报告；普通进程退出 0 不能伪造 CTP 握手 |
| CT2 Kernel | 匹配的 ARCH=um 客体、静态 BusyBox、测试模块、guest agent 及 rootfs | 真启动 UML，在客体中运行内核测试并收集协议结果，错误符号/错误构建 ID/客体启动失败均给阶段与证据 |
| CT3 Driver | 驱动及相依模块符号表、可选 probe、用户态 ABI 测试程序和目标 endpoint | 真客体运行驱动和 guest 程序，至少一条实际 ABI 路径；错误依赖/ABI 和错误 endpoint 不可显示 PASS。与仅编出 .ko 区分 |
| CT4 MCU | 命名 ELF/BIN、烧录/复位、独占板卡与通信、HELLO 身份、日志与超时 | 模拟 transport 可验状态机，另在授权实机核对编程、读回、真实 Case、断连/重试后释放。模拟证据独立标识 |
| CT5 System/Workflow | 脚本、多个有先后顺序的 Step、资源启动/就绪/等待、超时取消、收集与反向清理，含失败 Case | 记录每一阶段及 Case/参数身份、stdout/stderr、artifact、首因及清理错误。仅选中者运行，可复用共享环境 |
| CT6 报告 | 同一混合通过/失败/跳过运行，含无测试、启动失败与中断 | 持久化机器结果、诊断和原始日志，console、JUnit、HTML 的计数、结果目录与引用相符；人可从 Case 回到目标版本及 receipt |
| CT7 构建边界 | 双 Profile、缺角色、错上下文、旧文件、after 失败、独立失败分支和取消、no-op | 正例 receipt 可回溯到具体 request；反例不运行一条测试或设备动作，保留 F01 分支状态；list 不构建 |

功能核对以原 cautest 的 src/jobs/{native,kernel,driver,mcu,system}.ts、src/workflow/、src/reporters/、src/result/、src/protocol/、src/uml/、assets/cautest-c 与现有测试套件为基准。现有能力/行为 → 新插件接口/测试的完整对照已在插件迁移报告中列出，尤其覆盖 Kernel/UML、Driver ABI、MCU RTOS/通信、GCOV、测试筛选/报告及故障清理；从旧仓库复制代码需要保留适用版权/许可证。旧工具仓库保持不变，新项目不依赖旧 Cautest CLI 或 Xmake 入口执行。6.8 + BusyBox 客体的真实验收条件见[内核环境](../plan/kernel.md)。

## 当前插件手册与兼容差异

{% reference project="jmake-ctest" id="jmake-ctest:use:index" label="按 Native/Kernel/Driver/MCU/System/Workflow 选场景" /%}
{% reference project="jmake-ctest" id="jmake-ctest:use:build-provider" label="本次构建与 receipt 的当前 API" /%}

I023 是已批准的窄行为差异：真实 CTP 目录完成后的纯空 Case 由旧2改为4。后续KY3134迁移MCU009中用户又明确接受System无标准RunStep且显式`--case`的拒绝由旧2改为4，仍为selection_error且零步骤；0.1.2仅扩展这个场景，没有Case的其它不支持覆盖仍为2。不能把这些差异写成全部保留旧退出行为。原/新行为、理由和影响详见独立插件迁移映射。实机 MCU/烧录/读回仍为 E，模拟 transport 不代替硬件签收。
