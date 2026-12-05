# Core：配置、文件 Rule 与请求结果

本页是当前公开 API 的阅读入口。精确类型集中在 `src/core/types.ts` 和 `src/core/paths.ts`，根导出在 `src/index.ts`，发行包提供 `dist/index.d.ts`。以下代码是签名摘要，不能单独作为工程运行。完整配置见[Hello](../guide/start.md)，行为约束见[工程与实例](../spec/core.md)和[执行生命周期](../spec/execution.md)。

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

`use(name)` 接受内置名、`install.modules` 直接声明的包名，或本地 JS 的绝对路径、以 `./`、`../` 开头的相对路径。相对路径始终以所选 `jmake.js` 所在目录为基准，含 `-P`；`ctx.use()` 遵循同一规则，不以调用者文件或进程 cwd 为基准。本地文件无需安装声明，返回 Node 原生模块 namespace，默认导出位于 `.default`，嵌套 import 按模块自身位置解析。重复加载遵循 Node 模块缓存；保留扩展名，不隐式补文件名或目录入口。加载失败的诊断包含请求路径、绝对路径和原始异常。

`install.modules` 的版本锁保存在工程根 `jmodules-lock.json`，应提交到 Git。私有安装树位于 `.jmake/modules/`，根锁变更或缺失后需重新 `jmake install`；锁格式、更新和旧路径迁移见[安装规范](../spec/install.md)。

本地文件及其 import 是受信任工程代码，采用 Node 自身的模块/包边界与解析规则；这不是 npm 包私有安装树的替代实现。本地模块不会自动注册 Command、Installer 或 Hook；需要由工程配置显式调用其导出函数。普通包名仍要求直接声明、安装就绪及依赖树核验。[依赖教程](../guide/dependencies.md)提供完整拆分示例。

`TargetSpec` 支持 `default`、`defaultProfile`、`profiles`、`deps`、异步 `dependencies(ctx)`、`before`、`after`、延迟 `resolve(ctx)`，以及简单目标的 `outputs`、`artifacts`、`rules`、`metadata`。`resolve` 返回 `Resolved`：必填 `outputs: string[]`，可选 `artifacts: Record<string,string>`、`rules: Rule[]`、`metadata`。Profile 不隐含编译参数。`Ref` 为字符串或 `{target: string, profile?: string | null}`；`null` 和 `name:` 选基础实例。

## 顶层加载内置模块

`jmake.use(name): Promise<any>` 在入口脚本顶层即可调用，只接受 `@jmake/c`、`@jmake/linux`、`@jmake/spm` 和 `@jmake/dtc`。它从当前 Core 安装位置加载，无需 install.modules 声明或先运行 install；与回调 use 返回同一个 Node 模块 namespace，重复调用沿用模块缓存。外部包和本地脚本在这个入口会明确拒绝，工程回调 use/ctx.use 的原有加载范围不变。

顶层可使用 await，例如 `const {evaluate} = await jmake.use('@jmake/dtc')`，随后根据数据初始化命名导出 install。完整例子见 [DTC 顶层配置读取](dtc.md#在入口顶层读取项目配置)。全局 help/version 仍不加载工程；正常命令加载工程时会执行顶层数据读取。模块缓存与多工程路径上下文的边界见下一节。

## 全局路径 API

配置拆成多个 JS 文件后，普通构建字段仍相对于主工程，无法表达“这个辅助脚本旁边的源码”。全局 `jmake` 提供明确的路径基准，在导入入口 jmake.js 之前注入，入口顶层、静态 import、本地 use 模块及 Jmake 回调中均可直接使用，无需等待 default 回调。

| API | 返回值与基准 |
| --- | --- |
| `jmake.projectDir(): string` | 主工程的绝对目录，由 `-P` 选择，默认启动目录 |
| `jmake.scriptDir(): string` | 直接调用此函数的 JS 文件所在绝对目录 |
| `jmake.cwd(): string` | 启动 Jmake 时的工作目录，后续 process.chdir 不改变该值 |
| `jmake.projectPath(p: string): string` | 相对主工程解析 p |
| `jmake.scriptPath(p: string): string` | 相对调用此函数的 JS 文件解析 p |
| `jmake.cwdPath(p: string): string` | 相对启动工作目录解析 p |

三个 Path 函数都返回规范化的绝对路径：p 已是绝对路径时直接使用，仅相对路径追加对应基准。不检查文件是否存在，保留 `*.c` 等通配符；空字符串返回基准目录，非字符串或包含 NUL 会报错。scriptDir/scriptPath 使用实际执行的 JS 文件，不受 source map 影响；无法定位调用文件时明确报错。它们定位的是调用路径 API 的文件，封装在公共函数中时就以该函数所在文件为基准。

例如，以下是共享目录 `shared/targets.js` 中的完整注册函数；源码和头目录分别位于该目录下的 src、include。入口可用原生 import 或 `await use(jmake.projectPath('../shared/targets.js'))` 加载并调用 register：

```js
const sources = jmake.scriptPath('src/*.c')
const includes = jmake.scriptPath('include')

export async function register({use, target}) {
  const {binary} = await use('@jmake/c')
  target('app', binary({files: [sources], includes: [includes]}))
}
```

异步调用按所属工程隔离；DTC 数据 Worker、规则生成进程，以及 SPM 包配置和 init 进程均接收主工程和最初的 cwd。SPM 内的 projectDir 仍是消费工程，scriptDir 是当前包脚本目录。对象和全局绑定只读，避免配置意外覆盖；已有其他同名全局值时会报错，不覆盖原值。

以下边界决定现有脚本是否需要调整：

| 场景 | 当前行为与迁移方式 |
| --- | --- |
| 普通构建字段和 Rule 文件路径 | 绝对路径直接使用，相对路径保持按主工程解析；受管输出仍必须位于允许的构建目录 |
| 本地 use | 新增绝对文件路径支持；已有 `./`、`../` 仍相对主工程，原生 import 仍相对所属模块 |
| DTC API 省略 options.projectDir | 在 Jmake 中由原先的进程 cwd 修正为主工程；需要原启动目录时显式传 `{projectDir: jmake.cwd()}`；独立 Node 调用仍默认其当前 cwd |
| ctx.exec 的相对 options.cwd | 由原先相对启动目录修正为相对工程；需要启动目录下的子目录时传 `jmake.cwdPath('sub')`；argv 内容由子程序解释 |
| 普通 Node 文件操作 | fs、process.cwd、process.chdir 及原生 import 规则保持 Node 自身语义，路径 API 不替它们改写参数 |
| 用户启动的独立 Node 子进程或 Worker | 不自动继承 JS 全局对象；应显式传递所需路径 |

Node 模块缓存保持原样，共享模块的顶层只执行一次。scriptPath 定义的模块自身路径可放顶层；同一进程跨工程复用模块时，依赖 projectDir/cwd 的值应在调用函数中取得，避免把首次求值的工程信息保存成常量。

包根也导出同一个 `jmake` 对象及 `JmakeAPI`、`JmakePathAPI` 类型，类型入口包含全局声明；独立导入 API 不会自行建立工程上下文，缺少上下文时 projectDir/cwd 及其相对 Path 解析会报错。

程序化 Registry/ModuleManager 在各自操作中建立工程上下文，继承创建时的启动 cwd；没有活动上下文时才捕获对象创建时的 process.cwd。CLI 始终在启动时捕获 cwd。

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
isolateBuild(name: string): Context
use(name: string): Promise<any>
log(message: unknown): void
exec(program: string, args?: string[], options?: ExecOptions): Promise<ExecResult>
```

`BuildOptions` 为 `jobs?`、`verbose?`、`explain?`、`signal?`、`parameters?`、`onOutput?`。`ExecOptions` 为 `cwd?`、`env?`、`stdio?: 'inherit'|'pipe'`、`signal?`、`allowFailure?`；结果为 `{code, stdout, stderr}`。非零默认抛错，默认 cwd 是工程根，相对 options.cwd 也按工程根解析。

`target()` 只查询已解析描述，不构建也不签发成功证明。Task/Command 可等待 `build()`；Hook、Installer、配置和规划阶段不能递归构建。`buildTransient()` 使用同一完整生命周期，但只在本次请求增加临时声明，不重新执行工程 default。`managed()` 使用同一锁、所有权和失败保护，**不调用构建 Hook**。锁可重入，长操作须传播取消信号。

### 显式隔离并发构建

Task/Command 可以通过 `ctx.isolateBuild(name)` 创建独立构建上下文，用于同时构建多个互不依赖的产品。该操作只派生上下文，不执行构建或重新调用工程 default。名称必须是 1–192 位安全标识符，仅含字母、数字、点、下划线和连字符，不能含 `..`，首位为字母或数字。

```js
export default ({task}) => {
  task('parallel', async ctx => {
    const build = name => {
      const isolated = ctx.isolateBuild(name)
      const output = isolated.paths.buildRoot + '/out'
      return isolated.buildTransient({generated: {
        outputs: [output], artifacts: {primary: output},
        rules: [{outputs: [output], command: ['touch', output]}],
      }})
    }
    return Promise.all([build('one'), build('two')])
  })
}
```

各上下文的 `paths.buildRoot` 位于原构建根的 `.jmake/isolated/<name>`，Target 目录、所有权、pending/confirmed 和 Ninja 状态随之隔离。不同名称可并行，同名根跨进程互斥；每次构建仍保留独立 requestId、参数、日志、完整生命周期与 BuildResult。一个请求失败或取消不会授权其旧产物，也不会使其他独立请求失效。

隔离构建同时持有工程共享锁和自身根的独占锁。普通构建、安装、生成与 clean 继续持有工程独占锁，等待全部隔离写入者回收后才执行；`clean` 同时查阅隔离根的历史所有权。锁由同一原生监督进程持有，收束子进程后才释放，锁文件不删除或替换。若调用者已持有工程独占锁，隔离构建保留该外层约束，不获得并发。

该能力要求调用方明确保证不同上下文的外部副作用互不冲突。Rule 输出必须位于所属构建根；写死在普通 `build/` 目录的规则会拒绝。Hook 保留，但不能在隔离构建内部调用 `withProjectLock` 升级工程独占锁，也不能嵌套派生隔离上下文或访问其他根的图状态。需要共享输出或全局写操作时，继续使用普通构建。各请求的 `jobs` 独立，不提供跨请求总 CPU 预算。

### 构建并行度

普通构建的 Ninja 和内置 Linux 模块的 Make 均默认使用 Node `availableParallelism()`，即当前进程可用的全部 CPU 并行度。可用 `jmake build -j8`、`-j 8` 或 `--jobs 8` 覆盖本次请求，也可在进程环境或所选工程根 `.env` 配置 `JMAKE_JOBS`：

```dotenv
JMAKE_JOBS=8
```

优先级为本次显式 `-j/--jobs` 或 `BuildOptions.jobs`、构建器局部 `jobs`、进程环境变量、工程 `.env`、自动检测。值必须为正安全整数；显式空值和非法值直接报错。`-P` 使用所选工程的 `.env`，不向上查找，也不将文件内容注入 `process.env`。普通构建不读取 `JMAKE_CTEST_JOBS`。

本次显式值同时传入 Linux Make，查询 `--plan/--show/--generate` 也采用该值；可从构建 Context 的只读 `jobs?: number` 读取该请求覆盖，未显式覆盖时为 undefined。外层与内层分别应用并行度，不提供嵌套总预算。CTest 使用独立的 `JMAKE_CTEST_JOBS` 和 `jmake ctest -j`，详见插件命令手册。

### 接管构建输出

`BuildOptions.onOutput?: (channel: 'stdout' | 'stderr', text: string) => void` 接收本次构建输出，并接管这些内容的终端显示。适用于 build、buildTransient 和 managed；不提供时保留原有输出。调用方可流式写入日志文件，再统一更新自己的进度界面，Core 不依赖测试插件。

回调覆盖 Ninja/Kbuild、当前生命周期中的 ctx.log，以及默认继承输出的 ctx.exec；嵌套 managed 自动继承当前回调，也可显式提供自己的回调。显式 `ctx.exec(..., {stdio: 'pipe'})` 仍只返回 stdout/stderr，不额外转发。直接使用 console 或 process 写入的工程代码保持 Node 原行为，不在此通道范围内。

text 是任意大小的文本块，不保证每块恰好一行；UTF8 跨块字符保持完整，各输出流内部保序，两个流之间不提供全局排序。Ninja 本身可能缓冲命令输出。构建完成或取消后先收尽输出，再结束请求；下一请求使用独立通道。处理器应同步消费文本，返回的 Promise 不会被等待；回调抛错会结束当前执行并使构建失败，不能签发成功产物。

使用回调执行受锁命令时，Core 在私有临时目录中转存输出并流式读取，请求结束后清理；该文件不参与增量判断。锁、进程回收和取消语义保持原样。CTest 在插件中负责完整日志、失败摘要和终端重画，见其[构建交接说明](https://github.com/wmem/jmake-ctest#readme)。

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
