# 在一个工程里生成文件、运行测试、打开串口

**已确认**　install、dtc、console、ctest 使用同一 jmake.js 的顶层配置域；内置/外置插件使用统一 commands/Rule/API。DTC 使用 JS 数据与同步 include、模板四标签；Console、pyOCD 首版仅 Linux；CTest 基于旧 cautest JS/TS 完整功能，仅去掉 Xmake 集成、单独 CLI/配置文件；Firmware 对照原 x-firmware v0.2.0 完整能力。**未验证**　本页 Jmake CLI 示例尚是待实现的公开接口用法，精确字段在 P1/P4/P5 形成类型与回归后固定。

假设仓库有 `board.mjs`、`tpl/board.h.tpl` 和一个导出 exe 角色的测试目标。新机器第一次进入项目时，要能读出要装哪些包；所以顶层只引用 Node 内置模块或仓内已有文件。示例 Git 地址为保留域名占位，需换成评审后实际发布的 URL 和 ref。

```javascript
import {readFileSync} from "node:fs"
import {parseEnv} from "node:util"

export const install = {
    modules: {
        "jmake-console": "git+https://example.invalid/jmake-console.git#v1",
        "jmake-ctest": "git+https://example.invalid/jmake-ctest.git#v1"
    }
}
export const dtc = {
    data: "board.mjs",
    tpl: [{files: ["tpl/*.tpl"], out: "build/gen/board.h"}],
    debugDataOut: "build/gen/data.json",
    debugMatchOut: "build/gen/match.json"
}
function localSerial() {
    let local = {}
    try {
        local = parseEnv(readFileSync(new URL("./.env", import.meta.url), "utf8"))
    } catch (error) {
        if (error.code !== "ENOENT") throw error
    }
    return {port: process.env.BOARD_PORT ?? local.BOARD_PORT,
            baud: process.env.BOARD_BAUD ?? local.BOARD_BAUD ?? "115200"}
}
export const console = {settings: localSerial}
export const ctest = {
    jobs(factory) {
        return [factory.native({id: "math", artifact: {target: "math-tests", role: "exe"}})]
    }
}
export default async function ({target, task, use}) {
    const c = await use("@jmake/c")
    target("math-tests", c.binary({files: ["tests/math.c"], toolchain: c.gcc()}))
    task("board-clock", async ctx => {
        const api = await ctx.use("@jmake/dtc")
        const tree = await api.evaluate(dtc, {projectDir: ctx.paths.projectDir})
        ctx.log(String(tree.chip.clock))
    })
}
```

本例假定 tests/math.c 已接入可产生 CTP 结果的测试 Runtime，并且真实目标声明 exe 角色；仅包含普通 main 的程序不能冒充 CTest 协议测试。settings 是延迟取值函数，便于按工程 .env 注入不同串口。示例语法需在正式 CLI 实现后以实际 API 复验。

| 希望做什么 | 计划调用与预期 |
| --- | --- |
| 在另一台机器配置 | `jmake install --list` 先显示缺件，`jmake install` 才下载；不调用 default、测试工厂或串口 |
| 观察数据再生成 | `jmake board-clock` 读取树；`jmake dtc` 才生成头和所配的两份 debug 文件。编译需要此头时，用同一规则工厂接入生成边与消费者；首次并行编译能先找到头 |
| 选择并运行测试 | `jmake ctest --list` 仅列 math；`jmake ctest math` 构建并验证目标后开始协议会话，构建失败则报告失败阶段 |
| 开发机查看板端输出 | `jmake console` 在当前前台 TTY 读显式端口；本地 Ctrl+C 退出并恢复终端，未配置端口时报错 |
| 加入封包/烧录 | 按同样的 Git 声明准备 jmake-firmware、jmake-pyocd，用 use 取得 API。封包 Rule 输入已知文件；用户显式发起设备操作时再占用探针。普通 build、help 和 clean 都不会自动烧录 |

公共分派契约见[插件命令](../spec/commands.md)。DTC、设备工具及 CTest 的使用能力和边界分别见[生成文件](../spec/dtc.md)、[交付与设备](../spec/tools.md)、[测试产物](../spec/ctest.md)。
