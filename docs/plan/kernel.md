# 内核版本：实际目标外部模块与 UML/CTest

**历史专项决策与准备计划。** 用户已取消把 Linux 6.6.157 作为强制精确版本门；P2 按实际目标架构/flavour/release/config/符号表验外部 Kbuild，CTest 使用 Ubuntu 6.8/BusyBox 1.38.0 UML。研究阶段只确认源码和基本配置，后续真实模块/ABI/客体软件结果见[两线内核与模块记录](../development/p2-linux.md)和[CTest 验收](../development/p5-ctest-acceptance.md)。本页保留当时的前提和检查计划，不以旧“仍未验证”代表当前进度；旧 .157 BLOCKED 也不回写成 PASS。

| 对象 | 源码/产物真正的用途 | 需要的验收证据 |
| --- | --- | --- |
| @jmake/linux 外部模块 | 对所选目标内核的已准备 headers 或 O= 树，以 M= 固定实例目录调用 Kbuild、MODPOST。普通外部模块不需要 BusyBox | 目标 release/arch/flavour/config、generated headers 与同源 Module.symvers；生成及既有 Kbuild、两个 Profile 的 .ko/vermagic、提供/缺失符号、增删与 no-op、源树无污染、外层并行内层 -j1 |
| CTest UML 客体 | 用 Linux 源的 ARCH=um、独立 O=、测试片段生成用户态 linux 可执行文件；客体模块必须针对该 UML 树。BusyBox 静态程序进入 initramfs，提供 sh/mount/insmod 等。guest agent 和驱动用户态程序通过约定 endpoint 运行 Case | 保存 kernel/.config、linux、guest Module.symvers、busybox、rootfs.cpio、启动/握手、Kernel Case、Driver ABI Case、清理和复跑；模拟或只编模块不能签收 |
| 宿主系统 | uname -r 是运行 Node、编译器、UML 进程的宿主。/lib/modules/<release>/build 仅与对应宿主模块相配 | 记录权限、工具链/ptrace 与 UML 运行环境。宿主 headers 不能为上述两个目标代签，不在宿主 insmod |

## 哪些工程真的引用这些源码

1. `/home/mem/work/project/kunyi/ky3134-v01/driver/cmoe/src/cmlib/test/config/kernel-unit.mjs` 把两个默认值分别设为 `/mnt/wsl/share/src/linux/ubuntu/ubuntu-kernel-src-6.8.0-138`、`/mnt/wsl/share/src/busybox/busybox-1.38.0`，可由 CAUTEST_KERNEL_SOURCE/CAUTEST_BUSYBOX_SOURCE 覆盖。kernelUnitJob 与 kernelTestEnvironment 被同项目 `test/unit/kernel/cautest.mjs`、`test/unit/base/cautest.mjs`、`test/integration/user/cautest.mjs` 等实际导入。它证明这组**客体**版本有消费者，不证明这台机器已用该绝对路径运行成功。
2. ky3134 驱动 `driver/ky3134/tests/config/environment.mjs` 要求显式环境，arch=um，叠加 uml.config/可选 lockdep。其产品 `Makefile` 使用可覆盖的 PATH_KERNEL，默认 /lib/modules/$(uname -r)/build，外部模块命令使用 M=；在场的 ky3134.ko 的 vermagic 为 5.15.222-gfe4300732b32 mod_unload。同目录两项 kernel-compile.sh 说明为 5.15 源/输出编单个 .o。以上均不能推出生产 .ko 的发行 ABI 固定为 -138。
3. 旧 cautest `examples/xmake/kernel-driver/environment.mjs` 和 `test/integration/xmake-uml-smoke.mjs` 参数化 KERNEL_SRC/BUSYBOX_SRC，`src/jobs/kernel.ts` 构建 linux/modules，`src/uml/runtime.ts` 构建静态 BusyBox、rootfs 及 UML 进程，`src/jobs/driver.ts` 组装多模块和 guest ABI 程序。`docs/tests/evidence/round3-verification-context-20260923.json` 另记 Debian 机器、外部 headers 6.12.96、BusyBox 1.36.1、当时 6.6.157 缺 flex 且 UML 退出 77；不能移作 10900k 的数据。

## 10900k 本地盘点及准备成本

以下盘点是正式开发启动前的历史状态。当前Main已在隔离Git archive副本实际构建release=6.8.12的ARCH=um kernel/modules/Module.symvers、静态BusyBox和rootfs，并真实启动；CTest Kernel Case与Driver read/ioctl及负例另有实际运行。当前配置/来源见evidence/kernel-prep，独立结论见[阶段记录](../development/index.mdoc)，不把下面历史“尚缺”列当成现在未完成。

| 项目 | 实际观察 | 到验收尚缺 |
| --- | --- | --- |
| Ubuntu 源 | `/home/mem/work/src/linux/ubuntu/ubuntu-kernel-src-6.8.0-138`，干净本地快照 `90712410ee81b39c3aae7f6ff140d15b22441876`；debian.master/changelog 为 noble 6.8.0-138.138，Makefile/kernelversion 为 6.8.12。不是已经测得的 kernel.release | 含 include/linux/module.h、arch/um/Kconfig、debian.master/config/annotations；无 .config、generated/autoconf.h、config/auto.conf、kernel.release、Module.symvers、linux 或 vmlinux。annotations 是发行配置来源，并非已生成的 flavour .config |
| 独立配置 | 临时 x86_64、um defconfig 大小各 141000、43167 字节，两者 kernelversion 同为 6.8.12；临时 O= 合计 2.0 MiB | x86 defconfig 不等于 Ubuntu -138-generic 配置/ABI。优先获取匹配架构/flavour 的准备树或完整 headers、release、符号表；否则需恢复准确 Ubuntu 配置、相应工具/密钥处理策略并构建匹配符号表。modules_prepare 本身不足以提供版本符号 |
| BusyBox | `/home/mem/work/src/busybox/busybox-1.38.0`，干净本地快照 `a4ce8d89b565fe9faaafc0473d64bf8f60e89153`、Makefile 1.38.0；原目录无 .config/可执行 busybox。在临时 git archive 副本 defconfig 29850 字节，STATIC 默认关闭，ash/mount/insmod/poweroff/reboot 开启；宿主 gcc 的简单静态链接可行 | 另配 CONFIG_STATIC=y 及所需 applet，构建并检查可独立运行的目标 busybox、组合 rootfs 与真实客体。不能借宿主 /usr/bin/busybox 代签 |
| 现有树 | 宿主 7.0.0-44-generic，安装的 /usr/src/linux-headers 为 7.0.0-43/-44；按 kernel.release 查找在 /home/mem、/tmp、/opt、/usr/src 中有 5.x、P0 的 6.6.0、宿主 7.0，未找到匹配 .157 或 -138 的准备树 | 有 flex/bison/bc/make/gcc/cpio、libelf/gelf 头与静态 libc；PATH 中无 pahole/objtool，是否需要或由内核树生成取决于配置。用户资料库 /my-data 路径不是此主机上已提供的树。其他挂载、未展开归档、未标版本私有树未穷尽 |

最省机器成本的是取得既有准确 headers/O= 树，只编小模块。确需从头制作时，发行内核的符号表/配置与 UML linux + modules 是**两次独立构建**，另有一次静态 BusyBox、agent 与 rootfs；预留独立缓存和磁盘，先测配置再估完整 wall time。旧场景给 kernel 20 分钟、BusyBox 10 分钟的超时是配置值，不是本机实测用时。此次仅做配置，未承诺 GB 数、工期或启动成功。

## 已确认的版本与环境验收要求

**原要求**：P2/P6 对 6.6.157 做精确版本验收。**新要求（用户已批准）**：外部 Kbuild 按实际使用的目标内核验证；CTest UML/Kernel/Driver 采用现有 Ubuntu 6.8 源码、BusyBox 1.38.0 的完整客体链路。**理由**：6.6.157 只是先前 Agent 指定的测试环境，不是使用方的唯一真实目标。**影响**：取消 .157 精确兼容承诺，P0 的 6.6.0 PASS/.157 BLOCKED 仍保留为历史证据；后续真实 .ko/vermagic 与 UML/BusyBox/rootfs/Case 都必须单独通过，不准仅凭目录名视为 Ubuntu -138 ABI 已验。
