# 编辑 JavaScript 模板

本地发行另附vs-xtpl-js-0.1.0.vsix，扩展ID为jmake.vs-xtpl-js、语言ID为jmake-js-template。它使用Jmake四标签的JavaScript语义，和旧Lua模板扩展分别安装；旧工具与默认.xtpl关联保持原样。

在VSCode的“Extensions: Install from VSIX...”选择实际安装包，也可在有code命令的开发机执行code --install-extension /absolute/path/vs-xtpl-js-0.1.0.vsix。本环境没有桌面Extension Host，GUI安装/键盘触发/主题颜色未测，不能用底层引擎通过代签GUI。

默认关联.jtpl和.js.xtpl。已有.tpl文件不用改名，可在工程.vscode/settings.json明确设置：

```json
{
  "files.associations": {"**/tpl/*.tpl": "jmake-js-template"},
  "[jmake-js-template]": {"editor.defaultFormatter": "jmake.vs-xtpl-js"}
}
```

扩展提供四标签高亮、真实TypeScript JavaScript语言服务的局部/成员/标准库补全与语法诊断。动态DTC树的运行时字段不自动推断，可用jtpl.completion.context给工程字段和说明。工程模板不会为了诊断或补全而被执行。

格式化只改JS标签体，不改字面输出、字符串、注释标签和wrapper的`{{.}}`。跨标签控制块使用完整程序投影再格式化；无法安全回填时保留原文并给诊断。高亮优先遵守Core的字面结束标签，跨行JS字符串/块注释内部颜色可能不完整；宿主C/SystemVerilog的完整语言语义不由此扩展提供。旧Editor的嵌入Node与Core Node24对新JS语法的支持也可能不同。

实测9/9回归及独立VSIX解包验证通过，21个样本两种escape模式共42次真实DTC字节一致，原名.tpl和wrapper生成144字节一致。完整来源、包内资源、真实TextMate/TS/Prettier证据见[编辑器实现记录](../development/editor.md)。
