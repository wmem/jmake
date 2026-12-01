const assert=require('node:assert/strict');const{test}=require('node:test');const fs=require('node:fs'),path=require('node:path');
const{Registry,parseRawGrammar,INITIAL}=require('vscode-textmate');const oniguruma=require('vscode-oniguruma');
test('real TextMate/Oniguruma scopes all tags and actual JavaScript without leaking into literal output',async()=>{
 await oniguruma.loadWASM(fs.readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm')));
 const registry=new Registry({onigLib:Promise.resolve({createOnigScanner:p=>new oniguruma.OnigScanner(p),createOnigString:s=>new oniguruma.OnigString(s)}),loadGrammar:async scope=>{const file=scope==='text.jmake-js-template'?'../syntaxes/jtpl.tmLanguage.json':scope==='source.js'?'./fixtures/JavaScript.tmLanguage.json':undefined;return file?parseRawGrammar(fs.readFileSync(path.join(__dirname,file),'utf8'),file):null}});
 try{
  const grammar=await registry.loadGrammar('text.jmake-js-template');const scopes=(line,state=INITIAL)=>{const result=grammar.tokenizeLine(line,state);return{at:index=>result.tokens.find(t=>index>=t.startIndex&&index<t.endIndex).scopes,state:result.ruleStack}};
  for(const line of ['value={{ Math.max(width, 1) }}OUTPUT','{* String(name).toUpperCase() *}OUTPUT','{% const width = 32; %}OUTPUT']){
   const result=scopes(line);assert.ok(result.at(line.indexOf('{')+1).some(s=>s.includes('punctuation.section.embedded.begin')));assert.ok(result.at(line.indexOf('{')+3).includes('meta.embedded.block.javascript'));assert.deepEqual(result.at(line.indexOf('OUTPUT')),['text.jmake-js-template']);
  }
  assert.ok(scopes('{% if (ready) { %}').at(3).some(s=>s.startsWith('keyword')));
  assert.ok(scopes('{{ "hello" }}').at(5).some(s=>s.startsWith('string')));
  assert.ok(scopes('{# comment #}').at(4).some(s=>s.startsWith('comment')));
  assert.ok(!scopes(String.raw`\{{ ignored }}`).at(5).includes('meta.embedded.block.javascript'));
  for(const line of ['{{ "}}OUTPUT','{% // %}OUTPUT','{% const s = "%}OUTPUT'])assert.deepEqual(scopes(line).at(line.indexOf('OUTPUT')),['text.jmake-js-template']);
  const state=scopes('{# multiline').state;assert.deepEqual(scopes('comment #}OUTPUT',state).at(10),['text.jmake-js-template']);
  const manifest=require('../package.json');assert.equal(manifest.publisher+'.'+manifest.name,'jmake.vs-xtpl-js');assert.deepEqual(manifest.contributes.languages[0].extensions,['.jtpl','.js.xtpl']);assert.ok(!JSON.stringify(manifest).includes('xdtc.vs-xtpl'));
 }finally{registry.dispose()}
});
