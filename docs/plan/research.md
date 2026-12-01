# 验证与研究记录：能复现的机制与尚不能下的结论

**已批准**　沿用 D01–D10、F01/F05 与 P0 的基线；本轮的最新产品边界见[修订对照](decisions.md)。**本次已验证**　下列记录来自 2026-12-01 的 10900k（hostname z490），工作树为 `/home/mem/work/project/common/tools/jmake/work`。**建议等待批准**　各实验支持的取舍见决策页。**未验证**　新产品 CLI、插件实现、硬件、内核启动及发布指标。此页只报告机制与源码预检；[P0 证据](evidence.md)保留原报告的统计口径。

## 复跑环境

Node v24.15.0、Python 3.12.3、GCC 13.3.0、GNU Make 4.3、Git 2.43.0，宿主 Linux 7.0.0-44-generic x86_64。以下命令均在 work 根，顺序运行。样本在 `research/product-review/`，写入私有临时目录、退出后清除。版本快照为旧 DTC 8332387、xdtc 61e3484、x-console ab19216、x-firmware 69f8437、x-pyocd 4ce9fc1、cautest b9cce34、xspm b58eb97。真实源路径是预检输入，不能将这些脚本当成可移植的产品测试套件。

```sh
node research/product-review/config.mjs
node research/product-review/dtc.mjs
node research/product-review/receipt.mjs
python3 -B ../../xmake/x-console/tests/test_linux.py -v
python3 -B research/product-review/tty.py
sh research/product-review/kernel.sh
sh research/product-review/busybox.sh
sh research/product-review/firmware.sh
python3 -B research/product-review/offline.py
```

| 实验与状态 | 实际输入、产物及观察 | 不覆盖什么 |
| --- | --- | --- |
| R1　配置引导 PASS（机制） | 临时工程静态 import 不存在的包，实际 ERR_MODULE_NOT_FOUND；同一份普通对象配置在缺包时可读，放入本地模块后才将 jobs 工厂传给 handler，返回 math。保留命令、两插件、Task 三种冲突均被样本检测；Node parseEnv 的字段叠加符合示例。退出 0 | 本地文件是合成描述符，未运行 Jmake、npm、Git 安装或正式 CLI。旧 P0.4 才有 npm/Git 安装方面的样本 |
| R2　DTC 同步子集 PASS，完整普通 JS PARTIAL | 新 Worker 的 globalThis 注入、require(esm) 和局部注册解析钩子，执行真实 .mjs 并调用旧 mergeInto 及五个真实 get/remove/replace/update/updateRoot 函数。活动引用可见后续更新，数组整体替换、零索引读、缺字段错误、缺路径 remove、嵌套 replace 均按预期。跨目录普通 import 的 helper 内同步 include，相对真实发起者解析；一次记录 root、lib、child、pure 共四文件。import-only 默认导出未并入，重复 include 副作用一次，父 default 最后并入。改深层 child 后新 Worker 读新值，主进程无注入；环路径与类型错误命中。退出 0 | 未穷尽数据操作的所有边界，也未覆盖模板、TS、条件 exports、路径别名或任意动态读取。入口追加 ?r=2 的负例仍读旧叶值；import 与 include 混用时副作用提前一次；传递顶层 await 实际 ERR_REQUIRE_ASYNC_MODULE。函数值 structuredClone 实际 DataCloneError，均为限制的正面证据 |
| R3　CTest 旧 receipt 反例 PASS | 调用旧 dist/artifacts/index.js 的真实 resolveArtifact，临时旧文件 old.elf 与历史 ID previous 被接受；缺 protocolBuildId、上下文 release/debug 不合、缺 bin 角色分别拒绝。退出 0 | 文件内容只是三个测试字节，未编译/运行 ELF；未实现新 BuildProvider、未执行 CTP。需要本请求成功证明的原因可在该样本直接复查 |
| R4　Linux PTY PASS，正式控制台 PARTIAL | 旧 test_linux.py 六项通过（0.238 s），包括双 PTY、本地 0x03 截断、恢复、非 TTY、错误 baud、keep_configuration；控制线断言采用 mock。补充双 PTY 实际收到板侧 00 ff 03 0a 原始字节，对真实 Python 子进程发 SIGINT，returncode=-2，退出后两端 termios 符合预期。两条测试命令均退出 0 | 通过继承 fd 测了 TTY 和信号，不含新 CLI 控制终端进程组、实际串口、控制线电平、SIGKILL 监护恢复 |
| R5　Linux 预检 PASS，外部模块与 UML PARTIAL | kernel.sh 对干净源进行 git 状态、文件与两个小型 O= 配置检查，旧 inspectUmlPrerequisites 用真实两个路径返回 ok:true。x86_64/um defconfig 均成功，kernelversion 6.8.12，临时 O= 合计 2.0 MiB。退出 0 | 旧 preflight 只查文件；没有编 .ko、制作发行配置/符号表、启动 UML 或跑客体 Case。缺匹配 -138 准备树，目前精确外部 ABI 门 BLOCKED；.157 精确门亦 BLOCKED |
| R6　BusyBox 配置 PASS，客体 PARTIAL | busybox.sh 从本地 Git HEAD 解包至临时副本，defconfig 成功、静态开关默认关闭；gcc -static 生成一个最小静态 x86-64 程序。整个临时目录 36 MiB，退出 0 | 静态可链接不等于该版本 BusyBox 已静态编译；未生成新 busybox、rootfs、guest agent 或客体结果 |
| R7　固件版本对照 PASS，已部署字节 PARTIAL | GCC -std=c11 -fsyntax-only 对真实 Boot 生产源、旧独立检查各配两组公开头。boot.c 配 v0.2.0 返回 0，配 v0.1.0 返回 1；protocol_check.c 配 v0.1.0 返回 0，配 v0.2.0 返回 1。当前 HEAD 的公开头与 v0.2.0 无差异，生产源要求固定 64 字节、type_arg 偏移 40。脚本验证这四个预期，退出 0 | 使用宿主 GCC 只检查 C 布局和源码，不代表 ARM 产物已构建、升级包已生成或某块板上的 Boot 已核实 |
| R8　旧设备/会话的离线合同 PASS | 真实旧 Python worker 在 FakeConnector 下运行 test_worker.py（20/20），包括跨进程探针锁、越界前阻断、模拟编程/实读不一致、J-Link 固件保护与频率回退。旧 CTP 会话用 ScriptedTransport 运行 test/session.test.js（7/7），含 Case/参数筛选、超时关闭且不发 CANCEL、结构化断言、fixture 失败不伪造 Case、拒绝归属错误的日志。均退出 0 | Python 报告里的 TEST-PROBE 是注入对象，传输字节是脚本输入；没有物理探针、串口、真实烧写或 CTest 产品集成 |

内核与版本决策的原始定位见[专项调查](kernel.md)。可追加以下只读检查。find 的搜索边界不覆盖机器上任意挂载或压缩包；历史证据中的路径不等于当前可用树。

```sh
find /home/mem /tmp /opt /usr/src -type f -name kernel.release -print0 2>/dev/null |
  xargs -0 -r awk '{print $0,FILENAME}'
strings /home/mem/work/project/kunyi/ky3134-v01/driver/ky3134/ky3134.ko | rg '^vermagic='
rg --no-ignore -n 'ubuntu-kernel-src-6\.8\.0-138|busybox-1\.38\.0' \
  /home/mem/work/project/kunyi/ky3134-v01/driver/cmoe/src/cmlib/test/config
```

## 如何解释旧代码与正式验收

firmware 另做了 R7 的真实 C 头交叉检查，pyocd 和 CTP 会话另做了 R8 的离线行为对照；本轮未运行真设备或封包用例；不能将清单改为测试通过。CTest 工作流、协议和内核/BusyBox 构建引用做了只读核对，源码里设为可用的路径只证明有人依赖，不证明已部署哪一内核。P2 通用 depfile 特殊文件名、P3 完整旧 spm/复杂 npm 依赖以及 P1 中断收束等仍需正式入口回归。用户产品涉及的运行镜像字节、真实设备、UML 与性能，分别按[阶段任务书](stages.md)保留独立退出门。

## 文档、示例与离线阅读检查

从 work 根运行下列命令。render.sh 将本次的 edoc 源与配置镜像到私有临时目录，在那里依次运行 edoc validate、outline 和 build，再将单文件 HTML 写到 docs/jmake-review.html；上一版 output 仍可单独查阅。浏览器脚本使用本机已安装的 Chromium/Playwright。

```sh
python3 -B research/product-review/examples.py
sh research/product-review/render.sh
node research/product-review/browser.mjs
```

edoc 3.1.1 / IR 2.0 检出 24 篇正文依赖、4 个实体，outline 和 HTML build 退出 0。浏览器逐页核对题名、按正文链接实际跳转并核对目标来源，检查模板四种标签及 wrapper 占位原样显示；Chromium 153.0.8010.12 未报告页面异常。示例检查分开运行 JS/shell 语法校验与实际的小 C hello；从文中取出完整工程样例，验证缺插件时仍能导入、模拟工厂返回预期 Job、进程环境覆盖临时 .env。正文内部链接均可定位。这些证据不包含正式 Jmake CLI 的执行结果。
