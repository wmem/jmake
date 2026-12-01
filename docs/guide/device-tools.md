# 先验证文件，再显式使用设备工具

固件封包处理文件，pyOCD 负责探针操作，Console 负责人的前台串口会话。三者都是独立工具包。先用封存 tgz 和离线例子确认配置，再在实际设备、端口与授权齐全时发起设备动作；build/help/clean 不会自动烧录或打开串口。

本页沿用[快速开始](start.md)的 `ReleaseDir`、`DemoRoot`、`InstalledCore` 和 CLI PATH。四个包的公共字段以各自手册为准；Core 只解释统一配置与命令机制，见 [Core API](../reference/core.md)。

## 从交叉编译产物生成升级包

这个完整例子需要 `arm-none-eabi-gcc` 和 `arm-none-eabi-objcopy`，但不需要设备。缺交叉工具链时先准备它，或先做下一节的离线范围检查。

```sh
FirmwareProject="$DemoRoot/firmware"
mkdir -p "$FirmwareProject"
cp -R "$InstalledCore/examples/firmware-pipeline/." "$FirmwareProject/"
export JMAKE_FIRMWARE_PACKAGE="$ReleaseDir/jmake-firmware-0.1.0-dev.1.tgz"
cd "$FirmwareProject"
jmake install
jmake build upgrade -j 2
jmake firmware inspect build/upgrade/base/upgrade.bin --json
```

示例配置和 app.c/app.ld 都来自已安装包。它按依赖顺序产生 Cortex-M4 ELF、原始 BIN、填入运行头的 APP，再生成升级包；inspect 应能验证分层格式与 CRC。示例使用地址 `0x08004000`、offset 1024 的显式 128B 头预留区，`EXAMPLE` 只是本例平台标识，不是某块在役板的兼容声明。

输入 APP 必须有合法运行头，不能把任意 BIN 直接当升级包输入。普通 firmware Command 不隐式 build；本例用 Rule 将整个链接进图。需要主动先构建再封包时，工程 Task 显式 `await ctx.build(...)`，取本次成功角色后调用 API。Rule 和文件 API 保持同一托管所有权；失败不签本次成功，旧有效包按保旧合同恢复。详见[固件行为](../spec/tools.md)与 {% reference project="jmake-firmware" id="jmake-firmware:use:index" label="Firmware API 与协议手册" /%}。

升级头固定 64 字节、type_arg 偏移 40；LZ4 最大回溯距离由显式参数限制。差分 inspect 只有给 `--old` 基线才能核对还原目标 CRC；不提供时只证明结构与 payload。源码手册在 `packages/jmake-firmware/README.md`，独立预览在该包 `docs/preview/index.html`。

## 不连接探针的地址检查

以下另建工程，用四个测试字节演示 BIN 范围检查，需要 Python 3，但不要求先安装 pyOCD SDK。它不证明这些字节是可启动固件。

```sh
ProbeProject="$DemoRoot/pyocd-check"
mkdir -p "$ProbeProject/tools"
cp "$ReleaseDir/jmake-pyocd-0.1.0-dev.1.tgz" "$ProbeProject/tools/"
cd "$ProbeProject"
printf '\000\001\002\003' > image.bin
```

保存完整 `jmake.js`：

```javascript
export const install = {
    modules: {"jmake-pyocd": "file:./tools/jmake-pyocd-0.1.0-dev.1.tgz"}
}
export const pyocd = {
    chip: "cortex_m",
    image: {file: "image.bin", format: "bin", address: 0x08000000},
    memory: {start: 0x08000000, size: 0x1000}
}
export default function () {}
```

执行 `jmake install` 后运行 `jmake pyocd flash --check --json`，应得到离线范围检查成功，不连接探针、不烧录。`cortex_m` 是本例声明；离线检查不会核实实际板卡型号。将 memory.size 改为 3，四字节 BIN 应因整段越界而非零退出。BIN 必须给地址，ELF 则只采用非空 PT_LOAD 的物理地址。

实际操作前按硬件选择 chip、probe、允许地址范围和工作频率，再显式准备 `install.pyocd` 的工程私有环境。flash 默认读回验证；独立 verify/readback 使用 attach、禁缓存，不复位或编程。probes/flash/verify/readback/reset 都是主动设备入口，不能把 --check 成功当作允许调用这些操作的设备证据。字段和失败结果见 {% reference project="jmake-pyocd" id="jmake-pyocd:use:index" label="pyOCD 手册" /%}；源码入口 `packages/jmake-pyocd/README.md`。

## 从工程 .env 打开前台串口

另建工程，将封存的 `jmake-console-0.1.0-dev.1.tgz` 放入其 tools 目录。以下是完整 `jmake.js`，读取工程同目录的 .env，缺文件时保留空配置：

```javascript
import {readFileSync} from "node:fs"
import {parseEnv} from "node:util"
export const install = {
    modules: {"jmake-console": "file:./tools/jmake-console-0.1.0-dev.1.tgz"}
}
export const console = {settings() {
    let local = {}
    try { local = parseEnv(readFileSync(new URL("./.env", import.meta.url), "utf8")) }
    catch (error) { if (error.code !== "ENOENT") throw error }
    return {port: process.env.BOARD_PORT ?? local.BOARD_PORT,
            baud: process.env.BOARD_BAUD ?? local.BOARD_BAUD}
}}
export default function () {}
```

`jmake install`、`jmake console --help` 不求值 settings，也不打开端口。真正会话须在 Linux 控制前台 TTY 中，指定实际可用且获准的端口后执行 `jmake console --port /实际端口 --baud 115200`；这是设备参数占位，不能照抄为现有设备名。也可在工程 .env 写实际 BOARD_PORT/BOARD_BAUD，再执行 `jmake console`。CLI 优先于显式工程字段，再到 settings，公开默认波特率为 115200；缺 port、错误 baud 或非前台 TTY 会在打开前拒绝。

串口为 raw 8N1、无流控，默认不主动翻转 DTR/RTS。stdout 是透明二进制 payload，诊断走 stderr；本地 Ctrl+C 的 0x03 被消费并退出，远端 0x03/NUL/0xff/CR/LF 原样传递。监护负责异常/取消后的恢复，默认串口恢复策略清 HUPCL/CRTSCTS；keep-configuration 保留配置。CTest 的机器协议不能走这个会消费本地 0x03 的人机循环。

PTY 测试与真实 UART/USB 控制线电平分别签收，当前实机 E 项仍未测。端口锁、恢复与普通 API 见 {% reference project="jmake-console" id="jmake-console:use:index" label="Console 手册" /%}；源码入口 `packages/jmake-console/README.md`。完成离线流程后，可继续看[本地发行与源码恢复](release.md)。
