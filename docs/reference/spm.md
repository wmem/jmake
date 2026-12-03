# SPM：Git 源码依赖与初始化

SPM 是 Jmake 内置的源码依赖管理器。工程通过 `jmake.js` 导出的 `install.spm` 配置它，运行 `jmake install` 准备源码；无需把 `@jmake/spm` 加入 `install.modules`。后者用于安装 JS 工具包，与源码 checkout 分开管理。

## 声明依赖

```js
export const install = {
  spm: {
    installDir: 'deps',
    dependencies: {
      hal: {git: 'git@example.org:team/hal.git', ref: 'v1.2.0'}
    }
  }
}
```

来源可写为 `Git来源#ref` 字符串，或 `{git, ref, path?}`。建议用完整 Git commit 固定不可变版本；tag 和 branch 也可使用，成功锁会记录其实际提交。`path` 可指定工程内的安装位置，默认是 `installDir`（默认 `deps`）下的依赖名称。相对 Git 来源以声明该依赖的配置目录为基准。

| 字段 | 含义 |
| --- | --- |
| `version` | 可省略；提供时必须为 `1` |
| `dependencies` | 普通源码依赖映射 |
| `devDependencies` | 仅当前根工程安装的开发依赖；依赖包自身的开发依赖不递归安装 |
| `installDir` | 当前配置的安装目录，默认 `deps`，必须是工程内相对路径 |
| `branch` | 可选的本地工作分支；省略时 checkout 为 detached HEAD |
| `init` | 本包作为依赖被安装时执行的异步 JS 初始化函数 |

依赖包的递归配置同样来自其 `jmake.js` 的 `install.spm`，不执行其 `default`、其他 Installer 或工具模块安装。配置遵循 Core 的 ESM 入口规则；显式 CommonJS 包内使用 `jmake.mjs`。配置顶层仍是受信任 JS，应保持轻量，把安装动作放进 `init`。配置读取和初始化使用独立 Node 进程，避免更新源码后复用旧模块缓存。

## 锁与本地状态

成功锁位于工程根目录的 `spm-lock.json`，本地安装状态位于 `.jmake/spm/state.json`，两者使用 `version: 1`、`packages` 映射。将 `spm-lock.json` 提交到 Git；`.jmake/` 可以整体加入 `.gitignore`，本地状态由工具重新生成。

普通安装恢复锁定提交，不随远端 ref 移动。修改依赖声明或请求升级后，使用 `jmake install --update` 重新解析 ref。只有本次全部源码和必要初始化成功后才发布新锁；失败保留此前成功锁。本地已有锁定 Git 对象时，可以离线恢复。

状态记录受管目录及对应提交的初始化结果。子包初始化成功、父包失败时，下次安装可跳过已成功的子包。删除后重新克隆的工作区会重新初始化，不能仅靠复制旧状态宣称准备完成。

### 从旧锁路径迁移

工具只读写根目录的 `spm-lock.json`，不读取或自动迁移 `.jmake/spm/lock.json`。已有工程应在再次安装前移动旧锁，保留原先固定的提交。迁移前确认目标文件不存在；如果两处已有锁，先核对并保留团队采用的版本，不直接覆盖：

```sh
mv .jmake/spm/lock.json spm-lock.json
git add spm-lock.json
```

没有根锁时按首次安装解析配置中的 ref，可能取得已经移动的分支或 tag；`--update` 与安装失败时保留成功锁的规则不变。源码依赖的安装路径不能占用 `spm-lock.json` 或其子路径。

## 包的 JS 初始化

在源码包自身的 `jmake.js` 中声明：

```js
export const install = {
  spm: {
    init: async ctx => {
      await ctx.exec('node', ['scripts/prepare.mjs'])
    }
  }
}
```

初始化按子包先、父包后的顺序执行。相同来源、相同提交已成功初始化时默认跳过；源码提交改变或显式 `reinit` 时重新执行。失败不记录成功状态，可修复后重试。根工程的收尾操作使用 `install.after`，`install.spm.init` 是该工程作为源码依赖被消费时的初始化入口。

`ctx` 提供 `name`、`source`、`ref`、`commit`、`paths.projectDir`（消费工程）、`paths.packageDir`（当前源码包）、`signal`、`log(message)` 和 `exec(program, args?, options?)`。初始化进程及 `exec` 默认工作目录为源码包目录；可通过 `options.cwd` 显式指定其他目录，相对值以源码包为基准。包配置顶层和 init 中也可使用 [jmake 路径 API](core.md#全局路径-api)：projectDir 是消费工程，scriptDir 是直接调用它的包脚本目录，cwd 是最初启动 Jmake 的目录。异步初始化应等待自己启动的操作完成，并响应取消信号。

## 维护 API

通过 `await use('@jmake/spm')` 获取：

```ts
syncDependencies(config: Manifest, ctx: Context, options?: Options): Promise<any>
```

工程 Task 可以显式调用该函数。`Options.action` 支持 `sync`（默认）、`list`、`status`、`clean`、`prune` 和 `reinit`；其他选项为 `selector`、`update`、`noDev`、`force`。没有额外的 `jmake spm` 命令。

`list/status` 只读，不执行 `init`；`status` 返回各包及总体状态。`clean/prune` 仅处理状态中登记的受管目录，先预检本地修改与受保护子树。`force` 不授权丢弃额外或分叉提交。Core 的 `jmake clean` 只负责构建产物。

源码、锁、实际 Git 根或 origin 不一致时会明确失败，不删除成功锁伪装升级。路径越界、重叠、符号链接重定向和递归环同样拒绝。详细行为见 [SPM 规范](../spec/spm.md)，回归位于 `tests/acceptance/p3-spm.test.mjs` 和 `p3-review.test.mjs`。
