# 工程级模块加载与 Installer 协议

已批准 D02/D08 约束准备、锁和 Installer 次序。公开Command与Installer接口已实现，[独立安装/spm报告](../development/p3-review.md)区分真实受控服务通过与私服鉴权BLOCKED。

npm 为项目准备可以导入的 JS 包；只有工程的 `install` 对象与已发现的处理器匹配时，Jmake 才会调用相应 Installer。纯函数包、规则库和源码依赖管理器由此可以复用同一个加载入口。

## 找到正确的包

| 来源 | 定位和恢复合同 |
| --- | --- |
| 随发行版的内置模块 | 从 Jmake 安装位置按固定版本解析，内置保留名不可被外部包覆盖 |
| npm 或 Git 工具包 | `install.modules` 的键是可加载的包名，值为版本范围或 Git URL/ref。两个工程可以选不同版本 |
| 本地目录 | 相对于工程根定位，转为安装根相对 file: 来源。默认按普通包准备。源码更新需显式 install 重备；外部绝对路径有可移植条件 |

工程将根目录 `jmodules-lock.json` 纳入版本管理，保存 npm 原生锁格式。`.jmake/modules/` 下的 package.json、package-lock.json 工作副本、loader.mjs、node_modules 和就绪状态均由工具生成，`.jmake/` 可以整体忽略。工程根已有 Node 工程不受污染。`use(name)` 的包名分支只接受内置或直接声明的模块；外部包由工程私有 loader 使用原生 `import.meta.resolve` / `import()` 加载。求值前检查实际入口和必需安装树。拒绝缺直接包、缺必需传递依赖、解析到未声明的外部位置或向父目录同名包回退。插件内部依赖仍由 npm/Node 处理，无全局自定义 loader 或 NODE_PATH 注入。配置及插件为受信任代码。

绝对文件路径或以 `./`、`../` 开头的 `use()` 参数加载本地 JS 文件；绝对路径直接使用，相对路径以所选配置目录为基准，不经过安装树，也不要求 `install.modules`。其返回值、import 与缓存遵循 Node 原生模块语义；`../` 可以显式引用工程外的共享代码。本地模块属于受信任配置，不自动加入 Command/Installer 发现或触发 Hook；工程显式调用其导出。包名分支的隔离、就绪和冲突规则不变。精确使用约定见 [Core API](../reference/core.md)。

配置模块顶层在 ESM 求值时会运行，应保持轻量；不能静态 import 尚待此工程 install 安装的包。alias、required peer、optional缺省、条件exports均有P3受控服务独立样本。

## 模块锁的恢复与更新

`jmodules-lock.json` 是唯一的模块锁输入。安装前将它恢复为私有安装根内的 npm 工作锁，npm 仍在 `.jmake/modules/` 执行；本地 `file:` 来源的相对路径含义保持不变，不改写工程根已有的 package.json 或 package-lock.json。不要在工程根用 npm 直接解释这份专用锁。

- 根锁声明与当前 `install.modules` 一致时执行 `npm ci`，新 clone 没有私有目录也按锁恢复直接依赖、传递依赖和 Git 提交。
- 声明增删或修改时执行 `npm install`，以现有根锁为输入尽量保留未变依赖；显式 `jmake install --update` 刷新允许移动的范围或 Git ref。
- npm 准备成功后原子保存根锁；npm 失败保留原根锁。随后 Installer 或 after 失败不回滚已经完成的 npm 准备，但不能留下成功就绪状态。
- 没有根锁时忽略旧私有工作锁，按首次安装解析。损坏或符号链接重定向的根锁直接报错，不能回退缓存继续安装。
- 从未声明工具模块且没有根锁时不生成模块锁；已有根锁而声明变为空时，由 npm 同步为无模块的锁和安装树。

已有工程迁移前确认根目标不存在；如果两处已有锁，先核对团队采用的版本，不直接覆盖。然后保留原内容移动并重新安装：

```sh
mv .jmake/modules/package-lock.json jmodules-lock.json
git add jmodules-lock.json
jmake install
```

就绪状态记录安装时的根锁文件元数据。通过 Git 切换或修改锁后，现有模块不再视为已准备，查询显示 pending，加载提示重新执行 `jmake install`；查询本身不下载、不重装。目录型 `file:` 依赖仍需同时取得对应源码，锁文件不冻结其文件内容。

## 一个安装请求的顺序

1. 读取可省略的顶层命名导出 `install`。若提供则必须为普通对象，`modules` 为可选普通对象，`after` 为可选函数。省略 install 或仅含 after 均合法。
2. 匹配锁时按锁恢复，存在匹配根锁时使用 `npm ci`，它会替换现有 node_modules。清单新增或修改时只解析必要变化，尽量保留其余版本。显式 `--update` 才主动刷新允许移动的范围/分支。应记录实际锁 diff；保留 npm 自身 integrity 与 Git commit 的原生语义。
3. 准备完成后导入声明的包，发现其 `installers` 命名导出。映射形态为 `{ name: async (config, ctx) => … }`。执行处理器前检查同名冲突、占用 modules/after、install 中出现无处理器的配置。未知顶层导出不参与匹配。旧提案中的独立顶层安装声明和 `install` 函数不作为隐式兼容入口。
4. 仅执行存在同名配置的处理器。内置按发行版固定顺序，外部按 install.modules 声明顺序，同一包按 installers 定义顺序。每个 await 成功后再调用下一个，最后调用可选的 install.after 一次。ctx.update 表示显式更新。Installer 发现不依赖 plugin 注册。
5. 任一阶段失败即停止后续处理，不能提前标就绪。不承诺全工程事务回滚，各插件保留可恢复的锁与状态。install 不调用 default、构建 Hook，也不递归 build。

例如甲、乙两包分别导出 alpha 和 beta。即使工程把 `install.beta` 写在 `install.alpha` 前，只要 modules 中甲在前，外置处理顺序仍是 alpha → beta → after。若 beta 报错，本次不会执行 after。需要特殊次序的工程可以省略相应匹配配置，在 install.after 中显式组织插件普通 API。

## 读状态与写状态

- **install --list** 显示声明、锁及可识别的配置键。缺模块应标“待安装，无法验证 Installer”，不下载、不调用处理器或 after。
- **正常 build/Task** 只用已准备模块。发现缺件、不一致、安装失败，指明工程、包和 install 修复入口。存在锁不等于安装完整。
- **Git/npm 生命周期脚本** 可在安装时运行受信任的 prepare 等代码。记录来源、版本、实际 npm 命令与异常阶段，保护凭据。正式受控 registry/Git prepare 回归见[P3独立审阅](../development/p3-review.md)；私服真实鉴权仍为 E。

源码 checkout 使用 `spm-lock.json`；本地安装状态为 `.jmake/spm/state.json`，见[spm 规范](spm.md)。
