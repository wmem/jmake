# 准备工具模块与源码依赖

模块/Installer、真实Git、npm回环registry、旧spm锁和Lua差分已经[独立复验](../development/p3-review.md)。示例Git地址和describeBoard是第三方包占位；实际四包可用交付的本地目录、tgz或独立Git提交安装。真实私服鉴权另列BLOCKED。

工程可能同时依赖一个生成工具和一份要编进程序的 HAL 源码。工具要能被 JS 导入，HAL 要出现在编译器能够读取的 Git 工作区。把它们分开声明，另一位开发者才能恢复两种依赖各自的版本。

## 从独立 Git 仓库使用工具函数

以下用虚构的 `board-tools` 说明普通第三方包的接法。URL、tag 以及包导出的 `describeBoard` 都是示例占位，换成自己已有的 ESM 包。四个实际工具的API分别见其包内README。

```javascript
export const install = {
    modules: {
        "board-tools": "git+ssh://git@git.example.org/team/board-tools.git#v1"
    },
    spm: {
        dependencies: { hal: "git@git.example.org:team/hal.git#stable" }
    },
    async after(ctx) {
        ctx.log("安装阶段完成")
    }
}

export default async function ({ use, task }) {
    const tools = await use("board-tools")
    task("board-info", async ctx => ctx.log(await tools.describeBoard()))
}
```

1. 在工程目录执行 `jmake install --list`。缺少模块时仍可看到声明，尚不能验证的 Installer 应显示为待安装。
2. 执行 `jmake install`。工程私有 npm 环境准备 `board-tools`，随后内置 spm 同步 HAL 及必要初始化。全都成功才打印示例中的安装消息；此时没有运行 board-info 或构建 Hook。
3. 执行 `jmake board-info` 才调用该函数。这个示例由工程显式注册 Task；提供公共 Command 的包可直接通过命令名调用，另见[统一命令](../spec/commands.md)。插件也可提供 Rule 或 Installer。仅写入 modules 不会给工程添加构建回调；只有 install 对象里同名属性才会触发该 Installer。

模块可来自 npm 版本范围、Git URL/ref 或工程相对目录。配置模块顶层不要静态 import 尚待安装的包，构建声明内再 `await use(name)`。本地模块改源码后显式再 install 重备。缺包的 build/Task 会提示安装，不会偷偷补包或升级。

## 新 checkout 要带什么

| 需恢复的对象 | 工程保留什么 | 恢复成功的信号 |
| --- | --- | --- |
| 工具模块 | `install.modules` 和 `.jmake/modules/package-lock.json`；本地来源还要有声明的源码 | 对应包能从本工程的安装树加载，父目录同名包不能代替缺件 |
| 源码包 | `install.spm` 和根 `xspm-lock.json` | 依赖工作区处于锁定提交，所需的旧初始化 Hook 已成功 |
| 机器本地安装状态 | 由 install 再生成加载器、node_modules 和准备状态 | 仅复制一个锁文件无法证明工具已可用 |

spm 首次没有锁时，全部 spm 包和必要初始化成功才写旧格式锁。之后普通 install 即便遇到移动的分支也恢复原提交。要主动前进，显式执行 `jmake install --update`，评审两类锁各自的变化。已有 spm 锁而根清单新增或改动了不匹配项，普通安装报错并提示 update。子仓可继续用原 `xspm.json` 和 `xspm.lua`，遇必需的 Lua 安装钩子才需要 Xmake。

失败时先定位是 npm、某个 Installer、包初始化还是 install.after 报错，修复原因再 install。此前成功的工作区或初始化记录可以保留。`jmake clean` 不处理依赖目录。精确分派顺序和工作区保护分别见[安装规范](../spec/install.md)与[spm 兼容规范](../spec/spm.md)。
