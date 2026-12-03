# 用 DTC 分别生成 app、boot 的头文件

DTC 读取同步 JS 数据，用四标签模板生成文件。工程可声明多组数据和模板，单独生成 app 或 boot，也可以让编译 Target 自动生成所需文件。它是内置模块，不需另装插件。完整签名见 [DTC API](../reference/dtc.md)，数据与模板语义见 [DTC 规范](../spec/dtc.md)。

## 复制完整工程并选择一组

先完成[快速开始](start.md)，保留 InstalledCore、DemoRoot 和 CLI 的 PATH。另建工程，不覆盖 hello：

```sh
GeneratedProject="$DemoRoot/generated"
mkdir -p "$GeneratedProject"
cp -R "$InstalledCore/examples/generated/." "$GeneratedProject/"
cd "$GeneratedProject"
jmake install
jmake dtc app --query board.clock --json
jmake dtc boot --query board.clock --json
jmake dtc app
jmake dtc boot
```

两次查询分别返回 `{"groups":{"app":48000000}}` 和 `{"groups":{"boot":24000000}}`。app 生成 build/generated/board.h 和 board.sv，boot 生成 build/generated/boot.h。省略名称执行 `jmake dtc` 会生成全部组；单独选择 app 不会求值 boot 的数据和模板。

示例 jmake.js 顶层导出 dtc，下面摘出两组主要字段，调试输出等完整配置见已复制文件：

```js
export const dtc = {
  app: {
    data: 'board.mjs',
    tpl: [
      {files: ['tpl/board.h.tpl'], out: 'build/generated/board.h'},
      {files: ['tpl/board.sv.tpl'], out: 'build/generated/board.sv'}
    ]
  },
  boot: {
    data: 'boot.mjs',
    tpl: [{files: ['tpl/board.h.tpl'], out: 'build/generated/boot.h'}]
  }
}
```

组名是 DTC 配置名称，与构建 Target 分别声明。模板可以共用，输出路径应互不重叠；一次只能指定一个名称，未知名称会报错并列出可用组。

## 数据怎样成为本组输入

board.mjs 的数据操作为：

```js
dtc_include('./defaults.mjs')
dtc_update('board', {clock: 48000000})
```

defaults.mjs 提供启用节点、模板匹配及初值。dtc_include 同步执行并合并默认导出，紧接着的 update 能读取活动树。boot.mjs 包含同一份 defaults.mjs，再将时钟更新为 24000000。两组使用独立 Worker，各自得到一棵数据树，互不合并或污染。

普通 ESM import 只提供 JS 绑定，不自动合并 default。数据依赖链含 top-level await 会明确失败，最终数据必须可序列化。额外读取的动态文件应放入对应组 inputs；模板的四标签和换行规则见[模板规范](../spec/dtc.md)。

## 让编译自动生成所需文件

完整示例以 app-generated 作为 hello 和 hdl 的依赖。下面是配置片段，省略了 boot 的生成 Target：

```js
const {dtcTarget} = await use('@jmake/dtc')
const {binary} = await use('@jmake/c')
target('app-generated', {...dtcTarget(dtc, {group: 'app'}), default: false})
target('hello', binary({
  deps: ['app-generated'],
  files: ['main.c'], includes: ['build/generated'],
  headers: ['build/generated/board.h']
}))
target('hdl', {deps: ['app-generated'], outputs: ['build/generated/board.sv']})
```

依赖保证首次并行构建先生成文件再放行编译，headers 是普通文件输入，GCC depfile 继续追踪实际包含的头文件。多个消费者共享同一个生成 Target，不重复注册 Rule。dtcTarget 在 resolve 时才求值所选组，构建 hello 不会加载 boot 的数据。

继续在复制的工程执行：

```sh
jmake build hello hdl -j 2
./build/hello/base/hello
cat build/generated/board.sv
```

程序输出 `clock=48000000` 并退出 0，SV 中有 `localparam int CLOCK_HZ = 48000000`。可以直接从干净工程运行构建命令，无需预先执行 dtc。

需要自行组织 Rule 时，使用 `dtcRules(dtc, {group: 'app', projectDir})` 并注册一次；同时需要读取本次数据树时使用 prepareDTC，从 `prepared.groups.app.tree` 和 prepared.rules 取结果。底层查询仍接收单组配置，例如 `query(dtc.app, 'board.clock', {projectDir})`。

## 查询、增量与失败排查

| 操作 | 命令 | 行为 |
| --- | --- | --- |
| 查一组数据 | `jmake dtc app --query board.clock --json` | 不生成文件 |
| 查一组规则 | `jmake dtc app --plan --json` | 不生成文件 |
| 主动生成全部组 | `jmake dtc` | 使用受管图，不调用构建 Hook |
| 生成并编译消费者 | `jmake build hello hdl` | 执行完整构建生命周期 |

修改 app 的数据或模板后再次构建，相同字节会保留输出 mtime，通过 restat 减少下游工作。命令和 Target 使用相同规则，交替执行也能增量复用；boot 的独立文件不会被 app 更新覆盖。示例 main.c 用 BOARD_CLOCK == 48000000 自检，改变时钟时还需同步该预期，否则程序会退出 1。

全部组先准备并检查输出，再逐组执行；准备错误不会先发布前面的组。执行中一组失败则停止后续组，前面成功的组保留。重复输出、缺字段、非法模板和数据错误会报告组名及具体路径；修复后重试即可。中断和运行时失败继续由 Core 恢复机制处理。

清理生成 Target 时，其他消费者或主动命令仍引用的文件会保留；`jmake clean --all` 清理全部受管产物及命令引用，保留原始数据和模板。从旧扁平配置切换时先按[DTC 迁移说明](../reference/dtc.md#从单组接口迁移)释放旧构建状态，再同步迁移配置和调用。生成文件进入图后，可用 [CTest](ctest.md)组织实际程序和测试协议结果。
