# P2–P4 阶段验收

2026-12-02，Main依据独立Reviewer各批报告放行已验证范围。真实私服鉴权仍为E，不伪装成受控服务通过。P5工具和P6发行/性能另签。

| 阶段 | 实际命令与结果 | 独立证据 |
| --- | --- | --- |
| P2 C | npm run build；p2-review.test.mjs 10/10、exit0，实际gcc/g++/ar/ARM/rsp、ABI正反例与增量 | [C审阅](p2-review.md)，evidence/g2-review/final-c |
| P2 Linux | p2-linux.test.mjs 7/7、exit0，真实6.8.12 UML和7.0.0-44准备树产出ko/symvers/release/vermagic，两Profile及MODPOST负例 | [Linux接口](p2-linux.md)与C审阅末节，evidence/g2-review/linux-rerun |
| P3 模块/spm | p3-review.test.mjs 15/15、exit0；真实Git/回环registry/npm pack、递归锁恢复/更新、Lua与旧CLI差分 | [P3审阅](p3-review.md)，evidence/g2-review/final-p3 |
| 安装取消/锁回归 | P1取消与恢复中断2/2，exit0；prepare子孙收束且不标ready | evidence/g2-review/p1-cancel-regression |
| P4 DTC | p4-review.test.mjs 21/21（19 DTC+2 Core接缝），exit0；真实旧Lua/新JS字节差分、C/H/SV、TLA拒绝、深层依赖及中断 | [P4审阅](p4-review.md)，evidence/g3-review/closure-dtc |
| 受管保旧 | preserve-review.test.mjs 14/14，加相关既有回归62；本批合97/97、0skip，exit0 | [保旧审阅](p3-preserve-review.md)，evidence/g3-review/final-result.json |

独立P2的C语言特定toolchain ABI缺失一项A、P3维护锁/dev归类/string JSON/安装取消四项A、P4五项DTC差分与外层Context绕过递归限制六项A均已用原反例复验关闭。C类建议与D类新需求没有被抬为门槛；本地DTC/保旧范围无E阻塞。P3真实私有registry/Git凭据权限场景E/BLOCKED；受控真实服务证明锁与解析行为，不能证明私服鉴权。

随后Main新增模块preparing隔离与安装路径拒绝重定向，5项回归exit0；作为G4接缝交独立复验，不用早先P3报告自动盖章。真正UML业务Case和Driver read/ioctl在CTest阶段另记录，以上P2 ko构建不冒称客体业务已过。

手册可复制hello与生成头/SV工程已分别跑install、list/plan、首次-j4、no-op、实际程序、Task、dtc和clean，2/2、exit0；日志evidence/g3-review/manual.log。按阶段运行 research/product-review/render.sh 生成可离线打开的 docs/jmake-review.html，实际退出状态保存在evidence/g0。
