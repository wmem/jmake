# 工程对象、实例与配置 API

本页规定配置、实例与文件图的当前行为；[Core API](../reference/core.md)集中说明签名，`src/core/types.ts` 提供精确声明。[Command 扩展](commands.md)和[P1独立验收](../development/p1-acceptance.md)已落实；历史研究不代签正式结果。

Core 收集受信任的 ESM 配置，解析选中的实例，向后端交付通用文件图。标准库把源文件展开为编译、归档、链接等 Rule。即使移除 C 库，使用者仍应能通过公开 API 描述同样的文件关系。

## 导入配置模块

工程根是当前目录或显式全局 `-P DIR`。只查该目录的 `jmake.js`；显式 CommonJS 包边界可用同目录 `jmake.mjs` 保持 ESM。双入口冲突、无配置与不可加载要分别诊断。不得向上查找工程或改写 package.json；全局 help/version 不需要可加载的工程。JS 相对 import 按当前模块解析，配置中的文件路径按工程根解析。CLI 不靠改变 Node 全局 cwd 实现 `-P`。导入入口之前注入只读全局 `jmake` 路径 API，区分主工程、调用脚本及启动 cwd，具体签名、默认基准修正和进程边界见 [Core 路径 API](../reference/core.md#全局路径-api)。

| 工程导出 | 调用时机 |
| --- | --- |
| `default(api)` | 配置阶段收集工程声明，可异步使用已准备模块。声明目标时不进行最终文件扫描 |
| `install` 普通对象 | 安装域的可选声明；安装不调用 default。保留键与加载规则见[安装规范](install.md) |
| `beforeBuild(ctx)`、`afterBuild(ctx)` | 工程显式定义的请求级回调，不提供插件自动注册入口 |
| dtc、console、ctest 等领域导出 | 由声明该域的插件读取；不参与 Installer 匹配。Job 工厂延迟到相应命令/API 使用时 |

## 注册 API 与执行上下文

下表解释职责和使用阶段。精确类型和返回字段以 `src/core/types.ts` 为准；[Core API](../reference/core.md)维护当前接口摘要，不在阶段页另设签名。

| 配置 API | 职责 |
| --- | --- |
| `project(info)`、`defaults(options)` | 各最多一次。前者设工程信息与构建根，后者提供标准库可读的公共配置 |
| `use(name)` | 异步取得内置、工程直接声明的已准备包，或绝对路径/相对所选配置目录的本地 JS 模块；详见 Core API |
| `target(name, spec)`、`rule(spec)` | 声明命名目标、公共文件边。重复 Target 或一个输出有两个生产者要报错 |
| `task(name, handler 或 spec)` | 声明主动命令。重复 Task、与内置命令同名要报错；与新插件 Command 的同名检查见[命令规范](commands.md)；Target 可以与 Task 同名，选择 Target 用 build |
| `commands` 模块导出 | 内置和直接插件共用公开注册方式，提供可发现的主动命令；见[分派与帮助](commands.md) |
| `plugin(extension)` | 受限 setup 可提供 Rule、Task 和复用函数，不隐式 build/install 或注入 Hook；跟 Installer 发现无绑定关系 |

| 执行期接口 | 可用范围与约束 |
| --- | --- |
| `ctx.paths.projectDir`、`ctx.paths.buildRoot`、`ctx.paths.targetDir` | 绝对路径；targetDir 只对具体实例有意义 |
| `ctx.name`、`ctx.profile`、`ctx.artifacts` | 当前实例；基础 Profile 为 null，最终规划前不允许查询尚未确定的产物角色 |
| `ctx.target(ref)` | 只读实例描述、outputs 和命名产物绝对路径；不自动构建 |
| `ctx.build(refs, options?)` | Task 显式等待完整请求，可以串行多次。Hook/Installer 禁止递归构建 |
| `ctx.exec(program, args, options?)` | 以 argv 启动，支持 cwd/env/stdio，默认 cwd 为工程根，相对 cwd 也按工程根解析，非零默认抛出有定位信息的异常 |
| `ctx.options`、`ctx.args` | Task 取得已解析选项与位置参数。声明名称、类型、默认值、必填、帮助；未知参数报错，`--` 后可透传 |
| `ctx.log(message)`、`ctx.use(name)` | 人可读日志、适用阶段的已安装模块。JSON 查询的日志走 stderr |
| `ctx.update` | 安装上下文的显式更新布尔标志 |

`ctx.build` 的成功结果必须能区分请求实例、实际可达且已验证的文件和实例完成状态。失败则抛出附带结构化结果的错误，包括依赖阻断与独立成功分支。不能凭 `ctx.target(ref).artifacts` 返回路径，就向测试系统签发本请求成功凭据。实际BuildResult/BuildError与瞬时请求字段见公共API。

## 先选择实例，再展开规则

1. 将请求和显式目标依赖归一为 `(name, profile)`。省略 Profile 时选被引用目标的默认实例；没有默认 Profile 就选基础。`name:` 或显式 `profile:null` 选基础，`name:profile` 选具体变体。字面名 base 可为普通 Profile。拒绝未知引用、未知 Profile、环、危险分隔符和路径穿越。
2. `dependencies(ctx)` 可根据当前实例配置返回目标引用，简单目标也可直接写 `deps`。这一步不依赖本次尚未生成的文件。菱形依赖按实例去重；仅消费共享 Rule 的文件不会使另一个命名目标参与生命周期。
3. 前置准备全成功后，按依赖拓扑调用 `resolve(ctx)`。规则库现在可以扫描源码，读取依赖实例的只读产物、公开 metadata 及工程默认值，返回 `{ outputs, artifacts, rules, metadata? }`。简单目标也可直接给出产物与规则。resolve 不构建、不下载。
4. Core 从最终 outputs 反向求可达文件边。artifacts 将名称映射到声明的托管文件，primary 是常用可选角色。未被本请求覆盖的旧文件不能进入成功结果。见[文件边与执行](execution.md)。

## 由规则库解释的参数与接口

C 库按 **标准库默认 → Project Defaults → 依赖接口 → Target 基础 → 当前 Target 的 Profile** 合并。标量按层覆盖，普通数组按次序追加，原生参数不擅自重排去重。`replace` 作用于可覆盖层，保留必需工具链参数与依赖接口；同名宏冲突要诊断。不能从 debug/release 名称推断优化或调试参数。来源可查，Profile 在最后一层，此次序已批准。

静态库 A 私下调用 B 时，A 自己需要 B 的头才能编译；应用最终链接 A 时仍可能需要 B 来解析符号。B 的编译接口不能因此全部泄露给应用。顶层属性默认私有，public 同时服务自身与消费者，interface 只服务消费者。生成头要传递生产关系以保证首次并行；明显 ABI 冲突由规则库诊断。Core 只传递 metadata；C 库当前的接口、参数来源与 ABI 字段见 [C API](../reference/c.md)。
