# G2 P3 独立审阅

使用正式CLI与公开use/Task/spm API，真实npm和Git临时仓库，不修改旧xspm源。已完整读本批合同；模型/服务档位记录同p2-review，实际tier unknown。证据保留命令、显式环境、PID、退出、文件mtime、配置修改序列及最终锁/状态。

| 项 | 分类/状态 | 原合同、复现与影响 |
| --- | --- | --- |
| S1 维护API绕过工程锁 | A，高，已修复并独立复验 | p3任务要求共享写操作互斥和跨命令竞争。install --update在Lua初始化Hook暂停持锁时，另Task调用syncDependencies(action:clean)已exit0且删掉正在初始化的包。initial-p3/maintenance-lock/fixture/observed-lock.json记录cleanExited=0、exists=false。106345e公开写锁包装维护，原反例已过，见p3-first-fixes。 |
| S2 旧dev覆盖当前普通分类 | A，已修复并独立复验 | spm/no-dev按当前根声明分类；旧_is_development_key源码明确当前root优先。先将sample装为dev，再迁到dependencies，update+noDev后lock.dev仍true；noDev维护误保护普通依赖。106345e按当前root优先并修state，原反例已过。 |
| S3 string Task JSON | A，已修复并独立复验 | Core机器stdout应为可解析JSON。Task返回字符串，--json输出裸private-leaf导致JSON.parse失败；初始模块隔离样本发现后单列json-string-result反例，模块测试改回对象。106345e总JSON编码后同反例通过。 |
| S4 取消安装遗留prepare进程并崩溃 | A，高，待修复 | Git包真实prepare写PID后暂停，SIGINT install；withProjectLock finally写已关闭guardian stdin触发未处理EPIPE，CLI exit1而非130，1.2秒后prepare writer仍存活。cancel-prepare.log/fixture/cancellation-observation.json记录pid与cliExitCode。测试随后自行SIGKILL该writer，不能归功于产品收束。合同要求安装取消、写互斥及取消收束，已同步Main。 |

首轮三修复的6项正式CLI独立复验全过。额外真实npm pack+回环registry通过alias、required peer、optional absence、条件exports、两工程不同版本、普通锁不漂移/显式update diff、query/Task不联网。Git prepare在隔离来源执行，移动ref普通锁固定、update刷新、新目录仅复制锁且空cache恢复旧commit均通过。Lua七ctx字段/cwd、子先父后、父失败不锁、重试跳过成功子包，以及隔离clone的旧CLI读取新v1锁均通过。

维护差分在隔离旧工具副本运行：reinit选择、dirty与开发分支额外commit保护（含force不丢commit）、origin错误、clean全删除预检、递归dev/noDev保留、prune过期包和选择clean保锁均与旧工具一致。另验证Installer重复/保留/未知key先于handler失败，无Lua不需Xmake，Lua缺运行时不记initialized且修复重试成功。证据p3-expanded（其中Lua错误仅写stdout，首个fixture误只查stderr，已纠正；真实产品错误PARENT_FAULT在stdout，非新增缺陷）、lua-diff-fixed、p3-maintenance-matrix。

当前13组中取消安装S4仍失败，不签P3 PASS。E：真实私有registry/Git服务的凭据失效与权限场景没有可用凭据，BLOCKED；已完成真实回环HTTP与本地Git等价服务，不能将其称为私服鉴权通过。

另补原生ESM解析对照、递归循环、普通/dev路径重叠和符号链接重定向负例。一次探索错误地假设ESM不会查找私有node_modules/node_modules位置；实际原生Node与正式use均读取该私有树内的相同包，未回退到工程父包。该项为fixture假设错误（phantom-parent原日志保留），已改为与原生Node对照，不把限制合法原生解析的位置抬为新要求。直接/间接包真正缺失时，裸Node读父包、正式use拒绝，仍保留原负例。
