# 按任务只读需要的资料

从根 README.md 到本页，再选择下面一行。先读当前参考页；只有行为边界不清时才展开规范。Core 源码和测试路径以本仓根为基准；插件的 `../jmake-*` 路径指向相邻独立仓，进入该仓后从其根目录查阅。若任务已经明确属于某插件，从根 README 的链接直接进入该包任务路线，不必绕读本页。表中测试是定位线索，不要求每次全量执行。

| 任务 | 首读页面 | 精确实现/声明 | 精确测试 |
| --- | --- | --- | --- |
| Target/Profile/Rule、Hook、ctx.build、Command/JSON | [Core API](../reference/core.md)；必要时[执行语义](../spec/execution.md) | `src/core/types.ts`、`src/core/graph.ts`、`src/core/registry.ts`、`src/core/lifecycle.ts`、`src/core/context.ts`、`src/core/commands.ts`、`src/cli.ts` | `tests/acceptance/p1.test.mjs`、`tests/acceptance/transient.test.mjs`、`tests/acceptance/command-result.test.mjs`、`tests/acceptance/json-result.test.mjs`；`tests/graph/graph.test.mjs` |
| 构建输出接管、Hook 日志、锁和取消 | [Core API](../reference/core.md#接管构建输出) | `src/core/{output,lock,context,lifecycle,graph}.ts`、`native/runner.c` | `tests/acceptance/build-output.test.mjs`、`tests/cli/cli.test.mjs` |
| GCC/Clang/C++/ARM、逐源参数/对象/副产物/ABI | [C API](../reference/c.md) | `src/modules/c/index.ts`、`src/modules/c/options.ts`、`src/modules/c/toolchain.ts` | `tests/acceptance/c-source-options.test.mjs`、`tests/unit/compiler-command.test.mjs`、`tests/acceptance/p2-c.test.mjs`、`tests/acceptance/p2-review.test.mjs` |
| Kbuild、构建时内核目录、共享符号 | [Linux API](../reference/linux.md) | `src/modules/linux/{index,kernel-directory,runner}.ts` | `tests/unit/linux-kernel-directory.test.mjs`、`tests/acceptance/p2-linux.test.mjs`、`tests/acceptance/p2-review.test.mjs` |
| 路径 API、绝对/相对 use、JS 模块安装/隔离/Installer | [Core API](../reference/core.md)、[依赖教程](../guide/dependencies.md)；行为查[安装规范](../spec/install.md) | `src/core/{paths,config,modules,builtins}.ts`、`src/cli.ts` | `tests/acceptance/top-use.test.mjs`、`tests/unit/paths.test.mjs`、`tests/acceptance/path-api.test.mjs`、`tests/acceptance/local-use.test.mjs`、`tests/acceptance/install-readiness.test.mjs`、`tests/acceptance/install-paths.test.mjs`、`tests/acceptance/p3-review.test.mjs` |
| Core Git 全局安装/源码准备 | [Git 安装](../guide/git-install.md) | `scripts/prepare-source.mjs`、`package.json` | `tests/install/prepare-source.test.mjs`、`tests/install/git-install.test.mjs`；`npm run test:git-install` |
| SPM 源码配置/锁/JS 初始化 | [SPM API](../reference/spm.md) | `src/modules/spm/index.ts`、`src/modules/spm/package.ts` | `tests/acceptance/p3-spm.test.mjs`、`tests/acceptance/p3-review.test.mjs` |
| DTC 分组/数据/模板/主动生成/Rule | [DTC API](../reference/dtc.md)，标签行为查[规范](../spec/dtc.md) | `src/modules/dtc/{types,groups,index,data,data-worker,template,generator,generate}.ts` | `tests/acceptance/dtc-groups.test.mjs`、`tests/fixtures/dtc-groups-types.mts`、`tests/unit/dtc-data-template.test.mjs`、`tests/acceptance/p4.test.mjs`、`tests/acceptance/p4-review.test.mjs` |
| Firmware 升级/差分/产品数据/协议 | `../jmake-firmware/docs/agent/maintenance.md` → `docs/agent/routes.md` | 在独立仓按其路由定位；不要拿旧 x-firmware 签名代替当前 API | 同包路由指向协议、文件安全和 LZ4/bsdiff 测试 |
| pyOCD 地址/探针/读回安全 | `../jmake-pyocd/docs/agent/maintenance.md` → `docs/agent/routes.md` | 同包 JS API 与 Python worker | 同包离线 worker/JS 测试；实机 E 单列 |
| Console Raw/PTY/退出恢复 | `../jmake-console/docs/agent/maintenance.md` → `docs/agent/routes.md` | 同包前台 CLI 与终端 worker | 同包 PTY 字节/恢复测试；真人键盘 E 单列 |
| CTest Native、BuildProvider/receipt、其他场景 | `../jmake-ctest/docs/agent/maintenance.md` → `docs/agent/routes.md` | 同包 Jmake adapter、Native job、artifacts；以该路由为准 | 同包 Native/BuildProvider 精确测试；不要默认读 95 篇历史页 |
| 安装发行版/编辑器/分发验收 | [发行教程](../guide/release.md)、[编辑器](../guide/editor.md) | `scripts/`、`integrations/vs-xtpl-js/`；按实际子任务再查 | `tests/release/installed.test.mjs`（单包隔离验证，普通文档任务不运行） |
| 文档/链接/示例/预览 | [文档整改说明](../quality/README.md) | `docs/edoc.config.js`、`docs/quality/`；各包 docs 配置 | `uv run --no-project --no-managed-python python docs/quality/check.py`；显式 --workspace 检查五仓，另做示例与浏览器检查 |

五仓各自生成独立预览。Core 中的跨工程引用只标识对应手册，不内嵌插件正文；阅读插件 HTML 时，打开对应相邻仓的 `docs/preview/index.html`。源码路径按上表进入各自独立仓。

{% reference project="jmake-ctest" id="jmake-ctest:use:index" label="CTest 场景入口" /%}
{% reference project="jmake-firmware" id="jmake-firmware:use:index" label="Firmware 使用手册" /%}
{% reference project="jmake-pyocd" id="jmake-pyocd:use:index" label="pyOCD 使用手册" /%}
{% reference project="jmake-console" id="jmake-console:use:index" label="Console 使用手册" /%}

默认跳过 `docs/plan`、`docs/development/history`、所有 `evidence/release`、缓存、工作树、生成物。需要查批准原因、某次故障或签收原文时，再读对应的单页记录。检索也应限定到路由指出的目录，避免把 node_modules、dist 和生成 HTML 的副本计入阅读。
