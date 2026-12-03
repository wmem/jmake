# 安装当前版本与使用历史发行物

当前五个工具各自维护版本、Git 仓和发布包。Core 提供 CLI，插件由消费工程的 `install.modules` 安装；不会要求先取得五仓联合发行物才能使用一个功能。

## 安装和固定当前版本

Core 的 npm、tgz 和 Git 安装步骤见[快速开始](start.md)与[Git 安装](git-install.md)。插件安装方式见各仓 README；在 `install.modules` 中使用实际版本、Git URL/ref 或本地 tgz 路径。

消费工程应提交配置与根目录的 `jmodules-lock.json`、`spm-lock.json`。新机器取得同一份源码和锁后运行 `jmake install`，恢复工具包与源码依赖；本地目录来源也须同时取得，见[依赖恢复](dependencies.md)。仅固定 Core 的版本不能代替插件和源码的版本锁。

## 维护者生成 Core 发行包

在 Core 仓完成验证并提交源码后，执行：

```sh
npm run package:release
```

默认输出为忽略的 `release/`，包含本包 tgz、`jmake.bundle` 和 `manifest.json`。manifest 记录包版本、提交、文件清单和产物校验信息；命令要求工作区干净，不会发布到 npm。`npm run test:release` 在临时目录验证打包、安装及 Hello 构建，不是安装工具的必经步骤。

恢复源码时可以 clone 实际远端，或从对应发行物的 Git bundle 恢复。应按 manifest 核对提交，不能把另一版本的源码与现成 tgz 当成同一次发行。

## 历史封存发行物

早期 `0.1.0-dev.2` 使用联合交付目录，保存 Core、四插件、bundle、离线手册和编辑器 VSIX。它们表示当时的一次验收，不代表当前版本。历史恢复步骤见[dev.2 恢复记录](../development/history/release-dev2.md)，签收信息见[封存报告](../development/final-acceptance.md)，只在恢复那次交付或调查历史问题时阅读。

`release/final` 及其 manifest、包、bundle、HTML 和校验信息保持原样，不原地重建或覆盖。当前源码生成的 `docs/preview/index.html` 可以更新，但不能用新版预览替换旧发行物的签收身份。
