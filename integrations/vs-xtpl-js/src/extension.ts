import * as vscode from 'vscode';
import { contextDocs, suggest } from './completion';
import { formatEdits } from './formatter';
import { diagnose, lexJS, scanTags, tagAt } from './template';

const selector: vscode.DocumentSelector = { language: 'jmake-js-template' };
const tagDocs = {
  expression: '**表达式输出** `{{ expression }}`\n\n执行 JavaScript 表达式。独立引擎默认 HTML 转义；generator 默认关闭转义。',
  raw: '**原始输出** `{* expression *}`\n\n执行 JavaScript 表达式，始终不转义。',
  code: '**JavaScript 语句** `{% code %}`\n\n支持跨标签的 if、for、function 等结构。独占一行时，DTC 移除该标签所在行。',
  comment: '**模板注释** `{# comment #}`\n\n不会输出到生成文件。独占一行时，DTC 移除该标签所在行。',
};

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = vscode.languages.createDiagnosticCollection('jtpl');
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const update = (document: vscode.TextDocument) => {
    if (document.languageId !== 'jmake-js-template') return;
    const enabled = vscode.workspace.getConfiguration('jtpl.diagnostics', document.uri).get('enable', true);
    diagnostics.set(document.uri, enabled ? diagnose(document.getText()).map(issue => {
      const diagnostic = new vscode.Diagnostic(new vscode.Range(document.positionAt(issue.start),
        document.positionAt(issue.end)), issue.message, vscode.DiagnosticSeverity.Error);
      diagnostic.source = 'Jmake JS Template';
      return diagnostic;
    }) : []);
  };
  const schedule = (document: vscode.TextDocument) => {
    if (document.languageId !== 'jmake-js-template') return;
    const key = document.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => { timers.delete(key); if (!document.isClosed) update(document); }, 250));
  };
  context.subscriptions.push(diagnostics,
    { dispose: () => { for (const timer of timers.values()) clearTimeout(timer); timers.clear(); } },
    vscode.workspace.onDidOpenTextDocument(update),
    vscode.workspace.onDidChangeTextDocument(event => schedule(event.document)),
    vscode.workspace.onDidCloseTextDocument(document => {
      const key = document.uri.toString();
      clearTimeout(timers.get(key)); timers.delete(key); diagnostics.delete(document.uri);
    }),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('jtpl.diagnostics')) vscode.workspace.textDocuments.forEach(update);
    }),
  );
  vscode.workspace.textDocuments.forEach(update);

  context.subscriptions.push(vscode.languages.registerCompletionItemProvider(selector, {
    provideCompletionItems(document, position) {
      const config = vscode.workspace.getConfiguration('jtpl.completion', document.uri);
      return suggest(document.getText(), document.offsetAt(position), config.get('context', {})).map(s => {
        const item = new vscode.CompletionItem(s.label,
          s.callable ? vscode.CompletionItemKind.Function : vscode.CompletionItemKind.Variable);
        item.detail = s.detail;
        item.documentation = new vscode.MarkdownString().appendText(s.detail);
        item.range = document.getWordRangeAtPosition(position, /[$_\p{ID_Start}][$\u200C\u200D\p{ID_Continue}]*/u)
          ?? new vscode.Range(position, position);
        return item;
      });
    },
  }, '.', '{', '%', '*', ' '));

  context.subscriptions.push(vscode.languages.registerHoverProvider(selector, {
    provideHover(document, position) {
      const source = document.getText();
      const offset = document.offsetAt(position);
      const tag = tagAt(scanTags(source), offset);
      if (!tag) return undefined;
      if (tag.kind !== 'comment' && offset >= tag.bodyStart && offset < tag.bodyEnd) {
        const range = document.getWordRangeAtPosition(position, /[$_\p{ID_Start}][$\u200C\u200D\p{ID_Continue}]*(?:\.[$_\p{ID_Start}][$\u200C\u200D\p{ID_Continue}]*)*/u);
        if (range && !lexJS(source.slice(tag.bodyStart, document.offsetAt(range.start))).blocked) {
          const key = document.getText(range);
          const extra = vscode.workspace.getConfiguration('jtpl.completion', document.uri)
            .get<Record<string, string>>('context', {});
          const description = extra[key] ?? contextDocs[key];
          if (description) return new vscode.Hover(new vscode.MarkdownString().appendText(description), range);
        }
      }
      return new vscode.Hover(new vscode.MarkdownString(tagDocs[tag.kind]),
        new vscode.Range(document.positionAt(tag.start), document.positionAt(tag.end)));
    },
  }));

  const edits = async (document: vscode.TextDocument, options: vscode.FormattingOptions,
    token: vscode.CancellationToken, range?: vscode.Range) => {
    const config = vscode.workspace.getConfiguration('jtpl.format', document.uri);
    if (!config.get('enable', true) || token.isCancellationRequested) return [];
    const version = document.version;
    const changes = await formatEdits(document.getText(), { ...options, columnWidth: config.get('columnWidth', 100) },
      range ? { start: document.offsetAt(range.start), end: document.offsetAt(range.end) } : undefined);
    if (token.isCancellationRequested || document.version !== version) return [];
    return changes
      .map(edit => vscode.TextEdit.replace(new vscode.Range(document.positionAt(edit.start),
        document.positionAt(edit.end)), edit.text));
  };
  context.subscriptions.push(
    vscode.languages.registerDocumentFormattingEditProvider(selector, {
      provideDocumentFormattingEdits: (document, options, token) => edits(document, options, token),
    }),
    vscode.languages.registerDocumentRangeFormattingEditProvider(selector, {
      provideDocumentRangeFormattingEdits: (document, range, options, token) => edits(document, options, token, range),
    }),
  );
}
