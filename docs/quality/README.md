# 当前文档的检查与阅读验证

文档检查分为组织、事实和可执行性三部分。链接和 HTML 构建通过，只证明页面可以找到和渲染；还须对照公开类型、实际默认值及示例结果，判断读者是否能理解和使用。

## 检查当前修改

在 Core 仓执行以下命令；需要已有 Python、Node.js 24 和 edoc，不安装任何产品依赖或设备环境：

```sh
uv run --no-project --no-managed-python python docs/quality/check.py
edoc validate
edoc
```

check.py 默认只检查 Core 当前 README、使用指南、参考、规范和维护入口的链接、路由文件路径及 JS/Shell 语法；README 中的本包 npm 安装版本也与 package.json 核对。当前页面指向历史报告时只检查目标文件存在，不把历史反例或旧版本配置当作当前示例。报告写入忽略的 `.cache/docs-quality/`，不执行示例命令。

五仓源码都在相邻目录时，可显式运行 `uv run --no-project --no-managed-python python docs/quality/check.py --workspace`，检查五仓当前文档和跨仓路由。这个选项是工作区检查，不是 Core 运行或单仓文档构建的依赖。插件单独检查时使用各仓的 edoc validate 和 edoc；CTest 另有 node --test test/docs.test.js。

## 核对事实与实际使用

- 新增或修改 API，逐项核对参数、类型、默认值、返回值、异常和适用场景；类型文件负责精确签名，参考页应能独立回答常用配置问题。
- 新增或修改示例，在临时工程和独立安装目录验证前提、命令、退出码和产物。只读查询不能偷偷编译或占用设备。
- 检查 README → 任务页 → 参数参考的路径：能否先判断支持什么，再按需要深入；普通使用不应要求阅读开发历史或搜索整个源码仓。
- 用已有 Playwright CLI 与 Chromium 查看生成的 docs/preview/index.html，检查表格、代码、折叠内容和跳转。缺工具时说明未验证范围，不自动安装。

人类可读性按 `/home/mem/.agent/edoc/` 的目录、文章、章节、段落与语言指南核对。缩短字数不能以丢失条件、边界或可运行步骤为代价；字符数也不等于模型实际 token 数。

## 历史证据与封存边界

本目录的 report、reader、cross-guide、review 和既有 JSON/日志记录过去的整改与验证，不随着当前检查重写。插件的旧 check.py/protected-baseline.json 用于其当时的保护基线，不能通过刷新旧基线冒充当前验证。

旧 readers.py、reader-task.py 和相关 reader 记录可能依赖当时的封存 tgz；当前示例验证应选择实际版本和独立临时目录。build.py 是五仓预览的批量辅助，不是单仓前提。不要为文档改动运行产品发行流程，也不要覆盖 release/final 或原 evidence。
