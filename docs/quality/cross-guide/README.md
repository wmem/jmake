# Root Guide 独立交叉阅读与定点验证

本次只读检查 `docs/guide/` 十页，按实际消费工程核对前置、片段/完整配置、命令、成功与失败信号，以及源码仓、prefix 和 consumer 路径。未改 Guide 正文或产品文件。所读文本以 `guide-snapshot/*.md.txt`、`*.mdoc.txt` 与 environment.json 中的 SHA256 记录，避免快照被当成第二份当前手册；后续作者修改的核对在 followup-docs.json。

## 阅读核对

| 页面 | 前置与配置边界 | 命令、结果和失败 | 路径与本次验证 |
| --- | --- | --- | --- |
| index | 说明逐渐扩展工程的路线，具体前置在子页 | 导向对应操作页 | 初读遗漏 CTest 导航，作者已补正确 DTC→CTest 顺序，复读关闭 |
| start | Node/npm/Ninja/GCC 与实测平台明确，复制完整包内 hello，解释片段另标 | install/list/plan/build/执行与 no-op，入口错误表 | SourceRepo/ReleaseDir/prefix/consumer 分开；本次新 prefix/cache 的 hello 实际成功 |
| targets-rules | Profile 替换片段与完整生成器/配置分别标明；承接 hello，生成工程另建 | 生成两份头、更新、非法整数失败及修复 | 完整 Rule 例实际生成 7、非法值 exit1、修复为8；Profile 条件分支只读核对，未逐个重跑 |
| requests | 完整 Task/Hook 配置承接 hello 源码，Task 与 Rule 职责明确 | 主动构建执行、查询无 Hook、no-op Hook、after失败不继续 exec | 完整配置照抄通过；故意 after 抛错 exit1且不执行程序；清理/裸Ninja表只读核对 |
| dependencies | 模块 tgz、SPM本地来源分别是完整配置，use片段明确不是完整文件 | install/list/help；锁定版本与显式update；失败入口 | 私有模块惰性帮助、本地Git来源、普通install保锁和--update全部实际通过，无远端 |
| tools | 承接已安装Core与DemoRoot，复制完整generated；规则摘录明确为片段 | 查询48000000、真实C/SV、生成与完整构建区分，四标签及失败规则 | 实际生成与执行通过；补充检查四标签、显式inputs入plan及新输出、主动dtc不运行Hook。固定48MHz自检提示作者已补充，复读关闭 |
| ctest | 承接发行目录/CLI，单独工程、package.json、完整JS/C均明确 | 安装/list/plan、Native PASS、概要/详情/receipt与故意断言FAIL | 原样配置实际list/plan无build目录；Native1PASS，当前receipt与HELLO一致，故意失败exit1 |
| device-tools | ARM工具链/离线Python/前台TTY分别标明；完整来源及配置或已安装完整示例 | 封包CRC、BIN越界、帮助不连设备、实际端口和恢复边界 | 只读检查，未编ARM/封包或连接设备；源码示例与消费工程位置明确 |
| editor | VSIX和编辑器环境明确，完整settings JSON与命令 | 预期语言模式、补全/格式/诊断与已测/未测边界 | 未安装扩展/运行GUI；独立跳入时的ReleaseDir声明及shell guard已由作者补齐，复读关闭 |
| release | tgz/bundle用途与版本清楚，完整源码恢复命令标明不覆盖旧目录 | manifest核对、checkout、独立仓/封存边界 | 本次未再clone bundle/生成发行；恢复段已改独立mktemp并显式guard ReleaseDir，复读关闭 |

## 实际消费验证

`environment.json` 保存实际临时 consumer、prefix、独立 npm cache/user/global config、完整 PATH、Node路径及所读 Guide 指纹。仅使用 `release/final` 的封存 tgz，未更改封存件；临时工程位于 `/tmp/jmake-cross-guide-*`，不依赖源码父目录的 Node 解析。每条实际 argv/cwd/stdout/stderr/退出码在 commands.json 与对应日志中。

当前完整消费过程记录 **50条命令：45条exit0、5条exit1**。非零包括故意 after 失败、非法版本输入、改为49MHz后的示例固定自检（两次确认）和故意CTest断言失败；它们没有被当成成功运行。Hello、DTC原始48MHz、Task、本地安装/SPM与正常Native均按文档预期成功。

补充 DTC 验证使用公开 `render`：四标签产生 `&lt;&amp;|<&|12|`；动态 fs 读取的 clock.txt 由显式 `inputs` 声明，确实进入plan并更新生成内容。再把 beforeBuild/afterBuild 设为抛错，`jmake dtc --plan` 和主动 `jmake dtc` 都正常退出，验证它们没有隐式调用构建Hook。此补充用于核对已公开合同，不向Guide引入新API或产品标准。

原测试脚手架两处预期已纠正并如实留在 result.json：没有依据地要求CLI打印after原异常，以及把修改49MHz后示例自检的预期码误写成0。后一条原commands记录仍保留，随后按真实固定自检确认exit1。runner.log和continuation.log保留阶段过程，不能把脚手架断言失误写成产品失败。

CT证据为 ctest-summary.json、ctest-receipt.json、ctest-protocol-confirmation.json；普通报告仍在环境文件所指临时工程的本次resultDir，概要日志明确给出路径。本次正常运行1Case PASS，故意修改EXPECT为5后真实FAIL1。没有借用旧ELF或持久receipt签发运行。

需要重新执行时，先运行 run.py 创建全新消费过程，再仅运行一次 supplement.py 检查主动DTC和SPM锁更新。它们只使用本地封存包及新本地Git来源；不执行全产品套件或release生成。当前记录包含中途脚手架纠正，因此一次全新复跑的命令数不要求等于50。

## A–E结论与范围

- **A：** 未发现本次Guide例子阻断或违反产品合同的缺陷。静态核对十页，实际执行范围按上表，不能推定全部平台/操作通过。
- **B：** 初读导航与时钟自检提示已由作者修正并复读关闭。另外两条低风险前置说明已由作者处理并复读关闭：editor明确ReleaseDir及shell guard；release恢复段独立mktemp，不再依赖DemoRoot。当前没有剩余B项，本检查未修改正文。
- **C：** 封存Core的Task after失败人类CLI只显示“File graph or instance lifecycle failed”，原after消息不在stdout/stderr；执行门禁正确。Guide未承诺CLI必打印原异常，此为诊断粒度观察，不抬新产品门；公开BuildError.result是进一步编程式诊断入口。其余未执行操作明确留在静态核对范围。
- **D：** 未提出或实施新产品语义；协议、CLI、I023差异与当前角色确认合同不变。
- **E：** 没有设备/GUI动作。真实探针、串口控制线、MCU实机与人工编辑器目视仍未由本任务验证；UML/ARM/PTY/封存bundle恢复也未在本次小范围任务重跑。
