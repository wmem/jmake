# Jmake Core

这是独立的Jmake Core仓，当前源码版本0.1.0-dev.5。C、Linux、SPM、DTC为内置模块；Firmware、pyOCD、Console、CTest各有相邻独立仓，不放在本仓packages内。组织与历史净化规则见[仓库说明](docs/development/repository.md)。

本净化仓不携带构建好的发行包。从已取得的可信发行目录安装tgz，或在已有Node24、npm、Ninja、GCC的环境从源码构建：

```sh
npm ci
npm run build
node bin/jmake.mjs --version
node bin/jmake.mjs -P examples/hello install
node bin/jmake.mjs -P examples/hello build hello
./examples/hello/build/hello/base/hello
```

最后输出hello并退出0。需要本地包时运行`npm pack --pack-destination .cache/packages`，再在独立prefix安装。四插件分别在自己的仓执行build（若声明）和npm pack；消费工程通过install.modules声明实际本地包路径。已有的插件安装/API行为保持，完整操作见[教程](docs/guide/start.md)和[API入口](docs/reference/index.mdoc)。

Core测试为`npm test`。完整Linux/UML、旧工具兼容和插件验收需要声明的外部前置；`tests/fixtures/perf-regression.mjs`保留显式环境入口。四份evidence/g5-performance JSON仍是P6单测的必要基线输入，不能作为无用日志删除；其它原证据从只读旧work归档查阅。不要把历史测试状态冒充本净化仓重新测试结果。

维护任务从[任务路线](docs/agent/routes.md)进入；仓库约定和使用文档均归入 docs/。
