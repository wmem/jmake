# P5 CTest 本地软件验收

2026-12-02，独立Reviewer3415855已合主仓7bd23f6。产品冻结于独立仓3f1ce463ba48cb9305edea1ff25717727381a9d9；完整参考手册与证据为docs-only提交1de6a2b；相对3f1ce46的src/assets/package/scripts差分为空，需以发行清单核对实际包提交。27页使用手册和可打开HTML均已归档，edoc validate/outline/read/build各exit0，文档测试5/5。

独立17个正式fixture、隔离clone完整npm test223项和同ref真UML矩阵2项，共242/242 PASS、0skip。build、公开类型、C runtime均exit0。17项为Reviewer设计，223+2为作者样本的独立重跑，不能混称242个独立设计。完整命令/状态/角色/资源见[CTest独立报告](ctest-review.md)，数据在evidence/g4-ctest-review。

| 验收 | 实际观察 |
| --- | --- |
| CT1 | 真实Native编译/CTP、参数/Fixture/筛选、GCOV配对与源映射；普通进程零退出无协议被拒绝 |
| CT2 | 实际6.8.12 ARCH=um kernel/modules、静态BusyBox与rootfs，真Kernel Case、错ID/缺MODPOST符号/启动失败与修复 |
| CT3 | 真UML Driver read/ioctl Case、模块符号顺序、公共@jmake/linux ko/symvers/abi与错误ABI负例 |
| CT4 | host模拟MCU真实固件CTP、断片/重连/超时/恢复、exclusive/owned/borrowed/lazy Board与ARM公共runtime编译；物理MCU E/BLOCKED |
| CT5 | System/Workflow/组合标准build、进程ready/日志/collector、非CTP公共角色、失败收集与LIFO清理、取消进程群收束 |
| CT6 | 混合7Case的JSON/JUnit/HTML计数和artifact、原始日志/receipt/GCOV，空选择与真实ERROR区分 |
| CT7 | 当前完整请求/文件/生命周期/角色门、双Profile/no-op、after失败、总体失败但good独立分支成功仍不签、缺/旧/错角色与普通direct API绕过阻断 |

复制基线为原cautest b9cce34，导入提交106f3f2；仅旧仓只读。93原文件blob与历史归档逐字节检查，240条原测试声明身份和当前验证引用完整：171 retained、48 adapted、5当前文档适配、15旧独立配置/CLI语法退役、1项编译行为由Core职责承担。完整逐项映射在独立包docs/development/jmake-assertion-map.json和jmake-test-inventory.json。旧语法退役符合移除Xmake/独立CLI/配置要求，未当作运行能力PASS计数。

B中等首因诊断问题已修：Project.afterBuild异常经bridge/provider进入最终报告的message与cause，不只留下通用buildfailed；两原组合反例闭环。空Case退出码单列D：旧真实CLI为2，新插件按I023采纳纯selection_error且零Case无基础设施故障时4，真实ERROR仍2。不得将它写为旧合同Case4或原A。

当前无未关闭A/B；C/D未抬额外门，真MCU E保持BLOCKED，软件范围放行。没有真实设备操作、宿主insmod、系统安装或远程发布。统一发行另需从独立Git bundle/新前缀实际消费，并随包交付完整C API、CTP3、结果/GCOV/Workflow和各场景手册。
