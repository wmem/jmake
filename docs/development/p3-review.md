# G2 P3 独立审阅

使用正式CLI与公开use/Task/spm API，真实npm和Git临时仓库，不修改旧xspm源。已完整读本批合同；模型/服务档位记录同p2-review，实际tier unknown。证据保留命令、显式环境、PID、退出、文件mtime、配置修改序列及最终锁/状态。

| 项 | 分类/状态 | 原合同、复现与影响 |
| --- | --- | --- |
| S1 维护API绕过工程锁 | A，高，待修复 | p3任务要求共享写操作互斥和跨命令竞争。install --update在Lua初始化Hook暂停持锁时，另Task调用syncDependencies(action:clean)已exit0且删掉正在初始化的包。initial-p3/maintenance-lock/fixture/observed-lock.json记录cleanExited=0、exists=false。安装后来仍可写initialized状态，工作区已丢失。 |
| S2 旧dev覆盖当前普通分类 | A，待修复 | spm/no-dev按当前根声明分类；旧_is_development_key源码明确当前root优先。先将sample装为dev，再迁到dependencies，update+noDev后lock.dev仍true；noDev维护误保护普通依赖。initial-p3/dev-to-normal保留锁和命令。 |
| S3 string Task JSON | A，待修复 | Core机器stdout应为可解析JSON。Task返回字符串，--json输出裸private-leaf导致JSON.parse失败；初始模块隔离样本发现后单列json-string-result反例，模块测试改回对象，避免混淆两个问题。 |

首轮独立选择性更新/远端ref删除/有对象离线恢复通过；Installer串行次序、失败撤销ready及重试通过。直接与间接父包回退样本继续独立执行。Main已接收S1–S3并负责修复，未将缺陷记PASS。复杂npm alias/peer/optional、真实Git prepare、旧工具差分和完整源码维护矩阵仍在补充；无真实私服凭据验证将单列E，不阻止隔离样本推进。
