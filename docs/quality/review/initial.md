# 文档质量独立审阅：基线

基线Core614e473，五仓ref及63个发行文件、598个实现/元数据文件摘要由Main保存在`.cache/docs-quality/baseline.json`。本轮是文档质量任务，不重验或改变已放行产品。Reviewer已完整读`/home/mem/.agent/edoc/{README,document,hierarchy,language,topic}.md`；按目录、文章、章节、段落检查组织，再核对事实与可执行入口。可见任务配置沿用gpt-6.1-sol/high，实际tier未知。

## 首轮发现

| ID/分类 | 当前文件与基线事实 | 对读者的影响与交付作者 |
| --- | --- | --- |
| Q01 A正式文档事实错误 | docs/spec/index.mdoc:14写正式入口尚未验证；docs/plan/index.mdoc:5写当前仅文档/机制调查及CLI未测，:12写编排待批准 | 当前入口错误呈现已完成阶段的状态；Main应按257正式回归、242CTest和10发行记录更新，P0原始报告仍保留历史 |
| Q02 A正式文档事实错误 | docs/development/index.mdoc:7写P5/P6待最终门，:9写CTest/发行另需审阅，:13写256/256 | 同页混合阶段中间态和最终态；Main统一当前事实并链接原批次，不相加成虚构总数 |
| Q03 A正式文档事实错误 | docs/spec/spm.md:3写新CLI入口待定、仅核合同和未验差分；docs/spec/dtc.md称当前Worker仅小原型、公共受管能力需后验；docs/spec/execution.md保留长列表待测/未解决depfile路径措辞；docs/plan/decisions.md FW项仍故障注入待验 | 已关闭的正式阶段被重新呈现为未测；Main核对相应独立报告后调整，不能把所有“待测”机械改PASS |
| Q04 B可读性质量 | README先用开发授权/状态页和npm ci/build/npm test开篇，个人prefix消费在后；guide/start需要读者自行拼文件并寻找产物路径 | 首次消费需要在源码开发和包消费两条路线之间切换；CLI作者已接收，改为tgz→个人prefix/空cache→hello/预期，开发路线另列 |
| Q05 C导航改进 | 基线无Root AGENTS或按任务路由，入口分散在Guide/Spec/Plan/Development | Agent先读多套入口才知道当前API及精确tests；Main与各包作者负责路由，Reviewer只演练真实阅读路径，不增加产品需求 |

Q01–Q03是当前正式文档的错误陈述，不把历史P0 FAIL/BLOCKED改写成已发生的产品通过。Q04依据edoc操作指南“目标与前提→步骤→预期结果”，不是按字数、标题数或偏好抬门。

## 必须保留的边界

I023保留旧Cautest纯空Case实际2→新插件窄分类4的差异及采纳理由；真基础设施ERROR仍2。真实设备、私服凭据、人工键盘/主题及其他未测宿主保持E。没有把文档表述优化当成新增产品功能或改变合同D的授权。

最终复验只走新版入口的空prefix/cache→Hello和CTest Native，以及路由、声明、链接、JS/Shell、离线HTML和发行/实现只读摘要。原257、10项发行、EH与产品证据不覆盖、不重跑。
