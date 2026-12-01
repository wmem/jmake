# spm 的锁、工作区与旧初始化钩子

F05 规定首次全部成功才写旧格式锁、后续恢复和显式更新。旧 Lua 桥接按需保留；当前维护入口是工程 Task 调用 [SPM API](../reference/spm.md)，没有额外的 Core spm 命令。[正式独立审阅](../development/p3-review.md)记录实际回归；[原型证据](../plan/evidence.md)仅保留历史。

spm 是安装域的首个内置 Installer。发行版用 `@jmake/spm` 指发行模块，`spm` 是其 installers 映射的匹配键。工程通过 `install.spm` 提供根清单，无需把内置模块再列入 install.modules。已有依赖仓库可继续使用旧清单。兼容对照为旧 Xmake xspm 0.3.0 的清单、磁盘布局、文档和测试；Core 不增加 Git 专用类型。

## 从清单定位工作区

根基准为工程目录。根已有 `xspm.json` 时，可在 JS 中显式读入同一份数据作为 install.spm；不自动合并两个根。依赖可采用 URL#ref 或旧版对象写法，安装根默认 deps。相对 Git 来源按**声明该条依赖的清单目录**解释。拒绝越界、路径碰撞、普通/开发项重名或安装目录重叠、递归循环。

| 层次 | 要处理的对象 | 记录位置 |
| --- | --- | --- |
| 工程根 | dependencies 与适用的 devDependencies | 顶层 `xspm-lock.json` v1，packages 以实际安装相对路径为键 |
| 子仓 | 递归读各自 `xspm.json` 的 dependencies，不提升，不采用子锁；开发包的普通孩子属于开发子树 | 顶层记录 name/source/ref/commit，开发项可有 `dev:true`，保留原 source 表示 |
| 初始化 | 子包先于父包。结合来源、提交和当前工作区判断是否已成功初始化 | `.xspm/state/packages.json`；新克隆应清除旧工作区的初始化状态 |

## F05：发布成功锁的时点

- **首次无锁。** 解析 Git ref、安装源码并完成本 spm 范围内全部必要初始化后，才发布原格式锁。若子包成功而父包初始化失败，可保留子包的成功状态；根成功锁不得提前出现。
- **匹配锁的普通安装。** 恢复锁定提交，ref 移动也不升级。对象本地已有可离线恢复。需要解析远程 ref 时，若远端已删除它，不得回退到陈旧本地分支/tag。已有锁遇到新增或变动的不匹配条目应提示显式 update。
- **显式更新。** 重新解析允许更新的 ref。初始化失败保留可恢复状态和上次成功锁，成功后更新记录。旧版选择性 update 仅刷新匹配子树；no-dev 保留被跳过开发项的文件、锁和状态。维护参数见当前 SPM API。
- **旧 CLI。** 旧 Xmake xspm 无锁普通同步仍可随远端移动。原 CLI 可以读取新写的旧格式锁；共享同一根的两种工具会看到同一锁文件。

## Git 保护和旧 Lua 运行时

省略根 package 时使用 detached checkout；指定合法本地开发分支时，把工作分支与远端 ref 分开。检查 Git 根、实际 origin、未提交修改与额外提交，排除已知受管子仓。切换前检查当前 HEAD 及目标分支，保留允许的前进与旧分支，不自动合并或推送分叉历史。旧 checkout 的额外提交保护不能擅自扩大为 clean/prune 的新默认。

旧 `xspm.lua` 的 `on_install(ctx)` 按需在 Xmake Lua 中执行。进程 cwd 为消费工程；ctx 提供 name、rootdir、projectdir、commit、source、ref、path，包目录通过 rootdir 取得。失败不标 initialized，修复后可重试。没有 Lua Hook 的包不需要 Xmake。这与新 DTC 使用 JS 的约定互相独立。

只读 status/list、reinit、选择性 clean、只剪除过期受管包的 prune 等以旧行为为对照。删除前预检，clean 保留锁并保护仍声明的子树。`jmake clean` 只清理构建产物，不代理源码包删除。完整差分结果见[P3 独立审阅](../development/p3-review.md)，原[P3任务书](../plan/p3.md)保留历史要求。
