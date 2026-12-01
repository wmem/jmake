# 首次读者路线验证

本目录只保存文档验证，不是产品测试入口。执行 `node docs/quality/user/readme-smoke.mjs /实际/SourceRepo`，从该源码工作区的只读 `release/final` 安装封存 dev.2，在其 `.cache/docs-quality` 下新建 prefix、npm cache 和消费工程。

`readme-result.json` 记录实际 Node/npm/Ninja/GCC、PATH、argv/cwd/exit、安装入口和 runner 的真实路径、hello stdout 与 no-op 的可执行文件 mtime。它还逐文件对比封存目录验证前后的 SHA，确认本批没有重打包或改 HTML。`readme-commands.json` 按每个执行步骤写下记录，失败也不会丢掉最后一条命令。

本批只验证 README/guide-start 到 hello；没有运行 test:release，也没有覆盖原阶段或封存证据。Guide 的其它领域例子引用各自已验收入口；CTest 的新空工程读者验证由对应工具文档任务记录在其 `docs/quality/reader`。记录不能外推为设备、私服或其它宿主通过。
