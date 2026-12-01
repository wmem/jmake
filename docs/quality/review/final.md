# 文档质量独立审阅

本轮文档整改通过独立审阅：新版 Hello 与 CTest Native 读者流程均成功，八类 Agent 任务均在两次文档跳转内定位当前 API、实际源码和准确测试；当前入口/API/链接没有开放 A 或严重 B。它是文档质量结论，沿用既有软件验收，不重签、重包或重跑产品257/发行10项。五份 edoc 指南已完整阅读；模型可见配置仍为gpt-6.1-sol/high，实际tier未知。

## 范围、版本与只读保护

基线Root614e473、CTest1de6a2b、FWc0f079b、PY55585a6、Console3ea9b6e。作者文档固定为Root797304a（包含453d7b0、526424a等修正）、CTest46d8bea、FW39d9adc、PY7764bdf、Console49e9c01。每份实际输入另有SHA，避免把后续收尾报告误认为已执行的同一份HTML。原始基线保护映射归档为baseline-protection.json。

`protect.mjs`独立核对封存release的63个文件和实现/元数据598个文件，首检与最终均PASS。`scope.py`逐仓从基线diff到当前HEAD及工作区，变化只在README/AGENTS、文档/预览、路由和文档检查；没有实现或发行变更。原evidence未被本次读者流程覆盖。P1/C/Linux/SPM/DTC五份旧接口正文归档后，仅增加历史标识和移动相对链接，独立规范化比对未删改原正文（interface-archive.json）。

## 首次使用者的实际流程

Hello从固定67d0c34 README首Shell fence原样抽取，以`bash -e -x`执行。它自行mktemp，建立个人prefix和空npm cache，安装封存dev.2 tgz；随后从已安装Core复制examples/hello，执行version/install/list/plan/build，实际程序输出hello并exit0。源码开发的npm ci/build已另列，不再作为首次使用前提。hello-input.sh、hello.stderr/stdout和hello-result.json记录原文、真实命令、退出及输入SHA。

Native从CTest46d8bea README抽取setup、JS、C和执行代码块，在另一新目录、新cache和独立本地prefix执行。全部退出0，list/plan后无build文件；math/add为一个PASS Case，总体SUCCESS。receipt的requestStatus/files/lifecycle均success，本次requestId为3e0b2676-6fa2-4ad1-829b-df393c6d08ed；protocolBuildId 9f01e577b41840d785835f91与真实HELLO一致。JSON/JUnit/HTML全部存在，原结果、当前receipt及命令在native/。它仅执行安全Native流程，不访问设备或启动UML。

## Agent八类任务与阅读量

Core任务同时覆盖TargetSpec/Rule、Registry注册与resolve、prepareGraph及多输出图测试，并补JSON顶层结果边界；C任务覆盖参数合并、Profile replace和语言ABI。其余任务分别定位SPM维护共锁、DTC debug/metadata、FW线格式/CRC、PY请求凭据、Console锁/恢复、CTest当前请求/after门禁。精确路径、源码/测试行段、全文SHA和实际摘录均在routes-result.json与routes-read.txt，不假称运行这些产品测试。

| 任务类 | 文档跳数 | 路由及当前参考的chars | 粗估token |
| --- | ---: | ---: | ---: |
| Core Target/Rule/Graph/JSON | 2 | 8655 | 2885 |
| C参数/Profile/ABI | 2 | 8001 | 2667 |
| SPM安装/维护 | 2 | 6322 | 2108 |
| DTC | 2 | 7671 | 2557 |
| Firmware | 2 | 2623 | 875 |
| pyOCD | 2 | 2758 | 920 |
| Console | 2 | 2737 | 913 |
| CTest | 2 | 4808 | 1603 |

chars按Unicode码点计，粗估采用ceil(chars/3)，不是实际tokenizer或模型用量。跳数从Root AGENTS起算：内置任务到routes再到reference；插件任务直接到包AGENTS，再到该包routes，届时已能定位API文档、源码和准确tests。深入理解/实现仍可能要继续读行为页，不能把“两跳定位”写成任何维护任务总共只需读两页。源码/测试实际截取行段另计，未将全文当作已读，也未隐去额外阅读。

基线固定九入口组合为17,091 chars；五仓Git跟踪的README及docs/src/native/assets/runtime/bin文本范围为757个文件、4,328,313 chars（排除二进制、生成HTML和evidence；范围不是所有Git文件）。两者仅是静态体积参照，不代表旧流程每任务都必读全库，没有速度倍数或实耗token节约结论。baseline-metrics.json保留逐文件计数与精确基线ref。

## 文档事实、语法与实际呈现

按edoc目录/文章/章节/语言四层读查，当前主线由用户目标组织：README的安装→预期结果→故障，Guide按构建/生成/测试/设备任务展开，reference维护签名，Spec维护行为，Development/Plan明确历史与证据。三个插件README和CTest场景说明保留前提、退出/恢复及真实未测范围，没有用缩短字数替代解释或删除旧功能。

独立`inspect.mjs`覆盖80份当前入口、Guide/Spec/reference/routing及包usage，362个本地链接目标均存在，90个JS/Shell代码块通过实际Node/Bash语法解析；解析不执行任意片段，也不代替API检查。公开API与types/registry/context/C参数合并/Linux选项/DTC求值、四插件实际源码逐项核对。初次草稿selection字段片段语法失败已改成完整export const ctest对象；其余草稿暂缺目标在固定版本已齐，不将写入中的中间状态误报产品故障。

新版HTML由独立Chromium153离线加载并实际点击每页去重链接。联合108页409链接，含19跨project的page/entity引用；独立CTest34/135、FW7/18、PY5/9、Console6/12，共160页访问、583链接，零页面异常/网络请求。引用目标必须在该HTML book中真实存在，entity还核对落地页与锚点；独立HTML没有跨Core缺内容按钮。五个输入HTML的SHA、全部目标与原始命令在browser-result.json。后续仅新增收尾报告再重建的预览须按其新SHA记录，不借本次数字签未知输入。

浏览器检查曾只覆盖page链接，后补entity覆盖时，初版脚本误以为URL仍保留entity ID；实际edoc会归一为目标page/anchor。修正检查脚本并保留browser-entity-harness原始失败后才得到上述完整PASS；不是产品缺陷，也没有把空执行或部分覆盖冒充最终成功。

## A–E分类与关闭情况

| 项 | 结论 |
| --- | --- |
| A：过期当前状态/API事实 | Q01–Q03已关闭。Spec/Plan/Development入口不再写正式CLI未验、编排待批准或P5/P6待门；删除入口中的过期256汇总，保留原阶段事实和P0原文。SPM/DTC/执行/FW用当前实现和正式证据说明，不把真实E机械改PASS |
| B：用户流程与导航 | Q04已由真实Hello/Native关闭。裸路径、错误editor路径、缺JSON/Graph实现定位和插件强制先读README的第三跳均已修；当前八类演练通过，无开放严重B |
| C：非阻断建议 | selection片段完整化、DTC将“动态文件读写”改为准确的“读取”已采纳；不以额外篇幅、页数、图表或新产品门作验收条件 |
| D：语义/新范围 | 没有提出或实现新产品需求。I023旧空Case退出2→新纯selection_error零Case且无其它故障时4的已批准差异仍明确；真实ERROR仍2，不改写成原工具本就4 |
| E：未测环境 | 继承真实MCU/probe/UART/USB/控制线、真实私服、其它宿主/生产版本和人工键盘/主题目视边界。本轮的离线浏览器与Native读者成功不替代这些环境 |

本轮没有设备动作、系统安装、旧源写入或push。软件和封存件继续使用原签收身份；本结论只批准当前文档整改质量，不新增发布权限。
