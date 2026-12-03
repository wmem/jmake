# C/GCC：目标工厂、参数与库接口

精确声明在 `src/modules/c/index.ts`、`toolchain.ts`、`options.ts`；本页集中维护当前参数说明，规范页只规定行为，阶段页只保留证据。

通过 `await use('@jmake/c')` 取得 `binary`、`staticLibrary`、`sharedLibrary`、`gcc` 和 `replace`。这些工厂返回公开 `TargetSpec`，只在 `dependencies(ctx)` 选择实例，在 `resolve(ctx)` 展开源文件和公开 `Rule`。配置和查询不写编译数据库或响应文件；它们由图内普通生成边写入。

## 声明程序和库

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

## 选择 GCC 工具链

`gcc(options = {})` 返回工具链描述；默认在有效 PATH 中寻找 gcc、按需寻找 g++ 和 ar。它不会安装编译器。参数如下：

| 参数 | 类型与默认值 | 用途 |
| --- | --- | --- |
| `path`、`prefix` | 可选字符串 | 工具目录和前缀，例如 `arm-none-eabi-`；相对工具目录按工程根解释 |
| `cc`、`cxx`、`ar` | 可选字符串 | 显式覆盖编译器、C++ 编译器和归档工具的名称或路径 |
| `sysroot` | 可选字符串 | 作为 `--sysroot=…` 传给 GCC |
| `flags` | 字符串数组，默认空 | 各语言及链接共用的必需工具链参数 |
| `cflags/cxxflags/asflags/ldflags` | 字符串数组，默认空 | 工具链层的分语言和链接参数 |
| `env` | 字符串映射，默认空 | 工具定位和子进程使用的环境，Target 同名环境值优先 |
| `abi` | 可选字符串或字符串映射 | 显式 ABI 标签或字段，与依赖和实际工具信息核对 |

工具在解析阶段按工程目录及有效 PATH 定位，记录实际路径、GCC 版本和目标三元组。工具链的 flags、sysroot 和分语言参数是必需层，Target/Profile 的 `replace` 不删除它们。C++ 源码或静态链接闭包中的 C++ 库会选择 g++ 链接；Profile 名称没有编译含义。ARM 的 CPU、Thumb、FPU、链接入口和标准库策略须明确提供参数。

## 查询 Target 参数

`binary(options)`、`staticLibrary(options)`、`sharedLibrary(options)` 均返回 TargetSpec，使用相同的 C 参数。未显式设置的数组按空数组参与合并，实际值还会继承工程默认项、依赖接口和所选 Profile。

| 参数 | 类型 | 含义 |
| --- | --- | --- |
| `files` | 字符串数组，或返回该数组的异步/同步 Context 函数 | 源文件或 Glob；默认空 |
| `exclude` | 字符串数组 | 从 files 展开结果中排除文件或 Glob |
| `includes` | 字符串数组 | 头文件搜索目录，传给 `-I` |
| `defines` | 字符串数组或名称到值的对象 | 宏定义；对象值支持字符串、数字、布尔和 null |
| `cflags/cxxflags/asflags` | 字符串数组 | 编译参数；C++ 还继承 cflags，汇编使用 asflags |
| `ldflags`、`links`、`linkdirs` | 字符串数组 | 链接参数、库名或原生链接选项、库搜索目录 |
| `linkFiles`、`linkerScript` | 文件数组、可选文件路径 | 显式链接输入和链接脚本，也参与文件依赖 |
| `headers`、`inputs`、`orderOnly` | 字符串数组 | 已知头文件、额外普通输入和只约束先后的输入 |
| `toolchain` | gcc() 返回的描述 | 默认使用无参数 gcc() |
| `deps` | Core Ref 数组 | 目标依赖；与 public/interface 下的 deps 一起确定接口和链接关系 |
| `public`、`interface` | 配置对象 | 导出编译/链接参数和依赖，见下文的可见性规则 |
| `output`、`cwd` | 可选字符串 | 最终产物路径、工具执行目录；cwd 默认工程根 |
| `env`、`abi` | 字符串映射；字符串或字符串映射 | 显式进程环境和 ABI 约束 |
| `language` | 可选字符串 | 显式传给 GCC `-x`，例如 c、c++、assembler 或 assembler-with-cpp |
| `responseFile` | 可选布尔或数值 | 强制、禁用响应文件，或设定启用阈值；默认阈值 8192 字符 |
| `profiles` | 配置映射 | 按实例叠加参数；通用 default/defaultProfile、before/after 等见 [Core API](core.md) |

每次 resolve 在全部 before 完成后展开 Glob，未生成的源码必须显式列出。C、C++ 和汇编按扩展名识别；显式 language 会覆盖自动判断。output 相对工程根；默认产物位于实例目录，静态库为 libNAME.a，动态库为 libNAME.so，本机程序为 NAME，arm-none-eabi 程序为 NAME.elf。


`headers` 是首次构建前已知的普通文件依赖，生成头应在生产 Rule 的 outputs 和消费者的 headers 中同时声明。GCC depfile 继续跟踪源码实际读取的头文件。`inputs` 添加普通输入，`orderOnly` 只约束顺序。对象名由源文件绝对路径产生稳定标识，因此不同目录、工程外及同名源文件不会共用对象。静态库在通用图登记 pending 后删除旧归档，再运行 ar 生成全新归档，源列表删除不会保留历史成员，也不留下未归属的临时归档。

## 合并参数与传播库接口

合并次序为标准库默认、工程 defaults（推荐 `defaults({c: ...})`，也接受直接 C 字段）、依赖编译接口、Target 基础/基础 public、Profile/Profile public。数组保留次序和重复项；标量覆盖。`replace([...])` 删除该字段先前可覆盖层，保留依赖接口和工具链必需项。defines 可写字符串数组或名称到值的对象；同名不同值（包括原生 `-D`）报错。`metadata.c.provenance` 记录每项来源，`requiredToolchain` 记录保留的工具链层；`commands` 和 `toolchain` 展示真实 argv、工具路径和环境。

顶层属性只服务本实例；`public` 同时服务本实例与消费者，`interface` 只服务消费者。三种 deps 使用相同可见性规则。静态库的 `linkClosure` 从本库开始，按依赖声明顺序保留私有/公共库的递归链接闭包；编译接口只继续传播 public/interface 关系。静态菱形依赖可以保留重复库位置，不能为了去重破坏静态链接次序。动态库只将公共/interface 链接关系继续暴露。显式 ABI 标签/字段与 GCC 目标三元组、明显的 CPU/架构/浮点/位宽选项在依赖闭包内校验；不承诺从任意原生参数推导全部 ABI。

## 产物、编译数据库与响应文件

每实例提供 `primary`、`executable/archive/sharedLibrary` 和 `compileCommands` 产物角色。`metadata.c` 包含 `compileInterface`、`linkInterface`、`linkClosure`、`linkRequirements`、`abi`、`requiresCxx`、有效字段、来源和命令。`compile_commands.json` 使用标准 `directory/file/output/arguments` 字段，不伪造 shell 命令字符串。`responseFile: true` 强制响应文件，`false` 关闭，数值指定 argv 字符数阈值，默认超过 8192 启用。实际 arguments 保留 `@file`，额外的 `expandedArguments` 给出展开后的等价 argv。数据库和响应文件由每实例一条数据边更新，内容相同保留 mtime；编译边直接启动 GCC，没有逐文件 Node 编译包装。

## 长参数限制与验证范围

响应文件不取消 GCC 自身限制：本机 GCC 13 对一个 150000 字符的宏值，以及总量超过 128 KiB 的 12000 个短宏，均在 driver 启动 cc1 时触发 Linux `Argument list too long`；响应文件和编译数据库生成已完成，真正失败的是 GCC 内部 exec。验收记录这两个真实负例，以及 2500 个短宏和含空格/引号/美元值的成功响应文件；失败请求不返回成功产物角色。更大的全部元数据命令仍受宿主 ARG_MAX 限制，没有声称响应文件能提供无限长度。

原 P2 阶段验收入口为 `node --test --test-concurrency=1 tests/acceptance/p2-c.test.mjs`，固定每次 Ninja `-j4`。命令、退出、真实 GCC/G++/ar/ARM 产物及参数证据保留在 `evidence/g2-c/`（历史证据，不随文档更新重写）。可重跑的临时工程位于该目录下被 Git 忽略的 scratch，不依赖父目录原型入口。
