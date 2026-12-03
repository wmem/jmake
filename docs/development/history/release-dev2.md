# 早期 dev.2 联合交付的恢复记录

本页保留旧版发行教程的操作和验证边界，仅用于恢复 `0.1.0-dev.2` 封存交付。当前安装与发行从[现行指南](../../guide/release.md)进入。下文中的“当前”指该封存版本。

## 旧版交付说明

本页涉及旧已签发行包的安装/恢复，其packages布局与旧提交号属于原归档。当前code下五个源码仓各自独立、并列维护，参见[仓库说明](../repository.md)；不要将旧bundle恢复流程当成本次净化仓的目录规范。

封存目录固定一次交付的文件和版本，不是可原地重建的工作目录。当前软件发行是 Core `0.1.0-dev.2`，配套四个独立工具包、源码 Git bundle、离线手册和编辑器 VSIX。manifest 记录各包独立版本、commit、文件清单和指纹；没有可供复制的公共远端 URL。

## 只想运行工具

从[快速开始](../../guide/start.md)使用已取得的 `jmake-0.1.0-dev.2.tgz` 安装到个人 prefix，再复制安装包内的 examples。消费工程不需要编译 TypeScript；外部工具在 install.modules 中填写已取得 tgz 的实际路径，示例见[依赖准备](../../guide/dependencies.md)。

| 交付物 | 用途 |
| --- | --- |
| `jmake-0.1.0-dev.2.tgz` | Core CLI、四内置标准库、原生 runner 和示例 |
| 四个 `jmake-*.tgz` | 工程独立安装 firmware/pyocd/console/ctest，各自版本见 manifest |
| 五个 `.bundle` | 恢复对应 Git 仓库的固定源码历史 |
| `jmake-manual.html`、`jmake-ctest-manual.html` | 该次发行时的独立离线手册 |
| `vs-xtpl-js-0.1.0.vsix` | 独立 JS 模板编辑器扩展 |

本批文档质量整改另生成各仓独立预览，入口是源码工作区 `docs/preview/index.html`。它可以晚于封存手册，不能用较新的预览去改变已封存包版本或原验收记录。`release/final` 及其 HTML、manifest、指纹全部保持原字节。

## 恢复完整源码工作区

把 `ReleaseDir` 设为实际封存目录，`RestoreRoot` 设为不存在的新位置；下面各 clone 都读取本地 bundle，不访问远端。不要把 RestoreRoot 指向已有旧工具或现有工作仓。

```sh
: "${ReleaseDir:?请先设置实际发行目录的绝对路径}"
RestoreParent="$(mktemp -d "${TMPDIR:-/tmp}/jmake-source.XXXXXX")"
RestoreRoot="$RestoreParent/work"
git clone "$ReleaseDir/jmake.bundle" "$RestoreRoot"
mkdir -p "$RestoreRoot/packages"
git clone "$ReleaseDir/jmake-firmware.bundle" "$RestoreRoot/packages/jmake-firmware"
git clone "$ReleaseDir/jmake-pyocd.bundle" "$RestoreRoot/packages/jmake-pyocd"
git clone "$ReleaseDir/jmake-console.bundle" "$RestoreRoot/packages/jmake-console"
git clone "$ReleaseDir/jmake-ctest.bundle" "$RestoreRoot/packages/jmake-ctest"
```

按 manifest 的对应 commit 逐仓核对 `git rev-parse HEAD`；若需检出另一条已封存引用，显式 checkout 该 commit。Core 仓忽略 packages，各包仍是独立 Git 仓，不合成一个版本。完整源码工作区可从各包 README 进入自身文档；只恢复 Core 时，四包路径不存在是尚未取得源码，不是工具模块已安装的证明。

只有修改源码的维护者才在相应仓执行 npm ci/build/测试。不要为了验证 hello 运行统一发行回归，也不要把 package-release/finalize 命令指向已经封存的 final。新候选的维护流程与权限由源码仓 HANDOFF.md、阶段状态和维护者安排确定，本页不重发或覆盖已签组。

## 如何读验证范围

同宿主的新 prefix、新缓存和 bundle 恢复证明本地安装隔离，不能外推为跨发行版/架构兼容。DTC、真实 GCC/ARM、UML、PTY、模拟 MCU 与 FakeConnector 各有自己的证明边界；物理设备、私服鉴权和人工目视 E 项仍需对应前提。实际版本与命令见[软件总体验收](../final-acceptance.md)，后续文档读者任务记录位于 `docs/quality/`，不覆盖原发行证据。
