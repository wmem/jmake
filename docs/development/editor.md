# P5 JavaScript 四标签编辑支持

交付位于 `integrations/vs-xtpl-js/`，是 `work` 内可独立打包的 VS Code 扩展，不是第五个 Jmake Git 插件。安装 ID `jmake.vs-xtpl-js`、语言 `jmake-js-template`、scope `text.jmake-js-template`、配置前缀 `jtpl` 均与旧 Lua 扩展区分。默认后缀 `.jtpl` / `.js.xtpl`，旧 `.xtpl` 保持原 Lua 扩展；没有修改只读旧 `common/tools/xmake/vs-xtpl`。

本地安装文件为 `integrations/vs-xtpl-js/artifacts/vs-xtpl-js-0.1.0.vsix`，大小约 5.33 MiB，SHA-256 和实际随包资源位置在 `evidence/g5-editor/packed.json`。可在 VS Code 的 **Install from VSIX…** 选择该文件。本轮仅制作并独立解包验证，没有远程发布、系统安装或 GUI 安装操作。

## 保留工程 .tpl 命名

Core 的既有示例无需改模板文件名或 DTC glob。将以下内容按工程 JS 模板实际目录放入该工程 `.vscode/settings.json`：

```json
{
  "files.associations": {
    "**/tpl/*.tpl": "jmake-js-template",
    "*.sv.tpl": "jmake-js-template",
    "*.c.tpl": "jmake-js-template"
  },
  "[jmake-js-template]": {
    "editor.defaultFormatter": "jmake.vs-xtpl-js"
  }
}
```

混合 Lua/JS 工程只关联 JS 目录；不全局接管通用 `.tpl`。完整设置样本在 `integrations/vs-xtpl-js/examples/settings.json`。provider 测试以这个配置的语言 ID 为实际 `.tpl` 文档注册并调用服务，同时验证旧 `xtpl` 文档不触发新诊断。桌面 VS Code 对文件关联的交互仍属于下述 E 边界。

## 实现与合同

四标签遵循[正式 DTC 接口](p4-dtc.md)：`{{ expr }}`、`{* expr *}`、`{% JS code %}`、`{# comment #}`，紧邻反斜杠转义 opener，第一个字面 closer 截断标签，支持跨标签 JS 控制流及精确 wrapper 插槽 `{{.}}`。

TextMate 规则由旧 MIT 资产改造，嵌入真实 `source.js`。补全由随包 TypeScript 5.9.2 language service 处理标准库、局部变量和可推断对象成员，再加入 DTC 字段及用户显式配置。动态 `with(context)` 不提供静态数据类型：只有补全投影替换为相同词法块来保留局部推断，未知数据字段由配置补充；诊断和格式化保留真实 with 结构。语法诊断由 TypeScript parser 与宿主 V8 编译检查组成，编译不执行 JS，也不报告业务字段未定义。宿主 V8 的具体新版 JS 支持依赖编辑器 Node 版本；本轮实测 Node 24.15.0，旧编辑器对更新 JS 语法的接受度没有 GUI 证据。

Prettier 3.6.2 格式化完整跨标签程序，只恢复标签内部编辑。重建后比较原 literal 字节、标签边界、完整 AST、字符串/正则/模板字符串和语法，不可靠则不返回编辑。选区只影响完整选中标签；注释、wrapper 插槽和标签外 CRLF/末尾字节保留。provider 使用资源配置，支持开关、取消和版本变化后丢弃旧格式化结果。运行时不读取工程 dotenv、不运行模板或 Jmake，不依赖旧 Lua/StyLua/luaparse。

## 真实验证与证据

在 `integrations/vs-xtpl-js` 执行：

| 命令 | 结果与证明 |
| --- | --- |
| `npm test` | 9/9 PASS，0 skip；真实 TextMate/Oniguruma + 固定 VS Code 1.96 JS grammar，真实 TS/Prettier，provider 注册/配置/取消/旧语言隔离 |
| `npm run package` | exit 0，vsce 生成 197 文件的独立 VSIX，包含生产依赖和许可证 |
| `npm run test:package` | exit 0，全新临时目录独立进程加载包内 TS/标准库/Prettier，实际补全/格式化/诊断及 provider 注册通过，禁用 NODE_PATH 偶然解析 |

渲染测试从 P6 已冻结的 Core npm tar 解包真正 DTC（提交 `ba50171`），21 份 JS 样本均产生实际格式化变化；两种 escape 模式共 42 次字节比较一致。另用真实 `prepareGeneration` 消费原名 `.tpl`、数据和 wrapper，输出 144 字节保持一致并实际替换 `{{.}}`。扩展本身不执行模板的测试独立验证全局副作用没有发生。

命令原日志、`render.json`、`packed.json`、`checks.json`、来源 SHA 清册在 `evidence/g5-editor/`；样本与测试保留在扩展目录。旧资产没有 Git 元数据，使用实际文件哈希固定来源；官方 JS grammar 固定 VS Code 1.96，并保留其源 metadata 和许可证。具体改造与 npm 依赖版本见 `integrations/vs-xtpl-js/THIRD_PARTY.md` 及 package-lock。

| A–E | 本轮状态 |
| --- | --- |
| A 四标签 | 真实 TextMate 高亮/边界验证通过。为优先遵守字面 closer，JS 子 grammar 按行重分词；跨行字符串/块注释的内部颜色可能不完整，已披露 |
| B JS 编辑 | 真实语言服务补全、语法诊断、跨标签/选区格式化及 DTC 字节对照通过；运行时数据类型及宿主 C/SV 语义不由此提供 |
| C 安装件 | 可独立安装的 VSIX 已生成，真实独立解包资源和 provider 实现验证通过 |
| D 兼容与来源 | 独立 ID/语言/默认后缀，工程 `.tpl` 显式关联，旧 Lua 文件与只读源未改；MIT/Apache 来源保留 |
| E GUI | 当前无 `code` / `codium` / 桌面 Extension Host，GUI 安装、键盘触发、状态栏和主题颜色未测，不能签 GUI PASS |

本会话请求的模型为 `gpt-6.1-sol/high`；工具不暴露实际模型/Fast 参数，Fast 记为 unknown，没有改配置。Core API、root package 和四独立工具仓未改。
