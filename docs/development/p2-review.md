# G2 P2-C 独立审阅

审阅者延用 G1 独立工作树，仅写 p2/p3-review 测试、本页及 g2-review 证据，不修改产品。已完整读取 stages、p3、install、spm、core、p2-c、p3-spm。任务声明 gpt-6.1-sol/high，实际服务 tier 无回读，记 unknown。当前用户授权没有项目固定CPU/仿真上限；独立C样本顺序运行，各正式构建 `-j4`。

首六组已真实通过：C++静态/动态私链与编译接口隔离、Profile replace 保留工具链/依赖层、首次生成C/H与归档源增删、rsp与真实compile_commands及编译/链接参数分开失效、ABI显式负例与真实ARM ELF。日志 p2-fixture-fixed；初次 generated C 的 shell 引号错误属于fixture，已纠正并保留initial-p2原始失败，不算产品缺陷。

| 项 | 分类/状态 | 原合同、复现与影响 |
| --- | --- | --- |
| C1 toolchain语言参数漏ABI | A，已修复并独立复验 | stages P2-C/P2-X与p2-c承诺明显位宽冲突诊断。C++静库tc.cxxflags=-m32，app tc.flags=-m64；正式build --plan --json却exit0，dep实际命令含-m32而metadata ABI无bits。abi-language保留原失败。Main集成14509ed按实际源语言收集参数，同一第7项通过，独立C10项全过，见c-abi-fixed/p2-expanded。 |

已补接口only依赖仅向消费者传播、Profile deps replace排除旧分支、before准备后glob展开、同名及工程外源稳定对象映射、真实工具mtime变化和linkerScript只影响相应动作。p2-expanded.log共10PASS、0skip。c-preintegration是首次取Owner独立提交遇依赖冲突、未完成构建时对旧dist运行的记录，不作为修复后证据；后来合并Main完整目标后才生成c-abi-fixed。

当前P2-C独立范围未发现未关闭A/B；P2-K不是本批任务范围。最终阶段结论等同目标完整回归后记录。
