# 从构建产物到升级包、烧录与串口会话

**最终已确认**　jmake-firmware、jmake-pyocd、jmake-console 和 jmake-ctest 是四个新的独立 Git 工具，使用统一 install.modules/use/commands/Rule/API。旧 Xmake 仓库只作参考，不要求旧 Lua API/CLI/配置兼容。**Firmware 以原 x-firmware v0.2.0 全部功能和 Boot/APP 协议为首版基线**；pyOCD 首版仅 Linux，仍有 flash/verify/readback/reset/probes 与安全检查；Console 仅 Linux Raw。正式软件验收见[P5独立审阅](../development/p5-review.md)；旧工具机制证据不代替新工具回归，离线、PTY 或 C 黄金件结果也不代替实机。[决策](../plan/decisions.md)。

## 调用者拿到什么

当前模块接口由独立包手册和实际导出维护；主规范规定安全、文件和协议边界，不另设一套待批签名。模块只有显式准备业务资源时才导出 installers；单纯新增 Command 不会触发安装器。现场设备动作不进入普通文件 Rule。

| 模块 | 当前公开入口 | 当前手册 |
| --- | --- | --- |
| jmake-firmware | `makeUpgrade`、`makeDiff`、`fillRunHeader`、`writeProduct`、`inspect`，以及 `upgradeRule/diffRule/runHeaderRule/productRule` | {% reference project="jmake-firmware" id="jmake-firmware:use:index" label="Firmware 配置、API 与协议" /%} |
| jmake-pyocd | probes/flash/verify/readback/reset 命令与同包 API，Python worker 执行设备业务 | {% reference project="jmake-pyocd" id="jmake-pyocd:use:index" label="pyOCD 配置、API 与安全边界" /%} |
| jmake-console | `resolveSettings`、`openSession`，主动 `jmake console` | {% reference project="jmake-console" id="jmake-console:use:index" label="Console 配置、API 与终端恢复" /%} |

## Firmware：完整承接原工具功能与线格式

首版保留原 x-firmware v0.2.0 的 fill_run_header、make_upgrade、make_diff、write_product、encode/decode_header、encode/decode_product、compress_lz4、diff_bsdiff、inspect 以及外部所需 C 头、CRC、对齐和 LZ4 距离校验。新的 JS API 拼写可重新设计，但原 Boot/APP 字节协议与功能不可删减。文件生成通过公开 Rule 声明输入输出；Command/API 共用算法。KY3134 当前编入 Boot 需 64 字节升级头、type_arg 偏移 40；其它在役版本需样本验证，不得用未编入的旧 60 字节断言猜测默认。

| 验收 | 对照与通过条件 |
| --- | --- |
| FW1 运行头 | 在有预留区的 APP 原始镜像指定偏移/容量，验证 magic、little-endian uint32、头长、body CRC、版本、地址、identifier 与平台串；除预留区外逐字节不变。容量不足、截断、歧义时报错保旧 |
| FW2 升级与外包 | RAW、受限回溯距离的 LZ4、旧格式支持的外层头分别检查头部、payload 长度与 CRC、解压原文；拒绝错误 type_arg/嵌套/CRC。保留外层线格式，不据头名推定有新的加密算法 |
| FW3 差分与产品 | 两个带有效运行头的版本生成 bsdiff，以独立 C bspatch 还原目标，比较源/目的地址、版本、大小、CRC 和旧协议标准向量；产品键值编码逐字节比对 C 读取结果，测试越长/损坏数据 |
| FW4 文件安全 | 多 Profile 或两消费者无双生产者；注入生成失败/中断，旧有效交付物保持且本请求不签发。同目录临时产物检查后发布，结合 Core pending/恢复及 preserveOnFailure 保留最后有效发布件；正式故障注入已关闭 |

旧证据定位于 `../../xmake/x-firmware/addon/modules/{format,api,lz4,bsdiff,crc32}.lua`，尤其 fill_run_header、make_upgrade、make_diff、inspect；`tests/protocol_reference.c`、`tests/reference/bspatch.c`、`tests/{files,max_distance,protocol}.lua`、`tests/lz4_reference.py`。协议 CRC 是外部数据的一部分，与 Core 增量判定无关。

ky3134 的 `device/mcu/xmake.lua` 和 `deps/mcu_boot/xmake.lua` 选择 x-firmware 0.2.0。后者明确编入 `src/common/boot/boot.c`，其断言要求升级头固定部分 64 字节、type_arg 偏移 40；本机用 v0.2.0 头检查通过，用 v0.1.0 失败。旁边未列入该目标的 `src/common/protocol_check.c` 要求旧 60 字节，结果恰好相反。FW2 应以**实际参与构建的 Boot、固定 tag、产品黄金包**为准。不可用同目录的旧断言覆盖当前目标，也不能据此推定所有在役板都已升级；其他产品/旧板要另取生产版本对照。[四组 C 检查](../plan/research.md)

## pyocd 何时允许连接

jmake-pyocd 首版只支持 Linux，提供 jmake pyocd probes|flash|verify|readback|reset 及普通 API。设备动作只由显式命令/测试步骤触发；可以复用 Python worker 的真实地址预检、探针锁、读回、失败记录与取消。配置及 ELF/BIN 校验必须先于连接；Windows/WSL 后端不在本版交付范围。硬件验收仍需单独授权。

| 验收 | 样本与断言 |
| --- | --- |
| PY1 地址安全 | ELF 只取非空 PT_LOAD 的物理地址，BIN 显式地址；合法端点、空 BIN、整段越界/末字节越界、无可下载段。无效时连接次数为零 |
| PY2 探针与编程 | probes、零/多探针歧义、显式 ID/类型、同探针双请求互斥、允许的频率重试，sector erase 和保留未写区域等显式参数透明；J-Link 固件保护、供电控制及 reset 顺序留记录 |
| PY3 验证、读回及故障 | flash 可选实际 verify；独立读回按 attach、禁用内存和 ELF 缓存，不改变运行状态。逐段实读比较并保存数据、首个不符地址和每次尝试结果；取消/断连关闭会话释放锁，不能用 ELF 本身作为成功证据 |
| PY4 平台证据 | 注入连接器/离线 ELF 证明控制流；真实 OS、驱动、探针与目标逐项单列，实机留给另行批准的验收窗口 |

参照 ../../xmake/x-pyocd/addon/modules/runtime/worker.py 的 select_probe、probe_lock、load_image、verify_segments、execute 及 tests/test_worker.py。旧 worker 已有 flash/reset/probes/readback，独立 verify 命令执行读比，不复用旧文件冒充读回。新工具不迁移旧 PowerShell/WSL 后端。

## console 前台只面向 Linux raw

`jmake console` 在前台独占输入与串口，沿用 stdin/stdout，诊断到 stderr。用户按本地 Ctrl+C 时消费 0x03，之前的字节被发送，之后停止；从板端收到的 0x03、NUL、0xff、CR/LF 原样写出。非 TTY、缺 port、非法或系统不支持的 baud、未知选项先报错。明确双端所有权：保存终端属性，使用 try/finally 和外层取消收束，关闭串口及锁，恢复本地终端。支持的串口 8N1/流控和 DTR/RTS 应明确；默认不主动翻转控制线。旧实现退出时清 HUPCL/CRTSCTS，另有 keep_configuration 防止板端日志被串口 echo；当前配置和恢复策略以插件手册为准，前台 PTY、取消及监护恢复已有独立回归；物理串口仍 E。不可承诺被 SIGKILL 的单进程还能运行 finally，必要时由前台父进程保管终端快照。

工程可通过 Node 24 的 util.parseEnv 读工程自己的 .env，对外只给插件 port、baud。当前 CLI 显式值 > 工程对象求出的值 > 插件公开默认值；示例在工程对象内采用显式工程值 > 进程环境变量 > .env。port 缺失时报错，baud 默认 115200；空串、非十进制整数或不支持的速率不静默回退。文件可选，不自动向上查；只忽略 ENOENT，权限/字段值错误分别定位。Node parseEnv 对部分非赋值行宽容，若决定把这类行当语法错误，工程读取函数需另作校验；示例没有实现严格 dotenv 解析。不要提交包含本机路径或密钥的 .env，不将原文、完整环境或凭据写入帮助、图、报告；配置作者可以只读所需键。Core 不添加 dotenv 子系统。

| 验收 | 独立证据 |
| --- | --- |
| TTY1 参数 | 两工程不同 .env、进程与 CLI 覆盖、空/错值、缺 port、非 TTY，均按链定位；与 ctest 复用一个普通配置函数而无全局副作用 |
| TTY2 字节与退出 | 两组 PTY 双向喂任意字节；本地 Ctrl+C 与远端 0x03 分开，恢复两端约定属性并能再次打开 |
| TTY3 生命周期 | 真实前台进程组、外部 SIGINT/SIGTERM、拔端、异常和重复请求，收束无遗留 fd/子进程，SIGKILL 由监护路径单测；Windows/WSL 不列 console 发布门槛 |

旧参照为 `../../xmake/x-console/addon/modules/runtime/terminal.py` 的 serial_port、terminal 和 `tests/test_linux.py`。未把 Xmake transport 注册方式列作产品要求。
