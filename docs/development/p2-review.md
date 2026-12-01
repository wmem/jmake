# G2 P2-C 独立审阅

审阅者延用 G1 独立工作树，仅写 p2/p3-review 测试、本页及 g2-review 证据，不修改产品。已完整读取 stages、p3、install、spm、core、p2-c、p3-spm。任务声明 gpt-6.1-sol/high，实际服务 tier 无回读，记 unknown。当前用户授权没有项目固定CPU/仿真上限；独立C样本顺序运行，各正式构建 `-j4`。

首六组已真实通过：C++静态/动态私链与编译接口隔离、Profile replace 保留工具链/依赖层、首次生成C/H与归档源增删、rsp与真实compile_commands及编译/链接参数分开失效、ABI显式负例与真实ARM ELF。日志 p2-fixture-fixed；初次 generated C 的 shell 引号错误属于fixture，已纠正并保留initial-p2原始失败，不算产品缺陷。

| 项 | 分类/状态 | 原合同、复现与影响 |
| --- | --- | --- |
| C1 toolchain语言参数漏ABI | A，已修复并独立复验 | stages P2-C/P2-X与p2-c承诺明显位宽冲突诊断。C++静库tc.cxxflags=-m32，app tc.flags=-m64；正式build --plan --json却exit0，dep实际命令含-m32而metadata ABI无bits。abi-language保留原失败。Main集成14509ed按实际源语言收集参数，同一第7项通过，独立C10项全过，见c-abi-fixed/p2-expanded。 |

已补接口only依赖仅向消费者传播、Profile deps replace排除旧分支、before准备后glob展开、同名及工程外源稳定对象映射、真实工具mtime变化和linkerScript只影响相应动作。p2-expanded.log共10PASS、0skip。c-preintegration是首次取Owner独立提交遇依赖冲突、未完成构建时对旧dist运行的记录，不作为修复后证据；后来合并Main完整目标后才生成c-abi-fixed。

## 最终独立结果

合并Main的14509ed C修复与2b4d518取消修复后，本地测试HEAD ee7dc16，`npm run build` exit0。`node --test --test-concurrency=1 tests/acceptance/p2-review.test.mjs` exit0，10 PASS、0 skip，证据final-c。C1原反例关闭，当前P2-C范围无未关闭A/B，可按批准合同放行。

Main随后追加Linux样本独立复跑：先读p2-linux公共API，再在此工作树运行实现者的 `tests/acceptance/p2-linux.test.mjs`，7 PASS、0 skip，证据linux-rerun。实际UML prepared release 6.8.12与host headers 7.0.0-44-generic，包含真实ko/ABI/modinfo/readelf/nm、双Profile、增量、MODPOST符号缺失与提供、SIGINT/私有scratch恢复。7项为实现者设计样本的独立重跑，不归为本Reviewer设计；不执行insmod、不触设备，不签收真实内核客体业务或P6整体兼容。Main已接受的Core clean保留私有M缓存边界按既有记录复核，没有擅加目录所有权新要求。

Core安装取消修复也触及共享锁，故独立重跑G1 SIGINT与恢复中再次中断2项，全过，证据p1-cancel-regression。真实硬件/私服不属于C仿真通过证明；后续产品按各自阶段另验。
