# Jmake 开发状态

2026-12-02：本地可验证的软件范围已完成并独立放行。唯一Main保持本会话；没有替代Main。Core0.1.0-dev.2、四内置、四独立Git工具、JS模板VSIX、源码/锁/测试/完整HTML手册和本地发行均已交付。最终文档封装已完成：release/finalization.json为PASS；独立封存0c79fc4已放行，最终manifest SHA00401262a1cf43bdac2711ffc87729ac80b8937d9bc654c37558fcb7d8559703。所有可执行源码与独立版本已本地提交；E项保持明确未测。

## 当前版本和阶段门

| ID / Owner | 实现与独立证据 | 状态 |
| --- | --- | --- |
| G0/G1 Main+graph+cli | Git基线2f680a2；Core统一Ninja/原生runner/F01/F02/Command，P1独立39 | 完成 |
| G2 C/Linux cli+graph | C独立10、Linux独立重跑7，真实gcc/g++/ARM、6.8.12/7.0.0-44 ko/ABI | 完成 |
| G3 Modules/spm Main | 独立15+取消/准备态接缝，真实Git/HTTP/npm/Lua/旧CLI差分 | 完成；私服鉴权E |
| G3 DTC/preserve Main+graph | P4独立97；字节差分、C/H/SV、恢复/共锁/producer/保旧 | 完成 |
| G4 FW cli | packages/jmake-firmware main c0f079b、v0.1.0-dev.1 | 软件完成，合P5独立83；硬件/其它在役版本未测 |
| G4 PY Main | packages/jmake-pyocd main55585a6、v0.1.0-dev.1 | 软件完成，真实SDK0.46.1隔离安装；物理探针E |
| G4 TTY cli | packages/jmake-console main3ea9b6e、v0.1.0-dev.1 | 软件完成，真实前台PTY/监护/恢复；物理UART E |
| G4 CT graph | packages/jmake-ctest main1de6a2b、v0.1.0；产品3f1ce46冻结，27页usage和已入Git完整HTML | 独立242/242完成；真UML Kernel/Driver、旧93文件/240声明核对；真实MCU E |
| G5 性能 cli | g5/performance，真实cmlib24目标83Case、60构建、同参数-j20 | 完成，Reviewer直接重算原argv/分布；no-op/单源慢项保留 |
| G5 Editor cli | integrations/vs-xtpl-js，原VSIX84fb94c...5658 | 引擎9/9、42字节对照、解包及真实VSCode/Xvfb EH五项作者/独立通过；人工键盘主题未测 |
| G5 Review review | candidate002 manifest4b24cad...e6491 / Core452b310、src等69df | 最终10/10、0skip/33.09s；CLI19+原7变体、同SHA EH五项通过；无开放A/严重B |
| G5 Integration Main | 257/257源码最终回归、0skip/134.19s；candidate002自身完整组合1/1/11.53s | 完成；Main及独立封存均PASS |

## 最后封装与恢复

最终软件已验组为release/candidate-002；candidate001存在JSON裸undefined缺陷，只留历史证据。Core69df5c8修复后dev.2已在实际安装件关闭原例。最终仅同步报告/交接/状态/HTML，不更改已验运行代码。用scripts/package-release.mjs生成release/final，再用scripts/finalize-release.mjs与candidate002逐bin/dist/native字节、runtime元数据及Git实现树比较，保持四包和VSIX SHA，提升至release根；机器结果PASS才结束封存。脚本和最终SHA写入handoff/manifest，源与证据继续本地提交。

Root当前源码无需再次设计；恢复先读HANDOFF.md、DECISION-LOG.md、docs/development/{final-acceptance,release-review,acceptance-matrix}.md以及git status/log。各既有Worker工作已完成，不重复派发。npm run build / npm test；新发行用npm run test:release或JMAKE_RELEASE_DIR指定组。完整HTML在docs/jmake-review.html与独立CTest evidence/jmake/manual/index.html。

## 环境与授权边界

可见turn_context为gpt-6.1-sol/high，Fast由用户配置但service tier无回读，记录unknown；没有改Gateway。权限danger-full-access/never。Node24.15.0、npm11.12.1、Ninja1.11.1、GCC13.3.0，Linux x86_64/glibc；其它宿主/架构未测。

用户最新授权已取消CPU与仿真额外上限：nproc/affinity实测20逻辑CPU（10物理），可全用；Main按内存/磁盘/输出隔离协调，性能时独占-j20，普通测试并行预算不叠满。旧物理核/最多2仿真约束不再生效。

只读Git archive准备真实6.8.12 ARCH=um kernel/modules/Module.symvers、静态BusyBox1.38/rootfs并运行Case/ABI；不冒充Ubuntu-138 flavour。pyOCD与官方VSCode1.96/Xvfb均在work私有环境准备。真实设备/私服鉴权与人工键盘主题E保留，不代签PASS。没有远程push、生产设备、宿主insmod、系统包安装或其它主机操作。具体路径/ARG_MAX/mtime/版本/兼容边界见KNOWN-LIMITATIONS.md。

最终封存：Core源码/标签425ede2/v0.1.0-dev.2，最终归档只改变11文档、全部非文档字节/mode/type/link及package.json与已验002相同。独立新前缀五JSON与最终两HTML36页116链接通过；root发布副本/finalization双摘要一致。不因新增封存报告再重打已签归档。后续仅在用户新任务/具备实机或私服窗口时继续，不能把E自动转PASS。

## 文档质量整改 · 2026-12-02 · 已完成

产品发行保持封存。本轮仅整改中文用户路径、当前 API 权威、独立包手册与 Agent 路由；不重开产品实现和验收标准。Main 维护 reference/agent 与验证工具，cli 在 docs/user 工作树改主用户路径，graph 在四独立仓 docs/quality 分支改插件路径，review 在 docs/review 工作树独立审阅。

实施保护基线位于忽略的 `.cache/docs-quality/baseline.json`，包含63个release文件与598个实现/分发/元数据文件。新预览仅写 docs/preview，各包同名目录；旧签收HTML和原证据不覆盖。恢复时先查 docs/quality/，用文档检查和隔离读者任务复验，禁止为此直接重跑写原证据的发行套件。

文档整改最终通过独立审阅：作者与Main/Reviewer各自真实验证首次Hello及Native，八类Agent任务两跳定位当前API/实现/单测，交叉10页50命令正反例，五份离线预览（163次页面访问、590次链接点击）和660个源链接/87个示例语法通过。准确最终链接/页数见docs/quality/main，细节与Git版本见docs/quality/report.md。新版主预览docs/preview/index.html，四包各有docs/preview/index.html；这些是未签收的现行文档更新。63个release与598个实现/分发文件、旧两份源码HTML均保持字节；I023/E与Core after通用诊断的局限没有静默改变。
