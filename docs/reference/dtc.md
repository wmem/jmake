# DTC：按组生成文件与构建 Rule

DTC 用同步 JS 数据和四标签模板生成文件。一个工程可以声明 app、boot 等多组配置，按名称生成或查询；构建 Target 也可以引用同一组规则。完整可运行工程见[生成教程](../guide/tools.md)，数据与模板的精确语义见 [DTC 规范](../spec/dtc.md)。

## 在入口顶层读取项目配置

工程信息、安装来源和构建参数可以保存在一棵 DTC 数据树中。jmake.js 顶层先加载内置 DTC，再读取数据，因此首次 install 也能取得安装声明。下面是完整的最小例子。

config/project.mjs：

```js
export default {
  project: {name: 'demo', version: '1.0.0'},
  install: {modules: {}}
}
```

jmake.js：

```js
const {evaluate} = await jmake.use('@jmake/dtc')
const config = await evaluate('config/project.mjs', {metadata: false})

export const install = config.install
export default ({project}) => project(config.project)
```

evaluate 返回整棵数据树，执行已有的 dtc_include/update 等同步数据操作，不要求 tpl，也不写生成文件。读取一次后用 config.xxx 访问各项；反复调用 query 会反复创建 Worker。这里显式 metadata:false，避免为安装映射等普通配置对象添加 name 字段；原 evaluate 默认值不变。

顶层 jmake.js 可以 await，DTC 数据脚本仍按同步合同执行，不接受 top-level await，最终数据须可序列化。带函数的 Target、Job 等对象由工程 JS 根据数据创建。用于决定 install 的基础数据应随工程源码存在，不能依赖尚待本次 install 下载的文件或包。

全局 jmake.use 仅加载 Core 内置模块；外部插件仍在回调中通过 use/ctx.use 加载。正常 CLI 调用重新加载工程并读取数据，不增加跨调用数据树缓存；纯 help/version 继续绕过工程。需要生成头文件时，另外使用下文的 dtcTarget 或 dtcRules 声明文件依赖。

## 声明命名组

在 jmake.js 顶层导出 `dtc`。每个名称对应一个 `DTCConfig`，有自己的数据入口、模板任务和调试输出：

```js
export const dtc = {
  app: {
    data: 'data/app.mjs',
    tpl: [{files: ['tpl/config.h.tpl'], out: 'build/app/config.h'}]
  },
  boot: {
    data: 'data/boot.mjs',
    tpl: [{files: ['tpl/config.h.tpl'], out: 'build/boot/config.h'}]
  }
}
```

组名以 ASCII 字母、数字或下划线开头，后续可包含字母、数字、下划线、点和短横线。名称精确匹配，不支持 Glob；空对象和旧扁平配置会报错。组名不自动创建同名的 Core Target。

各组独立求值，不合并数据树；可以共用数据文件、include 和模板，但输出路径必须互不重叠。显式选择 app 时不会求值 boot 的数据和模板。工程 default 回调中自行调用的 API 仍按用户代码执行；希望按需解析时使用下文的 dtcTarget。

## 命令生成、查询和计划

| 需要做的事 | 命令 | 是否生成文件 |
| --- | --- | --- |
| 生成 app | `jmake dtc app` | 是 |
| 生成全部组 | `jmake dtc` | 是 |
| 查询 app 的字段 | `jmake dtc app --query board.clock --json` | 否 |
| 查询所有组的字段 | `jmake dtc --query board.clock --json` | 否 |
| 查看 app 的文件规则 | `jmake dtc app --plan --json` | 否 |
| 查看全部规则 | `jmake dtc --plan --json` | 否 |

一次最多指定一个组名，未知名称会列出可用组。查询和计划不写正式文件、调试文件或构建锁，也不调用 Project/Target Hook；计划会求值选中组的数据和模板以发现真实输入输出。`--query` 只读数据，不要求配置 tpl；同时传入 query 和 plan 时沿用 query 优先的行为。

查询 JSON 始终为 `{groups: {组名: 值}}`，单组也保持该结构。计划 JSON 为 `{groups: {组名: {rules}}, rules}`，顶层 rules 是所选组的扁平规则数组。成功执行返回 `{status: 'success', groups: {组名: GraphResult}}`；非 JSON 模式仍显示 Ninja 的生成进度。主动命令使用受管文件图，不触发构建 Hook。

执行全部组时按配置枚举顺序先准备全部选中组，再检查重复输出和历史所有权。执行阶段持有工程锁，逐组运行；某组失败时停止后续组，整体返回失败，此前成功的组保留。各组应能独立生成，不提供组间依赖排序或跨组回滚。

## 生成 API 与 Target 接入

`await use('@jmake/dtc')` 返回以下生成 API。输入均为完整的命名分组对象，`group` 省略时选择全部组。

| API | 结果与用途 |
| --- | --- |
| `prepareDTC(groups, options?)` | `Promise<PreparedDTC>`；一次准备同时提供每组数据、生成内容和规则，不写生成物 |
| `dtcRules(groups, options?)` | `Promise<Rule[]>`；返回所选组的规则，可用工程 rule 注册 |
| `dtcTarget(groups或ctx工厂, selection?)` | `TargetSpec`；在实例 resolve 时准备所选组，支持异步工厂 |

`DTCOptions` 在 DataOptions 上增加 `group?: string`，供 prepareDTC 和 dtcRules 使用。`dtcTarget` 的第二参数为 `DTCSelection`，只提供 `group?: string`；projectDir 和 signal 来自当前构建 Context。工厂签名为 `ctx => DTCGroups | Promise<DTCGroups>`。

构建接入片段如下，dtc 来自上面的顶层声明：

```js
const {dtcTarget} = await use('@jmake/dtc')
target('app-generated', {...dtcTarget(dtc, {group: 'app'}), default: false})
target('boot-generated', {...dtcTarget(dtc, {group: 'boot'}), default: false})
```

消费 app 文件的编译 Target 声明 `deps: ['app-generated']`，并将生成的头文件等列为普通文件输入。多个消费者共享同一个生成 Target。多个 Profile 需要引用同一组输出时，也可以调用一次 dtcRules、通过 rule 注册一次，各实例只引用 outputs；重复注册相同输出会触发 Core 的重复生产者检查。dtcTarget 的产物角色保留 primary、output2、output3 等顺序，按所选组的枚举顺序及组内输出顺序展开。

`PreparedDTC` 固定为 `{groups: Record<string, Generation>, rules: Rule[]}`。单组准备仍返回以组名索引的对象：

```js
const prepared = await prepareDTC(dtc, {group: 'app', projectDir})
const tree = prepared.groups.app.tree
const outputs = prepared.groups.app.outputs
for (const item of prepared.rules) rule(item)
```

这是在配置阶段注册 Rule 的片段，projectDir 为工程根。Generation 包含 inputs、outputs、files（path/content）、matches 和 tree；tree 是模板渲染后的树，模板合法修改 root 时可能不同于独立 evaluate 的结果。准备不接受外部旧 tree，也不跨调用缓存；实际规则执行仍新建 Worker，重新读取依赖并检查生成错误。

## 单组配置与底层 API

`DTCGroups = Record<string, DTCConfig>`。DTCConfig 必填 `data: string`；可选 tpl、inputs、debugDataOut、debugMatchOut、metadata 和 escape。每个 tpl 项必填 `files: string[]`、`out: string`，可选 escape 与 input_template。生成时 tpl 必须是非空数组；绝对路径直接使用，相对路径按 options.projectDir 解析；省略时在 Jmake 内使用主工程，独立 Node 调用使用其当前 cwd。额外动态文件读取用该组的 inputs 显式声明。

底层 API 继续接收单组配置或数据路径，不读取完整分组对象：

| 函数 | 输入与结果 |
| --- | --- |
| `evaluate(config或数据路径, options?)` | 最终可序列化数据树，默认补充对象 name |
| `evaluateDetailed(...)` | `{tree, files}`，包含实际 import/include 文件 |
| `query(config或数据路径, dottedPath, options?)` | 字段值；`.`/`root` 读取整树 |
| `prepareGeneration(config, options?)` | `Promise<Generation>`；准备一组，不创建 Rule、不写生成物 |
| `compile(source, options?)` / `render(source, context?, options?)` | 四标签模板编译与直接渲染 |
| `discover(projectDir, patterns)` | 模板绝对路径数组，按模式顺序去重，各模式内排序 |
| `matchSegment(text, pattern)` | 对一个文本段做 *、? 全段匹配，不是完整路径 Glob |

例如 `query(dtc.app, 'board.clock', {projectDir})`。DataOptions 提供 projectDir、signal、metadata 和 escape；compile 的选项包括 escape、filename、nodePath，直接 render 默认 escape=true。单组函数的原有签名、同步数据操作及模板行为保持不变。

## 增量、所有权与失败保护

每组规则包括该组的数据入口、深层 import/include、模板、存在的 wrapper、显式 inputs 和生成器实现。组名同时进入规则身份和执行参数；命令和 Target 使用同一份规则，跨入口执行可以增量复用。增加或删除额外 inputs 参与判脏，不改变生成器身份；切换数据入口、模板配置、metadata 或输出组仍按原有配置身份检查，防止不同 Profile 接管共享产物。

同一批次中跨组的普通或调试输出重复，会在执行前报出组名和路径；分开执行不同组时，历史所有权仍防止另一组接管相同路径。命令按组保留独立引用，引用键与 Core Target 名称隔离。清理编译/生成 Target 会保留命令仍引用的文件；`jmake clean --all` 统一清理历史受管产物及命令引用，保留源码。

生成先完成读取与渲染，再写同目录临时文件并替换。相同字节保留 mtime，并通过 restat 减少下游工作；这是生成内容比较，不是默认文件内容 hash 跟踪。正式输出和调试输出全部受管。运行时出现未规划的新模块依赖时，提示补充该组 inputs，不隐式扩充正在执行的图。中断、失败和恢复继续使用 Core 的确认机制，失败不会放行消费者。

数据脚本顶层可使用 [jmake 路径 API](core.md#全局路径-api)，Worker 与实际生成进程均保留主工程目录及最初启动 cwd；scriptDir/scriptPath 指向调用它们的数据脚本。`dtc_include` 的相对路径继续以发起 include 的脚本为基准。

每组每次求值创建新的 Worker；ESM 缓存、活动数据树和注入函数不会跨组共享。普通 import 不自动合并 default，显式 dtc_include 才同步合并。传递依赖含 top-level await、最终数据有函数、特殊实例、循环或 undefined 时，按文件及字段路径报错。四标签、enable 严格为 true、name/parent/root/template/output、wrapper、换行和转义行为见[DTC 规范](../spec/dtc.md)。

## 从单组接口迁移

本次统一使用命名分组，不兼容旧顶层声明和三个生成 API 的扁平输入。迁移对应关系如下：

| 原写法或行为 | 新写法或行为 |
| --- | --- |
| `export const dtc = {data, tpl}` | `export const dtc = {app: {data, tpl}}` |
| `prepareDTC(config, options)` | `prepareDTC({app: config}, options)` |
| `prepared.generation.tree` | `prepared.groups.app.tree` |
| `dtcRules(config, options)` / `dtcTarget(config)` | 包装为命名组，按需用 `{group: 'app'}` 选择 |
| `evaluate(dtc)` / `query(dtc, path)` | `evaluate(dtc.app)` / `query(dtc.app, path)` |
| 命令 query JSON 直接返回值 | 返回 `{groups: {app: 值}}` |
| 位置参数未参与选择 | 位置参数为组名，未知或多余参数报错 |

原工厂返回单组配置时，也应改为返回 `{app: config}`。旧生产者身份没有组名；已有工程切换前使用旧版 `jmake clean --all` 释放旧产物及受管引用，再同步迁移配置和 API 调用。迁移后的正常增量构建不需要重复清理。数据入口、模板语法和底层单组 API 无需改写。

## 实现与回归入口

类型在 `src/modules/dtc/types.ts`，分组选择在 groups.ts，生成 API/命令在 index.ts，数据与模板在 data.ts、template.ts，文件准备与执行在 generator.ts、generate.ts。分组回归见 `tests/acceptance/dtc-groups.test.mjs` 和 `tests/fixtures/dtc-groups-types.mts`；数据/模板与现有构建行为见 `tests/unit/dtc-data-template.test.mjs`、`tests/acceptance/p4.test.mjs`、`p4-review.test.mjs`、`dtc-prepared.test.mjs`、`dtc-input-evolution.test.mjs` 和 `dtc-long-argv.test.mjs`。历史验收不作为当前接口定义。
