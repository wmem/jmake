# 给现有 JS 模板选择编辑语言

封存发行另附 `vs-xtpl-js-0.1.0.vsix`。它提供 Jmake 四标签的 JavaScript 高亮、补全、格式化和语法诊断，安装 ID 为 `jmake.vs-xtpl-js`、语言 ID 为 `jmake-js-template`。旧 Lua 扩展继续使用自己的 ID 和默认 `.xtpl` 关联。

## 安装和关联工程模板

在 VS Code 的 **Extensions: Install from VSIX…** 中选择封存目录的安装件。先把 `ReleaseDir` 设为已取得的发行目录绝对路径（与[快速开始](start.md)同义）；不要求沿用另一个终端的变量。已有 code 命令时也可执行以下命令；它在用户选择的编辑器环境安装，不是 Jmake install.modules：

```sh
: "${ReleaseDir:?请先设置实际发行目录的绝对路径}"
code --install-extension "$ReleaseDir/vs-xtpl-js-0.1.0.vsix"
```

默认关联 `.jtpl` 和 `.js.xtpl`。已有 `tpl/board.h.tpl` 不必重命名，在该工程 `.vscode/settings.json` 保存：

```json
{
  "files.associations": {"**/tpl/*.tpl": "jmake-js-template"},
  "[jmake-js-template]": {"editor.defaultFormatter": "jmake.vs-xtpl-js"},
  "jtpl.completion.context": {"width": "总线宽度"}
}
```

打开该目录的 `.tpl` 后，语言模式应为 Jmake JS Template；在标签内输入 `Math.` 可获得标准库成员，在已声明局部对象后输入点可获得可推断成员。动态 DTC 数据树的字段不会运行脚本自动推断，应显式填 completion.context。混合 Lua/JS 工程只关联 JS 目录，避免覆盖旧模板。

## 格式化和诊断的边界

四标签语义见 [DTC 使用](tools.md)。格式化只改 JS 标签体，保留标签外 literal、字符串语义、模板注释与 wrapper 的 `{{.}}`；跨标签控制流使用完整程序，无法安全恢复时保留原文。语法错误映射到模板位置，业务字段或运行时设备错误不由编辑器签收。诊断和补全不会执行工程模板。

高亮优先遵守第一个字面 closer，跨行 JS 字符串/块注释内部颜色可能不完整。旧编辑器内嵌 Node 与 Core Node 24 对较新 JS 语法的支持也可能不同；C/SystemVerilog 的完整宿主语言语义不由此扩展提供。

实际 TextMate/TS/Prettier、42 次 DTC 字节对照、独立解包和 VS Code 1.96 真实 Extension Host 自动激活/补全/格式化 CRLF/诊断/旧 Lua 共存已通过；人工键盘与主题目视仍未测。这些结果分别保留在[编辑器证据](../development/editor.md)，不把自动化 API 等同于全部人工 GUI 行为。源码工作区中完整配置和样本在 `integrations/vs-xtpl-js/README.md` 与 examples。
