# preserveOnFailure 独立正式CLI审阅

公开Rule可显式preserveOnFailure:true；默认false保持F02作废未确认输出。Owner仅验收与证据，未修改产品。独立14个正式CLI fixture全部通过，0skip，证据evidence/g3-review/initial-preserve。

| 范围 | 独立断言 |
| --- | --- |
| 旧包保留/本次失败 | 非零、漏首/末输出、无效depfile后旧组bytes/mode/纳秒mtime完全恢复；消费者本轮未执行，失败实例artifacts为空，独立成功实例仍完成 |
| 首次/默认行为 | 首次失败恢复记录的不存在；显式false仍保留半成品直至恢复，在下一扫描前删除，未改变默认F02 |
| 代次/未来mtime | 失败保留的未来mtime不能令重试误no-op；原argv且移除always后下一请求仍真正执行，新payload生效 |
| 进程中断 | 依次SIGKILL主Node/Ninja/runner/writer，返回后writer消失，下一before扫描先见完整旧组，独立边mtime保持 |
| 确定性窗口 | 隔离LD_PRELOAD在backup半组、ready提交前、恢复第二文件前、确认后暂停；不改产品。前两阶段writer尚未启动；恢复再中断仍收敛；确认后保留新组，后续失败不让旧backup覆盖已确认新代 |

实现者补充的21项已在本工作树独立重跑全部通过（preserve-implementation-rerun.log），包括旧内部spec默认discard、混合历史不存在、旧导出Ninja未来mtime重试与只撤本组receipt。该21项不归为本Reviewer设计，和14项独立正式CLI fixture分列。当前未发现preserve范围未关闭A/B；最终Main目标仍须结合新producer校验复跑，并与FW4真实最终包场景联验。此测试证明通用受管输出与失败结果边界，不代签固件包协议或硬件。

051456f并行全回归首轮13/14，唯一失败是fixture要求被SIGKILL的主Node close事件当刻writer已不存在。这强于合同：主进程已被杀无法等待guardian，但guardian继续持有工程锁并收束后代。已改为立即发下一请求，在其锁内before检查旧writer不存在、整组已恢复；SIGINT返回前收束断言保持。原失败final-preserve保留，同目标修正后14/14通过，证据preserve-after-correction；不是产品修复或放宽下一扫描前收束保证。

最终051456f+ba50171（本地HEAD 3828106）再次独立重跑14正式CLI样本全PASS、0skip，证据closure-preserve；相关既有回归62项也全过，其中含实现者21个preserve窗口。旧字节有效与失败请求无角色两项同时成立，当前无preserve未关闭A/B，可放行通用能力。固件FW4真实格式/最终包仍由独立产品阶段另验，不能以本页代签。
