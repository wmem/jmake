# ARM → BIN → APP运行头 → 升级包

源码在 Core 仓根的 `examples/firmware-pipeline/`；下面命令均从该源码目录执行。

需要arm-none-eabi-gcc/objcopy、Core及jmake-firmware。按实际取得的Git/tgz路径设置JMAKE_FIRMWARE_PACKAGE（使用已取得包的绝对路径，避免依赖工作区布局）：

```sh
jmake install
jmake build upgrade -j4 --json
jmake firmware inspect build/upgrade/base/upgrade.bin --json
```

app.c/app.ld生成真实Cortex-M4 ELF，向量与显式128B头预留区位于0x08004000/offset1024。公开objcopy Rule和Firmware Rule形成完整依赖链，最终包由Core拥有并启用失败保旧。此例只做真实交叉编译与协议校验，不连接、刷写或复位设备；EXAMPLE不是在役板兼容声明。用pyOCD离线check时输入APP BIN（不是升级包），地址0x08004000，范围至少覆盖实际镜像。
