# 用 Task 发起构建，用 Hook 记录生命周期

需要工程师主动选择的操作适合 Task；每次某个实例构建成功都要执行的动作适合 Hook。两者都能运行 JS，但触发时机不同。文件生产关系仍应写成 Rule，否则 Ninja 无法调度消费者。

## 给 hello 增加主动检查

从[快速开始](start.md)的 hello 工程出发，保持 `src/main.c`，将 `jmake.js` 完整替换为下面配置。它只使用内置 C 库，不增加安装依赖。

```javascript
export function beforeBuild(ctx) {
    ctx.log("开始构建请求")
}
export function afterBuild(ctx) {
    ctx.log("工程构建成功")
}
export default async function ({ use, target, task }) {
    const { binary, gcc } = await use("@jmake/c")
    target("hello", binary({
        toolchain: gcc(), files: ["src/main.c"],
        profiles: { debug: { cflags: ["-O0", "-g"] } },
        after(ctx) { ctx.log("hello 实例成功") }
    }))
    task("check-debug", async ctx => {
        const result = await ctx.build(["hello:debug"])
        const instance = result.instances.find(item => item.key === "hello:debug")
        await ctx.exec(instance.artifacts.executable)
        return { requestId: result.requestId, status: result.status }
    })
}
```

运行 `jmake check-debug`，应先构建 debug 实例，再实际执行程序。源程序保持初始内容时输出 `hello`；Task 只有在构建成功后才会拿到本次确认的 executable 角色。直接执行 `jmake build hello:debug` 也运行这些 Hook，但不会自动运行 check-debug Task。

注册 Task 不会立即构建。`ctx.build` 是显式的新构建请求；失败会抛错，后续 exec 不会继续。精确 Context、返回值和错误字段见 [Core API](../reference/core.md)，失败和取消行为见[执行规范](../spec/execution.md)。

## 什么时候运行 Hook

一个完整构建请求先执行 Project.beforeBuild，再执行各参与实例的 before，随后最终扫描和文件规划。文件就绪且依赖生命周期满足后，实例 after 执行；整个请求成功后才执行 Project.afterBuild。

即使没有编译或链接，参与成功实例的 after 仍执行。同一依赖实例在本请求只处理一遍。库 after 必须先于消费者 after 完成，但消费者编译只等待真正读取的文件，不必等所有 JS 收尾。因此需要供应用读取的生成头应写 Rule，不应放在库的 after 中。

执行 `jmake build hello:debug --plan` 不会打印本例 Hook 消息。查询不运行 Hook；如果文件只有 before 才生成，查询可以如实报缺输入，而不是偷偷执行准备动作。

## 按问题选择入口

以下命令都在上述 hello 工程中运行。list/show/plan/generate 四个选项互斥。

| 需要确认 | 命令 | 结果 |
| --- | --- | --- |
| 目标和 Profile | `jmake build --list` | 列出可选目标与配置 |
| 最终参数和来源 | `jmake build hello:debug --show --json` | 已解析实例、工具、参数和命名产物 |
| 文件输入/输出/命令 | `jmake build hello:debug --plan --json` | 只读图校验，不编译 |
| 交给裸 Ninja | `jmake build hello:debug --generate --output build/export.ninja` | 生成文件图及配套状态；裸图不运行 JS Hook |
| 本次为何重编 | `jmake build hello:debug --verbose --explain` | 实际构建，并输出命令与增量原因 |
| 模块是否已准备 | `jmake install --list` | 声明与准备状态，不补装缺件 |
| Task 怎么调用 | `jmake check-debug --help` | 帮助，不执行 Task |

`--json` 保持 stdout 为机器数据，诊断和日志走 stderr。`--show` 给出的历史路径是声明信息；不能仅凭该路径有文件，就认定新请求成功。C 实例的 compile_commands 角色可供 IDE 使用，字段查 [C API](../reference/c.md)。

## 失败和清理

| 情况 | 下一步 |
| --- | --- |
| before 失败 | 修复首个准备错误；本请求未进入 Ninja |
| 某文件边或 after 失败 | 查看失败命令/退出码；独立分支可能已成功，但工程 afterBuild 不执行，整个请求仍失败 |
| 主动取消 | 等待在途进程收束；已发生但未确认的外部副作用先核实，不能当作自动回滚或安全重放 |
| 修复后重试 | 再执行同一 build；未确认输出由恢复处理，其他已确认边可以复用 |

封存 Core 在某些 after 失败路径只打印通用的 `File graph or instance lifecycle failed`。排查时在 Hook 记录业务阶段；Task 也可捕获 `BuildError`，读取 `error.result.instances` 中的 `error` 和生命周期状态定位原异常。不要因为 ELF 仍存在就继续执行它。此处是当前诊断的局限，本轮文档整改没有修改产品。

清理范围显式选择：`jmake clean hello:debug` 清该实例，`jmake clean hello --all-profiles` 清该目标的各配置，`jmake clean --all` 清整个工程明确托管的构建产物。无参数 clean 使用默认目标选择。共享生成物仍有其他所有者时保留；源码、依赖锁、安装树和未知外部路径受保护。

若问题是工具模块或 Git 源码准备失败，转到[安装依赖](dependencies.md)。清理构建产物与恢复依赖是两种操作。
