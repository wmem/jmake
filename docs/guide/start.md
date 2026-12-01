# 建立并检查一个 C 工程

已批准的工程入口与 C 库方向用于此例。库签名待定，正式安装与 hello 示例尚未产品验收。本次验证的是[冷启动配置](../plan/research.md)。

本例要把 `src/main.c` 编译为打印 `hello` 的本机程序。它展示 Jmake 正式发行后的最短路径；当前仓库没有可安装的产品 CLI。下面所有结果均为预期，不能用原型替换 `jmake` 来签收这个示例。

## 运行前准备什么

| 用途 | 需要准备 |
| --- | --- |
| 运行正式工具 | Linux、Node.js 24、npm、Ninja，以及未来发布的 Jmake CLI。发行采用 npm 全局安装，消费工程无需编译 TypeScript |
| 编译本例 | 可定位的本机 GCC。交叉工具链、内核准备树由对应目标单独提供 |
| 使用内置库 | C 规则库随发行版固定版本提供；本例不用单独安装 Git 插件，也无需根 package.json |

正式发行后，可对已取得的实际发行包执行 `npm install --global <发行包.tgz>`，再用 `jmake --version` 检查入口。尖括号代表未来的实际包路径。验证主机用过 Node v24.15.0、npm 11.12.1、Ninja 1.11.1 和 GCC 13.3.0；这些是原型的实测组合，最低兼容版本仍待发行验收。

## 准备两个文件

建立一个目录，以下两个相对路径均从该目录起算。将源程序保存为 `src/main.c`。

```c
#include <stdio.h>

int main(void) {
    puts("hello");
    return 0;
}
```

将下列工程配置保存为同目录下的 `jmake.js`。`default` 在配置阶段声明对象，`binary` 由普通规则库提供。没有安装需求时可省略 `install`。示例沿用基线中的 C 库调用形态，最终库签名需经 P2 验收。

```javascript
export default async function ({ use, target }) {
    const { binary, gcc } = await use("@jmake/c")
    target("hello", binary({ toolchain: gcc(), files: ["src/main.c"] }))
}
```

## 先看计划，再运行程序

在工程根按顺序执行计划命令。

```sh
jmake install
jmake build --list
jmake build hello --plan
jmake build hello
jmake build hello --show
jmake build hello --explain
```

1. install 读取安装声明。本例没有外部模块或源码包，无需为它们下载内容。
2. list 应列出 `hello`。plan 应能看到从 `main.c` 到对象、再到可执行文件的命令，此时没有执行编译。
3. 第一次 build 应生成程序。show 可查其命名产物绝对路径；从终端运行该路径对应的程序，标准输出应为一行 `hello`，退出码 0。默认实例目录为 `build/hello/base`，查到的路径可避免凭后缀猜文件名。
4. 再次 build 时没有文件变化，预期不会执行编译或链接。将字符串改为 `hello again` 后构建并运行，应看到新的一行。

## 找不到配置或编译器

若从 `src/` 启动，Jmake 只看当前目录，找不到配置会报错。此时可在 `src/` 执行 `jmake -P .. build hello`。显式 CommonJS 包边界可将 ESM 配置命名为同目录的 `jmake.mjs`；两种入口同时存在会报错。缺 GCC 时应查看工具路径、准备相应编译器再重试，build 不下载安装系统工具。

加入第二种配置时，继续读[目标、变体与生成文件](targets-rules.md)。
