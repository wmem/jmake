# 文档质量整改交付记录

2026-12-02。本轮完成发行版首次使用路径、当前 API 参考、四个独立包手册和 Agent 任务导航的整改。没有修改产品实现、API/CLI/协议/退出码或测试标准；封存发行保持原字节，新预览是文档更新后的非正式产物。用户入口为主仓 README，安全本机测试从 jmake-ctest README 开始。

## 读者现在怎样进入

普通使用者从[快速开始](../guide/start.md)安装已取得的 tgz，复制包内完整 hello，执行 install、目标列表、计划、构建并运行。教程说明工具前置、prefix/源码/消费工程的区别、实际输出与失败处理，源码 npm ci/build 放在第二条路线。

之后按 Profile/Rule → Task/Hook → 工具与源码依赖 → DTC → CTest → 设备 → 编辑器/发行逐步展开。[当前 API](../reference/index.mdoc)集中维护签名说明，Spec 解释行为，Development/Plan 保留证据和历史；精确 TypeScript 声明和对应测试继续作为事实依据。

CTest 的短任务入口可直接选择 Native、Kernel、Driver、MCU、System、Workflow、配置、命令或结果。overview 只保留必要执行背景，详细选择规则和技术合同有独立归属。四包 README 统一为中文的定位、配置、执行、API/限制、排障、测试顺序；只使用实际本地来源，没有编造远端 Git URL。

| 旧问题 | 本次改法 |
| --- | --- |
| Spec/Plan 首页仍称未实现、未批准，Development 写 P5/P6待和256/256 | 按正式证据写已完成软件状态和257/257，保留真正E；P0调查加明确历史时点 |
| 规则、安装、DTC 等规范仍写待定签名/小原型/待验差分 | 逐项对照实现和正式报告修正；统一指向 reference，历史正文归档 |
| README 先要求开发 TypeScript 工作区 | 改为现成发行包、新prefix/缓存、复制hello到新消费目录，包含预期和排障 |
| CTest 首页/overview堆场景和环境，场景重复来源前缀 | 首页按任务直达，背景和选择另页；现行jmake.js配置与旧Cautest资料明确分开 |
| 独立包语种不一致、路径边界不清 | 中文统一结构，说明消费工程与插件源码根；MCU页明确真实设备E |
| Agent 没有当前路由，需要搜索多套旧接口 | 根及四包短AGENTS，routes精确指向当前API、源码和测试；默认跳过历史/生成物 |
| 跨项目Markdown会越工程根，独立HTML可能跳缺内容 | 主预览显式组合四包，使用稳定project/id；单包只保留完整内部导航，Core外部位置用文字路径 |
| 修改时钟后的示例程序会因固定自检退出1，独立恢复段依赖旧变量 | 解释自检预期需同步；恢复独立mktemp并检查ReleaseDir，编辑器也明确前置 |

I023 是既有批准差异：旧纯空 Case 返回2，当前为4；本轮没有把它改写为全部保留旧行为。发现的封存 Core after 失败通用诊断局限也已如实写入[失败处理](../guide/requests.md)，没有修改源码。

## 可复现验证

| 验证 | 实际命令/范围与结果 |
| --- | --- |
| Main 首次使用 | `python3 docs/quality/readers.py hello`、`native` 均exit0；原样抽取当前README，在全新目录/prefix/缓存消费封存tgz；hello输出hello，Native 1Case PASS |
| 独立首次使用者复验 | Reviewer 分别原样执行两份README，版本/install/list/plan/build或run均成功；Native receipt 与真实HELLO的协议ID一致，JSON/JUnit/HTML齐全 |
| Guide交叉验证 | 非RootGuide作者读10页、执行50条命令，45条0、5条1为故意负例/固定自检；Rule恢复、Hook门禁、DTC四标签/inputs/无隐式Hook、本地模块/SPM锁更新、CTest PASS/FAIL符合说明 |
| 本地源码恢复 | Main从Guide抽取恢复脚本，读取5份封存bundle，clone全部exit0；未推送或覆盖已有仓库 |
| 静态链接与示例 | `python3 docs/quality/check.py`，所有被检查文档文件链接及87个JS/Shell示例语法通过；实际CLI覆盖范围以上表为准 |
| edoc | `python3 docs/quality/build.py`，五工程validate/outline/build共15条命令均0；无deferred anchors |
| 离线页面 | `node docs/quality/browser.mjs`，逐页和逐链接点击，四标签及wrapper文字可见，0页面错误、0联网请求；准确最终页数/次数见 `main/browser.json` |
| 字节保护 | Main及Reviewer各核对63个release文件、598个实现/分发/元数据文件，全相同；未覆盖原evidence和签收HTML |

完整 PATH、工具版本、命令、cwd、退出码、结果目录与成功凭据在 `main/`、`user/`、`cross-guide/` 和 `review/`；隔离缓存位于 `.cache/docs-quality/`，不作为交付前置。过程中的两项额外脚手架预期纠正保留在[交叉报告](cross-guide/README.md)，没有把预期写错当成产品缺陷或伪记通过。定点检查没有重跑会改写原证据的整仓/发行测试。

## Agent 路由演练和文档规模

独立演练从根 AGENTS 开始，8类任务都在两次文档跳转内定位当前API、实现和准确测试。下表为实际读取的文档字符数，源码/测试片段另计；逐文件路径、行段、SHA和字符量在 `review/routes-result.json`，原始读取转录为 `.txt`。这些是 Unicode 字符数，不是模型实际token，也不声称定位片段已经足以完成所有实现工作。

| 任务 | 导航/当前参考字符 | 源码与测试片段字符 |
| --- | ---: | ---: |
| Core Target/Rule/图与JSON | 8,655 | 9,543 |
| C参数合并/Profile/ABI | 8,001 | 3,307 |
| SPM维护与共锁 | 6,322 | 2,446 |
| DTC调试树/metadata | 7,671 | 3,334 |
| Firmware线格式/CRC黄金件 | 2,623 | 4,050 |
| pyOCD操作与当前凭据 | 2,758 | 2,015 |
| Console端口锁/恢复 | 2,737 | 1,777 |
| CTest Native/BuildProvider/after失败门禁 | 4,808 | 4,747 |

原先没有AGENTS/任务路由；根51篇文档和CTest96篇不是默认必读集合。现在按任务读取约2,623–8,655个文档字符即可定位，不需要先通读它们。旧九入口合计17,091字符仅作导航体积背景，不能假定旧流程每次都全读，更不能据此报告实际token节省比例。

以下规模按各独立Git仓去重计算README/AGENTS与docs的md/mdoc，保留历史正文也计入，排除整改审计报告、原始转录、HTML/JSON/脚本。明细与重算方法见 `main/metrics.json`、`metrics.py`。新增参考和历史归档使主仓总文档增长，这是保留完整技术细节与缩短默认入口的取舍。

| 仓库 | 原文件数/字符 | 新文件数/字符 |
| --- | ---: | ---: |
| 主仓 | 51 / 160,254 | 65 / 192,873 |
| CTest | 96 / 369,944 | 100 / 369,621 |
| Firmware | 1 / 9,015 | 8 / 8,824 |
| pyOCD | 1 / 2,487 | 6 / 5,963 |
| Console | 1 / 9,281 | 7 / 6,796 |

CTest任务入口由7,133降至1,758字节，overview由8,310降至2,785字节；选择规则、C API、CTP3、GCOV和资源/失败清理等正文没有因入口缩短而删除。默认渲染34页现行包手册，旧开发历史没有重新混入。

## 审阅、提交和未测边界

独立 Reviewer 从首次用户和Agent两种角度审阅，按A–E分类。事实错误和有证据的质量问题已修复复验，C建议不扩大门，D没有新增产品要求，E仍按实际环境列明。[独立最终报告](review/final.md)记录具体结论和局部未测范围。

主仓实施提交包括 `56f17c3`（API/路由）、`bda94a3`和`526424a`（用户路径/历史状态）、`453d7b0`和`797304a`（实测及交叉修正），独立审阅与最终预览另有本地提交。四包文档提交分别是 CTest `46d8bea`、Firmware `39d9adc`、pyOCD `7764bdf`、Console `49e9c01`；版本和产品元数据没有改变。文件清单可按各仓基线至当前HEAD的Git diff复核。

真实探针/MCU编程和读回、物理UART/USB及控制线、真实私服鉴权、其它在役Boot版本黄金件、其它宿主平台与人工编辑器键盘/主题目视仍未由本轮验证。真实UML、ARM、PTY、VSCode EH及257产品测试继续引用原签收证据，本轮未再次执行全部产品门。没有提出或实施需要改变产品合同的需求。

新版非正式预览是主仓 `docs/preview/index.html` 和四包各自 `docs/preview/index.html`。旧 `docs/jmake-review.html`、包原证据HTML及全部release签收件未被替换；不能把当前预览冒充原发行快照。
