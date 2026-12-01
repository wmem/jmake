# P4 DTC 独立审阅

继G2后扩展Owner到p4-review/preserve-review测试、g3-review证据与本页。只经正式CLI或公开use API，旧xdtc只读clone到临时目录，等义Lua/JS字节差分不写旧源。模型声明gpt-6.1-sol/high，实际服务tier无可见回读，unknown。已读DTC规范、实现接口与旧template/generator/pattern/debug参照。

## 首轮差分与分类

| 项 | 分类/状态 | 原合同、实测与影响 |
| --- | --- | --- |
| D1 CRLF生成字节 | A，已修复并独立复验 | DTC04要求等义Lua/JS对CRLF/wrapper逐字节对照。同一CRLF wrapper旧生成器输出LF，新曾保留CRLF；initial-dtc及dtc-extended记录原差分。051456f按旧文件生成行为归一，原例与独立19项全过。 |
| D2 debug数据快照 | A，已修复并独立复验 | 旧debugDataOut在metadata name注入前截raw root，新曾含自动name；051456f恢复raw-before-name，真实旧Lua/JS原差分全等，见final-dtc。 |
| D3 debug匹配结构 | A，已修复并独立复验 | 旧debugMatchOut为每模板flat templatePath/matchedObjects，新曾包任务层；051456f恢复旧结构，原差分通过。 |
| D4 跨请求不同Profile生产者覆盖 | A，已修复并独立复验 | 不同data的gen:b曾在gen:a之后覆写同一路径。051456f以逻辑producerKey与持久所有权阻断；同owner源变化/配置演进、绝对相对等价路径与正常共享Rule演进正例均通过。 |
| D5 Rule选项丢失 | A，已修复并独立复验 | dtcRules的DataOptions.metadata=false曾只影响规划；051456f以effective config统一规划/key/runtime，两类选项都生成NO_METADATA，原反例通过。 |
| S1 捕获外部Task ctx绕过Hook递归限制 | A，已修复并独立复验 | before闭包调用捕获的外层Task ctx.build曾使普通/瞬时请求多跑Project生命周期；captured-context保留两失败。ba50171以实际异步执行域和原callee检查双守卫，覆盖请求/Hook/Installer/配置/规划；两原反例在closure-dtc通过。 |

首12项10过：同步include/普通import不并default/显式include仅并一次、活动引用、helper相对include、请求隔离、类型/环/TLA/无法序列化字段、直接render四标签/CRLF字节向量、特殊路径SV与可选wrapper。另两类fixture误预期已纠正：匹配但渲染空串的模板仍产生fragment分隔符；主动Command有持久所有权，清理所有Target后仍须保留，--all才删除。两者不报产品缺陷。

## DTC01–12最终覆盖映射

| 编号 | 独立观察 |
| --- | --- |
| DTC01/02 | 同步include、数组覆盖/null、类型错误、路径操作、循环、ESM/显式include、不可传递字段、作用域隔离 |
| DTC03/04 | 四标签/escape/raw/跨块/独占行/CRLF/opener/echo，真实旧Lua与等义JS直接render、生成器wrapper/debug字节和结构对照，D1–D3均闭环 |
| DTC05 | 严格enable===true、排序、metadata显式name/系统上下文、debug文件、重复输出 |
| DTC06/07 | 深层import、旧mtime模板集合增删、首次并行C/H真实编译、no-op/restat已通过；运行时新增module未在规划inputs中时发布前失败，补充显式inputs后成功 |
| DTC08 | busy data Worker SIGINT；已在header发布、C尚未替换时SIGKILL实际生成进程：消费者不放行，下一before扫描前两文件均作废，重建正确且独立边mtime保持；动态inputs与模板错误文件/第2行/节点诊断也通过 |
| DTC09 | query/plan无产物与Hook，主动Command无Hook，普通API evaluate/render |
| DTC10 | 双Profile共用单Rule、共享/历史clean、D4不同生产者跨请求负例 |
| DTC11/12 | 含空格/中文/引号/$的路径、SystemVerilog、wrapper出现、生成C/H与真实GCC消费 |

051456f在独立工作树c8d31ed编译exit0，DTC19/19、相关实现回归60/60全PASS；其后S1两个原反例失败，未以原样本通过代签。ba50171修复后的完整结果见末节。

同一逻辑producer的绝对/相对路径配置、Command→Target共享、拒绝foreign owner后的正常内容/配置演进均已通过。当前文件包含19项DTC独立fixture和2项Core接缝原反例；DTC五项与Core接缝分列。

## 最终独立结论

实现目标051456f+ba50171，本地测试HEAD 3828106。`npm run build` exit0；p4-review文件21 PASS（19 DTC + 2 Core接缝）、preserve-review文件14 PASS、相关既有回归62 PASS，合计97 PASS、0 FAIL、0 skip。closure-dtc/closure-preserve/closure-regression原始日志与逐fixture状态保留在evidence/g3-review。35项为本Reviewer独立正式CLI/API fixture；62项为默认图/兼容窗口、原DTC、producer、Command结果/重复选项、transient及模块单测的独立重跑，未冒称独立设计。

本次六项A均已对原反例闭环，无未关闭A/B；C/D未追加门槛，本地所需环境实测齐全，无E项阻塞。P4/DTC与通用preserve可按已批准范围放行。不签收固件包协议、Console/pyOCD设备操作、CTest、内核客体业务或正式发布；这些留各自阶段。

DTC12的单次增量观测另保留incremental-observation：显式生成后首次C构建145ms（2编译/1链接）、no-op123ms（0/0）、深层import更新213ms（2/1）、旧mtime模板成员添加205ms及删除173ms（均0/0）。原始command时间戳、纳秒mtime与实际C/H字节都保留；这只是该fixture一次墙钟观测，不是多轮性能基准或Xmake对比。
