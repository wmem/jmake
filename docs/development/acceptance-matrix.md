# A01–A20 与专项验收总矩阵

2026-12-02，Main最终可恢复清单。各项通过均限定实际证据，E项明确保留；当前已无开放A/严重B。原产品合同见[决策](../plan/decisions.md)，实际独立报告从[实施记录](index.mdoc)进入。当前无需求删减，环境项按E记录。

| 项 | 当前状态 | 实际证据与最终补验 |
| --- | --- | --- |
| A01 最小工程 | PASS | manual.test.mjs的hello/install/真实运行；P2/P3；统一发行独立前缀候选002已验 |
| A02 通用Core | PASS | P1公开Rule/Target、外部包API与非C生成，P1独立39项 |
| A03 参数 | PASS | P2独立10项，真实argv/provenance/replace，编译与链接失效分开 |
| A04 依赖/ABI | PASS | 真实静态私链/动态库/接口only及C/C++语言toolchain ABI负例 |
| A05 Profile | PASS | 基础null/同名base/默认/显式/双实例/依赖选择，P1/P2独立 |
| A06 工具链 | PASS | 实际host GCC、ARM ELF/readelf，工具缺失定位；真实ARM完整封包链 |
| A07 生成/depfile | PASS | 首次并行C/H、同名与外部源、源集合增删、DTC头与SV消费 |
| A08 增量 | PASS | 命令/普通输入集合/工具mtime/脚本/头/flags变化，no-op与归档删成员；无默认内容hash |
| A09 恢复 | PASS | P1中断/多输出/成功边复用，保旧14独立窗口与DTC部分发布SIGKILL |
| A10 Hook/结果 | PASS | F01实际调用顺序、no-op、独立成功/after失败/取消/查询；捕获Context两原例闭环 |
| A11 并行/锁 | PASS | 一图Ninja、pool/jobs、原生工程锁、取消收束，Kbuild内层-j1；CPU/仿真无额外固定上限 |
| A12 Kbuild | PASS | 6.8.12 UML与真实7.0.0-44准备树.ko/ABI/symvers/M/Profile隔离/MODPOST负例；取消6.6.157强制门 |
| A13 模块 | 受控服务PASS；私服E | 本地/npm回环registry/真实Git prepare/空cache/锁/alias/peer/optional/exports、父包拒绝；真实私服凭据未具备 |
| A14 安装 | PASS | Installer冲突/顺序/失败不ready、query无下载、首次全成功，preparing隔离与符号链接负例 |
| A15 spm | 受控Git/Lua PASS | 旧锁/状态/递归dev/noDev/维护保护/ref漂移/离线/旧CLI差分，独立15项 |
| A16 扩展 | PASS | 同一公开Command、Task冲突、API/Rule/Installer、五Core命令、无隐式Hook |
| A17 路径/clean | PASS | 当前目录或-P、双入口冲突、不向上、空格/中文/引号/$/#/反斜杠等真实路径、共享/历史clean |
| A18 IDE/JSON/诊断 | PASS | 每实例真实compile_commands/rsp与参数来源、JSON/错误定位；CTest首因诊断B已闭环 |
| A19 性能 | PASS | 真实cmlib18库实现/24原目标/83Case，主五轮+配置保留补五轮，-j20，原argv/动作/分布及慢项全保留 |
| A20 发行 | PASS | candidate002独立10/10、0skip；Core dev.2新前缀/真空缓存四Git/源码bundle/两HTML/VSIX及JSON原例全部闭环 |

## 专项范围

| 范围 | 状态与证据 |
| --- | --- |
| DTC01–12 | PASS；19独立DTC+2Core接缝、真实旧Lua字节差分/同步include/四标签/metadata/debug/包装/依赖/失败/双Profile/C-H-SV，P4独立报告 |
| FW1–4 | 软件PASS；旧v0.2.0完整黄金件、独立C算法、实际生产Boot C互通/保旧/原地重试；其他在役协议版本需样本E |
| PY1–3 | 离线/注入/SDK与Installer PASS；本次ID+操作+PASS、实读控制流/锁/取消/安全边界；物理PY4 E/BLOCKED |
| TTY1–3 | 真实前台PTY软件PASS；参数/.env/全字节/锁/监护恢复；真实USB/UART/控制线E/BLOCKED |
| CT1–7 | 独立242/242已放行，含17自写/223回归/2真UML矩阵；真实MCU为E，不用host-sim代签 |
| JS编辑配套 | 真实TextMate/TS语言服务/Prettier及VSIX已9/9和42次字节验证通过，最终独立发行/真实ExtensionHost已通过；旧Lua扩展只读；真实Extension Host五项已通过；人工键盘/目视主题未测 |

## E / BLOCKED 与交付边界

真实私有npm/Git鉴权、物理探针/MCU/UART/USB及控制线、其他在役Boot版本黄金件及人工键盘/主题目视检查均需对应凭据、设备或人工环境。已先准备实际pyOCD项目隔离运行时、真实UML kernel/静态BusyBox/rootfs和PTY环境，允许的可验证工作继续完成。真实设备刷写/复位、宿主insmod、系统安装与远程push尚未授权；本地包/Git bundle/源码/证据不因远端缺失停止。

当前原生发行资源只实测Linux x86_64/glibc与Node24.15.0/Ninja1.11.1，不把同机新前缀安装称为跨发行版/架构兼容。性能冻结Core为ba50171，完整原始commit和tar指纹明示；不把P0微基准或未测完整固件的速度代入本结果。
