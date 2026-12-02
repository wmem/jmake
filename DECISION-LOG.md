# Jmake 实施决策

## I001 · 2026-12-01 · G0-BASE · 已获批准

用户本轮授权覆盖文档中“待启动”和“无 HEAD 待授权”的历史状态。仅在 work 开发、创建初始本地提交及隔离分支；四个 Git 包保留独立仓库，位置定为 work/packages/<name>（父仓忽略其内容）。不做远程发布。产品合同仍以 docs 的最终决策和本轮用户指令为准。

## I002 · 2026-12-01 · G1 · 实施选择

冻结 docs/development/p1-api.md 和 src/core/types.ts 为首批公共接口。Main 拥有类型、注册与实例规划；Worker A 拥有通用图/受管执行，Worker B 拥有 CLI/请求生命周期，Reviewer 独立建立黑盒证据。接口调整由 Main 通知后统一修改，不改变批准语义。

## I003 · 2026-12-01 · G0 · 配置可见性

当前 turn_context 真实值是 gpt-6.1-sol/high；未暴露 Fast。原生 spawn 可显式选模型/effort，未提供 service_tier；按用户最新授权继续，并逐个核对可见记录，未知值明确保留。未修改 Gateway 或全局配置。

## I004 · 2026-12-01 · 全阶段 · 用户追加授权

原合计 jobs≤10 物理核的限制取消。nproc 与进程 affinity 实测可用 20 个逻辑 CPU，Main 可统一分配全部 20；不允许每个并行 Worker 各开满 20。当前 Graph/CLI/Reviewer 各限 -j2，Main 轻量 TS/测试，后续内核构建按剩余预算分配。仿真任务最多 2 个不变。权限现为 unrestricted/never，已直接执行成功，无待批准管理任务。未修改父目录旧文档。

## I005 · 2026-12-01 · 全阶段 · 用户最新执行策略

用户再次明确“环境没有 CPU 限制，可以使用所有 CPU”。项目不设置额外 CPU 上限，使用实际可见全部资源（目前 20 逻辑 CPU）；Main 按任务负载统一安排，短小回归无需人为开满，单项大型编译可取得全部空闲 CPU。继续避免多个 Worker 同时各开满造成超卖，仿真最多 2 个不变。

## I006 · 2026-12-01 · 全阶段 · 用户最新授权

用户明确“仿真也没有限制”，覆盖 I004/I005 和初始授权中的仿真最多 2 个约束。CPU 与仿真均不设项目额外上限，Main 按环境实际资源、内存、磁盘与输出隔离协调并行。真实设备操作、宿主 insmod、系统安装和远程 push 的授权边界没有变化。

## I007 · 2026-12-01 · 全阶段 · 用户持续推进授权

用户要求环境阻塞时先完成可完成项；确需修改需求时给出建议、记录原/新/理由/影响并按建议推进。继续优先实现既定能力；不因环境缺口伪造 PASS，涉及真实设备/宿主操作/远程发布仍遵守具体授权边界。

## I008 · 2026-12-01 · Kernel 环境准备 · 实施选择

从批准的 Ubuntu/BusyBox Git HEAD 只读 archive 至 work/.cache/guest，以隔离源码副本和 O= 目录构建。实际 Ubuntu kernel.release 为 6.8.12，不用源码目录名冒充 Ubuntu -138 ABI。jobs14 的 kernel+modules、静态 BusyBox 已真实退出0；rootfs 真 UML 启动/关机退出0。保留脚本、配置、Module.symvers 和日志，后续用同树接 CT2/3。尚不签收实际 Case/ABI。

## I009 · 2026-12-02 · G1/P2 动态依赖 · 实施选择

Ninja 1.11.1 的 GCC depfile parser 把头文件名中的单引号拆开，导致 no-op 重编。不是改变文件名要求或目录前缀别名：原生 runner 读取 GCC Make 转义，转换为 Ninja 已支持的 deps=msvc 依赖行接口，以完整真实绝对路径记录 .ninja_deps。编译器 argv 不变、不逐边启动 Node、不默认内容 hash。真实含空格/单引号/美元头的首编、no-op、改头重编 fixture 已过；Reviewer 保留原反例独立复验。旧 .d 在工具启动前删除，防止成功退出却复用历史 depfile。

## I010 · 2026-12-02 · P3 API 写锁 · 合同修复

独立Reviewer实测spm维护API可绕过install持有的工程锁删除在途包。Main公开导出既有withProjectLock（同一ALS重入/原生flock），spm普通写API和Installer同样包住整个操作；只读list/status仍不写状态。当前根清单的依赖scope优先历史dev位，与旧xspm同义。另修Command返回字符串时--json必须JSON编码，防机器输出成为裸文本。均为已批准语义的缺陷修复，不改变产品能力。

## I011 · 2026-12-02 · FW4 通用保旧输出 · 实施中

Rule新增可选preserveOnFailure，默认false保持F02。Graph Worker实现原生完整备份提交、失败/恢复时幂等还原及显式失效代次，真实final文件仍在Core所有权/验证内。Firmware本身仍同目录临时生成和校验后原子发布。待中断窗口和独立审阅通过才签FW4，不用只托管staging绕过最终产物合同。

## I012 · 2026-12-02 · 公共插件执行锁 · 实施选择

公开根导出withProjectLock并不能让私有npm树中的插件凭空解析运行CLI的包。Context新增ctx.withProjectLock(fn)，供插件持同一可重入工程锁覆盖managed执行和后续inspect/receipt读取；无需插件私有导入或依赖Node父级偶然解析。字段由Main统一，默认写操作互斥语义不变。

## I013 · 2026-12-02 · CTest 自构建接入 · 实施选择

保留旧Native/Kernel/BusyBox/rootfs等构建算法，采用显式ctx.buildTransient(targets,refs?,options?)提供临时Target完整请求，避免重复default或要求额外配置入口；只在显式Step调用。Main统一实现，和原ctx.build同生命周期/结果/重入限制，临时声明不污染原Registry。当前成功实例metadata随结果交接，动态协议ID可放受管ctest-info角色。两组正式CLI实测覆盖正常/no-op/静态依赖/请求身份、默认一次、隔离、冲突/空映射、Hook递归与after失败无角色。未把ctx.managed成功充作完整请求。

## I014 · 2026-12-02 · DTC 可观察兼容 · 合同修复

独立真实Lua/JS差分发现生成CRLF读取、debugData截取时点和debugMatch结构偏差。恢复旧行为：生成读取template/wrapper归一CRLF到LF，直接render字符串保留换行；debugData在补name前快照，debugMatch为扁平templatePath/matchedObjects。DataOptions.metadata形成effective config贯通规划/运行及身份，避免只在规划生效。

## I015 · 2026-12-02 · 共享文件生产者 · 合同修复

顺序请求不同Profile曾能双写同一路径。Core持久记录逻辑producer和recipe并在写前、只读validate时校验其它owner引用；同recipe跨Command/Rule允许，全局单次声明稳定身份允许正常命令/输入演进。DTC按规范化配置区分变体，不hash数据文件内容。冲突不写owner；同owner或当前请求覆盖全部旧owner可明确更换。Rule.producerKey是通用规则库身份字段，不为DTC另造私有状态。

## I016 · 2026-12-02 · CTest CLI 保持行为 · 实施选择

公开Command增加repeatable选项、显式CommandResult结构退出码和选中的命令errorExitCode。保留CTest筛选多值、FAIL/ERROR/config/no-selection区别，不改Core五命令，也不靠process.exit或解析日志。普通handler返回和取消130不变，四项正式入口/类型转换测试已过。

## I017 · 2026-12-02 · 执行阶段递归边界 · 合同修复

独立Reviewer用before闭包捕获外层Task ctx复现普通/瞬时请求绕过callee.phase。Main以AsyncLocalStorage记录实际配置/规划/请求/Hook/Installer调用链，在Context与Lifecycle入口同时拒绝递归build；不依赖被借用对象身份。规划/配置的managed写入同样禁止，Hook/Installer的显式managed仍可用。39项CLI/P4/瞬时综合回归已通过，不新增产品能力或放宽原限制。

## I018 · 2026-12-02 · 模块安装准备态 · 合同修复

Main复现Installer仍在运行时另一命令可消费临时ready文件。ready现在显式分preparing/success，只有同一Installer异步调用链可内部use准备中的包；其它命令和list均视为pending，全部成功才公开就绪。每次use即使已有缓存也复核准备态和安装树。安装写前拒绝受管root/manifest/lock/loader/ready符号链接重定向，保留外部文件。五项真实CLI/本地npm回归通过，交独立复验。

## I019 · 2026-12-02 · P5工具独立审阅 · 合同修复

Reviewer复现pyOCD同request_id但错误operation被flash接受（A），以及probes FAIL/exit0被接受（B中）。独立包55585a6同时校验ID/operation和所有操作PASS，Python probes成功明确标PASS，作者23+5及独立原反例通过。Firmware显式in-place在managed恢复前snapshot未确认candidate导致重试多转换一层（A）；插件在同一锁内先执行空输出managed请求完成恢复再读输入，不引入私有Core接口。跨owner原in-place fixture被正确拒绝，改为未受管输入正例并保留独立跨owner负例，禁止以方便API绕过共享生产者保护。FW修复等待独立原例复验。

## I020 · 2026-12-02 · P6性能与配套编辑器 · 实施选择

真实性能选取现有cmlib fc509b7的core子组件，18库实现/24原目标/83原Case，非完整固件。两工具同快照/实际参数/编译器/-j20，主五轮与只清输出补五轮共60构建均成功；no-op/单源Jmake略慢如实报告，verbose pilot排除且留证。冻结Core ba50171和脚本版本/argv/分布全部留存，不以更早P0微基准代签。阶段任务书另要求JS四标签编辑配套：旧vs-xtpl只读，work/integrations/vs-xtpl-js采用新扩展ID/语言/后缀，不接管旧Lua.xtpl，不新增第五个Jmake Git插件；按真实TextMate/TS语言服务/Prettier验证，GUI缺环境E单列。当前CPU/仿真无额外项目上限；guest准备脚本默认nproc，仍可由Main用JMAKE_GUEST_JOBS协调明确预算，历史首编14保持原证据。

## I021 · 2026-12-02 · 阶段门闭环与主仓集成

G4 Reviewer锁FW c0f079b / TTY 3ea9b6e / PY55585a6，以24自设计+59作者例独立重跑共83/83、0skip放行软件范围；两A一B中均原例关闭，报告95dcd48已合069fb7c。物理设备/其它在役版本E仍BLOCKED。Main新增可复制手册工程2/2，主仓完整回归212/212、0skip、exit0（新增P5/P6测试此前由各独立批次验证，最终发行另整体验证）。原生runner以-Werror实际编译exit0，P6证据清册3/3；edoc先因四个非正文证据链接违反规范失败，改代码路径后validate/outline/build均exit0并保留初始失败。

## I022 · 2026-12-02 · P6交叉联调夹具 · 实施选择

examples/firmware-pipeline使用真实arm-none-eabi GCC生成Cortex-M4 ELF，公开objcopy文件Rule输出BIN，Firmware Rule填offset1024/capacity128运行头再生成LZ4升级包，完整统一图实际exit0，产物CRC/还原验证通过。测试EXAMPLE平台不声称在役板兼容，不接设备。最终发行夹具将直接消费该ELF/BIN做pyOCD离线范围校验，和DTC C/H/SV、原生CTest及四包Git安装同工程联调。首次Main冒烟有一次fixture跨命令环境变量未保持导致声明变化被正确拒绝，统一环境后通过；不记产品缺陷。

## I023 · 2026-12-02 · CTest空Case退出分类 · D类建议已按最新授权采纳

原合同强调保留旧测试行为。Reviewer实际只读运行旧cautest b9cce34确认：旧CLI只承诺空Job退出4；真实CTP目录完成但显式Case无匹配时旧实现记selection_error、零Case、退出2。此前新commands.md/I016把Case也描述为4，不能用新作者文档倒推旧合同缺陷。Main建议新插件仅在纯空Case选择、没有协议/构建/清理/collector等基础设施故障且零Case执行时返回4，其它真实ERROR仍2。理由：与空Job统一，调用脚本可区分未选中和运行失败；影响：此窄场景退出码2→4，报告仍保留selection_error与零Case事实。已向用户说明，并按其最新“需要修改需求时给出建议、记录并按建议完成”授权采纳；Reviewer分类D，不能冒称旧Case4行为或未批准新增验收门。原对照日志由Reviewer保留old-contrast.log。

## I024 · 2026-12-02 · 发行组合首次回归 · 示例链接修复

五个npm包、五个独立Git bundle与JS模板VSIX已真实打包exit0，源提交/完整性/文件清单保存在初始preflight-manifest。新前缀/空npm cache四Git消费成功，DTC/程序/固件运行到实际ARM ELF时pyOCD正确拒绝：GNU ld默认PT_LOAD包含ELF文件头，起始物理地址0x08000000早于APP允许0x08004000。修复示例app.ld显式PHDRS，排除下载段前文件头；未放宽pyOCD范围校验。实际重链接readelf为非空LOAD0x08004000+0x484、空LOAD忽略，ELF和填好运行头的BIN离线check均exit0。初始失败日志/manifest完整保留，待新候选包完整重跑，不从手工续跑冒称发行门已过。

## I025 · 2026-12-02 · 完整离线手册与独立版本 · 发行准备

CTest docs-only1de6a2b恢复/适配完整27页usage与33个实际可读正文文件，产品src/assets/package/scripts相对冻结3f1ce46为空差分；完整HTML已入独立Git。Main真实Chromium打开Core48页/点击151内部链接、CTest33页/点击100链接，均零pageerror；首次child浏览夹具预期忽略了合法anchor字段，修正夹具并保留失败后全过。三工具本地main与v0.1.0-dev.1、CTest main/v0.1.0均本地集成，无远端。统一发行另附两个可打开HTML及JS VSIX，清单记录独立提交与校验，候选组固定后供最终Reviewer消费。

## I026 · 2026-12-02 · 缩小编辑器环境缺口 · 隔离验证

继续完成可准备环境：官方VSCode1.96.0与Ubuntu Xvfb仅下载/解包work/.cache，未系统安装、未改全局profile。原VSIX SHA84fb94c...5658不变，真实ExtensionHost Node20.18.1/Electron32.2.6自动激活/工程.tpl/补全/实际格式化与CRLF/诊断行号、旧LuaVSIX共存五项实际exit0。Reviewer已独立再跑同字节安装件/唯一runId并确认exit0。只剩人工键盘/目视主题未测，不再写缺ExtensionHost软件证据。新增验证脚本允许独立证据目录，不改变产品src/原安装件。

## I027 · 2026-12-02 · 最终JSON机器输出合同修复与候选版本

Main实测Task返回function/Symbol时--json exit0输出裸undefined，Reviewer在候选001另复现toJSON返回undefined同类A。Core69df5c8打印前检查JSON.stringify的顶层undefined并转为非零/有效JSON诊断；普通void返回success、显式空data为null及原退出码保持。Main19项相关CLI回归、最终257/257全套（134.19s）均exit0，Reviewer19项+原7变体独立复验关闭源码反例，候选002待重装。将Core候选版本更新0.1.0-dev.2以区别已知缺陷001的dev.1，四工具版本保持各自独立。无新产品需求；不能以001九项正例掩盖新增A。

## I028 · 2026-12-02 · 最终发行软件放行

Reviewer a28493a已合e0e971c：candidate002/Core dev.2 452b310，manifest SHA4b24cad...e6491，独立10/10（9自设计+1作者流程外部原样副本）exit0/0skip/33.09s；相关CLI19和原7变体、同SHA VSIX真实EH五项独立通过，JSON A在实际安装件关闭，无开放A/严重B。Main同组完整组合1/1exit0/11.53s。最终仅收敛报告/交接/状态/完整HTML，不能假称新运行代码已测；用finalize-release逐字节/实现树核对已验002与最终包，保持四包和VSIX原SHA、Core runtime字节/元数据不变后本地封存。实体设备/私服/人工键盘主题及其它宿主E仍保留。

## I029 · 2026-12-02 · 最终封存完成

Main封存脚本exit0，final manifest SHA00401262a1cf43bdac2711ffc87729ac80b8937d9bc654c37558fcb7d8559703，Core425ede2/tagv0.1.0-dev.2。Reviewer0c79fc4独立解析实际317个tar条目：只11文档变化，非文档字节/权限/类型/链接和package.json全相同，src/native/examples不变，四工具tgz和VSIX相同；根副本与finalization双摘要一致。真实新prefix/空cache五JSON快捷检查、最终两HTML36页116链接均exit0，无新增A/严重B，软件及文档封存放行。后补封存证据独立归档，不循环重包已签产物；E物理设备/私服/人工键盘主题和其它宿主仍保留。

## DOC001 · 2026-12-02 · 文档质量整改 · 用户明确授权

本轮独立文档任务保持API、CLI、协议、退出码及产品测试标准不变。当前接口说明集中在 docs/reference；阶段API页改作兼容入口，原正文保存在 docs/development/history/interfaces 并标明历史。README首先服务发行版消费者，源码开发是第二条路径。四包手册由各独立仓维护，根预览显式组合，不凭空提供远端Git地址。

Agent按任务从AGENTS/routes读取对应API、源码和单测，历史、证据、发行与生成物按需展开。新预览明确未签收，与封存HTML不同；63个release和598个实现/分发资源按字节保护。独立审阅分A–E，不把C建议或D新需求变成产品阻断；既有I023空Case 2→4与实机E继续明确。

## DOC002 · 2026-12-02 · 文档整改放行 · 独立复验

Reviewer fc53428独立确认首次Hello/Native、8类两跳路由、五HTML的160页583链接/19跨项目及63/598保护，开放A/严重B为零；后续仅添加交付报告和最终预览快照。Graph交叉10页50条命令关闭4项有证据的文档问题，负例非零与脚手架预期纠正原样保留。发现Core after失败的人类CLI不展开原异常，本轮仅说明BuildError.result排障入口，不扩大产品开发。四独立包文档按各自Git提交合入main，版本和协议不变。

DOC002补证：最终报告加入后，Main五份预览163次页面访问/590次链接点击通过；Reviewer9edbcd9追加111页联合产物的10入口/62点击，SHA014aacdb5c996d1fda00a1454d8fb417b00c6f6be4aa732ec999b906c2d3524b。四包HTML与先前全量检查相同，补证只归档不触发再渲染封存或当前预览；独立文档门完整关闭。

## MCU001 · 2026-12-02 · 正式迁移启动 · 用户已批准

新任务按审核的KY3134 M0–M6实施，替代预检文档“未开始”状态。复用唯一Main与三个既有native Worker；旧KY3134和三依赖主树只读，迁移工作树置本仓migrations/并由本地exclude忽略，源码仍分别独立Git提交。基线另设detached全树与三旧pin，Host另树避免Xmake配置争用。原用户允许全部逻辑CPU/所有适用仿真并发，当前20逻辑CPU在基线与SDK测试间动态分配，不设旧10核/2仿真上限。

## MCU002 · 2026-12-02 · 公共适配接口冻结 · 技术实现

cmlib导出异步sources({modules=['core'],os?,cpu?,adapters=[],integrations=[]})，返回绝对files/includes、空或真实defines/cflags、groups与perSource；不自动补依赖或推广项目私有宏。MSP保留systemIncludes及13个RT源码专属宏，Boot导出components和entry:false显式嵌入集合，保留soft独立ABI。项目自身的编译/链接组合桥仅用公开TargetSpec/Rule表达每源argv与真实产物；当前@jmake/c缺每源参数不先验当bug，也不擅增Core产品范围。源序变化须核对注册表与链接效果，不以集合相同代签所有可观察行为。

## MCU003 · 2026-12-02 · 现行边界与差异

原KY MCU AGENTS的A–E字母定义与本次用户要求不同，按用户最新分类执行并保留差异说明。先前预检NOTES的“DTC非必须”以新任务书的尽量DTC/唯一板根目标覆盖。I023已有旧2→新4事实，迁移如触发该空Case场景要单列认可/回退议题，不能因原Jmake已批准差异就声称本工程保持旧码。此项尚无迁移实测触发，不阻塞无关M0/M1工作。

## MCU004 · 2026-12-02 · Host负向构建保持原失败分类

旧Workflow实际编译/链接失败且匹配诊断才PASS，意外成功或缺诊断为测试FAIL1。早期迁移negative-check producer把断言放Rule内，使不符合预期时变Core构建ERROR2；这是迁移偏差，不是新合同。采用negative-attempt JSON角色仅确认真实尝试，Workflow按原断言给SUCCESS/FAIL1；启动器缺失/取消为ERROR2，不签ELF/负例成功假凭据。四个真实GCC/启动故障分支0/1/1/2已逐项复验，原C expected-exit不动。

## MCU005 · 2026-12-02 · 公共数据与参数保真

四固件Base已真实Jmake构建0；455编译单元与旧真实GCC argv在仅工作树路径、Firmware头目录、depfile记账和字节相等clock生成头路径归一后逐token有序一致，4个链接参数和对象次序也一致。Boot/App各增加8字节与当前Git版本+dirty身份字符串增长对应，Flash/RAM边界、Boot8192栈与App72032堆不变，原镜像CRC/HEX/向量检查已0，后续薄适配仍须复验。DTC Board根已聚合layout/clock/RTOS/硬件组件defaults，4固件data驱动源模块选择、ABI、定义与语言；JS图不塞进DTC。

## MCU006 · 2026-12-02 · I023真实迁移出口差异 · 待用户选择

原要求/行为：旧System Job执行--case且没有标准C Test Run Step，真实拒绝exit2，无测试动作。拟保留：现Jmake/CTest纯selection_error返回4，仍无测试动作；不暗改独立插件既有合同。理由：替换前端已存在I023与命令文档差异，保留统一错误类别无需项目私有fork。影响：检查确切2的脚本需认可4，非零拒绝与设备安全不变。任务书M4明确要求获得认可或回退，Main已发异步选择；未以用户沉默代批准，也不阻塞无关构建/测试。真实System Case结果/名字已按原行为修复，不将steps-only中间态签为保留结果。

## MCU007 · 2026-12-02 · 旧App ELF安全封装缺陷 · 技术修复

原Xmake和首次Jmake的App section均从08008000起，但GNU ld自动PT_LOAD把ELF文件头映射到08000000前缀，现行严格PyOCD按实际下载段拒绝；不放宽App允许分区。显式PHDRS只排除该前缀，原flash flags7、data/bss/heap/stack完整tuple保留，额外TCM段为空。Main同objects旧文本重链实证全部27个section字段和字节（含symbols/reloc/debug）、entry/ARMflags、RAW BIN逐字节相同；非作者另树独立重复通过。无MCU运行、存储边界、ABI或协议变化，不是新增产品范围。原27份DTC对照现在明确26份全文byte等同，App LDS仅剥离带标记PHDR封装后原section全文byte等同；不能继续声称27份原始文件全同。实现b11058d，Root73e1bd1接三工具命名导出。

## MCU008 · 2026-12-02 · I023范围收窄及可重定位交付

MCU006不再等待沉默：任务书M4允许差异认可或回退。非作者原例证实System没有标准C Run Step时在建立Session前拒绝，原2→新4不属于已批准“真实CTP目录完成后纯空Case”的窄范围。按原行为兼容回退，仅内部reason使该预检selection_error恢复2，不改变错误文案、真实CTP空Case4、空Job4、普通0、断言FAIL1或实际buildERROR2。CTest独立fix/ky3134-system-case源码55117d4与新包0.1.1 SHA60e4d422...3777，经Main和另一位独立Reviewer实际tar空cache复验六路通过，合独立main27460c3/fea8850。旧0.1.0包/封存件不动；不是未经批准新增D语义，用户先前未答的选择已按任务书回退分支解决。

产品2f00022真实install--update更新模块锁与五包SHA；包目录默认改为工程../../../packages（与../../../deps同级），JMAKE_RELEASE仍可显式覆盖。Main在该结构真实npm安装自然生成稳定相对锁路径../../../../../packages，避免空bundle恢复时因安装路径制造tracked锁dirty；不手工改锁。安装和后续命令需保持同一来源声明；Main一次遗漏env被正确拒绝，保留原失败后用相同声明复验。

当前工具完整检查：Core dev4原261项首轮259通过、1项旧Xspm参照布局缺失失败、1项旧CLI参数未给而skip；补齐只读旧仓symlink和dev3实际CLI后相关6/6通过0skip。首轮失败不冒充全PASS；测试写入79份旧证据及1034新结果均只在独立tools工作树，已压缩归档后恢复原tracked证据，移除临时链接，source clean，原63封存件逐字节不变。新CTests源码相关49与Main/Reviewer实际包六路也通过。

## MCU009 · 2026-12-02 · 用户明确接受System --case退出4 · 覆盖MCU008的回退选择

用户现已回复此前异步问题，明确选择“接受既有Jmake退出码4（推荐）”。问题已披露实际原2/新4、两边都拒绝且零测试动作，因此按最新明确授权让本工程的System显式--case拒绝返回4。原I023批准文案仅涵盖真实CTP目录后空Case；此处是用户现在明确认可的范围扩展，不能倒称原始合同已覆盖。理由是新前端统一未选中分类；影响仅匹配精确2的调用脚本需接受4，仍为selection_error并不运行步骤或设备动作。

此前按任务书允许回退的CTest0.1.1/六路复验/三profile完整矩阵及candidate001/002均保留原版本证据，不覆盖或伪称符合最新4。Worker正发布独立新0.1.2：仅无标准RunStep且显式--case预检4，无case的其它不支持override仍2，真实CTP空Case4、空Job4、断言1、基础错误2不变。Main与Reviewer将对实际新tar定点复验，更新新锁/源后重新冻结最终包。原release0.1.0及封存Jmake签收件仍不改。

## MCU010 · 2026-12-02 · 最终软件交付签收

冻结源74dac4e、manifest3c7f52bd3a5393bbe459c7ef0c2b6ff221fc7594c8e578e053b7cbc77a5c3bfe。Core4/CTest0.1.2及三个原设备包，10源码bundle+5包+267本次成功产物+当前MCU HTML。Main新三profile各103/2401/89receipt全PASS，最终空prefix/cache真实455CC/4Base/Host11/Case4/offline+source clean通过。非作者cc75d1e、1e5a8b0一次空HOME/cache本地离线消费四Base/Host/Driver有效场景、267hash/12实例/LOAD/CRC/3页5链接均PASS，无未闭A/严重B。其额外alias断言不属合同，原失败记录保留，只读验证器收敛，不重跑产品或改冻件。原63封存件及旧四库原HEAD/clean已复核，性能慢于旧工具如实交付；E硬件/私服/其它宿主继续明确。后补报告/交接/本地归档不重打已签软件。


## PERF-20261202：独立 P0/P1 候选

用户已批准全部可用逻辑CPU/适用并行；本机nproc与affinity均20。性能实验固定-j8只是配对控制，不是开发资源上限。旧正式10仓与695份release/delivery文件保持，所有改动只在perf/core-p0-p1、perf/ky3134-p1及新证据工作树；无合并、迁回、路径重定位或硬件操作。

真实观测先行：原plan大部分是Graph反复检查约1900 tracked路径；完整Git收集本身约90ms，序列化约19ms。因此修通用Graph只读检查去重，不为KY3134增加Core Git状态模块，不删实际输入。快照只活在一次inspect，结束fresh复核并在变化时回原逐输入检查；所有写路径/恢复/执行保持fresh。发现旧native输出leaf替换可先覆写外部数据的安全合同缺陷，独立原例复现后修完整组exec前检查与pending重试，不以安全换速度。

DTC采取显式prepareDTC纯组合增补，返回同次prepareGeneration的generation及Rule，旧API/默认/错误时机/执行新鲜求值保持。调用方主动选择一次准备，不隐式缓存任意JS；tree是模板渲染后树，不普遍等价于独立evaluate先验树。当前MCU模板不修改树且实际plan逐字节一致。每Target显式共享一次完整Git路径列表；tracked成员增删、mtime、HEAD/dirty、外部ABI/锁、生成头仍真实敏感。没有默认内容hash增量。

不新增性能或功能判据，不把Main实现选择当成用户新语义批准。真实需求变化仍须向用户列原/拟改/理由/影响；本轮无此未批变化。硬件、私服、其它宿主仍E/BLOCKED；perf内核计数器拒绝另列E，改用Node profile与strace交叉观测。
