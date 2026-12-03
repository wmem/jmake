# 早期交付的边界与未测项记录

本页保留先前使用指南中的固定环境、性能和签收范围，仅供历史对照；“本次”“当前”指当时的交付。现行功能边界见[当前指南](../../guide/limitations.md)。

## 已知边界与未测项

当前交付为本地软件发行；专项矩阵在 docs/development/acceptance-matrix.md，原始独立报告按阶段保留。通过、未测和用户授权边界分别记录。

| 范围 | 实际边界 |
| --- | --- |
| 实机 | 物理pyOCD探针、MCU编程/读回/复位、USB/UART拔端和控制线电平为E/BLOCKED。已有真实SDK/控制流、PTY、host模拟与生产Boot C互通，不代替板卡验收。 |
| 私有服务 | 真实私有npm/Git的鉴权、权限撤回无凭据，E/BLOCKED；本地Git与真实回环registry已验。 |
| 编辑器 | 原VSIX已通过真实VSCode1.96.0 Extension Host/API，人工键盘体验及目视主题颜色未测。Node24新语法与Editor嵌入Node/TS版本可能不同；跨行JS内部颜色及动态数据类型推断边界见编辑器文档。 |
| 宿主发行 | Node24.15.0、Linux x86_64/glibc、Ninja1.11.1为实测组合；其它宿主/架构未测。Core tgz含本机编译的原生runner；同机空缓存/新前缀不等于跨发行版兼容。 |
| 内核 | 实际客体release为6.8.12，不能称为Ubuntu -138 flavour ABI。外部模块另测真实7.0.0-44准备树。必须提供匹配配置、generated headers、Module.symvers；源码或modules_prepare不足。原6.6.157强制门已取消。 |
| 路径 | 空格、中文、引号、美元、井号、反斜杠、冒号等有实测；Ninja文本路径中的NUL/CR/LF、制表符和竖线显式拒绝。Kbuild/GCC自己的路径和参数限制继续有效，不做目录前缀别名掩盖。 |
| GCC长参数 | rsp真实通过2500宏；本机GCC driver仍会在单个150000字符参数/12000宏的内部cc1启动触发ARG_MAX。不是无限长度承诺。 |
| 增量 | Core默认按mtime、显式命令和输入集合跟踪，不默认读内容hash。保留mtime的手改/未声明外部工具内部更新应显式clean。CTest保留原业务缓存/协议身份算法，不把它扩为Core默认内容缓存。 |
| DTC | 数据模块依赖链不支持top-level await；最终树须为可序列化结构化数据。普通import不自动merge；动态额外文件须列inputs。生成读取模板/wrapper按旧语义归一CRLF，直接render保留输入换行。 |
| 失败恢复 | 普通Rule按F02作废未确认组；preserveOnFailure保存旧发布物。进程被杀后由下次受管入口恢复，不能声称死进程同步finally。明确in-place仅接管未拥有或同API拥有的文件，拒绝不同producer双写。 |
| 清理 | Core仅删除明确受管输出，Kbuild私有M与CTest业务cache可保留；测试目录用ctest clean范围管理。源码/安装树/锁/未知文件不随普通clean删除。 |
| 性能 | 真实cmlib core组件已多轮对照；Jmake no-op/单源中位比Xmake约慢47.8/18.1ms。测量冻结Core ba50171，完整固件/其它工程/设备不由该组件数据代表。 |

兼容调整I023：旧Cautest纯空Case选择实际退出2；新插件在零Case、只有selection_error且无基础设施/清理故障时退出4，与空Job一致，真正ERROR仍2。用户最新授权允许建议/记录后推进，原/新/理由/影响与旧实际对照完整保留在 旧 Git 历史中的 DECISION-LOG.md；当前合同以 docs/spec/ctest.md 与插件 docs/usage/commands.md 为准。

本次没有远程push、真实设备动作、宿主insmod或系统级包安装。真实VSCode与Xvfb只下载/解包到work/.cache的隔离环境；Linux/BusyBox和旧工具仅从只读来源复制到隔离副本。
