# 独立产品仓

本仓与其他Jmake仓在code目录并列，各自独立Git，不使用总仓、嵌套packages或子模块。原work仓和已签交付只读保留。当前源码由原历史净化得到；作者、时间、说明、父关系及必要测试资产保留，提交哈希重新计算。旧/新映射和逐提交校验见相邻code/.cleanup/，该目录不属于任何产品Git。

源码、通用测试、必要Golden和文档进入Git；安装包、bundle、生成HTML、完整日志和工程验收大件写入忽略目录或独立归档。不要按扩展名删除二进制Golden，也不要忽略pyOCD手写dist源码。

原签收记录引用的是旧仓提交，不自动成为净化版本的签名。历史提交和标签名称保留用于追溯。当前各仓已分别配置 GitHub 与内网 GitLab 推送地址，以 `git remote -v` 查看实际配置；远端推送不代表硬件验收。

Core 的构建、默认测试和单包发行只使用本仓文件。Firmware、Console、pyOCD、CTest 与 Core 的集成测试由各插件仓维护，统一入口为 `npm run test:core-integration`。CTest 的软件集成已纳入其默认测试；真实 UML 测试通过本仓 `.env` 或进程环境变量指定 Linux、BusyBox 源码，在 `npm run test:uml` 中直接构建并运行，输出位于 `build/.ctest/`。旧的联合发行快照验收已删除，各仓保留自身安装和集成回归。
