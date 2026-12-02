# Jmake Core

Jmake 用 JS 声明工程、Target、Profile、Rule 和 Task，通过统一 Ninja 图构建。当前版本 `0.1.0-dev.6`，需要 Node.js 24；C、Linux、SPM、DTC 为内置模块，Firmware、pyOCD、Console、CTest 在相邻独立仓维护。

## 安装并使用

已有发行 tgz 时，把 `JMAKE_CORE_TGZ` 设为实际包的绝对路径：

```sh
: "${JMAKE_CORE_TGZ:?请设置已取得的 Core tgz 绝对路径}"
npm install --global "$JMAKE_CORE_TGZ"
jmake --version
```

从 Git 安装时，把 `JMAKE_GIT_SOURCE` 设为实际可访问的 Core `git+ssh` URL，可带 `#ref`；本仓没有预设公共远端：

```sh
: "${JMAKE_GIT_SOURCE:?请设置实际可访问的 Core Git URL}"
npm install --global --install-links "$JMAKE_GIT_SOURCE"
jmake --version
```

只有 Core 全局安装。`--install-links` 用于避开已测 npm 版本的全局 Git 准备缺陷；源码安装还需要 Git、`cc` 和获取锁定 TypeScript 依赖的环境，详见 [Git 安装与排障](docs/guide/git-install.md)。安装后从[复制 Hello、install/list/build 到执行](docs/guide/start.md)开始；C 示例需要 GCC 和 Ninja。四插件通过消费工程的 `install.modules` 接入，不增加全局插件搜索。

## 拆分本地配置

`jmake.js` 的配置函数中可直接加载相对路径 JS：

```js
export default async api => {
    const {register} = await api.use('./config/targets.js')
    register(api)
}
```

这是调用片段，配套 `config/targets.js` 的完整例子见[依赖教程](docs/guide/dependencies.md)。`./`、`../` 以所选 `jmake.js` 所在目录为基准，含 `-P`；本地文件无需 `install.modules` 声明。公开签名及加载约定见 [Core API](docs/reference/core.md)。

## 从源码开发

在已有 Node 24、npm、`cc`、Ninja、GCC 的环境，从本仓根执行；`npm ci` 的 prepare 会编译源码：

```sh
npm ci
node bin/jmake.mjs --version
node bin/jmake.mjs -P examples/hello install
node bin/jmake.mjs -P examples/hello build hello
./examples/hello/build/hello/base/hello
```

最后输出 `hello` 并退出 0。需要本地包时执行 `mkdir -p .cache/packages`，再运行 `npm pack --pack-destination .cache/packages`。Core 测试为 `npm test`，Git 安装的隔离回归为 `npm run test:git-install`；完整 Linux/UML、旧工具兼容和插件测试所需的环境入口保留在 `tests/fixtures/perf-regression.mjs`。四份 evidence/g5-performance JSON 是现有测试输入，其它旧签收仍从只读原 work 查阅。

维护任务从[任务路线](docs/agent/routes.md)进入；[仓库说明](docs/development/repository.md)解释五仓组织及净化历史。文档均归 docs/，生成包和新版预览不进入 Git。
