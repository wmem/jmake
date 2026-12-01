# P1 公共接口 v0

本页冻结首批实现间的边界，公开 TypeScript 定义在 src/core/types.ts。路径相对工程根解释，执行 cwd 单独指定；基础 profile 为 null。所有数组顺序保留，不默认内容 hash。

## 配置与规划

Registry(projectDir, moduleExports, use) 提供 api，configure() 调用一次 default。select(refs?) 返回依赖拓扑 Instance[]，不扫描文件。resolve(instances) 在 before 完成后调用延迟 resolve，返回 Plan；查询使用相同方法但不运行 Hook。实例字段为 key/name/profile/spec/config/paths/dependencies/outputs/artifacts/metadata。ctx.target 只读取已解析依赖，前置阶段不提供未确定角色。

## 图执行与生命周期

prepareGraph(plan, options) 校验通用图并写独立 Ninja 文件；runGraph(graph, options) 返回文件边状态。GraphOptions 包含 signal/jobs/verbose/explain，以及可选 onInstanceReady(key)；在线图必须在文件和依赖实例就绪时调用一次此回调，回调异常阻断消费者 after，不能阻断仅消费文件的编译。裸图没有 JS Hook。recoverGraph(projectDir, buildRoot, signal?) 在 before 与最终扫描前恢复未确认输出，validateGraph(plan) 只读校验。withProjectLock(projectDir, fn, signal) 为所有写操作共锁，并从 jmake 根模块公开导出供独立插件/API 使用，cleanGraph 按持久所有权清理。ctx.managed(rules, options) 使用同一执行器且不调用构建 Hook。

## 命令与结果

模块导出 commands: Record<string, CommandSpec>，CommandSpec={summary, configKey?, options?, run(ctx,config)}。Task 接受函数或同型描述符。Core 保留 install/build/clean/help/version；同名 Task/Command 必须诊断全部来源。Context 提供 paths/use/exec/log/target/build/managed/options/args/signal。ctx.withProjectLock(fn) 允许插件将受管执行及其结果读取包在同一工程锁内，和 build/managed/Installer 持有的锁可重入；从私有模块树加载的插件无需依赖可偶然解析的全局 jmake 包。Hook/Installer 不能递归 build。

BuildResult={requestId,status,projectDir,buildRoot,instances,edges}；status 为 success/failed/cancelled。实例结果分别记录 files 和 lifecycle，artifacts 仅包含本次确认的角色。BuildError.result 保存失败请求结果，测试插件必须同时确认请求、实例生命周期和角色，不允许使用历史路径。
