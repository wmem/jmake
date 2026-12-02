# Jmake

本 `perf/core-p0-p1` 工作树另提供 `0.1.0-dev.5` 性能开发候选；源码工作树中的 `delivery/perf-p0-p1/final/README.md` 记录该候选的私有安装与实测范围。它尚未合并或替换原正式工作树；下文 dev.2 教程仍属于原封存发行，不代表 dev.5 重新签收了原发行文件。

Jmake 把 C/C++ 编译、生成文件和最终产物写进同一张依赖图。工程用 `jmake.js` 声明目标和操作，Node 24 读取配置，Ninja 执行文件规则。内置 C、Linux/Kbuild、源码依赖管理和 DTC；固件、pyOCD、串口与 CTest 以四个独立工具包安装。

本地已封存 `0.1.0-dev.2`。消费工程直接安装现成 tgz，不需要编译 TypeScript。当前原生包签收环境为 Linux x86_64/glibc；hello 还需要 PATH 中的 Node >=24、npm、Ninja 和 GCC。其他宿主、物理设备和真实私服的边界见 [已知限制](KNOWN-LIMITATIONS.md)。本项目没有可供复制的公共远端安装 URL。

## 安装现成包并运行 hello

以下命令从这份 README 所在的完整源码工作区根目录开始。`SourceRepo` 只用来定位已取得的发行物；`ConsumerProject` 是另建的消费工程。如果只有发行目录，把前两行替换为 `ReleaseDir="你的发行目录绝对路径"`，其余命令相同。该目录应包含 `jmake-0.1.0-dev.2.tgz` 和 `manifest.json`。

```sh
SourceRepo="$(pwd)"
ReleaseDir="$SourceRepo/release/final"
DemoRoot="$(mktemp -d "${TMPDIR:-/tmp}/jmake-hello.XXXXXX")"
InstallPrefix="$DemoRoot/cli"
ConsumerProject="$DemoRoot/hello"
mkdir -p "$ConsumerProject" "$DemoRoot/npm-cache"
export npm_config_cache="$DemoRoot/npm-cache"

npm install --global --prefix "$InstallPrefix" --cache "$DemoRoot/npm-cache" \
  "$ReleaseDir/jmake-0.1.0-dev.2.tgz"
export PATH="$InstallPrefix/bin:$PATH"
InstalledCore="$(npm root --global --prefix "$InstallPrefix")/jmake"
cp -R "$InstalledCore/examples/hello/." "$ConsumerProject/"
cd "$ConsumerProject"

jmake --version
jmake install
jmake build --list
jmake build hello --plan
jmake build hello
./build/hello/base/hello
```

版本应为 `0.1.0-dev.2`，目标列表包含 `hello`，最后一条命令输出一行 `hello` 并退出 0。`--plan` 只检查输入/输出和命令，不编译；不带查询选项的 `build` 才生成程序。这个例子不安装外部插件或源码包，`install` 只准备本工程状态。所有新文件都在 `DemoRoot`，个人 prefix 不需要 sudo。继续使用时保留它的 `bin` 在 PATH 中；删除 `DemoRoot` 即可移除本例。

若提示找不到 `jmake`，检查本终端 PATH；若找不到配置，先进入 `ConsumerProject`，或用 `jmake -P "$ConsumerProject" build hello`。GCC/Ninja 缺失时，先按本机环境准备工具；Jmake 的普通 build 不会替你安装系统软件。更完整的解释与下一步见[快速开始](docs/guide/start.md)。

## 需要修改 Jmake 源码时

以下是维护者路线，在 `SourceRepo` 根目录执行，与上面的消费工程分开。它使用开发依赖构建本地 CLI；不需要重做已封存发行，也不要把 `npm test` 当作首次 hello 的前置条件。

```sh
cd "$SourceRepo"
npm ci
npm run build
node bin/jmake.mjs --version
```

测试、维护任务和恢复流程从 [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md) 与 [HANDOFF.md](HANDOFF.md) 进入。当前文档预览由维护者另建，封存 `release/final`（包括其 HTML）保持原字节；它表示该次发行时的版本，不会因后续文档整改原地更新。

## 继续阅读

| 目的 | 入口 |
| --- | --- |
| 在工程中使用目标、Rule、Task、依赖、DTC、CTest 和设备工具 | [使用路线](docs/guide/index.mdoc) |
| 查当前函数、字段和返回值 | [API 参考](docs/reference/index.mdoc) |
| 理解实例、文件图、安装、失败与协议行为 | [行为规范](docs/spec/index.mdoc) |
| 核对具体版本、命令和仍未测的边界 | [实现与验收证据](docs/development/index.mdoc) |
| 理解当时为什么这样设计 | [历史决策与任务书](docs/plan/index.mdoc) |

四个工具在完整源码工作区的 `packages/jmake-{firmware,pyocd,console,ctest}` 中各有自己的 README、文档和 Git 历史；只有 Core 源码时，按[发行与源码恢复](docs/guide/release.md)另行取得它们。封存发行目录同时提供五个 tgz、五个 Git bundle、Core/CTest 离线手册和 JS 模板 VSIX。模拟、PTY、客体和离线校验的通过，不代替实机授权与验证。
