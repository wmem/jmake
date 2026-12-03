# Linux/Kbuild 外部内核模块

通过 `await use('@jmake/linux')` 获取 `kernelModule(options)`，创建构建 `.ko` 的 Target。它有两种输入方式，`files` 声明源码并由 Jmake 生成 Makefile，`makefile` 指定已有的可执行 Makefile。接口定义见 `src/modules/linux/index.ts`。

## 准备目标内核

`kernelDir` 指向实际目标已准备的内核头文件或构建输出目录。构建前检查 Makefile、配置、生成头文件、`include/config/kernel.release` 和 `Module.symvers`，并要求 `CONFIG_MODULES=y`。仅有内核源码或运行过 `modules_prepare`，可能仍缺少模块版本校验所需的符号表。

编译当前机器的驱动时，通常使用 `/lib/modules/$(uname -r)/build`。编译板端驱动时，应使用板端对应的内核构建目录，并配置架构和交叉编译器。

## 由源码生成 Makefile

`files` 接受明确的文件名或通配符，支持 C 和汇编文件。所有相对路径均按工程根目录解释，可以包含工程外的绝对路径：

```js
export default async ({use, target}) => {
  const {kernelModule} = await use('@jmake/linux')
  target('driver', kernelModule({
    kernelDir: '/path/to/prepared/kernel',
    files: ['driver/**/*.c'],
    includes: ['driver/include'],
    defines: {FEATURE: 1},
    cflags: ['-Wall'],
    ldflags: ['--build-id=none'],
    jobs: 8
  }))
}
```

Jmake 将匹配结果去重并排序，在 Target 的 `kbuild/` 目录生成 Makefile。对象文件使用独立名称，因此不同目录的同名 C 文件也可以一起编译。Makefile 中的编译规则直接引用原始源码，头文件通过原始文件的相对引用和 `includes` 查找。

普通实例的目录为 `build/<target>/base/kbuild/`，Profile 实例为 `build/<target>/profiles/<profile>/kbuild/`。`linux-plan.json` 保存在其上一级。原始源码和头文件按原位置读取，编译产物写入构建目录。

每次构建重新展开 `files`，生成内容相同时保留 Makefile 的修改时间。修改 C 文件或头文件由 Kbuild 自身的依赖文件触发增量编译。新增、删除匹配的源文件时更新对象列表并重建该实例；目录中的无关文件不会参与构建。生成模式要求最终匹配至少一个源文件，单个 Target 生成一个模块。

Jmake 还会从 Kbuild 的 `.cmd` 记录中读取实际编译、链接命令，将命令直接引用的工具和文件补为 Make 文件依赖，包括 `CC` / `LD` 包装脚本、`-T` / `--script` 指定的链接脚本及 `@file` 响应文件。修改编译包装脚本会重新编译对应对象，修改链接包装脚本或链接脚本会重新链接，未变化的 C 对象保持原样。依赖覆盖 `.mod.o` 和最终 `.ko`，旧构建目录会在下次构建时自动补齐记录，无需先清理。

## 执行已有 Makefile

`makefile` 指向能够独立执行 `make` 的入口，文件名可以自定义。Jmake 在该文件所在目录执行 `make -jN -f <文件名>`，使用默认目标：

```js
target('driver', kernelModule({
  kernelDir: '/path/to/prepared/kernel',
  makefile: 'driver/Makefile',
  name: 'my_driver',
  outputDir: 'driver/build',
  makeVars: {
    BUILD_DIR: '/absolute/path/to/project/driver/build'
  },
  jobs: 8
}))
```

已有 Makefile 自行决定源码、规则和原始输出位置，支持增量与并行构建的方式也由它定义。Jmake 默认传入 `KDIR=kernelDir`、`ARCH` 及用户的 `makeVars`，Makefile 可以通过这些变量调用内核构建系统。只有 `obj-m` 等声明的 Kbuild 片段，需要先补成可独立执行的入口。

`outputDir` 告诉 Jmake 到哪里读取生成的 `<name>.ko` 和 `Module.symvers`，省略时为 Makefile 所在目录。它负责定位产物，Makefile 的输出位置仍通过 Makefile 本身或 `makeVars` 配置。构建成功并校验后，Jmake 将这些产物发布到 Target 的 `kbuild/` 目录，供其他 Target 消费。

多个 Profile 可以分别传入不同的 `makeVars` 和 `outputDir`。当它们同时构建时，Makefile 应将各组编译输出放到对应目录。

已有 Makefile 使用 Kbuild、且 `.cmd` 位于 `outputDir` 下时，同样会补齐上述命令文件依赖。自定义构建规则、位于其他目录的中间文件，以及包装脚本内部另行读取但未出现在命令中的文件，仍需在 Makefile 或工具生成的依赖文件中声明。

## 参数与 Profile

| 参数 | 含义 |
| --- | --- |
| `kernelDir` | 目标内核的已准备构建目录；普通构建必填，请求提供 parameters.linux.kernelDir 时可省略 |
| `files` / `makefile` | 二选一，源码列表或可执行 Makefile 路径 |
| `name` / `modules` | 模块名，默认使用 Target 名。Makefile 模式可声明多个模块 |
| `outputDir` | Makefile 模式的原始产物目录，按工程根目录解析 |
| `arch` / `crossCompile` | 架构和交叉编译前缀，架构可从内核配置识别 |
| `includes` / `defines` / `cflags` | 头文件目录、宏和编译参数 |
| `ldflags` | 链接参数，传给模块链接流程 |
| `jobs` | 内部 make 并行数，正安全整数，默认 1 |
| `make` / `makeVars` / `env` | make 可执行文件、变量和环境 |
| `extraSymbols` / `symbolDeps` | 外部 Module.symvers 路径，或其他模块 Target 的引用 |
| `deps` / `dependencies` | 静态依赖和通过 Context 计算的依赖 |
| `profiles` | Profile 配置。标量覆盖，数组追加，变量映射按键合并 |
| `default` / `defaultProfile` / `before` / `after` | 通用 Target 的选择和生命周期配置 |

源码模式把编译参数写入生成的 Makefile。已有 Makefile 模式通过 `KCFLAGS` 传入 `includes/defines/cflags`。两种模式均通过 `LDFLAGS_MODULE` 传递 `ldflags`，源码模式还设置中间链接的 `ldflags-y`。同时通过相应的 `makeVars` 指定同一组参数会报冲突。

`jmake build -jN` 控制外层 Ninja 并发，`kernelModule({jobs})` 控制单次 make 并发，两个值独立。`makeVars` 不能覆盖 `M`、`O`、`MO`、Make 调度参数等由构建流程控制的变量。

## 从当前构建请求接收内核

插件先准备测试内核时，可通过 `BuildOptions.parameters.linux` 传入 `kernelDir`、`arch`、`crossCompile` 和 `extraSymbols`。前三个字段覆盖声明中的对应值，`extraSymbols` 追加到本次构建涉及的各模块。还可用 `extraSymbolsByTarget: {目标名: [符号表路径]}` 仅向指定实例追加符号表，键使用 Core Ref 字符串：目标名选择默认 Profile，target:profile 指定 Profile，target: 选择基础实例。这样避免把该目标自身或下游符号表传回它的依赖，造成构建环；空 `crossCompile` 明确选择本机工具链。可选 variant 指定本次请求的独立构建变体，详见下文。其他字段会报错。未提供请求参数时，保持原来的 `kernelDir` 配置方式；两处都未提供内核目录则报错。

```js
// 声明一次，由调用者提供本次使用的内核。
const {kernelModule} = await use('@jmake/linux')
target('cmoe', kernelModule({default: false, files: ['src/**/*.c'], includes: ['include']}))
// Task/Command 中：
await ctx.build(['cmoe'], {parameters: {linux: {kernelDir: preparedKernel, arch: 'um'}}})
```

这是调用片段，`preparedKernel` 必须指向实际准备好的内核目录。请求模式将产物放在实例下的 `kernels/<内核路径标识>/kbuild/`，不同测试内核不会覆盖彼此产物；路径标识只编码内核目录，不做文件内容 hash。`parameters.linux.variant` 将当前请求的全部模块放在 `kernels/<内核路径标识>/variants/<variant>/` 下，包含 linux-plan.json、Kbuild 中间文件、ko、symvers 和 ABI 文件。同一请求中递归的 symbolDeps 使用同一变体，Target 和 Profile 仍分别隔离；不传 variant 时沿用原来的目录规则。

variant 必须是最多 160 字节的标识符，首字符为 ASCII 字母、数字或下划线，后续可包含点和短横线；空值、路径分隔符和其他字符会在写入前拒绝。调用方应使用稳定标识：同一个变体重复构建可增量复用，不要使用每次运行随机生成的名字。Core 不解释该标识是否属于测试 Job。

消费者应读取当前请求的 `ko/symvers/abi` 角色，不拼接工作目录。已有 Makefile 的原始输出隔离仍由该 Makefile 通过 outputDir/makeVars 负责；variant 只隔离 Jmake 管理的计划与发布产物。

Core 仅提供通用请求数据和内置 Linux 构建能力。CTest 如何自动准备 UML、传递符号并加载模块，由独立插件负责；Core 不导入或依赖 CTest。

## 产物、依赖和恢复

成功后校验每个 `.ko` 的 ELF 格式和 vermagic，vermagic 必须匹配指定内核的 release。公开角色为 `primary`、`ko`、`<module>.ko`、`symvers` 和 `abi`。`metadata.linux` 中包含实际架构、release、模式、输出路径、`innerJobs` 和显式符号依赖的实例键 `symbolDependencies`。后者供运行宿主按符号依赖顺序加载模块，Core 自身只负责构建。

用 `symbolDeps: ['provider']` 可以建立依赖，并把提供者的当前 `symvers` 传入 `KBUILD_EXTRA_SYMBOLS`。提供者与消费者必须使用相同的内核构建目录、架构和 release。`extraSymbols` 用于另外准备的符号表。普通 `deps` 仅建立目标依赖关系。

消费者构建过后，提供者仍可独立更新。例如修改 provider 的版本宏后执行 `jmake build provider`，会更新它自己的计划和模块，consumer 的引用不会阻止该更新；后续执行 `jmake build consumer` 时再按文件依赖和 Kbuild 规则处理消费者。同一 Target/Profile 的参数更新不会被当成另一个生产者。

升级前仅以 recipe 登记生产者的 Linux 模块目录，会在需要时读取保存的 `linux-plan.json`，核对实例目录、输出组和历史配方后补齐稳定身份；正常缓存无需先清理或同时构建消费者。查询只核对，不写入升级结果。旧计划缺失、内容与历史配方不符或产物已属于另一个稳定生产者时，继续拒绝未经核实的替换。

源码模式发生中断后，会在下次构建时清理该实例的未确认中间文件，再由 Kbuild 重新编译。已有 Makefile 的内部恢复行为由 Makefile 自己负责。两种模式的最终产物均受 Core 的构建结果确认和清理机制管理。更完整的 Target 使用方式见[目标与 Rule](../guide/targets-rules.md)。

Kbuild 的路径表示有额外限制。当前源码路径、内核目录和受管模块目录支持 Unicode 字母数字及 `_ . / + @ -`，遇到空白或无法表示的 Make 元字符时会在规划阶段诊断。真实构建回归位于 `tests/acceptance/p2-linux.test.mjs`。
