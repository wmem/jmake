# C/GCC：目标工厂、参数与库接口

精确声明在 `src/modules/c/index.ts`、`toolchain.ts`、`options.ts`；本页集中维护当前参数说明，规范页只规定行为，阶段页只保留证据。

通过 `await use('@jmake/c')` 取得 `binary`、`staticLibrary`、`sharedLibrary`、`gcc` 和 `replace`。这些工厂返回公开 `TargetSpec`，只在 `dependencies(ctx)` 选择实例，在 `resolve(ctx)` 展开源文件和公开 `Rule`。配置和查询不写编译数据库或响应文件；它们由图内普通生成边写入。

以下是组合库与程序的配置片段；运行前需准备 `math/*.c`、`math/include` 和 `src/main.c`。可直接复制的单文件工程见[Hello](../guide/start.md)。

```js
export default async ({use, defaults, target}) => {
  const {gcc, binary, staticLibrary, replace} = await use('@jmake/c')
  defaults({c: {cflags: ['-Wall']}})
  target('math', staticLibrary({
    default: false,
    files: ['math/*.c'],
    public: {includes: ['math/include']}
  }))
  target('app', binary({
    toolchain: gcc(),
    files: ['src/main.c'],
    deps: ['math'],
    cflags: ['-O1'],
    profiles: {fast: {cflags: replace(['-O2'])}}
  }))
}
```

`gcc({path, prefix, cc, cxx, ar, sysroot, env, flags, cflags, cxxflags, asflags, ldflags, abi})` 描述 GCC 工具链。`path` 是工具目录，`prefix` 例如 `arm-none-eabi-`；明确的 `cc/cxx/ar` 可以覆盖工具名或路径。工具在解析阶段按工程目录及有效 PATH 定位，记录实际路径、GCC 版本和目标三元组。`flags`、sysroot 及工具链分语言参数是必需工具链层，Target/Profile 的 `replace` 不删除它们。C++ 源码和静态链接闭包中的 C++ 库会选择 g++ 链接；Profile 名称没有编译含义。ARM 的 CPU、Thumb、FPU、链接入口和标准库策略均须明确提供参数。

Target 可用字段包括 `files/exclude`、`includes/defines`、`cflags/cxxflags/asflags/ldflags`、`links/linkdirs/linkFiles/linkerScript`、`toolchain/deps`、`public/interface`、`headers/inputs/orderOnly`、`output/cwd/env/abi/responseFile`。`files` 是显式路径或 glob 数组，也可为异步上下文函数；每次 resolve 在全部 before 完成后展开 glob。未生成的源码必须显式列出。`.c`、`.cc/.cpp/.cxx/.C`、`.s/.S/.asm` 分别由 GCC 适配器识别。`output` 相对工程根；默认产物位于实例目录，静态库为 `libNAME.a`，动态库为 `libNAME.so`，本机程序为 `NAME`，arm-none-eabi 程序为 `NAME.elf`。

`headers` 是首次构建前已知的普通文件依赖，生成头应在生产 Rule 的 outputs 和消费者的 headers 中同时声明。GCC depfile 继续跟踪源码实际读取的头文件。`inputs` 添加普通输入，`orderOnly` 只约束顺序。对象名由源文件绝对路径产生稳定标识，因此不同目录、工程外及同名源文件不会共用对象。静态库在通用图登记 pending 后删除旧归档，再运行 ar 生成全新归档，源列表删除不会保留历史成员，也不留下未归属的临时归档。

合并次序为标准库默认、工程 defaults（推荐 `defaults({c: ...})`，也接受直接 C 字段）、依赖编译接口、Target 基础/基础 public、Profile/Profile public。数组保留次序和重复项；标量覆盖。`replace([...])` 删除该字段先前可覆盖层，保留依赖接口和工具链必需项。defines 可写字符串数组或名称到值的对象；同名不同值（包括原生 `-D`）报错。`metadata.c.provenance` 记录每项来源，`requiredToolchain` 记录保留的工具链层；`commands` 和 `toolchain` 展示真实 argv、工具路径和环境。

顶层属性只服务本实例；`public` 同时服务本实例与消费者，`interface` 只服务消费者。三种 deps 使用相同可见性规则。静态库的 `linkClosure` 从本库开始，按依赖声明顺序保留私有/公共库的递归链接闭包；编译接口只继续传播 public/interface 关系。静态菱形依赖可以保留重复库位置，不能为了去重破坏静态链接次序。动态库只将公共/interface 链接关系继续暴露。显式 ABI 标签/字段与 GCC 目标三元组、明显的 CPU/架构/浮点/位宽选项在依赖闭包内校验；不承诺从任意原生参数推导全部 ABI。

每实例提供 `primary`、`executable/archive/sharedLibrary` 和 `compileCommands` 产物角色。`metadata.c` 包含 `compileInterface`、`linkInterface`、`linkClosure`、`linkRequirements`、`abi`、`requiresCxx`、有效字段、来源和命令。`compile_commands.json` 使用标准 `directory/file/output/arguments` 字段，不伪造 shell 命令字符串。`responseFile: true` 强制响应文件，`false` 关闭，数值指定 argv 字符数阈值，默认超过 8192 启用。实际 arguments 保留 `@file`，额外的 `expandedArguments` 给出展开后的等价 argv。数据库和响应文件由每实例一条数据边更新，内容相同保留 mtime；编译边直接启动 GCC，没有逐文件 Node 编译包装。

响应文件不取消 GCC 自身限制：本机 GCC 13 对一个 150000 字符的宏值，以及总量超过 128 KiB 的 12000 个短宏，均在 driver 启动 cc1 时触发 Linux `Argument list too long`；响应文件和编译数据库生成已完成，真正失败的是 GCC 内部 exec。验收记录这两个真实负例，以及 2500 个短宏和含空格/引号/美元值的成功响应文件；失败请求不返回成功产物角色。更大的全部元数据命令仍受宿主 ARG_MAX 限制，没有声称响应文件能提供无限长度。

原 P2 阶段验收入口为 `node --test --test-concurrency=1 tests/acceptance/p2-c.test.mjs`，固定每次 Ninja `-j4`。命令、退出、真实 GCC/G++/ar/ARM 产物及参数证据保留在 `evidence/g2-c/`（历史证据，不随文档更新重写）。可重跑的临时工程位于该目录下被 Git 忽略的 scratch，不依赖父目录原型入口。
