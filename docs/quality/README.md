# 文档质量整改与复验

本目录记录发行完成后的文档整改，范围为当前文档、Agent 路由及文档检查工具。它不更改产品行为，也不替代或重新签署原发行快照。`release/`、实现、分发资源及原证据均保护；新版预览位于 `docs/preview/` 和各独立包的 `docs/preview/`，与旧版 release HTML 内容不同。

从发行版到 Hello 的步骤在[快速开始](../guide/start.md)，CTest 从插件 README 到 Native。作者和独立 Reviewer 分别在新临时目录、空 npm 缓存及独立安装前缀执行；PATH、命令、退出码和 Case 结果随本目录报告保存。读者不需要先安装源码开发依赖。

## 只验证文档

以下命令从主仓运行，要求环境已有 Node 24、edoc 和浏览器检查所需的 Playwright/Chromium。不会运行产品整仓测试或生成发行包。

```sh
python3 docs/quality/check.py
python3 docs/quality/build.py
node docs/quality/browser.mjs
python3 docs/quality/readers.py hello
python3 docs/quality/readers.py native
```

`check.py` 检查各仓文档链接和示例语法，产物只写 `.cache/docs-quality/`。`build.py` 对主手册与四包运行 edoc validate、outline、build，生成未签收的当前预览。独立浏览器检查与保护基线记录见本目录报告。`readers.py` 原样抽取 README 示例在临时目录执行，日志写忽略的 `.cache/docs-quality/readers/`。浏览器工具路径可用 JMAKE_DOC_PLAYWRIGHT/JMAKE_DOC_CHROMIUM 指向已有安装。缺已有工具时记录 E，不执行系统安装。

## 阅读成本怎么比较

路线演练从 AGENTS 到 routes，再选对应 API/场景页和准确源码/测试。记录实际文件和 Unicode 字符数，字符量不等于模型实际 token。宽泛语料总量只作规模对照，不能据此宣称每次旧流程都必须读完整仓或声称模型性能倍数。

正式审阅按 A 文档事实错误、B 可读性/导航质量、C 非阻断建议、D 新产品范围、E 环境未测分类。I023 空 Case 2→4 是既有批准差异；真实 MCU、UART、探针、私服鉴权、其它在役 Boot 版本及人工编辑器体验仍保留未测边界。详情、命令与本地提交见[整改交付记录](report.md)。
