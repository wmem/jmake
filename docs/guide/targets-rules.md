# 给目标添加变体和生成文件

实例选择、生成依赖和 Profile 参数层次已通过正式CLI与独立回归。公共工厂及参数见[实际C接口](../development/p2-c.md)，可复制的DTC生成头/SV工程在 examples/generated。

同一个程序应当可以同时产出调试版和发布版。如果两个版本共用对象目录，一个版本可能悄悄覆盖另一个版本的结果。Jmake 将 `(Target, Profile)` 作为构建实例，按实例隔离对象和最终输出。

## 为两个实例选择参数

在快速开始的 `default` 中，把原目标声明改成下列配置。这里只给编译器显式传递的参数有意义；命名 `release` 本身不会打开优化、LTO 或 strip。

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

如果 `hello` 引用静态库 `common`，`deps: ["common"]` 选择 **common 自己**的默认实例。要固定调试库，可指定 `{ target: "common", profile: "debug" }`；两个目标恰有同名 Profile 不会导致自动联动。标记 `default: false` 的目标仍可作为显式依赖参与。需要查完整的覆盖次序、私链与 ABI，见[声明与实例解析](../spec/core.md)。

## 把首次构建所需的文件写进图

例如工具要先把 `version.txt` 生成为 `build/shared/version.h`，再生成一份交付给其他程序的头文件副本。在工程根写入内容为 `7` 的 `version.txt`，将下列生成器保存为 `scripts/write-header.mjs`。它读取第一个参数给出的文本，向第二个参数给出的位置写入宏定义。

```javascript
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

const [input, output] = process.argv.slice(2)
const version = readFileSync(input, "utf8").trim()
if (!/^\d+$/.test(version)) throw new Error("version.txt 需要一个非负整数")
mkdirSync(dirname(output), { recursive: true })
writeFileSync(output, "#define SDK_VERSION " + version + "\n")
```

在新工程的 `jmake.js` 声明生产边和复制边。预期两个文件里都能读到 `#define SDK_VERSION 7`。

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

从空的构建目录执行 `jmake build sdk -j 2`，应先生成共享头，再复制；两个文件应包含生成器写出的同一个版本定义。改动文本或脚本，生产边都应重跑。只读共享头的另一个目标可以复用第一条规则，不需要再声明同路径的生产者。一个脚本若同时生成 C 和 Header，应在一条 Rule 中列全两个输出；退出 0 却遗漏其中一个也会阻断下游。

C 编译还有第二层依赖。首次并行时，必须让编译边等待已声明的生成头；已有头之后，GCC depfile 才能记录源码实际包含了哪些文件。`orderOnly` 只约束先后，单独使用它无法保证头更新后重编。生成的 C 应显式写进源列表，首次构建前的 glob 找不到尚未生成的文件。具体字段与路径合同见[文件边与请求执行](../spec/execution.md)。

生成物有下游读者时使用 Rule。希望工程师主动执行检查，或每次构建成功都打印一次摘要时，见[Task 与 Hook 的使用场景](requests.md)。
