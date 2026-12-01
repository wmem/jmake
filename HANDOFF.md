# Jmake 本地交付与恢复

工作仓为 /home/mem/work/project/common/tools/jmake/work；本会话为唯一Main，没有替代Main。产品范围已实现，Core与四内置、四独立Git工具、模板编辑器、真实CLI/客体验收、使用手册和可恢复源码均保留在work。最终封装/独立审阅状态以 docs/development/final-acceptance.md、docs/development/release-review.md 和 release/manifest.json 为准；历史候选001存在已记录JSON问题，不能替代最新dev.2。

## 使用交付物

release/manifest.json列实际包名、版本、提交和SHA/npm integrity。正式选择其指向的文件，历史candidate目录只用于复验。

```sh
npm install --global --prefix "$PWD/.cache/use-jmake" "$PWD/release/jmake-0.1.0-dev.2.tgz"
.cache/use-jmake/bin/jmake --version
mkdir -p .cache/hello-demo
cp -R examples/hello/. .cache/hello-demo/
.cache/use-jmake/bin/jmake -P .cache/hello-demo install
.cache/use-jmake/bin/jmake -P .cache/hello-demo build hello
.cache/hello-demo/build/hello/base/hello
```

直接打开release/jmake-manual.html和release/jmake-ctest-manual.html；JS编辑器安装件为release/vs-xtpl-js-0.1.0.vsix。消费CLI不编译TypeScript；源码开发用npm ci / npm run build。Node24、Ninja及相应GCC/Kbuild是工程工具链前置。

四个独立Git仓在packages/jmake-firmware、jmake-pyocd、jmake-console、jmake-ctest，各有main和独立本地版本tag。交付的五个*.bundle可分别git clone后按manifest checkout；Core仓忽略packages，不把它们合成一个Git。没有创建远端或push，使用实际本地Git/tgz来源即可，不因缺远端阻塞安装。

## 复跑与证据

| 入口 | 覆盖 |
| --- | --- |
| npm run build / npm test | Core、C/Linux、模块/spm、DTC、受管恢复、阶段独立fixture；最后源码全套257/257、0skip |
| npm run test:release | 在release/manifest.json对应最新组上重装，包含Main组合和Reviewer独立发行用例；也可JMAKE_RELEASE_DIR指定冻结候选 |
| 各独立包npm test | 完整包自身回归；CTest223项、原C runtime和类型、五工具类别行为 |
| CTest npm run test:uml | 实际准备树下启动6.8.12 UML/静态BusyBox/rootfs，Kernel/Driver Case与负例；禁止宿主insmod |
| scripts/prepare-guest.sh / scripts/guest-smoke.sh | 从批准只读Git源隔离准备客体；JMAKE_GUEST_JOBS协调全部可用逻辑CPU，默认nproc |
| scripts/benchmark-prepare.mjs --frozen / scripts/benchmark.mjs | 重放固定真实cmlib组件；原始五轮/双cold/argv/动作在evidence/g5-performance |
| integrations/vs-xtpl-js/scripts/test-host.mjs | 私有VSCode/Xvfb真实ExtensionHost；JTPL_HOST_CACHE和JTPL_HOST_EVIDENCE可隔离环境/证据 |
| research/product-review/render.sh / browser.mjs | 重建edoc与真实Chromium离线正文/链接导航 |

阶段证据不混计为独立设计数量：P1独立39，P2 C10/Linux7，P3受控模块/spm15，P4及保旧97，FW/PY/TTY83，CTest242，完整发行另列。包/平台/原始退出码与缺陷闭环见各报告；不要把数值相加当成无重复总Case数。两个文档浏览器验证为Core50页/155链接和CTest33页/100链接，均零页面错误。

## 后续边界

物理探针/MCU/UART/USB、真实私服鉴权及人工键盘/主题目视未测，详见KNOWN-LIMITATIONS.md。没有真实设备刷写/复位、宿主insmod、系统级包安装或远程push授权。本地软件和已准备的真实UML、SDK、ExtensionHost证据已完成；环境项不能写PASS，也不要求为它们暂停其它交付。

CPU与仿真不设项目额外上限，实测20逻辑CPU，Main按内存/磁盘/输出隔离协调；旧物理核/最多2仿真限制已被用户取消。模型可见记录为gpt-6.1-sol/high，Fast由用户配置但运行tier不回读，未改Gateway。

需要继续开发时先读DEVELOPMENT-STATUS.md、DECISION-LOG.md和最终报告，检查git status/log及已有工作树。不要重新启动旧任务或用P0代签正式结果。性能no-op/单源慢项、Ninja路径限制、GCC内部ARG_MAX、默认mtime语义以及空Case退出2→4的I023调整都已明确记录。
