# 从本地发行物恢复与验证

发行在work内产生，远程仓库创建、push和公共npm发布不在本次授权内。release/manifest.json固定Core及四个独立包各自版本、Git提交、npm完整性、SHA-256与文件清单。每包同时交付npm tgz和独立Git bundle，配套JS模板编辑器另附VSIX；jmake-manual.html和jmake-ctest-manual.html可直接离线打开；完整验收状态另见阶段报告，不能由“打包成功”推断设备通过。

## 消费已经取得的包

```sh
npm install --global --prefix /your/prefix /absolute/path/jmake-VERSION.tgz
export PATH="/your/prefix/bin:$PATH"
jmake --version
```

将VERSION替换为manifest中的实际版本。这个prefix是用户选择的个人目录，无需系统级安装。复制已安装jmake包的examples/hello到新工程，依次运行jmake install、jmake build和结果程序；也可直接使用交付源码内examples/hello。

外部工具声明为install.modules中的实际tgz路径或Git URL/ref。消费工程只需Node/Ninja及目标工具链，Core tgz已经包含编译后的JS和Linux原生runner，不在消费时编译TypeScript。Linux Python工具另需Python3；显式install.pyocd在工程内准备真实SDK。jmake-ctest从Git安装时npm prepare按其开发锁编译TS，从tgz安装则使用已打包dist。

## 恢复全部独立源码

```sh
git clone /absolute/path/jmake.bundle work
mkdir -p work/packages
git clone /absolute/path/jmake-firmware.bundle work/packages/jmake-firmware
git clone /absolute/path/jmake-pyocd.bundle work/packages/jmake-pyocd
git clone /absolute/path/jmake-console.bundle work/packages/jmake-console
git clone /absolute/path/jmake-ctest.bundle work/packages/jmake-ctest
```

按manifest逐仓核对提交；必要时git checkout指定commit。packages在Core仓忽略，各包有自己的Git/版本，不能合成一个仓覆盖旧工具。

## 维护者重建

```sh
npm ci
npm run build
npm test
sh research/product-review/render.sh
node scripts/package-release.mjs
npm run test:release
# 最终文档收敛包与已验候选运行字节比较后提升
node scripts/finalize-release.mjs release/candidate-002 release/final
```

各独立包先按其README构建和测试并本地提交，Core也先提交源码/文档。打包脚本拒绝未提交工作树，只在work/release内写文件，不publish、不push。可用JMAKE_RELEASE_DIR指定本work内另一组候选发行供test:release验证。

test:release在独立前缀安装Core，用各Git bundle恢复精确插件提交，并以新工程/新npm缓存运行install、DTC C/H/SV、真实程序/no-op、裸Ninja、真实Cortex-M4 ELF→BIN→APP头→升级包、pyOCD对实际ELF/BIN的离线check、Console惰性帮助，以及真实CTest CTP/当前成功receipt/JSON/JUnit/HTML/clean。原始命令与结果在evidence/g5-release。它证明同宿主的新安装隔离，跨发行版/架构、真实私服鉴权及硬件需各自环境证据。
