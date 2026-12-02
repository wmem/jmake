# 从 Git 安装 Core CLI

Core 可以通过 npm 从 Git 源码构建并安装为全局 `jmake`。本仓尚未配置可发布的远端地址；下面使用环境变量传入你实际有权访问的 Core Git URL，不提供虚构的公共仓地址。四个插件仍由消费工程的 `install.modules` 安装，不需要全局安装。

## 准备环境并安装

安装机器需要 Node.js 24 或更新版本、npm、Git 和 C 编译器 `cc`。源码准备阶段按 Core 的 package-lock 下载 TypeScript 开发依赖并编译 CLI 与原生 runner；因此还需要访问锁中依赖来源。运行 C 示例另需 Ninja 和工程的 GCC。SSH 密钥、主机身份和仓库权限由 Git/SSH 配置，不绕过主机检查。

先在终端把 `JMAKE_GIT_SOURCE` 设为真实的 `git+ssh` Core URL，可加 `#tag` 或 `#完整提交号` 固定版本，再执行：

```sh
: "${JMAKE_GIT_SOURCE:?请先设置实际可访问的 Core Git URL，可包含 #ref}"
JmakePrefix="${JMAKE_PREFIX:-$(npm prefix --global)}"
npm install --global --install-links --prefix "$JmakePrefix" "$JMAKE_GIT_SOURCE"
export PATH="$JmakePrefix/bin:$PATH"
jmake --version
```

本版本应输出 `0.1.0-dev.6`；安装其它固定版本时以该版本 package.json 为准。如果默认 prefix 不可写，可先设置 `JMAKE_PREFIX` 为自己的安装目录，无需改系统 npm 配置。

`--install-links` 是当前安装步骤的一部分。本次完整通过的组合是 Node 24.15.0 与 npm 11.12.1。Git 全局准备会继承全局参数，可能缺开发依赖或留下指向已删除临时 clone 的链接。Core 的准备脚本在这种不安全模式下明确报错，提示重试上述命令，而不宣称安装成功。它显式在源码目录运行局部依赖准备，阻止全局参数重定向；不修改 npm 本身或其它全局包。背景见 [npm 上游问题](https://github.com/npm/cli/issues/8440)。不带 `--install-links` 的全局 Git 命令不在当前已通过的安装路径内。

版本对照中，npm 10.9.2 加参数后初装和 Hello 成功，但重复安装报 `ENOTEMPTY`，因此不列为完整通过。npm 12.2.3 的默认 Git 来源策略在下载前报 `EALLOWGIT`；需要按该版本 npm 自身的来源许可配置处理，本轮未验证其额外许可组合。上述结果不是对所有 npm 版本的推定。

## 用已安装的示例验证

继续使用同一终端的 `JmakePrefix`。复制的是安装后的示例，不依赖旁边的源码工作区：

```sh
HelloProject="$(mktemp -d /tmp/jmake-git-hello.XXXXXX)"
cp -R "$JmakePrefix/lib/node_modules/jmake/examples/hello/." "$HelloProject/"
cd "$HelloProject"
jmake install
jmake build --list
jmake build hello
./build/hello/base/hello
```

最后输出 `hello` 并退出 0。更多 Profile、Rule 和测试操作从[教程入口](index.mdoc)继续；本地 JS 配置拆分见[依赖教程](dependencies.md)。

## 更新、卸载和排障

更新时把 `JMAKE_GIT_SOURCE` 设为实际的新 ref，再运行同一安装命令。卸载只移除 CLI：

```sh
npm uninstall --global --prefix "$JmakePrefix" jmake
```

SSH 报错先用已有 Git/SSH 配置核对该仓可读；编译报错核对 `node --version`、`cc --version` 和 npm 锁定依赖的访问。不要使用 `--ignore-scripts` 安装未构建的 Git 源码，否则不会生成 CLI 运行文件。现成 tgz 已包含编译产物，普通安装不会重新下载编译器或执行同一源码构建；可改走[发行包安装](start.md)。

实际验收使用隔离 prefix、缓存及本地白名单 SSH 传输，覆盖安装后的 CLI 和新工程。它不能证明真实私服 SSH 密钥/鉴权、网络或其它宿主已经通过；这些仍需相应环境验证。
