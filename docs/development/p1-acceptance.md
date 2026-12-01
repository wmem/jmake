# P1 Core 阶段验收

2026-12-02，Main 根据独立 Reviewer 的实测结论关闭 G0/G1。P1 按批准范围通过；P2–P6 与真实设备、客体测试业务和完整发行仍分别验收。后续使用库和插件若揭示 Core 缺陷，继续按同一合同修复。

## 可以通过正式入口做什么

工程用 Node 24 ESM 的唯一同目录配置声明文件规则、Target/Profile 和 Task。Core 已能完成两阶段实例选择与最终扫描、统一 Ninja 图、原生输出确认与恢复、工程锁、独立文件成功和生命周期状态、公共 Command 分派与当前请求结构化结果。查询不执行 Hook；独立裸 Ninja 只执行文件规则。编译动作不逐边启动 Node，也不默认以文件内容 hash 跟踪增量。

`npm run build` 编译 TypeScript 与原生 runner，`node bin/jmake.mjs --help` 打开入口。独立验收还实际 npm pack 后解包到隔离安装位置，调用包内 CLI 和版本 JSON，确认运行资源定位。

## 实际命令与证据

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| 独立 `node --test --test-concurrency=1 tests/acceptance/p1.test.mjs tests/acceptance/p1-native-deps.test.mjs` | 39/39 PASS，0 skip；进程、命令、退出码和mtime均保留 | evidence/g1-review/final-result.json、final-a6fb25c.log、final-a6fb25c/ |
| Main `npm run build && npm test` | 94/94 PASS、exit 0（当前还含首批 C/spm 自测，不替代这些阶段独立验收） | evidence/g1-review/main-all-integrated.log |
| 原生 C `cc -std=c11 -O2 -Wall -Wextra -Werror native/runner.c` | exit 0 | 提交 a6fb25c；图 Worker 的编译/故障证据 evidence/g1-graph/ |
| edoc validate / outline / build | exit 0，生成可打开 HTML | evidence/g0/edoc.log、docs/jmake-review.html |

独立用例覆盖配置定位、双入口与 CommonJS 边界、Profile 菱形去重、较旧输入集合增删、漏输出与漏/坏 depfile、独立失败分支、after失败/未知效果、Task两次请求、Command冲突/帮助/参数、历史与共享清理、竞争锁、裸图、SIGINT/SIGKILL及确认前后和恢复中再次中断。特殊路径包含空格、单引号、美元、Unicode、反斜杠及相邻空格/井号/冒号；真实 GCC 首编/no-op/改头均有结果。

## 审阅闭环与边界

独立审阅发现的三项 A 为未声明旁支读取、恢复晚于扫描、默认 clean 范围；两项 B 为 Ninja GCC parser 的单引号拆分和原生转义解析的反斜杠空格。原反例已全部修复并复验，当前无未关闭 P1 阻断。完整分类、提交与证据由 [Reviewer 记录](p1-review.md)维护。

未覆盖任意 Make depfile 方言、非 Linux 主机或整机掉电持久性；这些不是本阶段已证明的行为。真实 C/ARM 库、Kbuild ABI、复杂 npm/spm 差分、DTC/Firmware/CTest、设备与性能仍按各自任务书继续，不以 P1 通过替代。
