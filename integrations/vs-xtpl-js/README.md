# Jmake JavaScript Templates

独立 VS Code 扩展，支持 Jmake DTC 的 JavaScript 四标签模板。安装 ID 是 `jmake.vs-xtpl-js`，语言 ID 是 `jmake-js-template`，默认关联 `.jtpl` 和 `.js.xtpl`。它不接管旧 Lua 扩展 `xdtc.vs-xtpl` 的 `.xtpl`，也不全局关联通用 `.tpl`。两个扩展可以并存。

## 本地安装

VS Code 1.96 或更新版本：在扩展面板选择 **Install from VSIX…**，打开 `artifacts/vs-xtpl-js-0.1.0.vsix`。也可在有 VS Code 的环境执行 `code --install-extension artifacts/vs-xtpl-js-0.1.0.vsix`。本交付未发布 Marketplace，没有安装系统组件。

从本目录构建：`npm ci`、`npm test`、`npm run package`。运行时的 TypeScript 和 Prettier 随 VSIX 打包，不要求用户安装 JS Language Server、Node CLI 格式化器或 Jmake 扩展依赖。本项目是编辑器集成，不是第五个 Jmake Git 工具插件；不放进 `install.modules`。

## 现有 .tpl 工程

保留工程原有 `tpl/board.h.tpl`、`tpl/module.sv.tpl` 和 DTC files glob。在该工程的 `.vscode/settings.json` 显式指定：

```json
{
  "files.associations": {
    "**/tpl/*.tpl": "jmake-js-template",
    "*.sv.tpl": "jmake-js-template",
    "*.c.tpl": "jmake-js-template"
  },
  "[jmake-js-template]": {
    "editor.defaultFormatter": "jmake.vs-xtpl-js",
    "editor.formatOnSave": true,
    "editor.tabSize": 4,
    "editor.insertSpaces": true
  },
  "jtpl.completion.context": {
    "width": "总线宽度",
    "root.project.version": "工程版本"
  }
}
```

只保留适用于该工程的 glob。混合 Lua/JS 工程应进一步限定 JS 目录，避免把 Lua 的 `.tpl` 误标成 JS。示例保存在 `examples/settings.json`。也可以用右下角语言模式手动选择 **Jmake JS Template**。这些设置不改变 DTC 模板发现或运行语义，用户无需重命名模板。

## 四标签和编辑行为

| 标签 | 行为 |
| --- | --- |
| `{{ expression }}` | JS 表达式输出，是否转义由 DTC 的 escape 选项决定 |
| `{* expression *}` | JS 表达式直接输出 |
| `{% code %}` | JS 语句，允许跨标签 if/for/function 等结构 |
| `{# comment #}` | 不输出的模板注释 |
| `\{{ literal }}` | 紧邻 opener 的反斜杠使其成为字面文本，其它 opener 相同 |
| `{{.}}` | 精确的 DTC wrapper 替换插槽，保留原字节；不是一般 JS 表达式 |

匹配与 Core 一致：第一个字面 closer 结束标签，字符串、正则和 JS 注释内的 closer 也会结束。代码/模板注释独占行时，DTC 移除该行。TextMate 使用实际 JavaScript grammar 高亮标签，保持 literal 输出不被 JS 规则吞入。优先匹配模板边界使 JS 子 grammar 按行重分词；跨行 JS 模板字符串/块注释的内部着色可能不完整，完整语法检查和格式化不受这一着色边界影响。

- 补全使用 TypeScript 的真实 JavaScript language service，提供 `Math/JSON/String/Array` 等标准成员、可推断的局部对象成员和跨标签局部变量。DTC 的 `name/context/parent/root/template/output/echo` 与显式 `jtpl.completion.context` 补充数据字段。不会执行工程 JS 或推断运行时数据树类型。动态 `with(context)` 会使 TS 放弃成员推断，因此补全投影用等价词法块提供局部候选，再显式补充上下文字段；诊断/格式化投影保留真实 with 块。
- 悬浮显示标签和上下文字段说明。片段前缀有 `jexpr`、`jraw`、`jcode`、`jcomment`、`jif`、`jfor`、`jfunction`、`jslot`。
- Format Document / Format Selection 使用完整程序交给 Prettier，因此控制流可以跨标签。只编辑完整选中标签，标签外文本、模板注释、wrapper 插槽不变。格式化后重新检查标签、原 literal 字节、JS AST（包括字符串/正则/模板字符串）及语法；不可靠时不产生编辑。CRLF、缺少末尾换行及字符串实际值均受检查。编辑或取消发生在异步格式化期间时丢弃过期结果。
- 诊断检查未闭合标签与真实 JS 语法，包括重复声明、缺少控制块、表达式错误及不合法 await，并映射回模板 UTF-16 位置。只做语法检查，不把未知业务字段误报为未定义变量，也不声称检测运行时字段/类型/设备错误。

可用设置：`jtpl.format.enable`、`jtpl.format.columnWidth`、`jtpl.diagnostics.enable`、`jtpl.completion.context`。扩展不会读取 dotenv、运行模板或修改源项目。

## 真实验证与边界

`npm test` 使用真实 TextMate/Oniguruma 和固定 VS Code 1.96 JavaScript grammar、真实 TS/Prettier。provider 注册、项目 settings 的语言绑定、诊断开关、取消/版本检查通过小型 VS Code API 适配器验证；它不是桌面 Extension Host 的替代证明。渲染测试解包本仓已固定的 Core npm artifact，用真实 DTC 对比 21 份 JS 样本在两种 escape 模式下格式化前后的完整字节，再运行真实 generator 验证现有 `.tpl` 与 wrapper 替换，并检验幂等性和不执行模板。

`npm run package` 后可执行 `npm run test:package`：解包真实 VSIX 到全新临时目录，断开源码目录偶然解析，在独立进程验证随包 TypeScript 标准库、Prettier 和 providers 的实际实现。MIT 来源和修改见 [THIRD_PARTY.md](THIRD_PARTY.md)。

当前环境没有 `code`/`codium` 或 VS Code 桌面，GUI 安装、真实编辑器键盘触发/状态栏/主题颜色属于未测 E 边界。已经验证真实语法引擎、语言服务、provider 实现及可安装文件，不据此声称桌面 GUI 已验收。宿主 C/SystemVerilog 语义、工程运行时数据类型推断和 Lua 功能属于各自语言/旧扩展，未被本 JS 集成接管。
