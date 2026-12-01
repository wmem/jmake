# 给目标添加变体和生成文件

本页继续使用[快速开始](start.md)复制出的 hello 工程，先构建 debug/release，再在另一个小工程中声明文件生成关系。函数和字段查 [C API](../reference/c.md) 与 [Core API](../reference/core.md)；这里解释何时选择 Profile 或 Rule。

同一个程序应当可以同时产出调试版和发布版。如果两个版本共用对象目录，一个版本可能悄悄覆盖另一个版本的结果。Jmake 将 `(Target, Profile)` 作为构建实例，按实例隔离对象和最终输出。

## 为两个实例选择参数

在 hello 的 `jmake.js` 中，将原有 `target("hello", ...)` 调用替换为下面的片段，保留外层 default、use 和 Task。这是目标片段，不是完整文件。只有显式参数有编译含义；命名 `release` 本身不会打开优化、LTO 或 strip。

```javascript
target("hello", binary({
    toolchain: gcc(),
    files: ["src/main.c"],
    cflags: ["-Wall"],
    defaultProfile: "release",
    profiles: {
        debug: { cflags: ["-O0", "-g"] },
        release: { cflags: ["-O2"] }
    }
}))
```

| 请求 | 预期实例和可检查的结果 |
| --- | --- |
| `jmake build hello` | 选该目标的默认 release，`--show` 应能解释 `-Wall` 和 `-O2` 的来源 |
| `jmake build hello:debug hello:release` | 同一请求产生两个版本，分别在 `build/hello/profiles/debug` 与 `build/hello/profiles/release` 下 |
| `jmake build hello:` | 尾随冒号明确选基础实例，参数只有基础配置及其他适用层；它与名为 base 的 Profile 各有身份 |
| `jmake build hello:fast` | 本例没有 fast，应报告未知 Profile |

执行 `jmake build hello:debug hello:release` 后，可以分别运行 `./build/hello/profiles/debug/hello` 和 `./build/hello/profiles/release/hello`；源程序未改时都输出 `hello`。用 `jmake build hello:release --show --json` 检查最终参数，应该同时看到基础 `-Wall` 和 release 的 `-O2`。未知 Profile 是选择错误，先修配置或命令，不会退回另一个实例。

如果 `hello` 引用静态库 `common`，`deps: ["common"]` 选择 **common 自己**的默认实例。要固定调试库，可指定 `{ target: "common", profile: "debug" }`；两个目标恰有同名 Profile 不会导致自动联动。标记 `default: false` 的目标仍可作为显式依赖参与。需要查完整的覆盖次序、私链与 ABI，见[声明与实例解析](../spec/core.md)。

## 把首次构建所需的文件写进图

生成头应成为图中真正的文件依赖，不能等到构建完成后再临时复制。为避免覆盖前面的 hello，另建一个空目录并进入，在根写入内容为 `7` 的 `version.txt`，将下面的完整生成器保存为 `scripts/write-header.mjs`（先创建 scripts 目录）。它读取文本并写宏定义。

```javascript
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

const [input, output] = process.argv.slice(2)
const version = readFileSync(input, "utf8").trim()
if (!/^\d+$/.test(version)) throw new Error("version.txt 需要一个非负整数")
mkdirSync(dirname(output), { recursive: true })
writeFileSync(output, "#define SDK_VERSION " + version + "\n")
```

将下面完整配置保存为这个新工程的 `jmake.js`。第一条 Rule 生成头，第二条 Rule 明确读取它，因此 Ninja 能决定先后。

```javascript
export default function ({ rule, target }) {
    const header = "build/shared/version.h"
    const exported = "build/sdk/base/version.h"
    rule({
        inputs: ["version.txt", "scripts/write-header.mjs"],
        outputs: [header],
        command: ["node", "scripts/write-header.mjs", "version.txt", header]
    })
    rule({
        inputs: [header],
        outputs: [exported],
        command: ["sh", "-ec", 'mkdir -p "$2" && cp "$1" "$3"',
                  "export-header", header, "build/sdk/base", exported]
    })
    target("sdk", { outputs: [exported], artifacts: { primary: exported } })
}
```

在新工程中运行：

```sh
jmake build sdk -j 2
cat build/shared/version.h
cat build/sdk/base/version.h
```

两个文件都应包含 `#define SDK_VERSION 7`。把 version.txt 改成 8 后再构建，两份头都应更新。若版本不是非负整数，生成器退出非零，下游复制不能被当作成功；修复输入后直接重试。只读共享头的另一个目标复用原生产 Rule，不应再声明同路径的生产者。一个脚本同时生成 C/Header 时应在同一 Rule 列全两个输出；退出 0 却遗漏输出也会阻断下游。

C 编译还有第二层依赖。首次并行时，必须让编译边等待已声明的生成头；已有头之后，GCC depfile 才能记录源码实际包含了哪些文件。`orderOnly` 只约束先后，单独使用它无法保证头更新后重编。生成的 C 应显式写进源列表，首次构建前的 glob 找不到尚未生成的文件。具体字段与路径合同见[文件边与请求执行](../spec/execution.md)。

生成物有下游读者时使用 Rule。希望工程师主动执行检查，或每次构建成功都打印一次摘要时，见[Task 与 Hook 的使用场景](requests.md)。
