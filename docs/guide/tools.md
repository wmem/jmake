# 同一配置中的数据生成与测试

内置DTC和独立CTest都使用jmake.js顶层领域对象，并通过同一公开Command入口运行。下面使用已实现API；设备工具的实际字段和安全边界见[固件与设备](device-tools.md)。

```javascript
export const install = {modules: {'jmake-ctest': '../tools/jmake-ctest'}}
export const dtc = {
    data: 'board.mjs',
    tpl: [{files: ['tpl/board.h.tpl'], out: 'build/generated/board.h'}],
    debugDataOut: 'build/generated/data.json',
    debugMatchOut: 'build/generated/match.json'
}
export const ctest = {
    jobs: f => [f.native({id: 'math', tests: ['math_test.c'], suites: ['math']})]
}
export default async function ({use, rule, target, task}) {
    const dtcApi = await use('@jmake/dtc')
    for (const item of await dtcApi.dtcRules(dtc, {projectDir: import.meta.dirname})) rule(item)
    const {binary} = await use('@jmake/c')
    target('app', binary({files: ['main.c'], includes: ['build/generated'],
                          headers: ['build/generated/board.h']}))
    task('board-clock', async ctx => {
        const tree = await dtcApi.evaluate(dtc, {projectDir: ctx.paths.projectDir})
        return {clock: tree.board.clock}
    })
}
```

board.mjs是同步JS数据脚本，例如export default {board:{enable:true,match:'board.h.tpl',clock:48000000}}。模板tpl/board.h.tpl可写#define BOARD_CLOCK {{ clock }}。普通import只引入JS绑定，不自动合并默认导出；dtc_include同步执行并按原数据操作语义合并，不支持数据依赖图内top-level await。

四标签为`{{ expr }}`表达式、`{* expr *}`原样表达式、`{% JS code %}`代码和`{# comment #}`注释；默认是否转义由escape选项控制。四标签细节、metadata/node matching、wrapper的`{{.}}`插槽和debug结构见[DTC接口](../development/p4-dtc.md)。可复制examples/generated同时生成头和SystemVerilog，并以真实GCC消费头。

| 操作 | 正式入口与行为 |
| --- | --- |
| 准备工具 | jmake install --list只查准备状态；jmake install准备模块，不运行default、jobs或Hook |
| 查数据 | jmake board-clock --json返回时钟；jmake dtc --query board.clock --json只读数据 |
| 主动生成 | jmake dtc --plan --json查规则；jmake dtc主动生成，不调用构建Hook |
| 编译消费 | jmake build app -j4通过同一DTC Rule生成头；headers为普通依赖，首编和后续改头都正确 |
| 列/运行测试 | jmake ctest --list只列描述；jmake ctest math --reporter json --reporter junit --reporter html构建并运行 |

math_test.c使用随包C runtime，不是普通main程序：

```c
#include <cautest/cautest.h>
CAUTEST_CASE(add) { CAUTEST_EXPECT_EQ_INT(4, 2 + 2); }
CAUTEST_SUITE(math, CAUTEST_CASE_ENTRY(add));
```

CTest的jobs(f)延迟取得工厂，f.native保留旧原生构建/CTP运行能力，以Core完整瞬时请求确认角色。也可在default使用公开nativeTarget注册普通Target，再用f.native({id:'math',artifact:{target:'math-tests',role:'executable'}})消费；角色为executable，不是凭历史exe路径探测。只有本次请求、实例文件与生命周期均成功且角色已确认时才签发receipt。after失败、错误协议buildId、缺角色都阻止测试。

更完整的Native/Kernel/Driver/MCU/System、Workflow、CTP3、GCOV、资源/失败/清理和配置字段在jmake-ctest包内docs/usage，原功能映射在docs/development/jmake-migration.md。真实UML Kernel/Driver和模拟MCU分别留证；模拟不代表真实板卡通过。
