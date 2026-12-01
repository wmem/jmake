# 固件封包、pyOCD 与前台串口

三个工具都是独立Git包。取得交付的仓库目录或tgz后，在工程的install.modules中使用实际路径，也可使用自己发布的Git URL及提交ref。这里不提供不存在的远端地址。所有设备动作须显式发起；build/help/clean不自动烧录或打开串口。

## 生成升级包

```javascript
export const install = {modules: {'jmake-firmware': '../tools/jmake-firmware'}}
export const firmware = {jobs: {release: {
    operation: 'upgrade', input: 'build/app.bin',
    output: 'build/release/upgrade.bin', compression: 'lz4', maxDistance: 16384
}}}
```

输入app.bin须已有合法运行头。完整可复制的examples/firmware-pipeline从真实Cortex-M4交叉编译、公开objcopy Rule到运行头/升级包串成同一图，不需要设备。执行jmake install，然后jmake firmware release --json；jmake firmware inspect build/release/upgrade.bin --json读取分层CRC与格式信息。需要先编译时，工程Task先await ctx.build，再从成功结果取角色调用普通API；主动firmware命令不隐式触发Hook。

通过await use('jmake-firmware')取得fillRunHeader/makeUpgrade/makeDiff/writeProduct/compressFile/diffFile/addHeader/inspect，以及对应runHeaderRule/upgradeRule/diffRule/productRule。文件API接(config,ctx)，使用Core受管输出与同一工程锁，生成规则输出应在buildRoot内并列全产物；失败不返回本请求成功角色。Rule启用preserveOnFailure，普通错误还原旧字节/模式/mtime；进程被杀时由下一次受管恢复完成，不能声称死进程同步运行finally。

fillRunHeader需显式headerCapacity；运行头只占预留区。升级头固定64字节、type_arg偏移40，LZ4最大回溯距离显式校验。差分inspect需提供--old才能验证目标还原CRC，不提供基线时只做结构和payload验证。详细字节API、完整字段、旧v0.2.0黄金件与生产Boot C互通记录在该独立仓README/evidence。

## 离线校验与显式烧录

```javascript
export const install = {
    modules: {'jmake-pyocd': '../tools/jmake-pyocd'},
    pyocd: {} // 只为本工程准备Python虚拟环境
}
export const pyocd = {
    chip: 'your-target', probe: 'your-probe-id',
    image: {file: 'build/app.bin', format: 'bin', address: 0x08000000},
    memory: {start: 0x08000000, size: 0x100000}, frequency: 1000000
}
```

jmake pyocd flash --check --json只检查镜像/范围，不连接探针，也不要求先安装pyOCD。ELF仅取非空PT_LOAD物理地址；BIN必须给地址，整段和末字节越界均在连接前拒绝。显式install.pyocd使用已存在uv或venv/pip按随包锁准备工程私有环境，不更改系统Python；普通操作不会偷偷安装依赖。

设备窗口中可显式运行probes/flash/verify/readback/reset。flash默认实际读回验证；独立verify/readback为attach、禁缓存、不复位也不编程。CLI可覆盖--probe/--image/--address/--frequency/--verify=false。API使用同名函数(config,ctx)，失败PyOcdError.result给本次尝试/段/报告与状态；响应丢失时物理PASS只标UNKNOWN，不能算API成功。没有真实设备与授权时PY4保持BLOCKED，离线注入通过不代替实机。

## 从工程.env打开串口

```javascript
import {readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
export const install = {modules: {'jmake-console': '../tools/jmake-console'}}
export const console = {settings() {
    let local = {}
    try {local = parseEnv(readFileSync(new URL('./.env', import.meta.url), 'utf8'))}
    catch (e) {if (e.code !== 'ENOENT') throw e}
    return {port: process.env.BOARD_PORT ?? local.BOARD_PORT,
            baud: process.env.BOARD_BAUD ?? local.BOARD_BAUD}
}}
```

jmake console在Linux控制前台TTY运行，或用--port/--baud覆盖。优先级为CLI、显式工程字段、settings返回值、默认115200；缺port或非法baud报错。settings只在打开时求值，help/install不读.env。串口为raw 8N1，无软/硬流控；默认不主动发DTR/RTS ioctl。二进制只写stdout，诊断写stderr，交互--json被拒绝。

本地0x03退出且被消费，远端0x03/NUL/0xff/CR/LF透明。监护进程和快照握手负责取消、单进程SIGKILL、拔端后的本地恢复与锁释放；默认还原串口原属性但清HUPCL/CRTSCTS，--keep-configuration保留raw速度配置。CTest机器协议不能使用消费本地Ctrl+C的人机循环。实际UART/USB及控制线电平仍需授权设备窗口验证，PTY不代签。
