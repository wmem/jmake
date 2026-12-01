# 发起、诊断与恢复构建请求

本页的F01请求行为与公开[Command扩展](../spec/commands.md)已实现并独立复验；字段以[实际公共接口](../development/p1-api.md)为准。

工程师可能要“检查调试版能否构建”，也可能要“每次调试版构建成功都记录一次”。前者适合显式 Task，后者适合目标 Hook。它们都能运行 JS，但触发时机直接影响 no-op 和错误处理。

## 给工程增加一个主动入口

下面是已有 `hello:debug` 工程的配置片段。把 Task 放入原 `default`，将两个命名导出写在模块顶层。项目在配置中显式选择这些操作，注册 Task 本身不启动构建。

```javascript
// 在 default 的参数中取得 task，然后在函数体内声明
task("check-debug", async ctx => {
    await ctx.build(["hello:debug"])
    ctx.log("调试版构建成功")
})
```

```javascript
export async function beforeBuild(ctx) {
    ctx.log("开始构建请求")
}

export async function afterBuild(ctx) {
    ctx.log("工程构建成功")
}
```

从终端运行 `jmake check-debug`。Task 显式等待构建，只有请求成功才继续打印“调试版构建成功”。直接运行 `jmake build hello:debug` 仍执行同一组构建 Hook。若只关心该实例，在目标配置内定义 `before(ctx)` 或 `after(ctx)`；即使全部文件都是最新的，成功参与的实例仍执行 after。同一依赖实例只执行一遍。查询计划不会打印这两个工程 Hook 的消息。

有显式目标依赖时，可按这个顺序理解输出：Project.beforeBuild → 各实例的 before → 最终扫描和规划 → 文件规则与满足条件的实例 after → Project.afterBuild。例如，库的 before 创建的源码可以被这一轮扫描看见。依赖库的 after 要先于应用的 after 完成，但应用编译只需等待它实际读取的文件。想向应用提供一个头文件，就给它建生产 Rule；放在库的 after 中会错过文件调度时机。

## 按问题选择命令

| 现场问题 | 计划命令 | 观察什么 |
| --- | --- | --- |
| 当前能选哪些目标？ | `jmake build --list` | 目标、默认选择、可用 Profile |
| 参数从哪一层来？ | `jmake build hello:debug --show` | 实例、工具路径、最终参数及来源、命名产物 |
| 谁生产了这个文件？ | `jmake build hello:debug --plan` | 规则的输入、输出与实际命令 |
| 要交给 Ninja 一份描述 | `jmake build hello:debug --generate` | 输出独立文件图及必要配套。直接运行裸图只执行文件规则，完整生命周期经 Jmake 入口 |
| 为什么今天重编？ | `jmake build hello --verbose --explain` | 实际执行的命令与增量原因；这会构建 |
| 需要机器读取清单 | `jmake build --list --json` | stdout 为查询数据，诊断走 stderr |
| 查工具来源或 Task 用法 | `jmake install --list` 或 `jmake check-debug --help` | 声明与准备状态，或工程 Task 的参数 |
| 只看版本与帮助 | `jmake --version`、`jmake --help` | 无工程也能使用；单独执行 `jmake` 显示帮助 |

build 的 list/show/plan/generate 互斥。查询不调用 Hook；若某个输入只有 before 才能准备，计划可以如实报告缺失。IDE 可选择每个 Target/Profile 的 `compile_commands.json` 以获得真实目录和 argv；内核模块的 IDE 支持依赖 Kbuild 可提供的信息。

## 如何读一次失败

1. **前置准备失败。** 修复首个报错的 before；本请求未进入 Ninja。
2. **进入 Ninja 后某一分支失败。** 找实例、失败命令、退出码和缺少的输出。另一个独立分支可能继续编译并执行其成功 after。整个请求非零，工程的 afterBuild 不执行。某个 ELF 留在磁盘上不足以判断这个请求或测试准备是否成功。
3. **主动取消。** 停止新动作与回调，等在途进程收束。若回调已经操作外部系统、但完成确认丢失，先核实实际结果；恢复不会自动重放该副作用。
4. **修复后重试。** 正常情况下再次执行同一 build 即可：执行器会作废未确认输出并复用其他已确认的边。若怀疑工具内部更新或保留时间戳的手工改写未被检测，可显式清理对应实例后重建。

## 限定清理范围

`jmake clean hello:debug` 只清理该实例独占的托管产物；`jmake clean hello --all-profiles` 扩大到该目标的各配置；`jmake clean --all` 覆盖工程所有明确托管的构建产物。无参数 clean 使用默认目标选择。共享生成头仍被其他实例引用时应保留。删除源文件或删除目标声明后，清理仍需识别它曾拥有的对象文件。源码、安装目录、依赖锁和未知外部路径受保护。

需要修复依赖时请看[准备模块与源码包](dependencies.md)；重建二进制和恢复依赖是两种操作。
