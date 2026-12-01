# 正式软件交付与总体验收

本页汇总当前正式实现，专项细节在[总矩阵](acceptance-matrix.md)和[完整发行独立报告](release-review.md)。Core及四内置、四独立Git工具、完整手册、源bundle/CLI/VSIX均已实际生成，不以P0原型代签。物理设备和真实私服E项按批准的环境边界单列。

## 实现与阶段门

| 范围 | 正式结果 |
| --- | --- |
| Core | Node24/TS ESM、单目录/-P、Project/Target/Profile/Rule/Task、公开Command、统一Ninja、原生runner/恢复/共锁、F01/F02/当前结果、JSON与输入/命令变化均实现；最终257项源码汇总exit0、0skip |
| C/Linux | GCC/C++/ARM、静动态库/ABI/Profile/depfile/rsp/编译数据库、首次生成头；实际Kbuild双Profile/共享符号/增量/失败/真实ko和ABI，独立10+7 |
| 安装/spm | 私有npm/Git/本地、递归必需依赖/父包拒绝、Installer串行/准备态、旧锁/递归/dev/保护与Lua差分，独立15及新增接缝 |
| DTC/受管保旧 | 同步注入API/ESM、四标签/metadata/debug/wrapper、Command/Rule共享所有权、C/H/SV、失败/中断，独立97项 |
| Firmware/PY/Console | 完整旧v0.2.0协议与生产Boot C互通、Linux pyOCD安全控制流/SDK/隔离Installer、前台PTY与监护恢复，独立83项 |
| CTest | 直接复制改造原实现，93文件/240声明完整映射，Native/Kernel/Driver/MCU/System/CTP3/GCOV/资源/报告/失败/清理保留，独立242项含真实UML |
| 编辑器 | 原VSIX不覆盖Lua，真实TextMate/TS/Prettier/42次DTC对照、独立解包与真实VSCode1.96 ExtensionHost五项通过 |
| 性能 | 真实cmlib core组件24目标/83原Case，主五轮与补五轮60构建，同GCC/有序argv/-j20；独立原始数据重算通过，无新增速度阈值 |

以上数量按批次归档，包含作者样本独立重跑，不能相加为不重复Case总数。各独立报告明确设计者、版本、原命令、退出、物理文件和分类。C类建议不抬门，D类I023空Case退出调整保留旧2→新4依据。

## 发行验证轨迹

Main已实际把Core装到新全局前缀，以空npm缓存从四独立Git bundle恢复精确提交，经install.modules/use/公开commands/Rule接同工程：DTC C/H/SV、真实Cortex-M4 ELF→objcopy BIN→APP头→LZ4包、pyOCD对实际ELF/BIN离线检查、裸Ninja、真实CTest CTP/当前receipt/JSON-JUnit-HTML/no-op/clean。独立Reviewer另用特殊字符前缀验同链，并真实调用已安装Linux helper产出.ko及spm Lua发行资源。没有物理设备动作或宿主insmod。

历史candidate001的九项发行正例与真实ExtensionHost通过后，又确认非法顶层JSON结果A，因此未最终放行。Core69df5c8已修复，Main19项相关回归、257全套及Reviewer原7变体全部通过；当前Core候选版本为0.1.0-dev.2。最终candidate002已单独重装：Core0.1.0-dev.2/452b310，manifest SHA256 4b24cad0274189e10e9753912e83bccab6751aa9d038df19bc30402c8b8e6491；Main完整组合1/1 exit0（11.53s），Reviewer10/10 exit0（33.09s）、0skip，并在真实安装件关闭三个JSON原例。无开放A/严重B，本地可验软件范围放行；001保留为已知缺陷历史。最终文档封装通过逐个bin/dist/native字节、runtime元数据及Git实现树比较继承该已验运行实现，凭证另存release/finalization.json。

两个完整离线HTML经实际Chromium读取：Core50正文/158链接、CTest33正文/100链接，零页面错误；新报告加入后继续重建。所有源码、各仓Git版本、npm锁、C资产、模板/测试夹具、黄金件、用户与开发文档和原始失败记录均在work及独立仓。

## 环境边界

真实探针/MCU/UART/USB/控制线、真实私服鉴权仍E/BLOCKED；人工键盘/主题目视未测。已尽力准备隔离kernel/BusyBox/rootfs、pyOCD SDK、真实VSCode/Xvfb，软件证据不代签物理设备。当前runner发行只实测Linux x86_64/glibc；性能只代表冻结Core ba50171与该真实组件，no-op/单源约慢47.8/18.1ms如实保留。

Git远端未创建且未push；本地tgz/bundle已满足本地交付，不将缺远端当作本地开发阻塞。CPU/仿真无项目额外上限，实测20逻辑CPU，Main统一协调资源。完整限制和I023兼容调整见仓库根KNOWN-LIMITATIONS.md与DECISION-LOG.md。
