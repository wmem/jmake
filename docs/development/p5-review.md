# G4 / P5 独立审阅

2026-12-02，Reviewer 独立 worktree `g1/review`。Core 已集成 `3b8a27e` / `5d2f15f`，`npm run build` exit 0。本报告仍为进行中；最终汇总以闭环证据为准。

独立包不 cherry-pick 到 Core：Firmware 初始 `feature/firmware f202bdf`，Console `feature/console 3ea9b6e`，pyOCD 初始 `main 78d63b6`，凭据修复 `55585a6`。源码仅阅读，原有作者测试在隔离 Git clone 中运行，避免覆盖包内证据。pyOCD 作者 Node 单测写死相对 Core 路径，在外部 clone 仅改测试入口为 `JMAKE_ROOT/bin/jmake.mjs`；初次布局错误原始日志保留，未归为产品缺陷。

可见任务指定模型为 gpt-6.1-sol/high；实际服务 tier 无法读回，记录 unknown，不声称已验证 Fast。无系统安装、真实设备、probe 枚举、flash、insmod 或 remote push。

## 独立用例与矩阵

正式入口 `node bin/jmake.mjs`。每个独立 fixture 使用带中文、空格、单引号、美元符号的临时工程，真实 `npm pack` tgz 或固定 commit 的 `git+file://` 进入 `.jmake/modules`，Ninja 使用 `-j4`。`tests/acceptance/p5-review.test.mjs` 不导入 Core 私有实现；普通 API 来自实际安装后的包。每个 fixture 保留临时工程、调用程序/argv/cwd/PID/起止时间、退出码/信号/stdout/stderr；黄金件、PTY 属性和恢复前后摘要另存 observations。

| 合同 | 独立检查 | 进展与边界 |
| --- | --- | --- |
| FW1 | 填运行头仅改变预留区，容量/对齐/坏数据拒绝，64 字节升级头/type_arg 偏移 40 | Git 安装 API 及损坏向量通过；C 对照另有隔离作者测试复跑 |
| FW2 | RAW/LZ4/外包固定字节、错误 type_arg/CRC/长度拒绝 | 独立 API 比较通过；只读固定 tag 解包后实际 Xmake 重生全部黄金件，逐文件 SHA256 相同 |
| FW3 | bsdiff 用独立 C bspatch 恢复，产品编码/长数据 | 自写 C 互通通过；作者原 C/Boot/NOR 模拟协议测试独立复跑通过，不冒充真板 |
| FW4 | Command 无隐式 Hook，失败保字节和 ns-mtime，公共 Rule 共享，in-place 合法/跨 owner 拒绝，中断恢复 | 发现恢复前取输入 A，待修复原例复验；共享必须声明同一公共 Rule，不把两个独立 producer 的拒绝列缺陷 |
| PY1 | BIN 合法端点/末字节/空文件，ELF32/64 大小端 PT_LOAD 物理地址/无加载/截断/长度 | 已通过，无效输入在导入 backend 前失败 |
| PY2 | 实际 worker 的独立 fake connector，原有 J-Link/retry/双进程锁回归，真实 SDK 接口静态导入 | 独立 fake/SDK 扩展待跑；原 Python 23 项已独立复跑通过 |
| PY3 | 操作身份/请求身份/状态、丢回执不能复用历史 PASS、前置 cache/connect/target 拒绝 | 发现一项 A、一项 B medium；修复后两个原独立反例通过。实际读回 fake 扩展待跑 |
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
| A / FW4 | in-place 压缩 afterPublish 挂起、CLI SIGKILL 后，下一 API 在 managed 恢复前 snapshot 未确认候选；成功重试得到三层36字节，而从 committed 输入应得到两层34字节 | corrected.log，corrected/firmware-inplace-recovery/observations.json，待产品修复 |
| C | 原 Firmware 作者 flow 用另一个 owner `initial-raw` 托管后试图交 API 改写，新 Core 正确拒绝。需明确 in-place 要求未受管文件或同 API owner，并调整过时测试 | 非阻断建议；自写未受管正例与跨 owner 负例已通过；不要求放宽 Core |
| D | 未要求新 Lua API兼容、Windows/WSL、任意其它 owner 输出改写、自动去重两个独立 producer | 不抬门 |
| E | 无真实 probe、UART/USB物理设备或其它在役生产版本黄金包 | 对应实机/版本矩阵 BLOCKED，不以 PTY、FakeConnector、当前 Boot 模拟结果代签 |

## 证据纪律

`initial.log` / `expanded.log` / `pty.log` 含开发 fixture 自身的 API拼写、build root、Python同名脚本遮蔽与 PTY主从 ioctl 使用错误；这些已修正，均不归产品缺陷，不计为 PASS。初始包内 Firmware 回归 11/12 的唯一失败是正确拒绝跨 owner 改写，不应撤销 Core 保护。每批最终重跑会单独记录计数，不能将先前通过数相加冒充更多独立验收。

P6 性能测量期间已按 Main 协调静默，停止新增编译、PTY高频与Python测试，仅整理源码和报告。之后继续待跑项及原反例复验。
