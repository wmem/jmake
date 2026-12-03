# DTC：数据、模板与文件规则

精确声明在 `src/modules/dtc/types.ts`、`index.ts`、`data.ts` 和 `template.ts`。本页集中维护当前签名；[DTC 规范](../spec/dtc.md)维护同步数据与四标签的行为，使用步骤见[生成与测试](../guide/tools.md)。

内置 `@jmake/dtc` 已提供 `jmake dtc`、数据 API 和公开文件 Rule 工厂。数据脚本在独立 Worker 中执行，注入同步 dtc_include/get/get_root/update/update_root/replace/remove；普通 ESM import 不自动合并 default，显式 include 才合并。新执行域不依赖旧 QuickJS/Xmake，也不执行 DTC Action、Lua 或 EJS。

## 工程接入

工程顶层导出 dtc 普通对象，字段沿用产品手册的 data、tpl、debugDataOut、debugMatchOut。tpl 项使用 files、out、可选 escape 与 input_template；不存在的可选 wrapper 回退为未包装内容。额外动态文件读取由 config.inputs 显式列输入。

`jmake dtc --query chip.clock --json` 只读数据，`jmake dtc --plan --json` 返回规则描述，都不写生成物或调用 Hook。`jmake dtc` 使用 ctx.managed 运行文件图，不触发 Project/Target 构建 Hook。

`await use('@jmake/dtc')` 返回以下公共函数：

| 函数 | 结果 |
| --- | --- |
| evaluate(config 或 data路径, {projectDir, signal, metadata?}) | 最终可序列化数据树，默认补充对象 name |
| evaluateDetailed(...) | {tree, files}，包括实际 import/include 文件 |
| query(config, dottedPath, options) | 字段值；`.`/`root` 读取整树 |
| compile(source, options) / render(source, context, options) | 四标签 JS 模板；直接render默认escape=true |
| prepareGeneration(config, options) | 完整生成准备结果：inputs、outputs、files（path/content）、matches、tree；不写生成物 |
| prepareDTC(config, options) | {generation, rules}，一次准备同时提供数据树与对应规则；不写生成物 |
| dtcRules(config, options) | 通用Rule数组，数据/模板/可选wrapper/运行实现均为真实输入 |
| dtcTarget(config 或 ctx工厂) | 方便的TargetSpec，支持按实例选择不同配置 |
| discover(projectDir, patterns) | Promise<string[]>；按模板文件规则发现绝对路径，按模式顺序去重，各模式内匹配排序 |
| matchSegment(text, pattern) | boolean；对一个文本段做 *、? 全段匹配，不是完整路径 Glob |

多个 Profile 要共享同一生成器时，在配置中调用一次 dtcRules 并通过 rule 注册一次，不在各实例重复声明生产者；各 Target 只引用同组 outputs。主动 Command 与 Rule 使用相同输出组、受管确认和所有权，历史清理由 Core 处理。

## 配置字段与精确入口

`DTCConfig` 必填 `data: string`；可选 `tpl: TemplateTask[]`、`inputs: string[]`、`debugDataOut`、`debugMatchOut`、`metadata: boolean`、`escape: boolean`。`TemplateTask` 必填 `files: string[]`、`out: string`，可选 `escape: boolean`、`input_template: string`。路径按 options.projectDir 或工程根解释。

`DataOptions` 提供 `projectDir?`、`signal?`、`metadata?`、`escape?`。`evaluate/evaluateDetailed/query` 接受 `DTCConfig | string`（字符串为数据入口）；query 第二参数是 dottedPath。`compile(source, {escape?,filename?,nodePath?})` 返回渲染函数，`render(source, context?, options?)` 直接返回文本。`prepareGeneration(config, options?)` 返回 `Promise<Generation>`；`prepareDTC(config, options?)` 返回 `Promise<PreparedDTC>`，其中 `PreparedDTC` 为 `{generation: Generation; rules: Rule[]}`。`Generation` 含 `inputs: string[]`、`outputs: string[]`、`files: {path: string; content: string}[]`、`matches` 和 `tree`。`dtcRules(config, options?)` 返回 `Promise<Rule[]>`；`dtcTarget(config | async ctx => config)` 返回 `TargetSpec`。这些是接口说明，完整数据/模板文件与执行命令在教程中，不把孤立签名当成可运行配置。

## 求值和输出边界

需要同时读取数据字段和创建规则时，可显式调用一次 `prepareDTC`，从 `generation.tree` 读取字段并使用同次准备的 `rules`，避免先 evaluate 再 dtcRules 的重复求值。`generation.tree` 是模板渲染后的树；模板通过 root 合法修改它时，该树不等同于独立 evaluate 的先验树，调用者应按实际模板语义选择。该函数不接受外部旧 tree，也不跨调用缓存；旧 evaluate、prepareGeneration 和 dtcRules 仍各自重新求值。实际规则执行时仍新建 Worker，并重新检查动态依赖及生成错误。

每个请求新建 Worker，避免 ESM 传递缓存或全局API跨请求污染。同步 require(esm) 支撑嵌套 include，按真实发起脚本解释相对路径；执行链带 top-level await 时明确失败。最终数据中的函数、特殊实例、循环、undefined 等给出字段路径，不通过 JSON 静默丢弃。

模板保留 `{{ expr }}`、`{* expr *}`、`{% JS code %}`、`{# comment #}`；跨标签控制块、独占行、CRLF、Unicode、转义 opener 和 wrapper `{{.}}` 都有实测。节点严格 enable===true，按原排序和匹配聚合；root/parent/template/output 系统上下文优先，不向调试树写循环 parent。debugDataOut 截取补充 name 前的原树；debugMatchOut 保留扁平 {templatePath, matchedObjects} 数组。生成读取模板/wrapper 时按旧 Xmake 文本读取的可观察行为将 CRLF 归一 LF；直接 render 字符串保留传入换行。

生成先完成全部读取与渲染，再写同目录临时文件并替换。相同字节不更新输出 mtime，配合 restat 剪除下游；这是本次生成内容比较，不是默认文件内容 hash 增量。最终文件与两份 debug 文件全部列为同组受管 outputs。运行时若出现未规划的新模块依赖，提示补充 inputs，不能隐式扩充正在执行的图。

## 回归与历史证据

`tests/unit/dtc-data-template.test.mjs` 和 `tests/acceptance/p4.test.mjs` 首批共11组自测通过：同步/活动引用/隔离/类型/循环/TLA/不可传递字段、四标签及定位、Command无Hook、首次并行C/H、深层依赖与模板成员增删、输出不变restat、metadata/wrapper、失败不放行/恢复、双Profile共享与历史clean、特殊路径SystemVerilog产物。

首批日志在 evidence/g3-dtc/。后续旧xdtc等义Lua/JS逐字节对照、DTC01–12与中断/共享生产者已由[独立P4审阅](../development/p4-review.md)完整复验，六项接缝缺陷均已按原反例关闭；最终97项包括19个DTC独立fixture、2个Core接缝、14个保旧fixture和62个既有回归。
