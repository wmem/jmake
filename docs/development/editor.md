# P5 JavaScript 四标签编辑支持

交付位于 `integrations/vs-xtpl-js/`，是 `work` 内可独立打包的 VS Code 扩展，不是第五个 Jmake Git 插件。安装 ID `jmake.vs-xtpl-js`、语言 `jmake-js-template`、scope `text.jmake-js-template`、配置前缀 `jtpl` 均与旧 Lua 扩展区分。默认后缀 `.jtpl` / `.js.xtpl`，旧 `.xtpl` 保持原 Lua 扩展；没有修改只读旧 `common/tools/xmake/vs-xtpl`。

本地安装文件为 `integrations/vs-xtpl-js/artifacts/vs-xtpl-js-0.1.0.vsix`，大小约 5.33 MiB，SHA-256 和实际随包资源位置在 `evidence/g5-editor/packed.json`。可在 VS Code 的 **Install from VSIX…** 选择该文件。早期批次完成制作与独立解包；随后已补真实便携 VS Code/Xvfb 安装和 Extension Host 五项验证，见本页末节。没有远程发布或系统级安装；人工键盘、主题颜色和状态栏目视仍未测。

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

TextMate 规则由旧 MIT 资产改造，嵌入真实 `source.js`。补全由随包 TypeScript 5.9.2 language service 处理标准库、局部变量和可推断对象成员，再加入 DTC 字段及用户显式配置。动态 `with(context)` 不提供静态数据类型：只有补全投影替换为相同词法块来保留局部推断，未知数据字段由配置补充；诊断和格式化保留真实 with 结构。语法诊断由 TypeScript parser 与宿主 V8 编译检查组成，编译不执行 JS，也不报告业务字段未定义。宿主 V8 的具体新版 JS 支持依赖编辑器 Node 版本；引擎批次使用 Node 24.15.0；后续真实 Extension Host 使用 VS Code 1.96 的 Node 20.18.1 并验证记录中的模板。其它编辑器或更新语法组合仍不能据此外推。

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
| E GUI | 已补真实便携 VS Code/Xvfb 的安装/Extension Host/API 验证；人工键盘触发、状态栏目视和主题颜色仍未测，不能泛签所有人工 GUI 行为 |

## 补充：真实隔离 Extension Host

本机现有运行库足够。已从 Microsoft 固定下载 VS Code 1.96.0（桌面提交 `138f619c86f1199955d53b4166bef66ef252935c`），从 Ubuntu 官方源下载 Xvfb `21.1.12-1ubuntu1.9`，仅解包到 `work/.cache/editor-host`；没有系统包安装。压缩包 SHA、URL、ldd 和本地路径在 `evidence/g5-editor/host-prepare.json`。通过新建 profile、扩展、workspace 与 XDG 目录运行私有 Xvfb，未连接或修改用户现有 VS Code/显示服务。

在同一隔离扩展目录真实安装了旧 Lua `xdtc.vs-xtpl@0.1.0` 与已交付新 `jmake.vs-xtpl-js@0.1.0`。新 VSIX SHA 仍为 `84fb94c1795a50350a734ada1a99d5e4c363b88beb9a9929de917c7460425658`，产品代码与安装件没有改。真实 Electron 32.2.6 / Node 20.18.1 的 Extension Host（不是 headless Chromium 或 API stub）检查通过：

- 工程 `**/tpl/*.tpl` 自动成为 `jmake-js-template`，打开文档自动激活已安装扩展；
- `vscode.executeCompletionItemProvider` 实际返回上下文 `template`、标准库 `Math.max` 和局部 `item.address`；
- `vscode.executeFormatDocumentProvider` 返回并实际应用编辑，原 literal 与显式 CRLF 文档保持一致；
- `vscode.languages.getDiagnostics` 返回真实 JS 错误及原模板行，修复后清除；
- 旧 `.xtpl` 仍为 `xtpl`，旧扩展自动激活，新扩展不污染旧文档诊断。

`scripts/test-host.mjs` 调用桌面 Electron 并等待测试结束，核对当前 runId；`bin/code` 本身会派发后脱离，因此不把 CLI 退出 0 当作 Extension Host 成功。首轮 CRLF 断言暴露测试输入被 VS Code 既有 LF 文档自动归一；测试改为先调用真实 `TextEdit.setEndOfLine(CRLF)`，再断言输入实际为 CRLF、格式化后保持，没有放松产品字节要求。初始失败与最终成功都保留。最终 `evidence/g5-editor/host/result.json` 为 success，桌面进程与安装/枚举命令退出 0；完整 stdout/stderr 在 `host/commands.json`，环境/双包 SHA 在 `host/environment.json`。无桌面 session bus 产生的环境警告也保留，没有当作产品 API 失败或删掉。

复跑：在扩展目录运行 `node scripts/prepare-host.mjs`、`node scripts/test-host.mjs`；工作树用 `JTPL_HOST_CACHE=/绝对路径/work/.cache/editor-host` 明确指定缓存。准备只接受固定 SHA，在本地解包，缺运行库则停止。人工键盘/颜色仍未目视检查，这一边界与已通过的真实软件 API 分开记录。

本会话请求的模型为 `gpt-6.1-sol/high`；工具不暴露实际模型/Fast 参数，Fast 记为 unknown，没有改配置。Core API、root package 和四独立工具仓未改。
