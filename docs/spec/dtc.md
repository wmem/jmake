# 从数据脚本到可增量生成的 C、头文件与 SystemVerilog

**最终已确认**　@jmake/dtc 是内置 Command + API + 文件 Rule 插件；jmake.js 顶层导出 dtc 配置。数据脚本注入 dtc_include/get/update/replace/remove 等函数，并允许普通 JS import；同步 include 必须保持即时合并。模板保留四种简洁标签，代码为 JavaScript，不使用 Lua/EJS，不再有 Action。**已批准的首版限制**：数据依赖链不支持 top-level await；跨执行隔离返回的最终全局树为可序列化结构化数据。**主动 jmake dtc 不默认执行 Project/Target 构建 Hook**，与 Rule 生成共享必要的受管输出、锁和失败保护。函数签名集中在[DTC API](../reference/dtc.md)，底层 Worker 为隔离实现，正式渲染/构建和旧Lua字节差分已[独立复验](../development/p4-review.md)。[实验](../plan/research.md)、[最终决策](../plan/decisions.md)。

## 命名分组的执行边界

当前顶层配置为 `DTCGroups = Record<string, DTCConfig>`，每个名称有一份完整单组配置。命令位置参数和三个生成 API 的 group 选项精确选择一组，省略时选择全部组。生成 API 的返回、CLI JSON 和旧接口迁移见 [DTC API](../reference/dtc.md)。底层 evaluate/query/prepareGeneration 仍接收单组配置，数据脚本和模板语义不因分组而改变。

各组各自创建 Worker，不共享 ESM 缓存或活动根。只选择一组时不求值其他组的数据和模板。所有选中组的准备、重复输出和历史所有权检查先于执行；重复输出包括正式文件和调试文件。全部组按配置枚举顺序逐组执行，期间持有工程锁；执行失败停止后续组，已经成功的组不回滚。不提供隐式组间依赖排序。

组名与现有生成器配置共同决定生产者身份，并进入执行参数；命令和 Rule 的规则一致。命令按组记录独立引用，避免不同组或 Core Target 的引用键碰撞。相同数据内容、额外输入成员变化、跨 Profile 冲突及历史清理继续按原有文件图语义处理。查询和计划不写正式/调试输出或构建锁，不调用构建 Hook。

## include 返回的那一刻能看到什么

以 `/home/mem/test/dtc/src/app/data/data-loader.js` 的 loadModule、merge.js、各 path 操作为顺序与类型参照。旧 QuickJS 的 transformDataModule 主动拒绝 import，这个限制已被本轮方向覆盖。`dtc_include(path)` 在调用点同步执行被包含文件；文件体可以先修改活动根，再把其 default 普通对象深合并，返回后调用者立即能查到结果。可只有副作用而无 default。最外层文件的 default 最后并入。对象逐键递归、数组整体覆盖，同类标量覆盖，null 与 null 可合并，类型冲突或非对象 default 报文件和字段路径。按规范化文件名成功后去重；正在执行的 include 链递归进入时给环路径，失败不标成功。旧实现对盘符/UNC 有比较规则；当前路径身份以正式实现和路径回归为准；不把旧 QuickJS 的盘符/UNC 规则当作本版跨平台承诺。

```javascript
// board.mjs；库 import 只提供 JS 绑定
import {clockMHz} from "./math.mjs"
dtc_include("./soc.mjs")          // soc.mjs 默认导出 {chip:{clock:24}}
dtc_update("chip.clock", clockMHz(48))
export default {board: {enable: true}}
```

若 clockMHz 为恒等函数，最终根的 chip.clock 为 48，board.enable 为 true。仅 import 一个默认导出对象不会将它并入根。ESM 仍会先执行被 import 模块的顶层代码。实现区分“模块体执行一次”和“首次显式 include 时合并一次”；对同一文件既 import 又 include，应遵循原生 ESM 先执行 import 副作用、显式 include 只合并一次 default 的语义；不重放副作用，该顺序已有独立负面用例验证。

| 当前注入名 | 同步可观察行为 |
| --- | --- |
| dtc_get(path)、dtc_get_root() | 读活动树；前者沿点路径取值，数组按零起始索引，缺路径报错。保留会话内对象引用；后者读取当前活动根 |
| dtc_remove(path)、dtc_replace(path, value) | remove 对不存在的有效路径无效果；replace 允许创建缺失中间对象并替换叶值，穿越非对象须给出位置 |
| dtc_update(path, patch)、dtc_update_root(patch) | 对象 patch 深合并并可建对象；非对象更新要求既有叶、同种类型。根 patch 必须是普通对象。无效参数不能静默跳过 |

工程、Task 或其他插件可以通过 await use("@jmake/dtc") 获取普通 JS API，调用 evaluate/query 获得最终数据树而不生成文件。API 名称与参数以正式类型文档为准。只有显式执行 jmake dtc 才按顶层 dtc 生成文件，普通 build 需要文件时由 DTC 的公开 Rule 工厂声明真实输入输出。**这两个入口共享生成器和受管文件状态，主动 Command 不默认运行 Project/Target 构建 Hook**；不为 DTC 在 Core 内硬编码业务字段，也不新增 ctx.build({declare}) 作为强制扩展。未声明目标时主动命令由同一公开受管文件执行能力完成，输出、调试文件、历史产物和构建 Rule 的所有权冲突均须在实际执行前校验。该公共能力已在 P1/P4 正式回归验证，不能用“独立直写文件、绕过失败保护”代替。

## Node 执行边界

每次求值创建新的 Worker，仅在其 globalThis 安装上述函数，结束后销毁；避免 Node 主进程与并行 Profile 共享活动根。建议数据入口优先用 .mjs 或明确的 ESM 包边界，区分 JS import 相对来源文件与顶层配置相对工程根的路径。普通静态 import 走 Node；同步 require(esm) 驱动 include，局部 module.registerHooks 记录解析到的文件。在嵌套 helper 中执行 include 时，应相对**发起调用的脚本**解析，不能只看外层数据入口。实现从 Node 调用栈取得真实发起文件，并记录实际加载依赖；正式嵌套 helper 和 import/include 回归见[P4独立审阅](../development/p4-review.md)。这不承诺任意 source map 或第三方加载器的路径等价。

Node 24 的同步 require(esm) 在数据入口或传递依赖包含 top-level await 时产生 ERR_REQUIRE_ASYNC_MODULE。**首版已批准限制：这类数据依赖图明确报错，不自动转换同步 include 为 Promise**；普通 import 本身仍被允许，其副作用和显式 include 的合并时机按既定顺序执行。当前隔离 Worker 是正式实现，已完成同步语义与旧模板字节差分回归。数据执行时可以使用普通 JS 函数；对外提供的最终全局数据树必须可序列化，包含无法跨隔离边界传递的函数或特殊实例时，应指出错误字段，不静默 JSON 丢失。跨 Worker 不承诺保持 JS 引用身份，主执行域内 live root 仍符合同步操作语义。

## 标签、节点与输出

| 标签（原样） | 行为 |
| --- | --- |
| `{{ expression }}` | 插入表达式值；单独 render 默认 escape=true，生成默认 false，可在任务覆盖 |
| `{* expression *}` | 总是原样插入 |
| `{% code %}` | 运行 JS 控制块，for/if 可跨片段；独占行空白需按旧规则裁剪 |
| `{# comment #}` | 注释不输出，保留旧独占行、换行语义 |

模板内可直接引用节点字段。保留 enable 严格为 true、match 模式与遍历/拼接顺序，metadata 缺省 name、保留显式 name，parent 作为上下文，不反写成调试树循环；系统 root/parent/template.name/path/output.path 优先于同名字段。保留 wrapper 的 `{{.}}` 占位、可选包装缺失回退、空匹配、片段分隔、尾换行、转义 opener、CRLF、Unicode 和错误文件/行/节点。用 xdtc 的 modules/xdtc/{template,generator,metadata,pattern,debug_output}.lua 与 tests/{generator_run,template_run,dtc_compat_run}.lua 作可观察参照，Lua 表达式需改写为等价 JS 才能作字节对照。

规划时列出真实输出，先给生成 C/H 及其首次编译消费建依赖，再放行 Ninja。输入包括入口、深层 include/import、模板 glob 成员、包装与配置，动态 fs/路径/环境要求显式声明。解析阶段做受控的只读求值以发现依赖，缓存仅限本次、同配置和已声明输入；可显式提供额外 inputs 覆盖动态读取。规划查询不能因此写 debug 文件、触发 Hook 或任意生成。动态路径不能可靠收集时报告需补充的 inputs；不能靠回调重扫猜测。以规范输入列表身份处理旧 mtime 的增删，restat 配合逐输出比较避免改写相同字节；比较本次生成内容不等于用文件内容 hash 跟踪状态。失败沿用 F02，调试与正式输出均须有所有者，跨 Profile 共享只允许同一生产者。
