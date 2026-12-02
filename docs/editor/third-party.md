# 来源、版本与修改

`integrations/vs-xtpl-js/`（相对 Core 仓根）是 `work` 内的独立编辑器交付，不修改只读旧 `common/tools/xmake/vs-xtpl`。旧目录没有 Git 元数据，实际复制资产以 `evidence/g5-editor/provenance.json` 的 SHA-256 清册固定。

| 来源 | 固定版本/清册 | 许可证及使用 |
| --- | --- | --- |
| 旧 vs-xtpl | 本机 0.1.0，逐文件 SHA-256 | MIT；改造标签 grammar、语言配置、VS Code provider 适配/测试、打包脚本。保留其 LICENSE |
| [xnscu/vscode-lua-resty-template](https://github.com/xnscu/vscode-lua-resty-template) | 旧扩展记录的 `dc687cfb93642961fb79d13b6e8299297940b2e6` | MIT；旧扩展模板 grammar/config 的上游，保留 `licenses/lua-resty-template-extension-MIT.txt` |
| [Microsoft VS Code](https://github.com/microsoft/vscode/tree/1.96.0/extensions/javascript) | 1.96.0 JavaScript.tmLanguage.json | MIT；测试使用真实官方 JS grammar，保留 `licenses/vscode-MIT.txt`；运行时引用 VS Code 内置 `source.js` |
| [TypeScript](https://github.com/microsoft/TypeScript/tree/v5.9.2) | npm 5.9.2，package-lock integrity | Apache-2.0；JS parser/language service，随包标准库与许可证 |
| [Prettier](https://github.com/prettier/prettier/tree/3.6.2) | npm 3.6.2，package-lock integrity | MIT；JS 格式化器及随包许可 |
| vscode-textmate / vscode-oniguruma | npm 9.2.0 / 2.0.1 | MIT；真实 grammar 测试，开发依赖，不代替运行时宿主 |

新的 scanner/projection、JS completion、AST/字节保护和格式化代码替换 Lua 实现；不携带 luaparse、StyLua、Lua grammar 或 Lua runtime。正式扩展与旧 Lua 扩展具有不同 publisher/name、language ID、scopeName、配置前缀和默认后缀。npm 依赖完整版本与 integrity 在`integrations/vs-xtpl-js/`（相对 Core 仓根） package-lock.json；扩展内生产依赖自带许可证，VSIX 解包测试检查实际资源存在。
