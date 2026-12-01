# 用 DTC 生成头文件并交给 C 编译

DTC 读取同步 JS 数据，用四标签模板生成文件。它是内置模块，不需另装 Git 插件。本例生成 C 头和 SystemVerilog，再用真正的 C 程序读取头中的时钟值。完整函数、配置和返回值见 [DTC API](../reference/dtc.md)，数据与模板行为见 [DTC 规范](../spec/dtc.md)。

## 复制完整生成工程

先完成[快速开始](start.md)，保留 `InstalledCore`、`DemoRoot` 和 CLI 的 PATH。另建工程，不覆盖 hello：

```sh
GeneratedProject="$DemoRoot/generated"
mkdir -p "$GeneratedProject"
cp -R "$InstalledCore/examples/generated/." "$GeneratedProject/"
cd "$GeneratedProject"
jmake install
jmake dtc --query board.clock --json
jmake build hello hdl -j 2
./build/hello/base/hello
cat build/generated/board.sv
```

数据查询应返回 `48000000`，程序输出 `clock=48000000` 并退出 0，SV 中有 `localparam int CLOCK_HZ = 48000000`。构建时先生成头，再编译读取它的 main.c；不是靠碰巧串行或构建后的 Hook 补文件。

## 数据怎样成为本轮输入

复制后的 `board.mjs` 包含完整数据操作：

```javascript
dtc_include('./defaults.mjs')
dtc_update('board', {clock: 48000000})
```

defaults.mjs 提供启用节点、模板匹配及初值。显式 `dtc_include` 同步执行并合并默认导出，因此紧接着的 update 能看到活动树。普通 ESM import 只取得 JS 绑定，不会自动合并 default。数据依赖链含 top-level await 会明确失败；需要最终输出的数据必须可序列化，函数等不能跨边界传出。

已复制的完整配置把同一生产规则交给多个目标。下面仅摘出相关片段，不是单独的 jmake.js：

```javascript
for (const item of await dtcRules(dtc, {projectDir: import.meta.dirname})) rule(item)
target('hello', binary({
    files: ['main.c'], includes: ['build/generated'],
    headers: ['build/generated/board.h']
}))
target('hdl', {outputs: ['build/generated/board.sv']})
```

headers 是普通输入依赖，保证首次并行生成顺序，也保证之后改头会重编。GCC depfile 在首编之后继续追踪实际包含文件。多个目标读取同组输出时只声明一次生产 Rule。

## 主动生成和查询

| 需要做的事 | 命令 | 是否生成文件 |
| --- | --- | --- |
| 查最终数据 | `jmake dtc --query board.clock --json` | 否 |
| 查生产规则 | `jmake dtc --plan --json` | 否 |
| 只生成，不发起构建生命周期 | `jmake dtc` | 是，复用受管图，不调用构建 Hook |
| 生成并编译消费者 | `jmake build hello hdl` | 是，完整构建请求 |

模板四标签是 `{{ expr }}`、`{* expr *}`、`{% JS code %}`、`{# comment #}`；是否转义由 escape 配置决定，raw 标签直接输出。wrapper 的精确 `{{.}}` 是替换插槽。模板内业务字段、name/parent/root/template/output、匹配顺序和独占行规则由[模板行为](../spec/dtc.md)定义；编辑支持见 [JS 模板编辑](editor.md)。

可将 board.mjs 的时钟改为另一个整数再构建，头、程序输出和 SV 都应一致变化。示例 main.c 同时用 `BOARD_CLOCK == 48000000` 检查结果；改变数据时也要同步这个预期，否则生成和编译正确后程序仍会退出 1。这是示例的自检失败，不是增量生成失败。缺字段、非法模板或数据错误时先读包含文件/行/节点的诊断；失败不会放行消费者。修复后重试即可。输出字节完全相同的生成会保留 mtime，并通过 restat 减少下游工作；它不是对任意手工回写旧时间戳的内容缓存承诺。

生成文件已进入图后，可用 [CTest](ctest.md)组织实际程序和测试协议结果。
