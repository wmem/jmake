# Jmake Core

Jmake 用 JS 声明工程、Target、Profile、Rule 和 Task，通过统一 Ninja 图构建。当前版本 `0.9.0`，需要 Node.js 24；C、Linux、SPM、DTC 为内置模块，Firmware、pyOCD、Console、CTest 在相邻独立仓维护。

0.9.0 新增 `ctx.isolateBuild(name)`，为独立构建请求提供可并发的产物目录和图状态，同时保留各自的完整生命周期、失败判定与进程回收。普通工程写操作继续使用工程独占锁，接口和适用边界见[显式隔离并发构建](docs/reference/core.md#显式隔离并发构建)。

## 支持哪些功能

Core 负责工程描述、依赖图和构建执行；内置模块提供常用构建能力，插件通过 `install.modules` 按工程安装。按下表选择功能后，直接阅读对应页面即可，无需先阅读开发历史。

| 要完成的工作 | 能力与入口 | 深入了解 |
| --- | --- | --- |
| 组织和构建工程 | Target/Profile、文件 Rule、Task/Hook、全局工程/脚本/启动目录 API，`install/build/clean` 和只读查询 | [第一个工程](docs/guide/start.md)、[Core API](docs/reference/core.md) |
| 编译 C/C++、汇编、程序和库 | 内置 `@jmake/c`，支持 GCC/Clang、逐源参数、单对象、交叉工具链及编译/链接副产物 | [C 构建参数与产物](docs/reference/c.md) |
| 编译 Linux 内核模块 | 内置 `@jmake/linux`，源码或已有 Makefile、符号依赖和内部并行；内核在构建时由请求、JMAKE_KERNEL_DIR 或当前内核目录选择 | [Linux/Kbuild](docs/reference/linux.md) |
| 安装工程工具包 | `install.modules`，npm/Git/本地来源及 `jmodules-lock.json` | [依赖准备](docs/guide/dependencies.md)、[安装规范](docs/spec/install.md) |
| 获取源码依赖并初始化 | 内置 SPM，`install.spm`、递归 Git 依赖及 `spm-lock.json` | [SPM 配置与维护](docs/reference/spm.md) |
| 从 JS 数据和模板生成文件 | 内置 `@jmake/dtc`，命名分组、按组查询与生成、模板渲染和构建 Rule；`jmake dtc app` 选择一组，省略名称执行全部 | [DTC 教程](docs/guide/tools.md)、[DTC API](docs/reference/dtc.md) |
| 运行 C、驱动、MCU 或系统测试 | 插件 `@wmem/jmake-ctest`，Job、Workflow、筛选及 JSON/JUnit/HTML 报告 | [CTest 接入](docs/guide/ctest.md)、[插件手册](https://github.com/wmem/jmake-ctest#readme) |
| 制作和检查固件包 | 插件 `@wmem/jmake-firmware`，APP 头、升级、差分、产品信息及压缩 | [插件手册](https://github.com/wmem/jmake-firmware#readme) |
| 查看芯片支持、烧录和读回 | 插件 `@wmem/jmake-pyocd`，芯片包、镜像检查、探针、命名下载和 `jmake flash [名称]` | [插件手册](https://github.com/wmem/jmake-pyocd#readme) |
| 与串口设备交互 | 插件 `@wmem/jmake-console`，前台 raw 终端、`.env` 配置和退出恢复 | [插件手册](https://github.com/wmem/jmake-console#readme) |

查常用构建操作先看[使用指南](docs/guide/index.mdoc)，查执行和失败边界再看[行为规范](docs/spec/index.mdoc)。修改实现时用[任务路由](docs/agent/routes.md)定位源码和测试。

## 安装并使用

npm 包包含原生 runner，已验证的环境为 Linux x86_64（glibc）和 Node.js 24。

以下 npm 命令要求所选版本已经发布；版本尚未发布或需要固定源码提交时，使用后面的 Git 安装，或安装实际生成的本地 tgz。

```sh
npm install --global @wmem/jmake@0.9.0
jmake --version
```

也可以通过 Git 从源码安装。需要能读取仓库的 SSH 密钥、Git 和 C 编译器（`cc`）。

```sh
npm install --global --install-links 'git+ssh://git@github.com/wmem/jmake.git'
jmake --version
```

Git 默认安装远端默认分支，可在 URL 末尾加 `#<提交号>` 固定版本。已有发行文件时，也可运行 `npm install --global "$JMAKE_CORE_TGZ"`。

只有 Core 全局安装。`--install-links` 用于避开已测 npm 版本的全局 Git 准备缺陷；源码安装还需要 Git、`cc` 和获取锁定 TypeScript 依赖的环境，详见 [Git 安装与排障](docs/guide/git-install.md)。安装后从[复制 Hello、install/list/build 到执行](docs/guide/start.md)开始；C 示例需要 GCC 和 Ninja。四插件通过消费工程的 `install.modules` 接入，不增加全局插件搜索。

工程安装的工具模块使用根 `jmodules-lock.json` 锁定 npm/Git 依赖，源码依赖使用根 `spm-lock.json`。两份锁应提交到 Git；`.jmake/` 保存本机安装树和状态，可以整体忽略。详情见[依赖教程](docs/guide/dependencies.md)与[安装和锁规范](docs/spec/install.md)。

Core 的工程互斥锁位于 `.jmake/project.lock`，构建产物及 Ninja 状态默认在 `build/`，SPM 源码默认在 `deps/`。[自动文件清单](docs/guide/dependencies.md#自动生成的文件放在哪里)说明各目录的用途和 Git 管理方式；运行期间不能删除工程 `.jmake/`。

普通构建和 Linux 模块默认使用全部可用 CPU。`jmake build -j8` 同时覆盖外层 Ninja 和内部 Linux Make；进程环境变量或工程 `.env` 中的 `JMAKE_JOBS=8` 可配置默认值。CTest 使用独立的 `JMAKE_CTEST_JOBS` 和 `jmake ctest -j`；详见[构建并行度](docs/reference/core.md#构建并行度)。

## 顶层读取项目配置

入口脚本顶层可以通过 `jmake.use()` 加载内置模块。例如将安装声明和工程信息保存在 DTC 数据中：

```js
const {evaluate} = await jmake.use('@jmake/dtc')
const config = await evaluate('config/project.mjs', {metadata: false})

export const install = config.install
export default ({project}) => project(config.project)
```

此处 config/project.mjs 应提供 install 和 project 数据；读取不要求模板、不生成文件，也不需要先 install。全局 use 只支持 Core 自带的 C/Linux/SPM/DTC，外部插件在回调中通过 use/ctx.use 加载。[DTC 配置读取](docs/reference/dtc.md#在入口顶层读取项目配置)说明数据组织、首次安装和同步脚本边界。

## 拆分本地配置

`jmake.js` 的配置函数中可直接加载相对路径 JS：

```js
export default async api => {
    const {register} = await api.use('./config/targets.js')
    register(api)
}
```

`jmake.projectDir()` 返回所选工程目录，`jmake.scriptDir()` 返回调用它的 JS 文件目录，`jmake.cwd()` 返回启动时工作目录；入口脚本顶层和被导入的脚本都可直接使用。拆分脚本中的源码和头路径可写成 `jmake.scriptPath('src/*.c')`、`jmake.scriptPath('include')`，交给构建 API 后仍指向该脚本的目录。另有 `projectPath(p)`、`cwdPath(p)`，三个 Path 函数遇到绝对路径均直接使用。签名、路径基准和使用边界见 [Core 路径 API](docs/reference/core.md#全局路径-api)。

这是调用片段，配套 `config/targets.js` 的完整例子见[依赖教程](docs/guide/dependencies.md)。`./`、`../` 以所选 `jmake.js` 所在目录为基准，含 `-P`；本地文件无需 `install.modules` 声明。公开签名及加载约定见 [Core API](docs/reference/core.md)。

## 从源码开发

在已有 Node 24、npm、`cc`、Ninja、GCC 的环境，从本仓根执行；`npm ci` 的 prepare 会编译源码：

```sh
npm ci
node bin/jmake.mjs --version
node bin/jmake.mjs -P examples/hello install
node bin/jmake.mjs -P examples/hello build hello
./examples/hello/build/hello/base/hello
```

最后输出 `hello` 并退出 0。需要本地包时执行 `mkdir -p .cache/packages`，再运行 `npm pack --pack-destination .cache/packages`。Core 默认测试使用本仓实现和自行创建的测试数据，运行 `npm test`；Git 安装的隔离回归为 `npm run test:git-install`，Core 编译测试的环境检查入口为 `tests/fixtures/perf-regression.mjs`。历史验收记录按[仓库说明](docs/development/repository.md)追溯，不是运行工具的前提。

Core 驱动编译测试使用当前系统的 `/lib/modules/$(uname -r)/build`，也可用 `JMAKE_TEST_HOST_KERNEL_DIR` 指定已准备的内核构建目录。各插件与 Core 的集成测试在对应插件仓执行 `npm run test:core-integration`。

维护任务从[任务路线](docs/agent/routes.md)进入；[仓库说明](docs/development/repository.md)解释五仓组织及净化历史。文档均归 docs/，生成包和新版预览不进入 Git。

Core 单包发行使用 `npm run package:release`，生成本包 tgz、源码 bundle 和 manifest。该命令要求源码已提交。运行 `npm run test:release` 可在独立目录验证打包、安装和 Hello 构建。
