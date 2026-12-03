# Jmake Core

Jmake 用 JS 声明工程、Target、Profile、Rule 和 Task，通过统一 Ninja 图构建。当前版本 `0.4.0`，需要 Node.js 24；C、Linux、SPM、DTC 为内置模块，Firmware、pyOCD、Console、CTest 在相邻独立仓维护。

## 安装并使用

npm 包包含原生 runner，已验证的环境为 Linux x86_64（glibc）和 Node.js 24。

```sh
npm install --global @wmem/jmake@0.4.0
jmake --version
```

也可以通过 Git 从源码安装。需要能读取仓库的 SSH 密钥、Git 和 C 编译器（`cc`）。

```sh
npm install --global --install-links 'git+ssh://git@github.com/wmem/jmake-core.git'
jmake --version
```

Git 默认安装远端默认分支，可在 URL 末尾加 `#<提交号>` 固定版本。已有发行文件时，也可运行 `npm install --global "$JMAKE_CORE_TGZ"`。

只有 Core 全局安装。`--install-links` 用于避开已测 npm 版本的全局 Git 准备缺陷；源码安装还需要 Git、`cc` 和获取锁定 TypeScript 依赖的环境，详见 [Git 安装与排障](docs/guide/git-install.md)。安装后从[复制 Hello、install/list/build 到执行](docs/guide/start.md)开始；C 示例需要 GCC 和 Ninja。四插件通过消费工程的 `install.modules` 接入，不增加全局插件搜索。

工程安装的工具模块使用根 `jmodules-lock.json` 锁定 npm/Git 依赖，源码依赖使用根 `spm-lock.json`。两份锁应提交到 Git；`.jmake/` 保存本机安装树和状态，可以整体忽略。详情见[依赖教程](docs/guide/dependencies.md)与[安装和锁规范](docs/spec/install.md)。

Core 的工程互斥锁位于 `.jmake/project.lock`，构建产物及 Ninja 状态默认在 `build/`，SPM 源码默认在 `deps/`。[自动文件清单](docs/guide/dependencies.md#自动生成的文件放在哪里)说明各目录的用途和 Git 管理方式；运行期间不能删除工程 `.jmake/`。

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

最后输出 `hello` 并退出 0。需要本地包时执行 `mkdir -p .cache/packages`，再运行 `npm pack --pack-destination .cache/packages`。Core 默认测试使用本仓实现和自行创建的测试数据，运行 `npm test`，Git 安装的隔离回归为 `npm run test:git-install`；Core 编译测试的环境检查入口为 `tests/fixtures/perf-regression.mjs`。四份 evidence/g5-performance JSON 是现有测试输入，其它旧签收仍从只读原 work 查阅。

Core 驱动编译测试使用当前系统的 `/lib/modules/$(uname -r)/build`，也可用 `JMAKE_TEST_HOST_KERNEL_DIR` 指定已准备的内核构建目录。各插件与 Core 的集成测试在对应插件仓执行 `npm run test:core-integration`。

维护任务从[任务路线](docs/agent/routes.md)进入；[仓库说明](docs/development/repository.md)解释五仓组织及净化历史。文档均归 docs/，生成包和新版预览不进入 Git。

Core 单包发行使用 `npm run package:release`，生成本包 tgz、源码 bundle 和 manifest。该命令要求源码已提交。运行 `npm run test:release` 可在独立目录验证打包、安装和 Hello 构建。
