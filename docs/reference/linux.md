# Linux/Kbuild：外部内核模块

`await use('@jmake/linux')` 返回 `kernelModule(options): TargetSpec`。精确声明在 `src/modules/linux/index.ts` 的 `KernelModuleOptions`；它只使用公开的依赖、延迟 resolve、实例 metadata 和文件 Rule，Core 没有 Linux 专用分派。完整使用步骤见[目标与 Rule](../guide/targets-rules.md)，真实 Kernel/Driver 测试见 CTest 手册。

## 先准备匹配的目标内核

必填 `kernelDir: string` 指向**实际目标**已准备的 headers 或输出树。规划检查 `Makefile`、`.config`、生成 autoconf 头、`include/config/kernel.release`、`CONFIG_MODULES=y` 和 `Module.symvers`。仅有源码 defconfig 或 `modules_prepare` 不足以证明 ABI 就绪。以 `kernel.release` 为准，不从源码 Makefile 推定 release。

以下是配置片段，必须把路径换成自己的已准备内核，并提供 `driver/main.c` 才能构建；不执行宿主模块加载。

```js
export default async ({use, target}) => {
  const {kernelModule} = await use('@jmake/linux')
  target('sample', kernelModule({
    kernelDir: '/absolute/path/to/prepared/kernel-output',
    sourceDir: 'driver', files: ['main.c'],
    includes: ['include'], defines: {FEATURE: 1}, cflags: ['-Wall'],
    profiles: {debug: {defines: {VARIANT: 10}}, release: {defines: {VARIANT: 20}}}
  }))
}
```

准备完成后运行 `jmake build sample:debug`，预期在该实例目录得到 `.ko`、符号表和 ABI JSON。缺前置时先修复指定 kernelDir，不能用另一个内核的旧 `.ko` 替代。模块是否能运行须在匹配目标或隔离客体验证，构建成功不代表宿主已加载。

## 选项和两种描述方式

| 字段组 | 当前类型与含义 |
| --- | --- |
| 内核/工具 | `kernelDir` 必填；`arch?`、`crossCompile?`、`make?` 为字符串，`env?` 为字符串映射，`makeVars?` 为字符串或数字映射 |
| 源码 | `sourceDir?`、`name?` 为字符串；`files?`、`exclude?`、`includes?`、`cflags?` 为字符串数组 |
| 宏 | `defines?` 为字符串数组或字符串/数字/布尔值映射 |
| Kbuild | `kbuild?: boolean|string`、`modules?: string[]` |
| 符号与依赖 | `extraSymbols?: string[]`、`symbolDeps?: Ref[]`、`deps?: Ref[]`、异步 `dependencies(ctx)` |
| 实例 | `default?`、`defaultProfile?`、`profiles?: Record<string,Partial<KernelModuleOptions>>`、`before?`、`after?` |

生成方式默认匹配 sourceDir 下 `**/*.c`，也接受 `.S/.s`；空匹配和缺显式源报错。保持子目录对象名，根源文件与模块同名时另设暂存名避免复合对象自引用。`name` 未设时取 Target 名。

既有方式使用 `kbuild: true` 选择 sourceDir 下 Kbuild 或 Makefile，也可用字符串选自定义入口。支持原片段中的 `include $(src)/...`，`modules` 可列多个模块。附加 includes/defines/cflags 写入私有副本的 ccflags-y，不修改原源码。原生变量可用 `makeVars`，但不能覆盖 M、输出/源码根、jobs 等保留控制项。

基础与 Profile 的标量覆盖，文件/参数/依赖数组追加；makeVars/env 按键合并，宏按名合并且 Profile 最后。debug/release 名称不隐含优化参数。arch 可由配置识别 UML、x86_64、arm64、arm、RISC-V，显式值与已识别值不符时在构建前失败。

## 私有构建目录与增量

每实例使用 `<targetDir>/linux-plan.json` 与稳定的 `<targetDir>/kbuild/`。源码镜像跳过 `.git/.svn/.jmake/.cache/node_modules`、Core 构建根和常见 Kbuild 输出，默认还排除 `**/build/**`、`**/dist/**`、`**/out/**`；`exclude` 替换后三项，`exclude: []` 可包含这些源码目录。源码符号链接被解析并复制为私有普通文件，目录环在规划时失败。原源码目录从不用作 M 输出根。

一条 Rule 写计划，一条 `always: true, restat: true` Rule 调用 `make -j1 -C kernelDir M=moduleDir ARCH=... modules`。外层 Ninja 控制多个模块动作的并发；内层固定一个 job。每次进入 Kbuild，由其管理源码/头依赖；no-op 保持输出 mtime，剪除消费者。成员变化（包括更旧 mtime 的新增源）或内核身份/配置变化会重置私有暂存。运行中断留下 `.jmake-inflight`，下次先丢弃私有 `.o/.cmd` 再重试；最终输出仍由 Core 的 pending/确认机制保护。

## 产物与共享符号

成功后验证每个 `.ko` 是 ELF、vermagic 匹配 prepared release，并核对符号表。角色为 `primary/ko`（首模块）、`<module>.ko`、`symvers`、`abi`。`metadata.linux` 提供 kernelDir、实际 release、arch、moduleDir、模块名、输出、生成方式和 `innerJobs: 1`，不代表历史文件在本次请求已成功。

消费者用 `symbolDeps: ['provider']` 自动依赖提供者并传入其当前 `symvers`，普通 `deps` 只表达生命周期/文件关系，不自动传符号表；外部已准备符号表用 `extraSymbols` 明列。两个 Profile 必须各有匹配的符号关系和私有目录。`jmake clean` 清理受管最终产物，不把私有 Kbuild 缓存或源树当成任意可删文件。

回归定位为 `tests/acceptance/p2-linux.test.mjs`、`p2-review.test.mjs`。实际测试使用已准备内核输出，不把 Linux 6.6.157 作为强制版本；真实 UML 6.8.12/BusyBox 1.38.0 的运行证据在阶段记录中，硬件环境限制另列 E。

Kbuild 表示范围比通用 argv 严格：kernel/M、生成成员和符号表路径接受 Unicode 字母数字及 `_ . / + @ -`，空白或无法安全表示的 make/shell 元字符在规划阶段诊断。include/显式 flags 另行引用，支持 flags 中 `$(src)`。真实样本的 UML release 是 6.8.12，不等同于 Ubuntu 6.8.0-138 发行 ABI；另一组目标 headers 为 7.0.0-44-generic。缺匹配树属于 E，不从源码版本冒认通过。
