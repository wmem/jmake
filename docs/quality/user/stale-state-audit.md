# 过时状态与归属检查

本批从 614e473 的 Root README、整个 docs 下 Markdown/Markdoc 搜索“待批准、待审、尚未实现、当前交付、未启动、P6将汇总、尚无HEAD、拟建”等状态词，并逐项区分当前断言、历史记录和条件/预期。测试设计里的“预期”与真实环境仍缺的 E 不按过期字样删除。

| 范围 | 发现 | 本批处理 |
| --- | --- | --- |
| README / guide-start | 源码 npm ci 在首次消费之前，安装包/运行路径要自己拼 | tgz→个人 prefix/cache→包内复制→install/list/plan/build/实际 hello；源码维护第二路线 |
| Guide 其余页 | API 指向 development，混合配置缺输入，假远端与 describeBoard 占位，CTest 报告位置不清 | 每页完整例子或明确片段；公开签名单链 reference；实际本地包/Git；DTC/CTest/设备分开 |
| Root / Guide / Spec / Development index | “正式入口尚未验证”“P5/P6待门”和多个旧计数相互矛盾 | 按指南/参考/行为/证据/历史分类；当前状态集中链接总验收，不重复易漂移计数 |
| plan/index / p1 / p3 / research | “当前交付是调查”“尚未实现”被读成现状 | 首页明确历史时点；保留原任务、原型失败、原命令与验收计划 |
| plan/kernel / evidence / stages | defconfig 当成当前覆盖，P6 仍是将来时，Agent 仍待审 | 链正式两线/CTest与 A01–A20 矩阵，旧 .157 BLOCKED 不回写，组织记录说明已实施 |
| plan/decisions | CLI/DTC/故障保旧仍待验，开发授权混入设备权限 | 已有软件复验改为实际完成并指权威入口；设备/私服/远端/其它样本仍保留缺前提 |
| plan/agent-orchestration | 尚无 HEAD、状态文件拟建 | 说明初始基线已解除该条件；历史组织不是重新审批或执行路由 |
| 非 owner 的 spec/development 正文 | 旧签名/阶段局部进度仍可能被当现行依据 | 已向 Main 报告；Main 的 56f17c3 负责新 reference、spec 正文、history/interfaces；旧 p1-review/Editor 时点由 Main 另修 |

没有修改产品实现、封存 release 或旧源。README 验证只消费封存 dev.2，封存前后哈希保存在 readme-result.json；本地链接/弱引用目标检查在 links.json。联合 edoc 构建和浏览器跳转由 Main 统一执行，不以源码链接存在代替渲染验收。
