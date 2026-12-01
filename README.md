# Jmake

Node 24 / TypeScript ESM 构建工具。工程用一份 jmake.js 声明 Target、Profile、Rule 和 Task，统一 Ninja 图由原生 runner 执行、验证并恢复受管输出。内置 @jmake/c、@jmake/linux、@jmake/spm、@jmake/dtc；四个独立 Git 工具位于本工作区 packages/，各自保留独立版本和提交历史。

正式开发和本地提交已经获授权；当前阶段进度、未测边界与任务恢复入口见 [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md)。产品合同在 docs/spec，独立验收在 docs/development。远程仓库和公共发布尚未创建。

```sh
npm ci
npm run build
node bin/jmake.mjs --version
mkdir -p .cache/hello-demo
cp -R examples/hello/. .cache/hello-demo/
node bin/jmake.mjs -P .cache/hello-demo install
node bin/jmake.mjs -P .cache/hello-demo build hello
.cache/hello-demo/build/hello/base/hello
npm test
```

消费工程不需要编译 TypeScript。构建后 npm pack 取得实际 tgz，再以 npm install --global --prefix /your/prefix /path/to/jmake.tgz 安装，将该 prefix/bin 加入 PATH。Core 需要 Node >=24、Ninja、Linux 原生 runner；编译工程另需对应 GCC/Kbuild 工具链。当前原生发行资源实测 Linux x86_64/glibc，未测其它宿主。Python 工具的项目隔离环境由显式 Installer 准备，普通命令不安装系统依赖。

从 [快速开始](docs/guide/start.md) 阅读用法，复制 examples/hello 或 examples/generated。完整离线手册为 docs/jmake-review.html；重建入口 research/product-review/render.sh。真实设备验证的 BLOCKED 项和模拟/客体通过结果分别记录，不能互相代签。

交付恢复见 [HANDOFF.md](HANDOFF.md)，环境/路径/性能和兼容调整见 [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md)。
