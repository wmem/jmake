# 分别准备工具模块和源码依赖

工具模块供 `use` 加载 JS 函数或公共命令；源码依赖则要恢复为编译器可读的 Git 工作区。二者由同一个 `jmake install` 发起，但声明、锁和维护范围不同。本页用实际本地包和本地 Git 演示，不要求不存在的公共远端。

## 把工程配置拆成本地 JS

同一工程的构建函数可以直接放在 JS 文件中，无需包装为 npm 包或先运行 install。以下从空工程目录开始，需要已安装 Core；创建 `package.json`，内容为 `{"type":"module"}`。

保存 `config/targets.js`：

```javascript
export function register({target}) {
    target('demo', {outputs: []})
}
```

再保存完整 `jmake.js`：

```javascript
export default async api => {
    const {register} = await api.use('./config/targets.js')
    register(api)
    api.task('show-config', async ctx => {
        const module = await ctx.use('./config/targets.js')
        ctx.log(typeof module.register)
    })
}
```

执行 `jmake build --list` 应看到 `demo`；`jmake show-config` 输出 `function`。此例只演示配置拆分，没有编译输入或文件产物。`./`、`../` 均以 `jmake.js` 所在目录为准；即使从其它目录使用 `jmake -P /绝对工程目录 …`，也不会改为调用终端的路径。子模块里的原生 import 则按该子模块自身位置解析。

需要按辅助脚本自身位置定位文件时，用 `jmake.scriptPath('路径')` 取得绝对路径，再传给 use 或构建字段；六个全局函数在脚本顶层就可使用，见 [Core 路径 API](../reference/core.md#全局路径-api)。use 也直接接受绝对 JS 路径。

文件必须已存在，保留 `.js` 或 `.mjs` 扩展名；缺文件、语法错误或执行异常会包含实际绝对路径。默认导出通过返回值的 `.default` 读取。本地 JS 是受信任工程代码，不自动发现其 `commands`、`installers` 或 Hook，也不加入工程 npm 安装树。第三方工具包仍采用下面的声明和准备流程。

## 安装一个已取得的工具包

继续使用[快速开始](start.md)保留的 `DemoRoot` 和 PATH，并将 `ReleaseDir` 设为本地发行包目录。另建空工程，以固件工具的惰性帮助验证模块准备，不生成固件或连接设备：

```sh
ModuleProject="$DemoRoot/modules"
mkdir -p "$ModuleProject/tools"
cp "$ReleaseDir/wmem-jmake-firmware-0.1.1.tgz" "$ModuleProject/tools/"
cd "$ModuleProject"
```

保存以下完整 `jmake.js`：

```javascript
export const install = {
    modules: {
        "@wmem/jmake-firmware": "file:./tools/wmem-jmake-firmware-0.1.1.tgz"
    }
}
export default function () {}
```

```sh
jmake install --list
jmake install
jmake firmware --help
```

首次 list 可显示模块尚未准备；install 成功后帮助应显示 firmware 命令。帮助不执行封包 handler。缺包时 build/Task/公共命令会提示安装，不会偷偷补装或升级。真实私服 URL、凭据和访问权限应由项目提供，本地例子不证明私服鉴权已通过。

模块也可来自实际 npm 版本或 Git URL/ref。只在 `default` 的配置函数内 `await use("包名")`，不要在模块顶层静态 import 尚待安装的包，否则会让安装入口也无法加载。上述完整例子只检查命令发现；在配置函数内使用 API 的片段为：

```javascript
const firmware = await use("@wmem/jmake-firmware")
// 再用其公开工厂声明 Target/Rule，或在 Task 中显式调用。
```

公共 Command、Task 和 Installer 的字段查 [Core API](../reference/core.md)，执行/冲突/就绪行为见[安装规范](../spec/install.md)与[命令规范](../spec/commands.md)。把包写进 modules 并不自动执行其全部 Installer；还要有 `install` 中对应领域配置。

## 恢复一份实际 Git 源码

源码通过内置 spm 准备，不需把 `@jmake/spm` 加入 modules。下面在本地创建一份只有头文件的 Git 来源，完整演示锁定；它不访问远端、不修改全局 Git 配置。

```sh
SourceOrigin="$DemoRoot/local-hal"
SourceProject="$DemoRoot/source-deps"
mkdir -p "$SourceOrigin/include" "$SourceProject"
printf '#define HAL_VERSION 1\n' > "$SourceOrigin/include/version.h"
git -C "$SourceOrigin" init --initial-branch=main
git -C "$SourceOrigin" add include/version.h
git -C "$SourceOrigin" -c user.name=Docs -c user.email=docs@example.invalid \
  commit -m "Initial local dependency"
export DOCS_HAL_ORIGIN="$SourceOrigin"
cd "$SourceProject"
```

保存完整 `jmake.js`：

```javascript
export const install = {
    spm: { dependencies: { hal: { git: process.env.DOCS_HAL_ORIGIN, ref: "main" } } }
}
export default function () {}
```

执行 `jmake install`，应生成 `deps/hal/include/version.h`、根 `spm-lock.json` 和准备状态。用 `git -C deps/hal rev-parse HEAD` 核对它处于实际提交。后续普通 install 恢复锁定提交；只有显式 `jmake install --update` 才请求更新。此示例用环境变量传递本地来源，每个新终端需重新设置；实际工程应固定团队可用的来源并评审锁变化。

源包通过自身 Jmake 配置的 `install.spm` 声明递归依赖和可选 JS `init` 函数；初始化先子包、后父包，安装过程不调用 Xmake。脏工作区或清单/锁不匹配应先调查，不能把删除锁或强制清理当作常规恢复步骤。精确配置和维护操作见 [spm API](../reference/spm.md)，保护行为见 [spm 规范](../spec/spm.md)。

## 新 checkout 保留什么

| 对象 | 应保留的输入 | 成功信号 |
| --- | --- | --- |
| 工具模块 | install.modules、根 `jmodules-lock.json`；本地来源文件也必须取得 | 从本工程私有安装树加载成功，父目录同名包不能代替缺件 |
| Git 源码 | install.spm、`spm-lock.json` 及可访问的来源 | 工作区处于锁定提交，必要初始化完成 |
| 机器准备状态 | 由 install 再生成，不把 node_modules 当作跨机器凭据 | 本轮 install 正常退出，不能只凭复制过来的锁声明已就绪 |

安装失败先看是 npm、Installer、源包初始化还是 install.after；修复首因后重试。`jmake clean` 管构建产物，不删除依赖工作区。

## 自动生成的文件放在哪里

下面按默认配置区分版本输入、本机状态和构建产物。根目录的两份版本锁用于在新机器恢复依赖，其余状态通常不需要提交；没有声明相应依赖或执行相关操作时，不会生成表中的全部内容。

| 路径 | 生成内容和用途 | Git 管理建议 |
| --- | --- | --- |
| `jmodules-lock.json`、`spm-lock.json` | 工具模块版本及 Git 源码提交锁 | 提交 |
| `.jmake/project.lock` | 安装、构建、写图、清理共用的互斥锁；通常为空，锁状态在操作系统内核 | 忽略，运行期间不能删除或替换 |
| `.jmake/modules/` | npm 工作清单和锁副本、node_modules、loader.mjs、ready.json | 忽略，由 install 恢复 |
| `.jmake/spm/state.json` | 本机源码依赖与初始化状态 | 忽略，由 install 生成 |
| `deps/` | SPM 下载的源码工作区，可配置 installDir 或依赖 path | 依赖由 SPM 恢复时忽略；删除前检查是否有本地修改 |
| `build/.jmake/` | build-*.ninja、ownership.json、Ninja 的 .ninja_log/.ninja_deps、执行记录、恢复记录和备份 | 忽略；异常构建留下的记录用于后续恢复 |
| `build/<target>/base/`、`build/<target>/profiles/<profile>/` | 对象、程序、库、depfile、compile_commands.json、按需生成的响应文件；内核模块还包括 linux-plan.json、kbuild/Makefile、.ko 和符号信息 | 忽略；buildRoot 可改，路径随之改变 |
| 系统临时目录的 `jmake-run-*/argv` | Core 向受锁保护的原生执行器传递命令参数，命令结束后清理 | 不在工程内，无需提交 |

在默认目录布局下，消费工程的 `.gitignore` 可写为：

```gitignore
/.jmake/
/build/
/deps/
```

`.jmake/` 可以忽略，但不要在 Jmake 运行时删除整个目录，否则会连同互斥锁一起删除。`clean` 按所有权记录清理构建产物，保留工程状态和锁。`kernelModule({makefile})` 模式会在指定 Makefile 目录运行 make，外部 Makefile 决定其中间产物的位置；DTC 的 out、`build --generate --output` 和工程自定义 Rule/Hook 也可显式输出到其他路径，需要按实际配置管理。

插件也有各自的输出：pyOCD 的 Python 环境和依赖安装缓存默认位于 `.jmake/pyocd/`、`.jmake/pyocd-cache/`；Jmake CTest 的缓存、工作文件、生成文件和报告默认位于 `build/.ctest/`。Console 的串口互斥文件在系统 `/tmp/jmake-console-<uid>/`，Firmware 使用配置指定的 output，不额外固定创建工程根目录文件。`.env` 是用户配置输入，工具读取它但不会自动创建。

下一页把内置 [DTC 生成文件接入编译](tools.md)，无需安装外部模板工具。
