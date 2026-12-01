# P4 DTC 独立审阅

继G2后扩展Owner到p4-review/preserve-review测试、g3-review证据与本页。只经正式CLI或公开use API，旧xdtc只读clone到临时目录，等义Lua/JS字节差分不写旧源。模型声明gpt-6.1-sol/high，实际服务tier无可见回读，unknown。已读DTC规范、实现接口与旧template/generator/pattern/debug参照。

## 首轮差分与分类

| 项 | 分类/状态 | 原合同、实测与影响 |
| --- | --- | --- |
| D1 CRLF生成字节 | A，Main确认并修复中 | DTC04要求等义Lua/JS对CRLF/wrapper逐字节对照。同一CRLF wrapper旧生成器输出LF，新保留CRLF；initial-dtc及dtc-extended/generator-legacy记录旧输出与新配置。直接render的CRLF/四标签等义向量通过，偏差在文件生成入口。 |
| D2 debug数据快照 | A，Main确认并修复中 | 旧debug文档与实测明确debugDataOut在metadata name注入前截取raw root；新文件含自动root/a/disabled.name。旧/新JSON均保留于generator-legacy/fixture/observed。 |
| D3 debug匹配结构 | A，Main确认并修复中 | 旧debugMatchOut为每模板flat templatePath/matchedObjects，新为每任务index/output/templates/debug包装。规范以旧debug_output为观察参照；Main确认保留旧观察语义，不是命名美化建议。 |
| D4 跨请求不同Profile生产者覆盖 | A，待修复 | 规范规定跨Profile共享只允许同一生产者。先build gen:a生成A，再单独build gen:b（不同data、同out）exit0并改为B；dtc-conflict保留B实际内容。同期选双Profile会在图内重复生产者校验失败，顺序请求没有持久冲突保护。 |
| D5 Rule选项丢失 | A，Main确认并修复中 | 公共dtcRules接受DataOptions.metadata=false，规划按false渲染，但runtime只序列化原config又默认true。正式CLI同图对照产物分别root/NO_METADATA；metadata-option保留原反例。Main已将effective config统一用于规划/producerKey/runtime，待提交后复验。 |

首12项10过：同步include/普通import不并default/显式include仅并一次、活动引用、helper相对include、请求隔离、类型/环/TLA/无法序列化字段、直接render四标签/CRLF字节向量、特殊路径SV与可选wrapper。另两类fixture误预期已纠正：匹配但渲染空串的模板仍产生fragment分隔符；主动Command有持久所有权，清理所有Target后仍须保留，--all才删除。两者不报产品缺陷。

## DTC01–12覆盖映射（进行中）

| 编号 | 独立观察 |
| --- | --- |
| DTC01/02 | 同步include、数组覆盖/null、类型错误、路径操作、循环、ESM/显式include、不可传递字段、作用域隔离 |
| DTC03/04 | 四标签/escape/raw/跨块/独占行/CRLF/opener/echo，真实旧Lua与等义JS直接render向量；生成器wrapper/debug差分尚有D1–D3 |
| DTC05 | 严格enable===true、排序、metadata显式name/系统上下文、debug文件、重复输出 |
| DTC06/07 | 深层import、旧mtime模板集合增删、首次并行C/H真实编译、no-op/restat已通过；运行时新增module未在规划inputs中时发布前失败，补充显式inputs后成功 |
| DTC08 | busy data Worker SIGINT；已在header发布、C尚未替换时SIGKILL实际生成进程：消费者不放行，下一before扫描前两文件均作废，重建正确且独立边mtime保持；动态inputs与模板错误文件/第2行/节点诊断也通过 |
| DTC09 | query/plan无产物与Hook，主动Command无Hook，普通API evaluate/render |
| DTC10 | 双Profile共用单Rule、共享/历史clean、D4不同生产者跨请求负例 |
| DTC11/12 | 含空格/中文/引号/$的路径、SystemVerilog、wrapper出现、生成C/H与真实GCC消费 |

本页为进行中审阅，尚未签P4。

另补同一逻辑producer的绝对/相对路径配置：Command先生成、Target再消费，内容和mtime保持，共享清理保护通过。D4负例也添加正向边界：被拒绝的不同owner不能污染所有权；同owner源内容更新、同owner配置演进仍须允许。含D5共19项独立入口，待Main修复提交后全量复验。
