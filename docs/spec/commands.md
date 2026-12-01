# 一个命令怎样找到插件和工程配置

**最终已确认**　Core 保留 install/build/clean/help/version 五个命令；内置和 Git 直接插件通过同一公开 commands 机制注册其它命令，工程 Task 同域冲突报错，加载插件不能自动添加构建 Hook。命令描述符、顶层配置域与延迟 Job Factory 有隔离机制证据，精确字段已冻结于[公共API](../development/p1-api.md)，正式CLI独立回归通过；P6另测整工程性能。**jmake dtc 主动生成不默认触发构建 Hook**，只复用通用受管文件的锁/输出验证/恢复。[决策](../plan/decisions.md)。

## 谁声明命令

工程 Task 是工程作者在 default 中声明的一项主动操作。Command 是发行模块对多个工程提供的一项主动操作。以前，向 install.modules 添加包不会令它的命令可调用，工程要自行注册 Task。现在要求装好并声明的命令插件可以直接被调用，无需再写同名 Task。这是对 D03/D08/A16 的显式扩展。安装声明表示允许发现该包提供的命令，运行仍须人显式选择。导入普通库取得 API 的用法保持有效。

采用模块命名导出 commands 的公共注册方向，Core 仅管理名称、帮助、选项、冲突与分派，不要求在 import 时修改全局表。内置与直接声明且已安装的 Git 包同一路注册，传递 npm 依赖无自动命令权。插件可延迟加载重型后端；字段类型和 Context 在 P1 细化，不得改变上述用户语义。

```javascript
export const commands = {
    report: {
        summary: "列出工程的报告路径",
        configKey: "reports",
        options: {},
        async run(ctx, config) {
            ctx.log(config?.directory ?? "reports")
        }
    }
}
```

Core 将 `exports[configKey]` 原样交给处理器，由插件校验。两个命令可明确复用本包的同一域；建议跨包争用同一配置域时报告双方来源。install、default、beforeBuild、afterBuild 由 Core 所有。Installer 只从 install 对象中匹配键，与顶层配置域分开。构建规则、普通导出函数与 CLI 可组合，调用普通函数不触发命令注册或 Installer。选项沿用 Task 的位置参数、类型、必填、帮助及 `--` 规则，执行上下文共享 paths/exec/log/use/args/options/signal。主动命令可显式请求 ctx.build，Hook 与 Installer 的重入限制继续生效。

## 发现与分派顺序

| 请求 | 读什么、何时执行 default | 可观察结果 |
| --- | --- | --- |
| 全局 help/version、五个 Core 命令自身的帮助 | 只读发行元信息，免读工程和 Git 包 | 即使 jmake.js 顶层抛错也能给帮助/版本 |
| install --list / install | 加载本目录或 -P 的单个配置模块；都跳过 default。list 查声明、锁和已知状态；install 先准备模块，再查 installers | 缺件在 list 中可见；安装结束前不会派发 Command、Task 或构建回调 |
| 工程级命令帮助（`jmake NAME --help`，建议同时支持 `jmake help NAME`） | 加载工程、收集内置和已就绪直接包的命令，执行一次声明型 default 以识别 Task；只校验和显示参数 | 不调用 handler/Job 工厂/设备；缺失列模块和修复提示，不能把未知元信息说成已注册 |
| 插件命令或工程 Task | 读同一份工程；从已就绪包导出枚举描述符，再收集 default 声明，查全局冲突后解析参数，只调用一个 handler | 名称冲突是错误，附来源和工程位置。没有“最后一个获胜”。可执行 Task/Command 共用平面名称，Target 仍由 build 选择 |
| build/clean 与构建查询 | 按各请求既定声明/规划流程，不派发插件命令。需要的包缺失报告 install | 查询只返回描述或图，不能把上次生成的报告或设备状态当作本次查询动作 |

工程 default 在命令分派时用于收集 Task/Target，不能执行 Hook/业务处理器；工程作者自行编写的顶层 JS 副作用仍由作者负责。未安装模块要提示 install，不能自动联网或向父目录回退；全局 help/install --list 应可用。Command 可以显式 ctx.build 产生完整构建请求，但 **jmake dtc 默认不触发 Project/Target 构建 Hook**。对于仅有顶层 dtc 而未声明 Target 的文件，使用公共受管文件执行能力，复用互斥、输出验证、恢复和归属，不要求增加 ctx.build({declare}) 动态声明机制。

为何不用“在 default 中逐个注册插件命令”？这会要求新用户为每个常用命令手写 Task，也不能给未准备包提供一致诊断。另一方案是 package.json 声明纯元数据、按命令懒加载，能降低帮助成本，却需要额外索引与导出一致性校验。建议先用受信任、轻量的 ESM 描述符；若实测发现启动成本超标，再评估索引。要求帮助在任意带副作用的模块上都绝对无副作用时，必须另议纯元数据方案。

## 工程引导与验收

一份 ESM 的静态 import 总在模块体求值前解析。若 jmake.js 顶层 import 等待本次 install 获取的包，连 install 对象都读不到。建议 install 与领域配置使用普通对象；在回调中通过参数取得插件 API，或在 default/Task 中 await use。工程自有相对 import、Node 内置模块可正常使用。不给 Core 添加业务配置解析器、第二份项目配置或全局模块加载器。

| 验收 | 正例 | 反例与证据 |
| --- | --- | --- |
| CMD1 发现 | 本地发行内置与一个 Git 包各提供命令；全局/工程帮助显示正确范围，Task 一次 | 未声明的传递包不可调用，缺包帮助不下载；比较空缓存、日志与退出码 |
| CMD2 冲突 | 名称唯一时 handler 只调用一次，Target 同名由 build 选 | 分别制造保留名、两包同名、Task 同名、非法配置域；错误前无 handler/设备或下载 |
| CMD3 引导 | 无 node_modules 时 install 成功，随后延迟工厂取得 API | 顶层 import 缺包时提示文件、包和改法；install 不求值 default 或 jobs；普通调用不 install |
| CMD4 生命周期 | Command 显式 build 时按 F01/F02 记录请求并传播取消 | help/list 不调用业务 handler；记录进程、回调计数和标准输出，机器输出不混日志 |

实施接口与[构建上下文](core.md)、[安装分派](install.md)一起审阅。
