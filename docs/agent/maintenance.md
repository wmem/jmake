# Jmake 任务导航

从 README 的功能表了解能力，再按当前 API、实现和对应单测判断现状；历史发行验收只代表其固定版本。
先读 [按任务路由](routes.md) 的一行，再读所指的当前页面。
不要求通读产品合同、阶段历史或所有插件文档。

- 用户安装或配置问题：README → docs/guide/ 对应教程。
- Target、Rule、Hook、Command、结果：docs/reference/core.md。
- C/GCC、Kbuild、SPM、DTC：docs/reference/ 同名页面。
- 独立工具：进入 ../jmake-*/docs/agent/maintenance.md；各自是独立 Git 仓库。
- 行为争议：先核对 docs/spec/ 对应页，再查源码和准确测试。
- 文档任务：读 /home/mem/.agent/edoc/ 的五份写作指南；使用新版预览。

当前 TypeScript 声明及实现是签名的事实依据；reference 是唯一当前签名说明。
Guide 给操作路径，Spec 给行为，Development/Plan 保留实施和批准历史。
不要把历史“待实现”当现状，也不要将真实未测 E 写成 PASS。
CTest I023 空 Case 2→4 与 0.2.0 Job 分类迁移均须明确标注，不能声称旧新配置全部等价。

只修改当前任务授权范围。文档整改不改 src/native/dist/assets/runtime/package 行为。
父目录旧 Jmake、旧 xmake/cautest/dtc 仓只读，不进行远程 push、系统安装或设备操作。
release/candidate-002、release/final 和 release 根签收件封存；不重建覆盖。

测试先定位最小相关文件；`node --test tests/unit/registry.test.mjs` 是 Core 注册单测。
完整测试可能改写 evidence；文档任务使用 docs/quality/ 下的隔离检查。
文档验证：`uv run --no-project --no-managed-python python docs/quality/check.py`、`edoc validate`、`edoc`；五仓检查须显式加 --workspace，方法见 docs/quality/README.md。
不要为文档任务运行 npm run test:release 或重建发行件。

默认不读：docs/plan、docs/development/history、evidence、release、node_modules、
dist、.cache、.worktrees 和生成 HTML；路由或故障证据需要时才展开。
每个包的旧迁移资料和历史审阅也按需读取，不能替代当前 API。
