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

执行 `jmake install`，应生成 `deps/hal/include/version.h`、根 `.jmake/spm/lock.json` 和准备状态。用 `git -C deps/hal rev-parse HEAD` 核对它处于实际提交。后续普通 install 恢复锁定提交；只有显式 `jmake install --update` 才请求更新。此示例用环境变量传递本地来源，每个新终端需重新设置；实际工程应固定团队可用的来源并评审锁变化。

源包通过自身 Jmake 配置的 `install.spm` 声明递归依赖和可选 JS `init` 函数；初始化先子包、后父包，安装过程不调用 Xmake。脏工作区或清单/锁不匹配应先调查，不能把删除锁或强制清理当作常规恢复步骤。精确配置和维护操作见 [spm API](../reference/spm.md)，保护行为见 [spm 规范](../spec/spm.md)。

## 新 checkout 保留什么

| 对象 | 应保留的输入 | 成功信号 |
| --- | --- | --- |
| 工具模块 | install.modules、`.jmake/modules/package-lock.json`；本地来源文件也必须取得 | 从本工程私有安装树加载成功，父目录同名包不能代替缺件 |
| Git 源码 | install.spm、`.jmake/spm/lock.json` 及可访问的来源 | 工作区处于锁定提交，必要初始化完成 |
| 机器准备状态 | 由 install 再生成，不把 node_modules 当作跨机器凭据 | 本轮 install 正常退出，不能只凭复制过来的锁声明已就绪 |

安装失败先看是 npm、Installer、源包初始化还是 install.after；修复首因后重试。`jmake clean` 管构建产物，不删除依赖工作区。下一页把内置 [DTC 生成文件接入编译](tools.md)，无需安装外部模板工具。
