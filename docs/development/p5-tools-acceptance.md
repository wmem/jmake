# P5 Firmware、pyOCD、Console 软件验收

2026-12-02，独立Reviewer批次95dcd48已合主仓069fb7c，锁定Firmware c0f079b、Console 3ea9b6e、pyOCD 55585a6。软件范围放行；本页不代签CTest、编辑器、性能或完整发行。

24个Reviewer独立正式CLI/API fixture，加作者样本的独立重跑59个，共83/83 PASS、0skip。实际命令、退出码和分类详见[独立P5报告](p5-review.md)，汇总evidence/g4-review/final-result.json；不能把作者重跑59个说成Reviewer独立设计。

| 范围 | 正式结果 |
| --- | --- |
| FW1–3 | 固定旧v0.2.0黄金件、完整RAW/LZ4/外层/bsdiff/product/CRC、独立C还原与实际参与构建Boot C互通；64B头/type_arg40 |
| FW4 | Command/API/Rule共享Core所有权/锁，失败与SIGKILL保旧；独立复现in-place先读未确认candidate的A后，插件先空managed恢复再snapshot，原重试得到正确34字节，不多压一层；跨owner仍拒绝 |
| PY1–3 | 实际ELF32/64两字节序/BIN边界与连接前拒绝，继承worker控制流/锁/重试/实读比对/失败收束，真实SDK0.46.1接口检查，新的项目隔离Installer实装与离线CLI |
| PY凭据/取消 | 同ID错误operation一项A、probes FAIL被接受一项B中已关闭；只接收本次ID+operation+PASS。取消时worker/child均gone，物理报告PASS不冒充API成功 |
| TTY1–3 | 参数/.env覆盖、真实前台PTY、全字节、Ctrl+C/termios恢复、Node/monitor/pump死亡、无解锁窗口、重复打开/掉线；真实Git与tgz消费 |
| 安装接缝 | Core准备态内部use/外部拒绝与安装路径重定向3个作者例由Reviewer独立重跑 |

本批两A与一B中均以原反例闭环，无未关闭A/B。C/D不抬门。E/BLOCKED为物理probe/UART/USB、控制线电平及其它在役生产版本样本；当前MIT旧协议黄金件/选定生产Boot互通只证明该固定版本。设备缺口不阻塞隔离软件交付，后续需取得设备和独立操作授权再运行对应实机门。

三个包保持各自独立Git和版本。旧x-firmware/x-console/x-pyocd只读，不要求新工具旧Lua API兼容；保留所复制worker/算法的许可证和来源。命令不隐式调用工程构建Hook，不执行真实刷写/复位或系统安装。Main下一步以这些精确提交进入统一发行Git消费回归。
