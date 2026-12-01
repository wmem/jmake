# SPM：源码依赖清单与维护 API

`@jmake/spm` 通过内置 `installers.spm` 接入 `jmake install`。工程配置为 `install.spm`，不必再把内置模块列入 modules。SPM 管的是源码 checkout；`install.modules` 管 JS 工具模块，两种锁和目录互不替代。精确声明集中在 `src/modules/spm/index.ts` 的 `Manifest`、`Options` 和 `syncDependencies`，锁及保护语义见[SPM 规范](../spec/spm.md)。

## 清单字段

`Manifest` 支持 `version?: 1`、`package?: string`、`installDir?: string`、`dependencies?` 和 `devDependencies?`。两类依赖都是名称到来源的映射。来源可为 `Git来源#ref` 字符串，或 `{source?, git?, url?, ref?, path?}` 对象；`source` 同样带 #ref，git/url 与 ref 分列。installDir 默认 `deps`，对象 path 可选择工程内安装位置。相对 Git 来源按声明清单目录解释，而不是统一按顶层工程。

首次安装及必要初始化全部成功后才发布 `xspm-lock.json` v1；初始化状态位于 `.xspm/state/packages.json` v1。子仓递归读自己的 `xspm.json`，不采用其锁或 devDependencies。`package` 选本地工作分支，省略则 detached checkout。完整可运行的本地来源配置见[依赖教程](../guide/dependencies.md)。

## 维护函数

```ts
syncDependencies(config: Manifest, ctx: Context, options?: Options): Promise<any>
```

通过 `await use('@jmake/spm')` 取得该函数，在工程 Task 内显式调用；没有默认的 `jmake spm` 命令。`Options.action` 为 `sync`（默认）、`list`、`status`、`clean`、`prune` 或 `reinit`；可选 `selector?: string`、`update?: boolean`、`noDev?: boolean`、`force?: boolean`、`xmake?: string`。

list/status 只读，status 返回各包结果和总体 status，Task 自行决定退出码。selector 可选择包名、安装路径或适用的逻辑依赖名，具体动作按实现校验。clean/prune 只处理 SPM 已受管包，先预检脏工作区与受保护子树；Core `jmake clean` 只清理构建产物。force 不授权丢弃额外或分叉提交。

普通安装按成功锁恢复，显式 `jmake install --update` 或 options.update 才刷新允许的 ref。无 Lua Hook 的包不需要 Xmake。只有实际存在 `xspm.lua` 时才使用发行内桥接，cwd 为消费工程，ctx 保留 name/rootdir/projectdir/commit/source/ref/path。首次同步子先父后初始化，reinit 按维护遍历顺序；失败不标 initialized，可修复重试。

## 失败处理和回归

缺来源/ref、越界路径、递归环、同名普通/开发包、Git 根或 origin 不匹配、脏目录、锁不匹配都会诊断；先处理具体原因，不删除成功锁伪装升级。首次父 Hook 失败时可能保留成功子包状态，重试不应重复已成功初始化；总锁仍待本次全部成功才发布。

精确回归为 `tests/acceptance/p3-spm.test.mjs`、`p3-review.test.mjs`；后者的真实受控 registry/Git 不是私服鉴权通过证明。原阶段记录与证据保留，真实私服鉴权仍列 E。
