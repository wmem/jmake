const assert = require('node:assert/strict');
const { test } = require('node:test');
const Module = require('node:module');

test('extension activation wires resource configuration, diagnostics, completion and async formatting', async () => {
  const providers = {};
  const selectors = [];
  const listeners = {};
  const entries = new Map();
  const settings = {};
  const disposable = () => ({ dispose() {} });
  class Range { constructor(start, end) { this.start = start; this.end = end; } }
  class MarkdownString { appendText(text) { this.value = text; return this; } }
  const vscode = {
    Range, MarkdownString,
    Diagnostic: class { constructor(range, message, severity) { Object.assign(this, { range, message, severity }); } },
    DiagnosticSeverity: { Error: 0 }, CompletionItemKind: { Function: 2, Variable: 5 },
    CompletionItem: class { constructor(label, kind) { Object.assign(this, { label, kind }); } },
    Hover: class { constructor(contents, range) { Object.assign(this, { contents, range }); } },
    TextEdit: { replace: (range, newText) => ({ range, newText }) },
    workspace: {
      textDocuments: [],
      getConfiguration: section => ({ get: (key, fallback) => settings[`${section}.${key}`] ?? fallback }),
      ...Object.fromEntries(['onDidOpenTextDocument', 'onDidChangeTextDocument',
        'onDidCloseTextDocument', 'onDidChangeConfiguration'].map(event => [event, listener => {
          listeners[event] = listener; return disposable();
        }])),
    },
    languages: {
      createDiagnosticCollection: () => ({
        set: (uri, issues) => entries.set(uri.toString(), issues),
        delete: uri => entries.delete(uri.toString()), dispose() { entries.clear(); },
      }),
      ...Object.fromEntries(['CompletionItem', 'Hover', 'DocumentFormattingEdit',
        'DocumentRangeFormattingEdit'].map(type => [`register${type}Provider`, (_selector, provider) => {
          selectors.push(_selector);
          providers[type] = provider; return disposable();
        }])),
    },
  };
  const originalLoad = Module._load;
  let activate;
  try {
    Module._load = function (name, ...args) {
      return name === 'vscode' ? vscode : originalLoad.call(this, name, ...args);
    };
    ({ activate } = require('../dist/extension'));
  } finally { Module._load = originalLoad; }
  let source = '{{tem}}';
  const document = {
    languageId: require('../examples/settings.json')['files.associations']['**/tpl/*.tpl'], uri: { toString: () => 'file:///fixture/tpl/board.h.tpl' }, isClosed: false, version: 1,
    getText: range => range ? source.slice(range.start.character, range.end.character) : source,
    positionAt: offset => ({ line: 0, character: offset }), offsetAt: position => position.character,
    getWordRangeAtPosition: () => undefined,
  };
  const context = { subscriptions: [] };
  activate(context);
  try {
    assert.equal(document.languageId, 'jmake-js-template');
    assert.ok(selectors.every(selector => selector.language === document.languageId));
    const oldUri = { toString: () => 'file:///fixture/lua/old.xtpl' };
    listeners.onDidOpenTextDocument({...document, languageId: 'xtpl', uri: oldUri});
    assert.equal(entries.has(oldUri.toString()), false, 'old Lua language remains outside the new provider binding');
    listeners.onDidOpenTextDocument(document);
    assert.deepEqual(entries.get(document.uri.toString()), []);
    const completions = providers.CompletionItem.provideCompletionItems(document, document.positionAt(5));
    assert.ok(completions.some(item => item.label === 'template'));
    const token = { isCancellationRequested: false };
    const options = { tabSize: 4, insertSpaces: true };
    const edits = await providers.DocumentFormattingEdit.provideDocumentFormattingEdits(document, options, token);
    assert.equal(edits[0].newText, '{{ tem }}');
    settings['jtpl.format.enable'] = false;
    assert.deepEqual(await providers.DocumentFormattingEdit.provideDocumentFormattingEdits(document, options, token), []);
    settings['jtpl.format.enable'] = true;
    const pending = providers.DocumentFormattingEdit.provideDocumentFormattingEdits(document, options, token);
    document.version++;
    assert.deepEqual(await pending, [], 'discard edits if the document changes during async formatting');
    source = '{{ a+ }}'; document.version++;
    listeners.onDidOpenTextDocument(document);
    assert.equal(entries.get(document.uri.toString()).length, 1);
    settings['jtpl.diagnostics.enable'] = false;
    vscode.workspace.textDocuments = [document];
    listeners.onDidChangeConfiguration({ affectsConfiguration: () => true });
    assert.deepEqual(entries.get(document.uri.toString()), []);
    listeners.onDidCloseTextDocument(document);
    assert.equal(entries.size, 0);
  } finally { context.subscriptions.forEach(item => item.dispose()); }
});
