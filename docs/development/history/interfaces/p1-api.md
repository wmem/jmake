> 历史实施记录：正文来自整改前基线 `614e473`，保留当时表述与数量，不作为当前 API 或签收状态。当前接口以 `docs/reference/` 为准；其中“待测”不能直接推定为当前未完成。

# P1 公共接口 v0

本页冻结首批实现间的边界，公开 TypeScript 定义在 src/core/types.ts。路径相对工程根解释，执行 cwd 单独指定；基础 profile 为 null。所有数组顺序保留，不默认内容 hash。

Root导出全部公开类型/BuildError、Registry、ModuleManager和withProjectLock。普通规则库/插件通过ConfigAPI和Context接入，无需导入Core私有文件。下面Registry/图函数同时记录实施集成边界；prepareGraph/runGraph/recoverGraph为内部执行模块函数，插件使用公开ctx.managed/build/buildTransient。完整类型随npm包dist/index.d.ts及其声明模块发行。

## 配置与规划

Registry(projectDir, moduleExports, use) 提供 api，configure() 调用一次 default。select(refs?) 返回依赖拓扑 Instance[]，不扫描文件。resolve(instances) 在 before 完成后调用延迟 resolve，返回 Plan；查询使用相同方法但不运行 Hook。实例字段为 key/name/profile/spec/config/paths/dependencies/outputs/artifacts/metadata。ctx.target 只读取已解析依赖，前置阶段不提供未确定角色。

## 图执行与生命周期

prepareGraph(plan, options) 校验通用图并写独立 Ninja 文件；runGraph(graph, options) 返回文件边状态。GraphOptions 包含 signal/jobs/verbose/explain，以及可选 onInstanceReady(key)；在线图必须在文件和依赖实例就绪时调用一次此回调，回调异常阻断消费者 after，不能阻断仅消费文件的编译。裸图没有 JS Hook。recoverGraph(projectDir, buildRoot, signal?) 在 before 与最终扫描前恢复未确认输出，validateGraph(plan) 只读校验。withProjectLock(projectDir, fn, signal) 为所有写操作共锁，并从 jmake 根模块公开导出供独立插件/API 使用，cleanGraph 按持久所有权清理。ctx.managed(rules, options) 使用同一执行器且不调用构建 Hook。

## 命令与结果

模块导出 commands: Record<string, CommandSpec>，CommandSpec={summary, configKey?, options?, run(ctx,config)}。Task 接受函数或同型描述符。Core 保留 install/build/clean/help/version；同名 Task/Command 必须诊断全部来源。Context 提供 paths/use/exec/log/target/build/managed/options/args/signal。ctx.withProjectLock(fn) 允许插件将受管执行及其结果读取包在同一工程锁内，和 build/managed/Installer 持有的锁可重入；从私有模块树加载的插件无需依赖可偶然解析的全局 jmake 包。Hook/Installer 不能递归 build。

BuildResult={requestId,status,projectDir,buildRoot,instances,edges}；status 为 success/failed/cancelled。实例结果分别记录 files 和 lifecycle，artifacts 仅包含本次确认的角色。BuildError.result 保存失败请求结果，测试插件必须同时确认请求、实例生命周期和角色，不允许使用历史路径。

## 显式瞬时构建请求

ctx.buildTransient(targets, refs?, options?) 为保留插件已有自构建步骤提供通用入口。targets 是非空命名 TargetSpec 映射，和已声明目标同域冲突；默认只选临时目标。它从当前已配置声明派生独立 Registry，不再执行 default，不永久修改工程声明，并运行同一 Project/Target before→resolve→统一图→after 完整请求。Hook/Installer 禁止递归，Task/Command 可显式使用；同工程锁可重入。

成功实例结果附带当前已解析 metadata，插件也可把动态业务ID作为受管JSON角色读取。临时目标不注入根 ctx.target 查询域；以当前 BuildResult 的实例、角色和metadata交接。失败总体、after失败或取消均不能签发测试receipt，即使独立实例曾物理成功。ctx.managed 继续没有构建Hook，不能拿它伪装完整构建请求。

## Command 结果与重复参数

OptionSpec.repeatable=true 按出现顺序累积经过原type转换的数组；第一次显式值替换默认数组，后续追加，不修改描述符。Command/Task 可返回 {kind:'jmake.command-result', code, data}，code 为0–255整数；JSON只输出data，CLI采用该退出码。普通返回值语义不变，用户取消仍130。已选命令的errorExitCode（1–255，默认1）控制参数或未捕获配置错误，业务运行结果应使用显式结构码；工程定位和命令注册冲突仍属Core错误。

## 持久共享生产者

输出所有权同时记录逻辑producer和实际recipe。相同recipe可跨入口共享；全局rule声明具有稳定输出组身份，命令和普通输入集合演进不会因此被误拒。延迟实例Rules默认按command/cwd/显式env/普通输入和depfile识别；不同Profile不能因分两次请求便覆盖其它owner仍引用的不同producer。Rule.producerKey 可由规则库声明稳定逻辑身份；必须区分真实变体，不能拿它掩盖不同生成配置。相同owner或所有旧owner都参与的明确替换允许演进，失败冲突不登记新owner。旧记录缺身份时不能任意接管别人的历史产物。
