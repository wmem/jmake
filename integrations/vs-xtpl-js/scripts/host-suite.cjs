// Executed by the actual VS Code Extension Host via --extensionTestsPath.
const vscode=require('vscode'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate,description){for(let i=0;i<100;i++){const value=await predicate();if(value)return value;await wait(100)}throw new Error('Timeout: '+description)}
exports.run=async()=>{
 const checks=[],result={runId:process.env.JTPL_HOST_RUN_ID,vscode:vscode.version,node:process.versions.node,electron:process.versions.electron,gui:'real VS Code on private Xvfb; APIs exercised, no manual keyboard/theme inspection',checks};
 const record=()=>fs.writeFile(process.env.JTPL_HOST_RESULT,JSON.stringify(result,null,2)+'\n');
 try{
  const workspace=vscode.workspace.workspaceFolders?.[0];assert.ok(workspace);
  const uri=vscode.Uri.joinPath(workspace.uri,'tpl','board.h.tpl'),doc=await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(doc);assert.equal(doc.languageId,'jmake-js-template');
  const extension=vscode.extensions.getExtension('jmake.vs-xtpl-js');assert.ok(extension,'installed VSIX found');await until(()=>extension.isActive,'onLanguage auto activation');
  assert.ok(extension.extensionPath.startsWith(process.env.JTPL_HOST_EXTENSIONS+path.sep));
  checks.push({name:'installed VSIX + project .tpl association + automatic activation',passed:true,language:doc.languageId,path:extension.extensionPath});
  const edit=async text=>{const change=new vscode.WorkspaceEdit();change.replace(uri,new vscode.Range(doc.positionAt(0),doc.positionAt(doc.getText().length)),text);assert.equal(await vscode.workspace.applyEdit(change),true);return text};
  const complete=async(source,needle)=>{await edit(source);const at=source.indexOf(needle)+needle.length;const list=await vscode.commands.executeCommand('vscode.executeCompletionItemProvider',uri,doc.positionAt(at));return list?.items.map(item=>typeof item.label==='string'?item.label:item.label.label)??[]};
  assert.ok((await complete('{{ tem }}','tem')).includes('template'));
  assert.ok((await complete('{{ Math. }}','Math.')).includes('max'));
  assert.ok((await complete('{%const item={address:1};%}{{item. }}','item.')).includes('address'));
  checks.push({name:'real completion command: context, standard-library, local member',passed:true});
  const eolChange=new vscode.WorkspaceEdit();eolChange.set(uri,[vscode.TextEdit.setEndOfLine(vscode.EndOfLine.CRLF)]);assert.equal(await vscode.workspace.applyEdit(eolChange),true);assert.equal(doc.eol,vscode.EndOfLine.CRLF);
  const source='  C text\r\nreturn {{width+1}};  \r\n';await edit(source);assert.equal(doc.getText(),source,'test fixture must be actual CRLF before formatting');
  const changes=await vscode.commands.executeCommand('vscode.executeFormatDocumentProvider',uri,{tabSize:4,insertSpaces:true});assert.ok(changes.length>0);
  const change=new vscode.WorkspaceEdit();change.set(uri,changes);assert.equal(await vscode.workspace.applyEdit(change),true);assert.equal(doc.getText(),source.replace('{{width+1}}','{{ width + 1 }}'));
  checks.push({name:'real format command + actual text edits + literal CRLF preservation',passed:true,edits:changes.length});
  await edit('literal\n{{ 1 + }}');const diagnostics=await until(()=>vscode.languages.getDiagnostics(uri).filter(d=>d.source==='Jmake JS Template').length&&vscode.languages.getDiagnostics(uri).filter(d=>d.source==='Jmake JS Template'),'real diagnostic update');
  assert.match(diagnostics[0].message,/JavaScript/);assert.equal(diagnostics[0].range.start.line,1);
  checks.push({name:'real diagnostics collection + original source range',passed:true,message:diagnostics[0].message,line:diagnostics[0].range.start.line});
  await edit('{{ width }}');await until(()=>vscode.languages.getDiagnostics(uri).filter(d=>d.source==='Jmake JS Template').length===0,'diagnostic recovery');
  const legacy=await vscode.workspace.openTextDocument(vscode.Uri.joinPath(workspace.uri,'lua','legacy.xtpl'));await vscode.window.showTextDocument(legacy);assert.equal(legacy.languageId,'xtpl');
  const old=vscode.extensions.getExtension('xdtc.vs-xtpl');assert.ok(old,'old read-only VSIX installed beside new extension');await until(()=>old.isActive,'old Lua auto activation');
  assert.equal(vscode.languages.getDiagnostics(legacy.uri).filter(d=>d.source==='Jmake JS Template').length,0);
  checks.push({name:'real old Lua VSIX coexists, .xtpl keeps old language/provider',passed:true,language:legacy.languageId,path:old.extensionPath});
  result.status='success';await record();console.log('JTPL REAL EXTENSION HOST PASS '+JSON.stringify(result));
 }catch(error){result.status='failed';result.error=error.stack??String(error);await record();throw error}
};
