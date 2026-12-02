# 安装发行包并运行第一个工程

本页从现成的 `jmake-0.1.0-dev.6.tgz` 开始，把发行包内的 hello 复制到一个新目录，完成安装准备、查询、构建和实际运行。消费工程不需要 TypeScript、Core 源码或外部插件。

## 检查运行条件

Core 包已经含编译后的 JS、标准库和原生 runner。本版实际签收 Linux x86_64/glibc；运行 CLI 需要 Node >=24、npm 和 Ninja，编译 hello 还需要 GCC。先执行以下命令，它们都应能显示版本：

```sh
node --version
npm --version
ninja --version
gcc --version
```

既有软件验收使用 Node 24.15.0、npm 11.12.1、Ninja 1.11.1、GCC 13.3.0。这是已测组合，不是对其它系统的推定。缺工具时先准备本机运行环境，普通构建不会安装系统包。

## 用个人 prefix 安装

先取得已构建的本地发行目录。完整源码工作区内位于 `.cache/module-support-release`，其中应有 tgz 和 `manifest.json`。以下命令从工作区根执行；只有发行目录时直接把 `ReleaseDir` 设为该目录的绝对路径即可。`SourceRepo`、`InstallPrefix` 与 `ConsumerProject` 分别指源码、CLI 安装位置和工程，不能互相代替。

```sh
SourceRepo="$(pwd)"
ReleaseDir="${JMAKE_RELEASE:-$SourceRepo/.cache/module-support-release}"
DemoRoot="$(mktemp -d "${TMPDIR:-/tmp}/jmake-hello.XXXXXX")"
InstallPrefix="$DemoRoot/cli"
ConsumerProject="$DemoRoot/hello"
mkdir -p "$ConsumerProject" "$DemoRoot/npm-cache"
export npm_config_cache="$DemoRoot/npm-cache"
npm install --prefix "$InstallPrefix" --cache "$DemoRoot/npm-cache" \
  "$ReleaseDir/jmake-0.1.0-dev.6.tgz"
export PATH="$InstallPrefix/node_modules/.bin:$PATH"
InstalledCore="$InstallPrefix/node_modules/jmake"
cp -R "$InstalledCore/examples/hello/." "$ConsumerProject/"
cd "$ConsumerProject"
jmake --version
```

最后应显示 `0.1.0-dev.6`。复制的是已安装包内的完整示例，而不是从相邻源码目录偶然加载文件。不要在 prefix 的 `lib/node_modules/jmake` 内编辑工程；后面的相对路径都从 `ConsumerProject` 起算。

## 先确认目标，再构建和运行

```sh
jmake install
jmake build --list
jmake build hello --plan
jmake build hello
./build/hello/base/hello
```

`install` 读取安装声明并准备工程状态。hello 没有外部模块和源码依赖，因此不需要额外下载。列表应包含 `hello`；计划能看到从 `src/main.c` 到对象、再到程序的命令。最后一条命令输出一行 `hello`，退出码为 0。

再次执行 `jmake build hello`，没有文件变化时不应重编或链接。Jmake 仍会处理请求与生命周期，不能把“零编译”理解成进程什么都没做。可以将 `src/main.c` 中的字符串改为 `hello again`，重新构建后运行同一路径，应得到新输出。

## 读懂已复制的配置

示例的 `src/main.c` 是普通 C 程序：

```c
#include <stdio.h>
int main(void) { puts("hello"); return 0; }
```

下面是 `jmake.js` 的关键片段，用来解释目标；已复制的完整文件还包含 Profile 和一个主动 Task，暂时不必修改。

```javascript
const { binary, gcc } = await use("@jmake/c")
target("hello", binary({ toolchain: gcc(), files: ["src/main.c"] }))
```

`use` 从当前 CLI 发行版取得内置库，`binary` 返回目标声明，`target` 给它命名。`files` 指实际输入，构建规则和命名产物由 C 库生成。精确参数见 [C API](../reference/c.md)，实例和路径规则见[配置与实例行为](../spec/core.md)。

## 出错时先检查入口

| 现象 | 检查与处理 |
| --- | --- |
| `jmake` 找不到 | 当前终端是否将 `InstallPrefix/bin` 放到 PATH 前面；新终端不会自动继承本例 export |
| 找不到工程配置 | 当前目录应为 `ConsumerProject`；在其它目录显式使用 `jmake -P "$ConsumerProject" build hello`，工具不会向上猜工程 |
| 目标不存在 | 确认复制了完整 hello，且运行的是该目录的 `jmake.js` |
| GCC 或 Ninja 缺失 | 先准备对应工具并检查 PATH，不要期待 build 安装它们 |
| 工程处于明确 CommonJS 包边界 | ESM 配置使用同目录 `jmake.mjs`；不要同时放 `jmake.js` 与 `jmake.mjs` |

下一步使用示例已有的 debug/release，阅读[目标变体与生成规则](targets-rules.md)。需要修改 Jmake 自身时再走源码仓 `npm ci` / `npm run build` 路线；它不是消费工程的准备步骤。
