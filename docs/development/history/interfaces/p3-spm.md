> 历史实施记录：正文来自整改前基线 `614e473`，保留当时表述与数量，不作为当前 API 或签收状态。当前接口以 `docs/reference/` 为准；其中“待测”不能直接推定为当前未完成。

# spm JS 首批实现与兼容验证

`@jmake/spm` 的 `installers.spm` 已接统一安装入口。安装配置仍为 `install.spm`，递归读旧 `xspm.json`，持久文件继续使用旧 `xspm-lock.json` 与 `.xspm/state/packages.json` v1。本页保留首批实现记录；后续完整受控服务独立结果见[P3审阅](../../p3-review.md)，真实私服鉴权仍BLOCKED。

## 调用与维护

普通工程执行 `jmake install`；第一次所有 spm 包及必要初始化全成功后才发布锁。之后普通安装恢复锁定提交，`jmake install --update` 刷新允许移动的来源。内置名不需要列入 modules。

工程 Task 可 `await use('@jmake/spm')` 取得 `syncDependencies(config, ctx, options)`。options 支持 action（sync/list/status/clean/prune/reinit）、selector、update、noDev、force、xmake。list/status 只读；status 返回每包结果，调用者据总体 status 决定退出。维护删除仅针对 spm 状态中已受管源码包，和 Core clean 的构建产物清理分开。

`xspm.lua` 只在对应包实际存在时才通过发行内的 Lua 桥调用 Xmake；没有 Lua Hook 的安装不调用 Xmake。Hook 的 cwd 是工程，七个 ctx 字段及子先父后安装顺序保持。reinit 按旧维护入口的清单遍历顺序，和首次同步的后序初始化分别处理。

## 已跑与尚缺

`node --test --test-concurrency=1 tests/acceptance/p3-spm.test.mjs` 已有三组真实用例：

- 父 Hook 故障不写首次锁，修复重试不重复成功子 Hook；普通锁固定、显式更新、旧 Xmake CLI 读取新锁和状态。
- 有对象时离线恢复、脏工作区保护、无 Lua Hook 的安装不需 Xmake。
- 开发分支额外提交不会被 force 丢弃，no-dev 保留锁和开发树，status 只读，clean/prune 删除预检和维护边界。

首轮日志在 evidence/g2-spm/initial.log，三组退出 0。随后选择性更新、移动ref、来源漂移、递归异常、旧CLI维护差分、取消和跨命令锁均已补测并独立复验；准确覆盖与环境边界见P3审阅。保留三组首轮日志，不以它们单独代签A15。
