# G5 完整发行独立审阅

Reviewer 的最后一批范围是本地发行与可恢复源码、公开资源定位、完整A01–A20索引、冻结性能证据和独立JS模板编辑器。没有修改产品实现、发布远端、安装系统工具或操作设备。最终冻结组为 `release/candidate-001`，manifest SHA256 **47b0cf888dc4d758c5f5de666774c1eeddb2257035d7103b023360d586c5bb07**。独立发行9/9 fixture通过（8个自写检查 + 1个作者流程在外部原样副本实际执行），零失败、零跳过；另独立真实Extension Host进程exit0、5项检查通过。随后Main发现且Reviewer在安装件独立复现Core JSON边界A：Task返回函数/Symbol或toJSON返回undefined时exit0输出裸undefined。001保留九项+EH证据，但**暂不能作为最终无缺陷放行组**；修复69df5c8和候选002待独立验证。旧preflight未参与最终结论。

## 方法和版本边界

`tests/release/review.test.mjs` 为每项检查建立临时目录。实际安装使用独立的用户前缀、初始不存在的npm cache、空NODE_PATH；Core通过交付tgz安装，四插件由各自bundle恢复的精确Git commit进入工程私有modules。临时路径含中文、空格、单引号和美元符号。没有借用源码dist或父工程node_modules作为消费结果。所有调用保留程序、argv、cwd、PID、时间、退出、stdout/stderr及显式覆盖环境；manifest、ref、sha和当前receipt另有机器记录。

候选身份测试核对每个tgz的SHA256/npm integrity、bundle SHA和commit可恢复性，并比较上一阶段已批准的实现树。Core比较src/native；Firmware/Console比较src/native；pyOCD比较dist/runtime；CTest比较src/assets。允许文档和发行入口在后续提交演进，不能把未知实现变更默认为原阶段PASS。编辑器是独立ID的VSIX，不是第五个Jmake Git插件。

模型可见任务配置沿用gpt-6.1-sol/high；实际tier不可读回，记录unknown。真实设备、私服鉴权、未测OS/架构以及人工键盘/主题检查保留E边界；实际Extension Host自动化五项已由后补独立运行证明，不再整体声称Extension Host未测。

## A01–A20逐项出口

| 项 | 既有独立证据 | 本批发行衔接与边界 |
| --- | --- | --- |
| A01 最小工程 | P2/P3与G4 Native | 候选实测PASS：安装后真实生成头/C/SV、运行host ELF和CTest |
| A02 通用Core | P1独立Rule/Task/Command | 候选实测PASS：无工程Core依赖的第三方Rule包，经公开入口生成文件 |
| A03 参数 | P2 C的分层/replace/Profile与真实argv | PASS，实现树相同；性能中独立复核实际有序flags/includes |
| A04 链接与ABI | P2静动态私链/interface隔离、语言ABI反例 | PASS，实现树相同；G4真实Driver公共Linux角色/错误ABI已验 |
| A05 Profile | P1/P2与CTest双Profile、同名依赖精确默认选择 | PASS，对应冻结实现树与G4当前receipt相同，不重新发明选择规则 |
| A06 工具链 | P2本机/ARM | 候选实测PASS：实际Cortex-M4 ARM ELF、objcopy BIN |
| A07 生成 | P1/P2/P4 | 候选实测PASS：真实DTC C/H/SV后并行消费 |
| A08 增量 | P1/P2普通输入集合、归档成员/flags/tool | 候选实测PASS：物理文件ns-mtime no-op与裸Ninja；性能重算全部场景动作 |
| A09 恢复 | P1 F02和P4 preserve、P5 firmware原地重试 | PASS，冻结实现树相同；本次不以发行成功代替原故障窗口证明 |
| A10 Hook | P1与G3捕获Context阶段边界 | 候选实测PASS：主动命令/查询无隐式Hook，完整build与CTest生命周期 |
| A11 并行 | P1工程锁/取消与P2/G4真实请求 | 候选真实Ninja -j4；历史性能固定-j20，同轮串行测量 |
| A12 Kbuild | P2独立真实.ko与G4真UML Kernel/Driver/ABI | PASS，实现树相同，且安装后Linux helper真构建/清理6.8.12 .ko；6.8.12 UML与实际host ABI证据区分，未恢复已取消的精确.157门 |
| A13 模块 | P3实际npm/loopback registry/alias/peer/optional/隔离 | 候选实测PASS：四精确Git插件prepare与私有安装；真实私服auth E |
| A14 Installer | P1/P3与G4 preparing/symlink保护 | 候选实测PASS：安装后实际Lua资源与模块就绪；不声称未授权系统安装 |
| A15 spm | P3旧锁/真实Lua/开发树/离线与旧工具差分 | 候选实测PASS：真实Git包的旧on_install经安装件native/spm-bridge.lua执行 |
| A16 扩展 | P1/P3 Command/API/Rule/Installer同一机制 | 候选实测PASS：四插件命令、普通公开Rule、CTest当前完整请求和非CTP能力 |
| A17 路径/clean | P1/P3/P4历史共享清理/别名/特殊字符 | 候选实测PASS：特殊字符独立prefix工程，clean只去交付物，不向父目录查工程 |
| A18 IDE/诊断 | P1/P2 JSON/真实编译数据库/失败定位 | 候选实测PASS：JSON及机器receipt/report；VSIX真实引擎与provider边界 |
| A19 性能 | 固定Core ba50171、真实cmlib core fc509b7 | PASS，已独立解析两份原始tar/native argv.bin，重算60构建、141/24、0/0、1/1、60/24负载、结果/符号、分布、源码和脚本SHA；无新速度阈值，未声称最新发行重新计时 |
| A20 发行 | P3早期实际tgz预验 | 已按冻结manifest独立prefix/空cache/四Git/资源/手册/VSIX实际运行通过；同宿主隔离不等于跨OS/架构的新主机 |

## 性能独立核查

该部分不重复作者summary断言：读取runs.tar.gz与configured-cold.tar.gz中的process、原生argv.bin、actions及ELF运行/符号记录，独立解码原始参数，规范化仅输出/depfile差异和两种等义链接脚本拼写，再比较编译语义与有序对象链接。核对5轮交替顺序、50主测+10保配置冷构建、每次24目标83原Case、所有退出0，以及原数组的中位数/四分位/min/max。源快照逐字节与两个只读Git commit比对；冻结Core tar与当轮脚本Git blob的SHA也核对。

主测不包含verbose pilot或smoke；两种cold定义区分，主机页缓存未清，不称冷机器。no-op和单源Jmake较慢的事实保留。Ninja外时间包含启动/配置/图/恢复/收尾，不能称精确图函数耗时。按原批准范围评估真实core子组件，不扩称完整固件/设备/CTest分派性能，也不凭测量胜负增加发布阈值。

## A–E纪律

已独立复现一项A（Core JSON机器输出），当前存在于冻结001；69df5c8修复待复验。其余未发现新的严重B。发行脚本的dirty/outside-root前置拒绝、候选完整性、独立源码恢复和消费均已实际落盘。C类非阻断改进与D类未批准语义不抬门；旧Case空选择2→新4沿用已记录的I023采纳，不改写旧事实。

E保留：真实probe/板卡/UART控制线、真实私服凭据/权限、人工键盘/菜单及主观主题/视觉检查，以及未提供的其它OS/架构/在役生产版本样本。实际VSCode1.96 Extension Host已补独立自动化，不能与这些人工GUI范围混淆。TextMate/Oniguruma、TypeScript/Prettier、provider适配器、PTY、UML和FakeConnector各有明确证明边界。未将任一模拟或包生成成功写成设备/GUI通过。


## 最终候选与运行

| 交付 | 固定提交 |
| --- | --- |
| Core0.1.0-dev.1 | 792ffa2（manifest记录完整40位） |
| jmake-firmware0.1.0-dev.1 | c0f079b |
| jmake-pyocd0.1.0-dev.1 | 55585a6 |
| jmake-console0.1.0-dev.1 | 3ea9b6e |
| jmake-ctest0.1.0 | docs1de6a2b；src/assets与已独立242项的3f1ce46相同 |
| vs-xtpl-js0.1.0 | VSIX SHA256 `84fb94c1795a50350a734ada1a99d5e4c363b88beb9a9929de917c7460425658`；src树与a991481相同 |

`JMAKE_REVIEW_RELEASE_DIR=<work/release/candidate-001> node --test --test-concurrency=1 tests/release/review.test.mjs`最终9/9，日志 `evidence/g5-review/final-candidate.log`。8项独立设计的检查和1项外部复制作者流程分开计数；该副本字节与候选Git提交相同，内部1项大fixture确实执行。最初副本继承NODE_TEST_CONTEXT时Node提示递归跳过，证据目录未创建因此判为fixture失败；移除此测试runner环境后才认可真实运行，未把exit0空执行算PASS。

四插件的精确Git commit在私有npm锁逐项对应，Core不依赖源码dist或消费工程偶然父包。实际生成C/H/SV后运行host程序；真Cortex-M4 ELF经objcopy、APP头、LZ4，pyOCD对ELF/BIN均离线检查；CTest真CTP和本次完整请求receipt、JSON/JUnit/HTML通过。no-op保持ns-mtime、裸Ninja可执行、clean删除交付物并保留源码。公开普通Rule第三方包没有工程Core依赖；安装后SPM真实Git+Lua bridge执行，四builtin API资源可读取。另通过安装件的Linux helper真构建`release_probe.ko`，readelf为REL、ABI/vermagic6.8.12/ARCH=um，clean移除；没有host insmod。该Kbuild消费工程使用单独ASCII路径，安装前缀仍含中文/空格/单引号/美元符号，不夸称重测所有Kbuild路径组合。

两份交付HTML都经过离线Chromium153.0.8010.12实际导航：Core9页26次内部链接、CTest27页90次内部链接，0页面异常。另逐文件检查安装件guide与全部CTest用户参考的相对链接。原始记录见 `manual-navigation/offline-browser.json` 和 `checked-links.json`。

## 后补独立真实Extension Host

使用已隔离准备的官方VSCode1.96.0和私有解包Xvfb，没有系统安装。独立调用：

```sh
JTPL_HOST_CACHE=<work/.cache/editor-host> \
JTPL_HOST_EVIDENCE=<review/evidence/g5-review/extension-host> \
node integrations/vs-xtpl-js/scripts/test-host.mjs
```

Node20.18.1/Electron32.2.6实际测试进程exit0，唯一runId `run-1796148980954`与本轮结果匹配；实际安装的VSIX SHA与冻结候选相同。5项检查为项目`.tpl`关联与自动激活、真实补全命令（context/标准库/局部成员）、真实Format命令和CRLF文本编辑、诊断原行映射与恢复、与旧Lua VSIX共存且`.xtpl`继续由旧语言处理。独立证据在extension-host/，完整命令、返回码、环境/两VSIX摘要及当前结果均保留。未读写旧工具源码，未修改全局VSCode profile。

候选manifest/editor README中的保守GUI E说明是打包时状态；后补的当前独立证据缩小E范围，未修改不可变candidate001。这里是一轮真实Extension Host及其5项自动检查，不膨胀为14项Node测试，也不冒称人工键盘或主题视觉已验。

001机器索引 `evidence/g5-review/candidate-001-result.json`（最终002索引待复验）、冻结manifest副本、所有tgz/bundle/HTML/VSIX摘要及源码树比较构成完整版本链。历史60构建是本轮独立审计的数据，不被加成60次新的计时。软件签收不等于授权远端创建/push/npm/Marketplace发布，后续设备或新环境须使用其实际授权与证据。


## 候选001后补A：Core顶层JSON结果

真实安装001后，function/Symbol及对象toJSON返回undefined三者均exit0，stdout为裸undefined；不是合法JSON。普通undefined仍输出success fallback，显式CommandResult空data输出null且保留code2，正常对象返回42均正常。原例见json-001.log和json-001/json-boundary/observed.json。这是既有JSON输出合同A，和此前I023空Case分类调整D不同。修复仅在打印前检查stringify顶层结果，不要求新增序列化语义；候选002必须真实重装复验后才能最终关闭。
