# Jmake 开发状态

更新：2026-12-02。本会话为唯一 Main；正式开发已获授权，父目录/旧工具/真实源工程保持只读。当前 G0/G1、P2、P3 受控环境、P4 与通用失败保旧已通过独立阶段审阅；P5 Firmware/Console/pyOCD软件范围独立83/83通过，CTest独立242/242也已放行，JS编辑器引擎/VSIX已交付，正在完成P6统一发行独立审阅；性能测量已完成。

## 环境与资源策略

可见 turn_context 为 gpt-6.1-sol / high；Main及三个既有子Agent保持该配置。service tier无回读，用户已配置Fast，记录unknown而不修改Gateway。当前danger-full-access/never，可直接执行本地命令。Node24.15.0、npm11.12.1、Ninja1.11.1、GCC13.3.0、Linux x86_64。

用户最新授权覆盖旧限制：CPU和仿真均无项目额外上限。nproc/affinity实际20逻辑CPU（10物理核），允许全用；Main按内存/磁盘/输出隔离协调，避免多个Worker各自同时占满。性能测量独占-j20窗口，其余包轻量单测顺序运行；无固定仿真数量限制。未授权远程push、真实设备刷写/复位、宿主insmod或系统级包安装。

## 当前任务轨迹

| ID | Owner / 仓库或工作树 | 当前提交/证据 | 下一动作 |
| --- | --- | --- | --- |
| G0-BASE / G1-CORE | Main / master | 初始2f680a2；独立P1 39/39，docs/development/p1-acceptance.md | 保持集成与发行回归 |
| G2-C / G2-LINUX | cli、graph 已交付 / Core | C独立10、Linux独立重跑7，p2-review.md；真实6.8.12 UML和7.0.0-44目标ko | P6统一消费 |
| G3-MODULES/SPM | Main / master | 独立15与取消2 PASS；3b8a27e新增准备态隔离/安装路径保护5 PASS | 本批新增接缝独立3/3复验；私服鉴权E |
| G3-DTC/PRESERVE | Main、graph / Core | Reviewer03f102c已合5d2f15f；独立35+既有62=97 PASS、六A关闭 | 正式手册与发行消费 |
| G4-FW | cli已交付 / packages/jmake-firmware | main c0f079b / tag v0.1.0-dev.1；黄金件/真实Boot C互通，作者12项 | 独立软件范围已通过，设备/其它生产版本E |
| G4-TTY | cli已交付 / packages/jmake-console | main 3ea9b6e / tag v0.1.0-dev.1；作者PTY16+Git消费1 | 独立软件范围已通过；真实UART E |
| G4-PY | Main / packages/jmake-pyocd | main55585a6；Python23+Node5，实际pyOCD0.46.1隔离Installer和offline check | 独立软件范围已通过；真实探针E |
| G4-CTEST | /root/graph / packages/jmake-ctest feature/jmake | 产品3f1ce46冻结；独立17+223回归+真UML矩阵2=242/242，Reviewer3415855已合7bd23f6 | 软件范围放行，docs-only1de6a2b已交27页完整手册/已归档HTML，产品src/assets差分为空；实机MCU E |
| G5-PERF | /root/cli / .worktrees/performance g5/performance | 真实cmlib fc509b7 core组件快照18库实现+24原测试，固定Cautest runtime | 完成主五轮+补五轮，60构建/24目标83Case；e977be3已合b2faf79，待完整发行独立审阅 |
| G4/G5-REVIEW | /root/review / .worktrees/review g1/review | 既有P1/P2/P3/P4各批均已分类归档 | FW/PY/TTY及新接缝83/83已合069fb7c；CTest242已放行；现完整发行/性能/VSIX独立审阅 |
| G5-EDITOR | /root/cli / .worktrees/editor g5/editor | 只读旧vs-xtpl，JS独立扩展不覆盖Lua | a991481已合主仓，9引擎/42字节对照/独立VSIX解包通过；最终独立审阅中，实际私有VSCode1.96 ExtensionHost5项通过；人工键盘/主题未测 |
| G5-INTEGRATION | Main / master | 正式examples/CLI回归、手册与统一打包在实施 | 等各包门关闭后生成发行/源bundle/总矩阵/HTML/handoff |

## 真实客体与环境边界

scripts/prepare-guest.sh从批准Ubuntu/BusyBox树只读archive，隔离构建ARCH=um kernel、modules/Module.symvers和静态BusyBox。实际kernel.release为6.8.12，不能叫Ubuntu -138 ABI。scripts/guest-smoke.sh真实rootfs启动关机exit0。CTest已进一步真实Kernel Case PASS→assert FAIL→修复PASS、Driver insmod/read/ioctl两Case及错误ABI/缺符号拒绝，证据在独立包evidence/jmake/uml；不是仅defconfig或源码存在证明。

真实私有npm/Git鉴权无凭据、MCU/探针/UART无设备与操作授权，分别E/BLOCKED；模拟/PTY与真UML分开记。允许的准备、软件安装隔离环境及其它模块不受其阻塞。当前无远程发行，四个包各自独立本地Git和版本，不能将其提交cherry-pick到Core。

## 恢复入口

先读本文件和DECISION-LOG.md，再看各工作树git status/log及Agent消息；不要重新派发已在执行的任务。Core npm run build / npm test；包内npm test；研究HTML入口research/product-review/render.sh。所有局部失败证据保留，阶段PASS以独立报告为准，P5/P6整体尚未签收。

最终汇总检查点：Main完整npm test已256/256、0skip、exit0（132.54s），evidence/g5-release/core-final.log；五包/bundle/VSIX初次打包exit0，首次消费组合捕获并修正示例ELF下载段布局，真实ELF/BIN续验exit0；初始失败与manifest留存，完整新候选消费重跑待包内手册docs-only提交后执行。Reviewer已进入最终发行/性能/VSIX审阅，不能在其结束前将整体门写PASS。

收敛版本：Core0.1.0-dev.2（69df5c8修复顶层function/Symbol/toJSON无JSON表示时裸undefined），Main最终257/257、0skip、exit0（134.19s）；Reviewer19相关CLI+原7变体通过，准备candidate002全10发行复验。candidate001有A已退为历史证据，不能作为最终无缺陷交付。真实VSCode/Xvfb已在.cache隔离准备并通过作者/独立EH五检查，原VSIX不变，仅人工键盘/主题未测。
