# Core：配置、文件 Rule 与请求结果

本页是当前公开 API 的阅读入口。精确类型集中在 `src/core/types.ts`，根导出在 `src/index.ts`，发行包提供 `dist/index.d.ts`。以下代码是签名摘要，不能单独作为工程运行。完整配置见[Hello](../guide/start.md)，行为约束见[工程与实例](../spec/core.md)和[执行生命周期](../spec/execution.md)。

## 配置阶段

`jmake.js` 的默认导出接收 `ConfigAPI`，可异步声明。`project(info)` 与 `defaults(options)` 各最多一次；Target 名称在工程内唯一。

```ts
project(info: {name?: string; version?: string; buildRoot?: string}): void
defaults(options: Record<string, unknown>): void
use(name: string): Promise<any>
target(name: string, spec: TargetSpec): void
rule(spec: Rule): void
task(name: string, spec: Hook | CommandSpec): void
plugin(extension: ((api: Pick<ConfigAPI, 'rule' | 'task'>) => unknown)
  | {setup(api: Pick<ConfigAPI, 'rule' | 'task'>): unknown}): Promise<void>
```

`use(name)` 接受内置名、`install.modules` 直接声明的包名，或以 `./`、`../` 开头的本地 JS 路径。相对路径始终以所选 `jmake.js` 所在目录为基准，含 `-P`；`ctx.use()` 遵循同一规则，不以调用者文件或进程 cwd 为基准。本地文件无需安装声明，返回 Node 原生模块 namespace，默认导出位于 `.default`，嵌套 import 按模块自身位置解析。重复加载遵循 Node 模块缓存；保留扩展名，不隐式补文件名或目录入口。加载失败的诊断包含请求路径、绝对路径和原始异常。

`install.modules` 的版本锁保存在工程根 `jmodules-lock.json`，应提交到 Git。私有安装树位于 `.jmake/modules/`，根锁变更或缺失后需重新 `jmake install`；锁格式、更新和旧路径迁移见[安装规范](../spec/install.md)。

本地文件及其 import 是受信任工程代码，采用 Node 自身的模块/包边界与解析规则；这不是 npm 包私有安装树的替代实现。本地模块不会自动注册 Command、Installer 或 Hook；需要由工程配置显式调用其导出函数。普通包名仍要求直接声明、安装就绪及依赖树核验。[依赖教程](../guide/dependencies.md)提供完整拆分示例。

`TargetSpec` 支持 `default`、`defaultProfile`、`profiles`、`deps`、异步 `dependencies(ctx)`、`before`、`after`、延迟 `resolve(ctx)`，以及简单目标的 `outputs`、`artifacts`、`rules`、`metadata`。`resolve` 返回 `Resolved`：必填 `outputs: string[]`，可选 `artifacts: Record<string,string>`、`rules: Rule[]`、`metadata`。Profile 不隐含编译参数。`Ref` 为字符串或 `{target: string, profile?: string | null}`；`null` 和 `name:` 选基础实例。

## Rule 的完整字段

必填 `outputs: string[]` 与非空 `command: string[]`；参数按 argv 传递，不隐式启动 shell。可选字段如下。

| 字段 | 类型与用途 |
| --- | --- |
| `inputs`, `orderOnly` | `string[]`；前者参与增量，后者只约束先后 |
| `cwd`, `env` | `string`、`Record<string,string>`；执行目录和显式环境 |
| `depfile` | `string`；需要验证的 GCC 依赖文件 |
| `always`, `restat` | `boolean`；强制进入动作、按输出 mtime 剪除下游 |
| `preserveOnFailure` | `boolean`；显式保护上次已确认输出，默认关闭 |
| `producerKey` | `string`；稳定的逻辑生产者身份，必须区分真实变体 |
| `pool` | `string` 或 `{name: string, depth: number}` |
| `description` | `string`；动作说明 |

路径按工程根解释，`cwd` 单独控制子进程工作目录。普通输入集合变化和命令变化参与判脏；默认不读取文件内容 hash。

生产者身份说明谁负责生成文件，recipe 说明本次采用的命令、输入和环境。`resolve()` 返回的规则未指定 `producerKey` 时，Core 按 Target、Profile 和输出组补充稳定身份；直接声明的静态共享规则与工程级 `rule()` 保留原有共享身份。同一生产者修改配方后可以单独更新，已有消费者引用继续保留，不要求把消费者一起构建。消费者随后构建时按正常文件依赖判断是否更新。

不同 Target/Profile 使用不同配方覆盖仍被历史实例引用的同一路径会报生产者冲突，同一请求中重复声明输出也会拒绝。共享输出须有兼容的生产者和 recipe；需要分别保留的不同构建变体应使用独立身份及输出路径，不能用相同 `producerKey` 掩盖配置差异。

## 执行上下文

`Context` 的 `paths` 含绝对 `projectDir`、`buildRoot` 和实例可用的 `targetDir`；实例上下文还提供 `name`、`profile`、`spec`、`config`、`defaults`、`artifacts`。主动命令从 `options`、`args` 取参数，取消通过 `signal` 传递。

```ts
target(ref: Ref): Readonly<Instance>
build(refs?: Ref[], options?: BuildOptions): Promise<BuildResult>
buildTransient(targets: Record<string, TargetSpec>, refs?: Ref[],
  options?: BuildOptions): Promise<BuildResult>
managed(rules: Rule[], options?: {owner?: string; outputs?: string[]}
  & BuildOptions): Promise<GraphResult>
withProjectLock<T>(fn: () => Promise<T> | T): Promise<T>
use(name: string): Promise<any>
log(message: unknown): void
exec(program: string, args?: string[], options?: ExecOptions): Promise<ExecResult>
```

`BuildOptions` 为 `jobs?`、`verbose?`、`explain?`、`signal?`、`parameters?`。`ExecOptions` 为 `cwd?`、`env?`、`stdio?: 'inherit'|'pipe'`、`signal?`、`allowFailure?`；结果为 `{code, stdout, stderr}`。非零默认抛错，默认 cwd 是工程根。

`target()` 只查询已解析描述，不构建也不签发成功证明。Task/Command 可等待 `build()`；Hook、Installer、配置和规划阶段不能递归构建。`buildTransient()` 使用同一完整生命周期，但只在本次请求增加临时声明，不重新执行工程 default。`managed()` 使用同一锁、所有权和失败保护，**不调用构建 Hook**。锁可重入，长操作须传播取消信号。

### 传递本次构建的参数

Task 或插件可以调用 `ctx.build(['module'], {parameters: {linux: {kernelDir: '/prepared/kernel', arch: 'um'}}})`。`parameters` 是本次请求的只读数据，从 `dependencies`、`beforeBuild/before` 到 `resolve/after/afterBuild` 均可通过 `ctx.parameters` 读取；`buildTransient` 同样支持。省略时为空对象，下一次请求不会继承上次参数，也不修改全局环境或工程声明。

内置 Linux 模块对 kernelDir 的请求值只在 Target/Profile 未固定目录时使用，再按 JMAKE_KERNEL_DIR、工程 .env、当前运行内核决定目录，见[内核选择规则](linux.md#在构建时选择内核)。

参数只能包含有限数字、字符串、布尔、null、普通对象和数组；Core 独立复制并递归冻结，循环、函数及有状态对象会报错。Core 只传递数据，各模块自行解释字段。模块必须将影响构建的参数反映到 Rule 命令、输入或输出中；参数本身不是隐式文件依赖，也不会触发整个工程无条件重建。

## Command 与 Task

模块命名导出 `commands: Record<string, CommandSpec>`；Task 接受同型描述符或 `Hook = (ctx) => void | Promise<void>`。Core 保留五个名称，所有 Task/Command 名称冲突均报错。详细分派见[命令规范](../spec/commands.md)。

`CommandSpec` 必填 `run(ctx, config?)`，可选 `summary`、`configKey`、`errorExitCode`、`options: Record<string, OptionSpec>`。`OptionSpec` 必填 `type: 'string'|'boolean'|'number'`，可选 `default`、`repeatable`、`required`、`description`、`alias`。重复选项按出现顺序累积；第一次显式值替换默认数组。

显式返回 `{kind: 'jmake.command-result', code, data}`，`code` 为 0–255 整数，CLI 采用该码，JSON 模式只输出 data。`errorExitCode` 为 1–255，默认 1，控制选中命令参数或未捕获错误；取消仍为 130。普通返回值保持普通结果语义；不可序列化的 JSON 顶层值须诊断，不能静默产生空 stdout。

## 本次请求的成功证明

`BuildResult` 含 `requestId`、`status: 'success'|'failed'|'cancelled'`、`projectDir`、`buildRoot`、`instances`、`edges`。每个实例记录 `key/name/profile`、分别计算的 `files` 和 `lifecycle`、本次已确认 `artifacts`、可选 `metadata/error`。边记录 `id/outputs/status/error?`。失败抛出的 `BuildError.result` 保留这些状态。

文件存在不等于请求成功。测试插件必须同时确认当前请求成功、指定实例 files/lifecycle 成功和所需角色；失败请求中独立分支留下的产物也不能签发本次测试 receipt。精确交接实现见 CTest 包的 BuildProvider 文档。

回归定位：`tests/acceptance/p1.test.mjs`、`transient.test.mjs`、`producer.test.mjs`、`command-result.test.mjs`、`json-result.test.mjs`，以及 `tests/graph/`。这些是产品测试定位，不要求文档编辑默认重跑整套发行验收。

## 程序化管理模块和构建描述

包根入口还导出以下对象。普通工程通过 ConfigAPI 和 Context 使用它们提供的能力即可；需要编写宿主集成时，可直接使用公开类。

| 入口 | 作用与主要方法 |
| --- | --- |
| `new ModuleManager(projectDir, exports)` | exports 是工程配置的命名导出；use(name) 加载模块，discover() 返回 `{name,module}[]`，list() 查询 modules/installers/lock，install(ctx) 准备模块与 Installer |
| `new Registry(projectDir, exports, use)` | use 是模块加载函数；configure() 求值配置，select(refs?) 返回实例，resolve(instances) 返回 Plan，get(ref) 查询已解析实例；forkWithTargets(targets) 增加临时声明 |
| `withProjectLock(projectDir, fn, signal?)` | 在工程共锁中执行异步/同步 fn，返回其结果的 Promise；同一异步执行链内可重入 |

Registry 的选择和解析不等于构建成功；Plan 仅描述依赖与规则。直接调用 ModuleManager.install 时，应像 CLI 一样在 withProjectLock 中执行；list 是查询，不安装或取写锁。参数和返回类型分别见 `dist/core/registry.d.ts`、`dist/core/modules.d.ts` 与包根声明。
