# G4 CTest 独立审阅

本批核对 `docs/spec/ctest.md` CT1–CT7、只读原 Cautest `b9cce34`、独立包迁移清单与逐断言映射。Reviewer 只改独立验收、证据和本报告，不修改产品源码。Core 使用公开 CLI/Context/Rule/Target 接缝；真实 MCU 未获授权，维持 E / BLOCKED。

最终锁定独立包 `feature/jmake 3f1ce463ba48cb9305edea1ff25717727381a9d9`，版本0.1.0。**17个独立fixture + 223项作者测试独立复跑 + 2项真实UML矩阵 = 242/242 PASS，零fail、零skip**。构建、类型检查与原C Runtime检查另均exit0，不额外膨胀测试计数。当前软件范围可放行，没有遗留A/B；真实MCU仍E BLOCKED。

## 基线与独立方式

旧 Git `b9cce34100f903c82ea5b0356e5ae350846870b2` 的 `test/` 精确93文件；迁移清单与原树集合相同，每个 baselineBlob 均独立核对 Git 对象，历史文本归档按 Git blob SHA1 逐字节核对。240条声明的 file/line/title 与逐断言映射一一对应。最终分类171 retained、48 adapted、5 adapted-current-docs、15 approved-grammar-retired、1 delegated-core-rule-library；所有 verification 引用文件可访问，包括指向 Core C 库验收的相对链接。搬迁 clone 中该 Core 相对链接由 Reviewer 按原仓关系解析，未更改产品映射。

产品在独立 clone `/tmp/jmake-ctest-independent-review` 构建并运行原作者测试，环境显式传入 `JMAKE_ROOT` 和 `JMAKE_GUEST_AREA`，避免测试 helper 默认目录关系污染产品判断。`npm ci --ignore-scripts` 只准备该 clone 的开发依赖，原工具仓只读。9e3dbb9初轮Node218/218通过，保留历史日志。最终3f1ce46重新执行 `npm test`：build/types/C runtime均exit0，Node223/223通过；另同ref真实UML作者2/2通过。最终计数不与早期同一用例重复相加，也不把240条迁移声明冒充240项新运行测试。

独立 `tests/acceptance/ctest-review.test.mjs` 为每个用例创建临时工程，将锁定源码构建后的 tgz 实际安装到工程 `.jmake/modules`，使用 `node bin/jmake.mjs`。保留 argv/cwd/PID/退出/时间/stdout/stderr、配置、机器结果、事件、报告与GCOV；UML原始产物另留真实作者用例独立复跑证据。可见指定模型 gpt-6.1-sol/high；实际 tier 无法读回，记录 unknown。

## CT1–CT7 检查

| 合同 | 独立检查与实际边界 |
| --- | --- |
| CT1 Native | 真C编译与CTP；source完整瞬时请求、普通static Target、参数化和FAIL/ERROR/SKIP、GCOV真实文件、空Case与非CTP零退出 |
| CT2 Kernel | 真实ARCH=um 6.8.12 +静态BusyBox；客体中真Kernel Case，错误HELLO build identity不产Case，关闭UML资源 |
| CT3 Driver | 真客体probe/driver/静态guest read ABI；公开 @jmake/linux ko/symvers/abi 角色再次启动客体执行；错误ABI在启动前拒绝 |
| CT4 MCU | 真实宿主C固件CTP模型、分片读写、FAIL/ERROR/SKIP/恢复，lazy Board只在provision加载；真实板卡/编程/读回/串口E BLOCKED |
| CT5 System/Workflow | LIFO cleanup与主失败同时保留；composeJobWorkflows/standardJobFragment保留源env和完整瞬时生命周期；after失败不运行Runtime |
| CT6 报告 | 同一混合7Case：PASS4/FAIL1/ERROR1/SKIP1、参数身份、JUnit/HTML与JSON；事件/原日志/receipt可追溯 |
| CT7 构建边界 | 双Profile与默认实例、同batch共享当前request、no-op新request/物理产物mtime不变、缺输出重建、缺角色/after失败/旧receipt/非协议旧路径拒绝；真实多目标请求总体失败时独立成功分支也不能签发 |

## A–E 分类与调整依据

| 类别 | 证据/结论 | 进展 |
| --- | --- | --- |
| B medium | source bridge只把Core BuildError放在Error.cause，通用serializeError不保cause。Project.afterBuild抛出独特文本，JSON/console/stderr均丢首因，仅余通用buildfailed与make no-op。门正确阻断，未假成功 | pre-fix/composition-*为原反例；3f1ce46保留原message和details.cause。final/composition-*两原例PASS，JSON含原始after异常且零Case；作者final223也独立复验source/static两入口stderr与JSON首因 |
| D 已采纳兼容调整 | 旧Cautest仅空Job承诺4；真实旧Case空选择selection_error为exit2。新I016/作者文档将纯空Case也列4，最初错误按原合同A提出，核对旧源码/真实运行后纠正分类；不能用新作者文档倒推原用户合同 | Main按用户最新授权采纳统一Job/Case空选择4，便于脚本区分未选中与运行错误；仅零Case且错误纯selection、无cleanup/collector infra时4，真infra仍2。报告事实与Case状态不变；最终独立原例PASS（空选择4，混合真实ERROR仍2），见I023和final/mixed-reports |
| C | 无额外阻断改进项 | 不加门 |
| E | 无授权真实MCU/probe/物理串口/板端通信 | BLOCKED；模型、Cortex-M编译和UML不代签 |

旧Case差分用隔离配置直接导入只读旧dist `runCli` 和 Native Factory，真编译、握手、显式 `--case nothing-matches`，实际exit2且selection_error。原文见旧 `docs/usage/reference/cli.md` 空Job段、`src/runtime/cli.ts` 最终 `run.status === ERROR ? 2`；记录 `old-contrast.log` / `old-contrast/old-empty-case/old-behavior.json`。当前新接口调整依据为 Main I016 与后续明确采纳，而非虚构的旧Case4测试。

独立用例中，初次迁移清单外部Core相对链接的路径适配错误、未接纳新增adapted-current-docs状态，均为fixture问题；修正后全17项复验通过，不算产品缺陷。性能、新发行脚本、全新主机及真实设备不属于本批结论。


## 最终命令与证据

- `JMAKE_CTEST_REVIEW_PACKAGE=/tmp/jmake-ctest-independent-review JMAKE_CTEST_REVIEW_EVIDENCE=evidence/g4-ctest-review/final node --test --test-concurrency=1 tests/acceptance/ctest-review.test.mjs`：17/17，见 final.log。
- 固定3f1ce46 clone中 `JMAKE_ROOT=<review> JMAKE_GUEST_AREA=<work/.cache/guest> npm test`：223/223，见 author-final.log（含真实Git prepare私有消费、默认Profile依赖、1024 Case目录/2000 Job选择、四同工程请求、编译器后代取消、组合与混合报告）。
- 同clone `JMAKE_CTEST_EVIDENCE=<evidence/author-uml-final> node --test --test-concurrency=1 test/jmake-uml.test.js`：2/2，见 author-uml-final.log。它们是作者用例独立复跑，自写Kernel/Driver测试另有独立fixture结果，两者不混淆。

`final-result.json`记录完整ref、Core提交、命令/环境、基线映射计数、分类、日志索引。final/保留Reviewer实际机器结果、JUnit/HTML/GCOV、配置与命令；author-uml-final/保留独立真客体矩阵的协议/事件、.ko、guest ELF、rootfs、构建receipt与ABI上下文。author-final-commands/只提取本次隔离复跑追加的命令日志，不把作者之前提交的自测记录当作独立证据。

组合/标准Fragment既保留源env，也执行完整Core请求；Project.after失败不启动Runtime。静态Target的默认Profile与同名其它Profile依赖精确区分；无变化复用物理文件仍取得本次request。真正总体失败但good独立分支files/lifecycle成功的多目标请求，也未签发可执行receipt。普通direct process API在CTest scope内拒绝未确认旧路径；通用非CTP角色可用当前artifactBuildStep并保持protocolBuildId为空，不被迫伪造HELLO身份。

原工具仓与被审原包最后Git状态均干净，未写旧源、未进行宿主insmod或设备操作。当前客体是真UML6.8.12，不能冒称其它发行版ABI或MCU硬件。另行发行与性能门不包含在242项结论中。
