# 运行一个真实 Native CTest

CTest 不只是执行一个历史二进制路径。它先取得本次成功构建的角色和 receipt，再通过 CTP 运行 Case 并生成报告。本页使用封存工具包，建立一个只验证 `2 + 2` 的完整 Native 工程；不连接 MCU，也不启动内核客体。

## 准备工程和测试源

先完成[快速开始](start.md)，保留 `ReleaseDir`、`DemoRoot` 和 CLI PATH。另建目录并复制实际包：

```sh
CTestProject="$DemoRoot/ctest"
mkdir -p "$CTestProject/tools"
cp "$ReleaseDir/jmake-ctest-0.1.0.tgz" "$CTestProject/tools/"
cd "$CTestProject"
```

在 package.json 保存 `{"type":"module"}`，明确这个工程的 JS 包边界。再保存完整 `jmake.js`。jobs 工厂只在需要的阶段求值，安装阶段不静态 import 尚未准备的包。

```javascript
export const install = {
    modules: {"jmake-ctest": "file:./tools/jmake-ctest-0.1.0.tgz"}
}
export const ctest = {
    jobs: f => [f.native({id: "math", tests: ["math_test.c"], suites: ["math"]})]
}
export default function () {}
```

保存完整 `math_test.c`。这是 CTest runtime 的 Suite，不是自写 main：

```c
#include <cautest/cautest.h>
CAUTEST_CASE(add) { CAUTEST_EXPECT_EQ_INT(4, 2 + 2); }
CAUTEST_SUITE(math, CAUTEST_CASE_ENTRY(add));
```

## 先列和规划，再运行

```sh
jmake install
jmake ctest --list --json
jmake ctest --plan --json
jmake ctest math --reporter json --reporter junit --reporter html --json > run.json
```

list 和 plan 应列出 math，且不编译测试或创建测试构建目录。最后一条命令真正编译 runtime、生成入口并运行 CTP；正常结果是 `status: "SUCCESS"`、一项 Case PASS、退出 0。stdout 的 run.json 是概要，详细结果不能假定直接嵌在它的 jobs 字段。

从本轮概要取得实际目录，再查看报告和构建凭据：

```sh
ResultDir="$(node -p 'JSON.parse(require("node:fs").readFileSync("run.json", "utf8")).resultDir')"
cat "$ResultDir/summary.json"
cat "$ResultDir/math/receipt-nativeCompile-math.json"
```

本例的详细结果在 result.json、jobs/math/job.json，HTML 为 report.html，JUnit 为 junit.xml，均相对 ResultDir。receipt 包含当前 requestId、成功的请求/文件/生命周期状态，以及与 HELLO 匹配的 protocolBuildId；它不是可任意复制复用的“已有 exe”证明。改变断言期望值为 5 后重跑，应得到测试失败及非零退出，不能把生成了报告理解为测试通过。

## 深入其它测试场景

下面的入口由当前联合手册组合；独立离线产物没有包含目标时，弱引用会明确提示，不跳到错误页面。

- {% reference project="jmake-ctest" id="jmake-ctest:use:scenarios:native-c" label="Native 工程与参数详解" /%}；源码位置 `packages/jmake-ctest/docs/usage/scenarios/native-c.md`。
- {% reference project="jmake-ctest" id="jmake-ctest:use:build-provider" label="构建凭据和已有 Jmake Target" /%}。
- {% reference project="jmake-ctest" id="jmake-ctest:use:index" label="Kernel / Driver / MCU / System / Workflow 阅读路线" /%}；源码入口 `packages/jmake-ctest/docs/usage/index.md`，独立离线预览 `packages/jmake-ctest/docs/preview/index.html`。

工具自己的精确工厂/CLI 参数在上述 CTest 手册；Core 的 Context/产物结果查 [Core API](../reference/core.md)，当前请求成功要求见 [CTest 行为规范](../spec/ctest.md)。模拟协议、真实 UML 和物理 MCU 各有自己的证明范围；本 Native 例子不会替它们签收。
