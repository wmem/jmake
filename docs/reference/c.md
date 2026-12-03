# C 构建：GCC、Clang、逐源参数与产物

精确声明在 `src/modules/c/index.ts`、`toolchain.ts`、`options.ts`；本页集中维护当前参数说明，规范页只规定行为，阶段页只保留证据。

通过 `await use('@jmake/c')` 取得 `binary`、`staticLibrary`、`sharedLibrary`、`object`、`gcc`、`clang` 和 `replace`。这些工厂返回公开 `TargetSpec`，只在 `dependencies(ctx)` 选择实例，在 `resolve(ctx)` 展开源文件和公开 `Rule`。配置和查询不写编译数据库或响应文件；它们由图内普通生成边写入。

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

## 选择 GCC 或 Clang 工具链

`gcc(options = {})` 返回工具链描述；默认在有效 PATH 中寻找 gcc、按需寻找 g++ 和 ar。`clang(options = {})` 使用相同配置，默认寻找 clang、clang++ 和 ar。两者都不会安装编译器。参数如下：

| 参数 | 类型与默认值 | 用途 |
| --- | --- | --- |
| `path`、`prefix` | 可选字符串 | 工具目录和前缀，例如 `arm-none-eabi-`；相对工具目录按工程根解释 |
| `cc`、`cxx`、`ar` | 可选字符串或 argv 字符串数组 | 显式覆盖编译器、C++ 编译器和归档工具 |
| `sysroot` | 可选字符串 | 作为 `--sysroot=…` 传给编译器 |
| `flags` | 字符串数组，默认空 | 各语言及链接共用的必需工具链参数 |
| `cflags/cxxflags/asflags/ldflags` | 字符串数组，默认空 | 工具链层的分语言和链接参数 |
| `env` | 字符串映射，默认空 | 工具定位和子进程使用的环境，Target 同名环境值优先 |
| `abi` | 可选字符串或字符串映射 | 显式 ABI 标签或字段，与依赖和实际工具信息核对 |

工具在解析阶段按工程目录及有效 PATH 定位，记录实际 argv、版本和有效目标三元组。工具链的 flags、sysroot 和分语言参数是必需层，Target/Profile 的 `replace` 不删除它们。C++ 源码或静态链接闭包中的 C++ 库会选择 g++ 链接；Profile 名称没有编译含义。ARM 的 CPU、Thumb、FPU、链接入口和标准库策略须明确提供参数。

字符串命令保留引号和反斜杠表示的参数边界，例如 `gcc({cc: 'env cc'})` 或 `gcc({cc: ['ccache', 'arm-none-eabi-gcc']})`。已有的带空格可执行文件完整路径仍可直接写为字符串。查询版本、目标和真实编译使用同一份 argv；响应文件只承载编译参数，包装器的固定参数留在命令行中。不执行 shell，不展开 `$CC`、管道或命令替换；需要这些行为时，提供显式包装脚本。命令显式命名的工具和脚本进入文件依赖，修改包装脚本会重建；脚本内部额外读取但未写在命令中的配置，仍需通过 inputs 声明。

Clang 使用 `--version` 查询版本，C++ 显式保留 driver 模式；目标查询带入实际编译参数中的 `--target`、CPU、位宽等目标选项。参数变化会重新查询，ARM 对象不会被记录为宿主目标。Sanitizer 直接使用 `cflags/cxxflags/ldflags`；需要在哪些阶段开启，就声明在哪些阶段。Clang 的交叉标准库、链接器和运行库仍须由所选工具链提供。原始汇编使用 GNU 兼容外部 assembler 记录 `.include` 依赖，因此还需要对应的 assembler。[Clang 命令参考](https://clang.llvm.org/docs/ClangCommandLineReference.html)给出原生参数定义。

## 查询 Target 参数

`binary(options)`、`staticLibrary(options)`、`sharedLibrary(options)` 以及 `object(options)` 均返回 TargetSpec，使用相同的 C 参数。未显式设置的数组按空数组参与合并，实际值还会继承工程默认项、依赖接口和所选 Profile。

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
| `toolchain` | gcc()/clang() 返回的描述 | 默认使用无参数 gcc() |
| `deps` | Core Ref 数组 | 目标依赖；与 public/interface 下的 deps 一起确定接口和链接关系 |
| `public`、`interface` | 配置对象 | 导出编译/链接参数和依赖，见下文的可见性规则 |
| `output`、`cwd` | 可选字符串 | 最终产物路径、工具执行目录；cwd 默认工程根 |
| `env`、`abi` | 字符串映射；字符串或字符串映射 | 显式进程环境和 ABI 约束 |
| `language` | 可选字符串 | 显式传给编译器 `-x`，例如 c、c++、assembler 或 assembler-with-cpp |
| `responseFile` | 可选布尔或数值 | 强制、禁用响应文件，或设定启用阈值；默认阈值 8192 字符 |
| `perSource` | 分组数组 | 按 files/exclude 选择本目标的源码并追加私有编译参数，见下文 |
| `compileOutputs` | 同步函数 | 每个源文件的编译副产物声明，见下文 |
| `linkOutputs` | 字符串数组 | 链接或归档步骤的附带输出，见下文 |
| `profiles` | 配置映射 | 按实例叠加参数；通用 default/defaultProfile、before/after 等见 [Core API](core.md) |

每次 resolve 在全部 before 完成后展开 Glob，未生成的源码必须显式列出。C、C++ 和汇编按扩展名识别；显式 language 会覆盖自动判断。output 相对工程根；默认产物位于实例目录，静态库为 libNAME.a，动态库为 libNAME.so，本机程序为 NAME，arm-none-eabi 程序为 NAME.elf。


`headers` 是首次构建前已知的普通文件依赖，生成头应在生产 Rule 的 outputs 和消费者的 headers 中同时声明。GCC depfile 继续跟踪源码实际读取的头文件。`inputs` 添加普通输入，`orderOnly` 只约束顺序。对象名由源文件绝对路径产生稳定标识，因此不同目录、工程外及同名源文件不会共用对象。静态库在通用图登记 pending 后删除旧归档，再运行 ar 生成全新归档，源列表删除不会保留历史成员，也不留下未归属的临时归档。

## 给部分源码设置不同参数

同一固件中的内核源码可能需要额外宏，而应用源码不应看到该宏。用 `perSource` 分组选择已加入 `files` 的源码，不增加文件，也不把这些参数导出给其他 Target：

```js
perSource: [
  {files: ['rt-thread/src/**/*.c'], exclude: ['rt-thread/src/unused.c'], defines: ['__RT_KERNEL']},
  {files: ['drivers/*.c'], cflags: ['-Wno-unused-parameter']}
]
```

每组必填非空 `files` 数组，可选 `exclude`，匹配规则与目标的源码选择相同。允许的编译字段是 `includes/defines/headers/inputs/orderOnly/cflags/cxxflags/asflags/language`，不允许链接或工具链字段。先合并目标的普通参数，再依 defaults、Target、Profile 次序应用所有命中分组；重叠组依次追加，`replace` 保留依赖接口及工具链必需参数，同名不同值的宏仍报错。

工程 defaults 中未命中当前目标的组跳过，便于多个目标共享配置；Target/Profile 自己声明的组未命中任何已选源码会报错，以便发现路径写错。逐源参数只作用于本目标，不能代替 public/interface。

## 只编译一个对象文件

`object({files: ['probe.c'], toolchain: clang(...)})` 要求最终恰好选中一个源文件，生成 `.o`、depfile 和编译数据库，提供 `primary/object/compileCommands` 角色，不归档、不链接。可设置 `output`，其余逐源参数、Profile、生成头依赖和 ABI 校验与其他 C 工厂相同。多个文件或空选择会在解析阶段报错。

程序或库通过 `deps` 消费对象目标。对象随链接闭包继续传递；同一路径的对象在一次链接中只出现一次，菱形依赖也如此。对象放在归档之前，让链接器先看到它们的符号需求；静态库之间的次序与重复次数继续保留。对象目标不支持 `linkOutputs`。

## 管理编译和链接的副产物

编译器实际生成文件，Jmake 根据声明把它们放入同一条多输出 Rule。比如 GCC 的栈用量文件属于编译阶段，MAP 属于链接阶段：

```js
const options = {
  cflags: ['-fstack-usage'],
  compileOutputs: ({object}) => [object.replace(/\.o$/, '.su')],
  ldflags: ['-Wl,-Map,build/app.map'],
  linkOutputs: ['build/app.map']
}
```

`compileOutputs({object, source, context})` 对每个源码调用一次，返回字符串数组；`object/source` 为绝对路径，`context` 为当前实例 Context。函数只声明输出，不能写文件。`linkOutputs` 是最终链接或归档步骤的输出数组。相对路径以工程根为基准，输出须遵守 Core 的受管目录和唯一生产者约束。重复或跨源码指向同一文件会被依赖图拒绝。

任一声明输出缺失时，重新执行其所属阶段；删除 MAP 不会重新编译 C，删除 `.su` 会重编译对应对象。命令成功却未生成声明文件会判失败，`clean` 同时删除这些受管产物。没有 `stackUsage` 专用开关；[GCC 的 -fstack-usage 定义](https://gcc.gnu.org/onlinedocs/gcc/Developer-Options.html)说明 `.su` 的名称和含义。

## 合并参数与传播库接口

合并次序为标准库默认、工程 defaults（推荐 `defaults({c: ...})`，也接受直接 C 字段）、依赖编译接口、Target 基础/基础 public、Profile/Profile public。数组保留次序和重复项；标量覆盖。`replace([...])` 删除该字段先前可覆盖层，保留依赖接口和工具链必需项。defines 可写字符串数组或名称到值的对象；同名不同值（包括原生 `-D`）报错。`metadata.c.provenance` 记录每项来源，`requiredToolchain` 记录保留的工具链层；`commands` 和 `toolchain` 展示真实 argv、工具路径和环境。

顶层属性只服务本实例；`public` 同时服务本实例与消费者，`interface` 只服务消费者。三种 deps 使用相同可见性规则。静态库的 `linkClosure` 从本库开始，按依赖声明顺序保留私有/公共库的递归链接闭包；编译接口只继续传播 public/interface 关系。静态菱形依赖可以保留重复库位置，不能为了去重破坏静态链接次序。动态库只将公共/interface 链接关系继续暴露。显式 ABI 标签/字段与 GCC 目标三元组、明显的 CPU/架构/浮点/位宽选项在依赖闭包内校验；不承诺从任意原生参数推导全部 ABI。

## 产物、编译数据库与响应文件

每实例提供 `primary`、`executable/archive/sharedLibrary/object` 和 `compileCommands` 产物角色。`metadata.c` 包含 `compileInterface`、`linkInterface`、`linkClosure`、`linkRequirements`、`abi`、`requiresCxx`、有效字段、来源和命令。`compile_commands.json` 使用标准 `directory/file/output/arguments` 字段，不伪造 shell 命令字符串。`responseFile: true` 强制响应文件，`false` 关闭，数值指定 argv 字符数阈值，默认超过 8192 启用。实际 arguments 保留 `@file`，额外的 `expandedArguments` 给出展开后的等价 argv。数据库和响应文件由每实例一条数据边更新，内容相同保留 mtime；编译边直接启动编译器或所声明的包装命令，没有逐文件 Node 编译包装。

## 长参数限制与验证范围

响应文件不取消 GCC 自身限制：本机 GCC 13 对一个 150000 字符的宏值，以及总量超过 128 KiB 的 12000 个短宏，均在 driver 启动 cc1 时触发 Linux `Argument list too long`；响应文件和编译数据库生成已完成，真正失败的是 GCC 内部 exec。验收记录这两个真实负例，以及 2500 个短宏和含空格/引号/美元值的成功响应文件；失败请求不返回成功产物角色。更大的全部元数据命令仍受宿主 ARG_MAX 限制，没有声称响应文件能提供无限长度。

原 P2 阶段验收入口为 `node --test --test-concurrency=1 tests/acceptance/p2-c.test.mjs`，固定每次 Ninja `-j4`。命令、退出、真实 GCC/G++/ar/ARM 产物及参数证据保留在 `evidence/g2-c/`（历史证据，不随文档更新重写）。可重跑的临时工程位于该目录下被 Git 忽略的 scratch，不依赖父目录原型入口。

完整示例在 `examples/c-source-options/jmake.js`。从 Core 仓根运行 `jmake -P examples/c-source-options build app`，再执行 `examples/c-source-options/build/app/base/app`，应输出 42；MAP 位于示例的 build/app.map，各源码 .su 与对应对象放在一起。

新增能力验收：`tests/acceptance/c-source-options.test.mjs`；包装命令及请求参数的纯数据检查：`tests/unit/compiler-command.test.mjs`。
