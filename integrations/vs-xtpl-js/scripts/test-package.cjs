const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),repo=path.resolve(root,'../..'),manifest=require('../package.json');
const artifact=path.join(root,'artifacts',`${manifest.name}-${manifest.version}.vsix`),temporary=fs.mkdtempSync(path.join(os.tmpdir(),'jtpl-vsix-'));
try{
 const unzip=spawnSync('unzip',['-q',artifact,'-d',temporary],{encoding:'utf8'});assert.equal(unzip.status,0,unzip.stderr);
 const extension=path.join(temporary,'extension');
 assert.equal(fs.existsSync(path.join(extension,'src')),false);
 const packed=JSON.parse(fs.readFileSync(path.join(extension,'package.json'),'utf8'));
 assert.equal(packed.publisher+'.'+packed.name,'jmake.vs-xtpl-js');assert.ok(!packed.contributes.languages[0].extensions.includes('.xtpl'));
 assert.equal(fs.readFileSync(path.join(extension,'syntaxes/jtpl.tmLanguage.json'),'utf8'),fs.readFileSync(path.join(root,'syntaxes/jtpl.tmLanguage.json'),'utf8'));
 const child=path.join(temporary,'probe.cjs');
 fs.writeFileSync(child,`
const path=require('node:path'),assert=require('node:assert/strict'),Module=require('node:module');
const root=process.argv[2],completion=require(path.join(root,'dist/completion.js')),formatter=require(path.join(root,'dist/formatter.js')),template=require(path.join(root,'dist/template.js'));
const resolved={};for(const dependency of ['typescript','prettier']){resolved[dependency]=require.resolve(dependency,{paths:[root]});assert.ok(resolved[dependency].startsWith(root+path.sep));}
assert.ok(completion.suggest('{{ Math.',8).some(x=>x.label==='max'));
const local='{%const item={address:1};%}{{item.';assert.deepEqual(completion.suggest(local,local.length).map(x=>x.label),['address']);
assert.equal(template.diagnose('{{x+}}').length,1);
(async()=>{const edits=await formatter.formatEdits('{{x+1}}',{tabSize:4,insertSpaces:true});assert.equal(formatter.applyEdits('{{x+1}}',edits),'{{ x + 1 }}');
 const providers={},entries=[];const disposable=()=>({dispose(){}});class Range{constructor(start,end){this.start=start;this.end=end}};
 const vscode={Range,Diagnostic:class{constructor(range,message){Object.assign(this,{range,message})}},DiagnosticSeverity:{Error:0},workspace:{textDocuments:[],getConfiguration:()=>({get:(_,fallback)=>fallback}),...Object.fromEntries(['onDidOpenTextDocument','onDidChangeTextDocument','onDidCloseTextDocument','onDidChangeConfiguration'].map(key=>[key,disposable]))},languages:{createDiagnosticCollection:()=>({set:(uri,issues)=>entries.push(issues),delete(){},dispose(){}}),...Object.fromEntries(['CompletionItem','Hover','DocumentFormattingEdit','DocumentRangeFormattingEdit'].map(type=>['register'+type+'Provider',(selector,provider)=>{assert.equal(selector.language,'jmake-js-template');providers[type]=provider;return disposable()}]))}};
 const load=Module._load;try{Module._load=function(name,...args){return name==='vscode'?vscode:load.call(this,name,...args)};const context={subscriptions:[]};require(path.join(root,'dist/extension.js')).activate(context);assert.equal(Object.keys(providers).length,4);context.subscriptions.forEach(x=>x.dispose());}finally{Module._load=load}
 console.log(JSON.stringify({status:'success',resolved,providers:Object.keys(providers),standardLibraryMember:'Math.max',localMember:'item.address',format:'{{ x + 1 }}',diagnostics:true,gui:false}));
})().catch(error=>{console.error(error);process.exitCode=1});
`);
 const result=spawnSync(process.execPath,[child,extension],{cwd:temporary,env:{...process.env,NODE_PATH:''},encoding:'utf8'});assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
 const record={artifact:path.relative(repo,artifact),sha256:createHash('sha256').update(fs.readFileSync(artifact)).digest('hex'),bytes:fs.statSync(artifact).size,code:result.status,...JSON.parse(result.stdout)};
 fs.mkdirSync(path.join(repo,'evidence/g5-editor'),{recursive:true});
 fs.writeFileSync(path.join(repo,'evidence/g5-editor/packed.json'),JSON.stringify(record,null,2)+'\n');console.log(JSON.stringify(record,null,2));
}finally{fs.rmSync(temporary,{recursive:true,force:true})}
