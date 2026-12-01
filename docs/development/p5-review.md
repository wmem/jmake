# G4 / P5 独立审阅

2026-12-02，Reviewer 独立 worktree `g1/review`。Core 已集成 `3b8a27e` / `5d2f15f`，`npm run build` exit 0。本批软件范围可放行：24 个独立 fixture、59 项作者用例独立复跑，共 **83/83 PASS，0 fail，0 skip**。两项 A 与一项 B medium 均按原反例复验关闭；没有遗留 A/B。真实设备矩阵维持 E / BLOCKED。

独立包不 cherry-pick 到 Core：Firmware 初始 `feature/firmware f202bdf`，Console `feature/console 3ea9b6e`，pyOCD 初始 `main 78d63b6`，最终 Firmware `c0f079b2c7eb701e2ffb517b9120ac3495b2e3f0`，pyOCD 凭据修复 `55585a6b09ff00d4270b698da7e7cd669eb2597a`。源码仅阅读，原有作者测试在隔离 Git clone 中运行，避免覆盖包内证据。pyOCD 作者 Node 单测写死相对 Core 路径，在外部 clone 仅改测试入口为 `JMAKE_ROOT/bin/jmake.mjs`；初次布局错误原始日志保留，未归为产品缺陷。

可见任务指定模型为 gpt-6.1-sol/high；实际服务 tier 无法读回，记录 unknown，不声称已验证 Fast。无系统安装、真实设备、probe 枚举、flash、insmod 或 remote push。

## 独立用例与矩阵

正式入口 `node bin/jmake.mjs`。每个独立 fixture 使用带中文、空格、单引号、美元符号的临时工程，真实 `npm pack` tgz 或固定 commit 的 `git+file://` 进入 `.jmake/modules`，Ninja 使用 `-j4`。`tests/acceptance/p5-review.test.mjs` 不导入 Core 私有实现；普通 API 来自实际安装后的包。每个 fixture 保留临时工程、调用程序/argv/cwd/PID/起止时间、退出码/信号/stdout/stderr；黄金件、PTY 属性和恢复前后摘要另存 observations。

| 合同 | 独立检查 | 进展与边界 |
| --- | --- | --- |
| FW1 | 填运行头仅改变预留区，容量/对齐/坏数据拒绝，64 字节升级头/type_arg 偏移 40 | Git 安装 API 及损坏向量通过；C 对照另有隔离作者测试复跑 |
| FW2 | RAW/LZ4/外包固定字节、错误 type_arg/CRC/长度拒绝 | 独立 API 比较通过；只读固定 tag 解包后实际 Xmake 重生全部黄金件，逐文件 SHA256 相同 |
| FW3 | bsdiff 用独立 C bspatch 恢复，产品编码/长数据 | 自写 C 互通通过；作者原 C/Boot/NOR 模拟协议测试独立复跑通过，不冒充真板 |
| FW4 | Command 无隐式 Hook，失败保字节和 ns-mtime，公共 Rule 共享，in-place 合法/跨 owner 拒绝，中断恢复 | 恢复前取输入 A 已修复，原 SIGKILL 反例通过，重试产物正确为34字节；共享必须声明同一公共 Rule，不把两个独立 producer 的拒绝列缺陷 |
| PY1 | BIN 合法端点/末字节/空文件，ELF32/64 大小端 PT_LOAD 物理地址/无加载/截断/长度 | 已通过，无效输入在导入 backend 前失败 |
| PY2 | 实际 worker 的独立 fake connector，原有 J-Link/retry/双进程锁回归，真实 SDK 接口静态导入 | 独立 fake/SDK、真实显式 Installer 新项目环境均通过；原 Python 23 项已独立复跑通过 |
| PY3 | 操作身份/请求身份/状态、丢回执不能复用历史 PASS、前置 cache/connect/target 拒绝 | 发现一项 A、一项 B medium；修复后两个原独立反例通过。实际读回 fake 与 standalone 取消扩展通过 |
| PY4 | 不进行真实 probe 动作 | 实机 OS/驱动/探针/供电/flash/verify/readback/reset 为 E BLOCKED |
| TTY1 | tgz 安装、懒 settings、明确配置/CLI 覆盖/default、非法参数、帮助不运行 settings | 自写用例通过；两工程 .env 层级另由作者16项隔离复跑覆盖 |
| TTY2 | 自写双 PTY，远端全部256字节透明，本地 Ctrl+C 发送此前字节、消费本地03及之后字节 | 已通过；记录两端 termios 和前台 PGID |
| TTY3 | 独立 SIGINT/SIGTERM/Node/monitor/pump SIGKILL、断开、symlink alias锁、再打开 | 自写8种路径通过；真实串口驱动/电压为 E BLOCKED |
| Core 3b8a27e | preparing 状态外部 Command 拒绝而 Installer 内可 use；受管根/lock symlink不改外部文件 | 3/3 独立复跑通过，见 core-readiness-paths.log |

## A–E 分类

| 类别 | 证据和判断 | 状态 |
| --- | --- | --- |
| A / PY3 | 相同 request_id、`operation:reset,status:PASS` 被 `api.flash` 接受，造成与当前操作不符的成功回执 | `initial.log` 两个 Missing expected rejection 之一；`55585a6` 加 operation 检查，原例在 corrected.log PASS |
| B medium / PY3 | `probes` 接受退出0但 `status:FAIL` 的同请求回执 | initial.log；`55585a6` Python probes 成功明确 PASS，Node 全操作检查 PASS，原例 PASS |
| A / FW4 | in-place 压缩 afterPublish 挂起、CLI SIGKILL 后，下一 API 在 managed 恢复前 snapshot 未确认候选；成功重试得到三层36字节，而从 committed 输入应得到两层34字节 | corrected.log 原失败；`c0f079b` 修复为同工程锁内先空公开 managed 请求恢复，再 snapshot，final.log 与 final/firmware-inplace-recovery/observations.json 原例通过 |
| C | 原 Firmware 作者 flow 用另一个 owner `initial-raw` 托管后试图交 API 改写，新 Core 正确拒绝。README 已明确 in-place 要求未受管文件或同 API owner，过时作者测试改为准备未受管输入 | 已落实的非阻断改进；自写未受管正例与跨 owner 负例已通过；Core 保护保留 |
| D | 未要求新 Lua API兼容、Windows/WSL、任意其它 owner 输出改写、自动去重两个独立 producer | 不抬门 |
| E | 无真实 probe、UART/USB物理设备或其它在役生产版本黄金包 | 对应实机/版本矩阵 BLOCKED，不以 PTY、FakeConnector、当前 Boot 模拟结果代签 |

## 证据纪律

`initial.log` / `expanded.log` / `pty.log` 含开发 fixture 自身的 API拼写、build root、Python同名脚本遮蔽与 PTY主从 ioctl 使用错误；这些已修正，均不归产品缺陷，不计为 PASS。初始包内 Firmware 回归 11/12 的唯一失败是正确拒绝跨 owner 改写，不应撤销 Core 保护。最终计数只取下表对应最终运行，之前的探索/部分复验不重复相加。

P6 性能测量期间按 Main 协调静默，没有新增编译、PTY高频或Python测试；收到窗口释放消息后才运行最终复验。性能结果由另一阶段验收，本报告不代签。


## 最终命令和范围

| 运行 | 通过数 | 日志 |
| --- | --- | --- |
| `JMAKE_G4_EVIDENCE=evidence/g4-review/final node --test --test-concurrency=1 tests/acceptance/p5-review.test.mjs` | 24/24 | `evidence/g4-review/final.log` |
| 固件隔离 clone，c0f079b，`JMAKE_ROOT=<review> npm test` | 12/12 | `firmware-final-rerun.log` |
| Console 隔离 clone，3ea9b6e，`JMAKE_ROOT=<review> npm test` | 16/16 | `jmake-console-rerun.log` |
| pyOCD 隔离 clone，55585a6，`JMAKE_ROOT=<review> npm test` | Python23 + Node5 | `pyocd-final-rerun.log` |
| Core preparing/路径回归，正式CLI | 3/3 | `core-readiness-paths.log` |

全部83项零跳过。24项是 Reviewer 新设计的独立 fixture，另59项是作者用例由 Reviewer 在独立环境复跑，二者明确区分。包源码最终工作树均干净。最终包commit、环境/工具版本、nproc/affinity、模型可见性、测试计数与分类索引见 `evidence/g4-review/final-result.json`。原作者测试所附原始命令和PTY属性只取隔离复跑新增的日志后缀，保存于 `isolated-author-reruns/`，未把作者原有记录冒充独立证据。

真实显式 Installer 在新的临时工程通过标准 `install.pyocd` 创建独立 venv，使用现有 uv 缓存准备真实 pyOCD0.46.1，确认 sys.prefix 属于该工程，然后运行默认项目解释器的 `flash --check`；没有枚举或打开探针。另一个自写 fake Python 在同请求报告记录物理PASS后丢回执并拒绝SIGTERM，取消结果为 CANCELLED，worker和子进程均已停止，临时请求文件清空；不会将磁盘报告中的PASS转成API成功。

固件当前选定 Boot 的宿主/ARM布局、NOR适配器执行 Boot、C bspatch/liblz4/产品C读取等软件互通已有实际复跑。其范围是当前固定协议与选定源码，不能代替其它生产版本样本或设备实测。Console PTY恢复通过也不证明物理串口驱动和控制线电压。CTest、真实MCU操作、P6性能门与新发行脚本不属于本批结论。
