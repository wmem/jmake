# 最终产品决策与实施前事项

本页以 2026-12-01 用户最新确认的功能范围为准。旧调查编号保留便于溯源，但**不再表示需要重新批准**。正式 P1–P6 开发、Agent 组织和 Git/硬件操作仍待用户单独授权。技术证据见[研究记录](research.md)、实施门槛见[阶段计划](stages.md)、组织草案见[Agent 编排提案](agent-orchestration.md)。

## 与旧基线的明确语义调整（已批准）

| 只读历史要求 | 当前口径、原因与影响 | 谁已决定 |
| --- | --- | --- |
| D03/D08/A16 以主动注册 Task 为插件命令入口；禁隐式 Hook | 五个 Core 命令保留；内置与直接 Git 插件可以经同一公开 Command API 对外提供命令。Task 仍为工程定制入口，加载插件不执行 Hook，扩展需要统一帮助、冲突与就绪检查 | 用户已确认；字段由实现阶段细化 |
| DTC-DESIGN 第 6 节 以 import + 显式 API 替代 include；旧 QuickJS 源禁止 import | 恢复局部全局函数与同步 include，并允许普通 JS import。只有显式 include 合并 default；DTC 有 Command/API/文件 Rule。仍无 Action/Lua/EJS，模板保留四标签和调试 | 用户已确认 |
| IMPLEMENTATION-PLAN P5 与先前手册把外置工具当作旧产品适配 | 四个新 Git 产品；无需旧 CLI、Lua、配置或 schema 的源代码兼容；保留固件外部协议、设备安全与测试证据，明确验证场景 | 用户已确认；仓库位置/tag 策略未定 |
| 旧 x-console 含 Linux/Windows/WSL | 新 console 只覆盖 Linux raw；直接前台交互，普通 JS 可读 .env。pyocd 也已确认首版 Linux-only | 用户已确认 console 范围 |
| 旧 cautest 独立入口、配置与 Xmake receipt schema | 新名 jmake-ctest，以工程顶层对象和公共 Command/BuildProvider 集成；保留五类测试、Case/Workflow、报告与端点身份 | 用户已确认保持功能；API 签名实现阶段细化 |
| D02/F05 的旧锁、Lua 初始化承诺 | 新工具自由设计不能类推到 spm。首装全成功才写旧格式锁，普通恢复固定 commit、显式更新、递归清单和按需 Lua Hook 仍适用 | 保持已批准 |
| D10/A12 原要求 6.6.157 精确兼容门 | 用户已批准取消该精确补丁版本作为强制交付门槛；外部 Kbuild 按实际目标内核 ABI 验证，CTest UML 优先用现有 Ubuntu 6.8 源与 BusyBox 1.38.0。减少无关环境准备，但不再承诺 .157 版本签收；P0 的 .157 BLOCKED 记录仍保留 | 用户已批准 |

## 公共接口与执行语义（现已确定的方向）

| 历史议题及原要求 | 已批准处理 | 理由与影响 | 当前状态 |
| --- | --- | --- | --- |
| K1　原 D10 精确 6.6.157 门 | 实际目标内核外部 Kbuild + Ubuntu 6.8/BusyBox 1.38.0 UML 分别验收，取消 .157 必测 | 6.6.157 是旧 Agent 自行指定的版本；不能把 6.8 源码目录当作已经准备好的目标 ABI | 已批准；真实构建/客体启动仍未验 |
| C1　原插件只能经工程 Task 暴露命令 | 内置及直接 Git 包统一通过公开 commands 注册 CLI，Task 同域冲突报错，不自动执行 Hook | 减少工程重复包装，仍维持 Core 只有五个内置命令；描述符字段由 P1 细化 | 已批准；正式 CLI 待验 |
| C2　ctest 顶层配置与模块未安装时的引导 | 只保留 jmake.js 顶层 ctest 对象；旧 cautest JS/TS 代码可直接复用，仅去掉 Xmake 集成、独立 CLI/配置入口，推荐延迟 jobs(factory) | 避免静态 import 缺包阻断 install，保持原有测试能力、Workflow/Case/CTP/报告行为 | 已批准；工厂精确签名属实现细化 |
| C3　F01 中独立成功边可能留有历史产物 | CTest 只有本次构建请求、实例生命周期与所选产物全部成功才签发执行凭据；失败请求的独立成功 after 仍记录 | 真实旧 receipt 校验可接受历史文件，不能以文件存在代替本次成功 | 已批准；P1/P5 联调 |
| D1　DTC 同步 include + ESM import | 保持 dtc_include 同步立即合并；允许普通 import，但 import-only default 不自动合并；数据依赖链首版不支持 top-level await，明确报错 | Node 原型验证同步求值与 ERR_REQUIRE_ASYNC_MODULE；不暗改成异步 include | 已批准；特殊路径/加载顺序待回归 |
| D2　DTC 需要对外提供最终数据树 | 数据脚本可使用普通 JS 函数与活动树；外部返回最终可序列化结构化数据，不可传递值须指明字段报错 | Worker 的 structuredClone 不支持函数；不能静默丢字段或保证跨线程引用同一性 | 已批准；返回对象格式细化 |
| D3　jmake dtc 与代码生成 Rule 可能双写 | jmake dtc 主动生成不默认触发 Project/Target 构建 Hook；两入口共享受管输出互斥、验证、恢复；不要求新 ctx.build({declare}) | 避免隐式触发构建生命周期，也不能旁路 F02 的缺输出保护 | 已批准；公共托管 API 实现待验证 |

## 插件产品范围与实施前资源事项

| 历史议题及原要求 | 已批准范围或执行约束 | 理由与影响 | 当前状态 |
| --- | --- | --- | --- |
| P1a　原 pyocd 平台待定 | 新 jmake-pyocd 首版仅 Linux；保留原 pyOCD 的 flash/verify/readback/reset/probes、探针锁与安全检查 | 不再承担 Windows/WSL 后端，新工具不改旧仓库 | 已批准；Linux 实机验收待授权 |
| T1　Linux console raw 与参数 | jmake console 前台 Linux Raw，Ctrl+C/TTY 恢复，工程 JS 按需读取 .env；建议 CLI > 工程 > 公开默认值，port 必填 | 串口与本地终端属性分开验证，禁止误操作设备控制线 | 已批准；TTY 细节按真实测试落实 |
| F1　firmware 失败保旧 | 以 x-firmware v0.2.0 的完整能力与协议为基线，Rule/JS API 可重新设计；失败保持已发布旧包有效但不误签本次成功 | Boot/APP 字节格式不能变，建议临时生成和校验后发布 | 已批准；故障注入待验 |
| R1a　四个新 Git 包 | jmake-firmware/pyocd/console/ctest 独立仓库、锁定来源与 commit，用统一 install.modules/use，不改旧工具 | Git URL、tag、许可证与发布凭证尚需部署时落实 | 产品方向已批准；远程地址和权限待确定 |
| F2　固件兼容基线 | 按 x-firmware v0.2.0 全部功能与现有 Boot 线格式实现；KY3134 当前编入的 Boot 要求 64 字节升级头、type_arg 偏移 40 | 未参与构建的旧 60 字节检查不能代替生产 Boot 参照 | 已批准；其他在役设备版本样本待提供 |
| Q1　性能/设备验收 | 按同一工程、工具链、配置做 Xmake/Jmake 多轮对比；真实硬件操作另获授权 | P0 合成微基准不足以设定绝对阈值；缺设备不能宣告 PASS | 方法已定；阈值按结果讨论 |

## 仍须落实但不需要再开放产品功能讨论

Command 的字段签名、DTC 执行器和主动文件生成的公共实现、CTest JmakeBuildProvider 的具体类型等由实现阶段验证，**不得降低上述已批准行为**。Linux 实际目标 ABI/BusyBox/UML、depfile 特殊路径、复杂 npm peer/optional、运行中断与真实硬件的环境证据是必要验收项。四个 Git 远程地址和发布权限在 P5/P6 落实。

模型与 Agent 的组织、分支和并发安排仍为[待审方案](agent-orchestration.md)；此页不授权正式开发。
