const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const{spawnSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const{formatEdits,applyEdits}=require('../dist/formatter'),{diagnose}=require('../dist/template'),{suggest}=require('../dist/completion');
const options={tabSize:4,insertSpaces:true};
test('actual frozen Jmake DTC renders formatted JS fixtures byte-identically in both escape modes',async t=>{
 const repo=path.resolve(__dirname,'../../..'),temp=await fs.mkdtemp(path.join(os.tmpdir(),'jtpl-render-'));t.after(()=>fs.rm(temp,{recursive:true,force:true}));
 const tar=path.join(repo,'evidence/g5-performance/frozen-core.tar.gz'),extract=spawnSync('tar',['-xzf',tar,'-C',temp],{encoding:'utf8'});assert.equal(extract.status,0,extract.stderr);
 const{render,prepareGeneration}=await import(pathToFileURL(path.join(temp,'package/dist/modules/dtc/index.js')).href);
 const sources=[
  'hello {{name}}!',
  '{%if(enabled){%}\n  {{name}}\n{%}else{%}\n{*body*}\n{%}%}\n',
  '{%for(const p of params){%}\n{{p.name}}={{p.value}}\n{%}%}',
  '  \treturn {{width+1}};  \r\n{*body*}',
  '{%const s=`\n  keep me\n\tand me\n`;%}\n{{s}}',
  '{%const s=String.raw`\\n \\t`;%}{{s}}',
  '{%const s=`\r\n  keep CRLF\r\n`;%}\r\n{{s}}',
  '{%function f(x){return x+1;}%}{{f(2)}}',
  '{%function f(x){%}\n{%return x+1;%}\n{%}%}{{f(2)}}',
  '{%let i=0;while(i<2){%}{{i}}{%i++;}%}',
  '{%const t=[];%}{%for(let i=1;i<=2;i++){%}{%t.push(i*2);%}{%}%}{{t.join(",")}}',
  String.raw`\{{literal}} {{name}} \{% code %} {# removed #}`,
  '{{ /* expression comment */ name }}',
  '{% // code comment\n const x=1; // keep\n %}{{x}}',
  '{% if(enabled){ %}\n{%const s="line\\\n  keep this indent";%}\n{{s}}\n{%}%}',
  '{%"use strict"; delete context.optional;%}{{name}}',
  '{%let i=0;do{%}{{i}}{%i++;}while(i<2);%}',
  '{%const x=2n;%}{{x+1n}}',
  '{%const t={a: {b: 1} };%}{{t.a.b}}',
 ];
 for(const file of ['board.h.tpl','module.sv.jtpl'])sources.push(await fs.readFile(path.join(__dirname,'../examples',file),'utf8'));
 const context=()=>({name:'uart',width:32,enabled:true,body:'logic a < b;',params:[{name:'WIDTH',value:32},{name:'DEPTH',value:16}]});let changed=0;const results=[];
 for(const[index,source]of sources.entries()){
  assert.deepEqual(diagnose(source),[],`original ${index}`);
  const edits=await formatEdits(source,options),formatted=applyEdits(source,edits);if(formatted!==source)changed++;
  assert.deepEqual(diagnose(formatted),[],`formatted ${index}`);assert.deepEqual(await formatEdits(formatted,options),[],`idempotent ${index}`);
  for(const escape of [false,true]){const expected=render(source,context(),{escape}),actual=render(formatted,context(),{escape});assert.equal(actual,expected,`render ${index} escape=${escape}`);results.push({index,escape,bytes:Buffer.byteLength(actual),formatted:formatted!==source})}
 }
 assert.ok(changed>=12,`Meaningful formatting coverage ${changed}/${sources.length}`);
 const project=path.join(temp,'project');await fs.mkdir(path.join(project,'tpl'),{recursive:true});
 const original=await fs.readFile(path.join(__dirname,'../examples/board.h.tpl'),'utf8'),wrapper=await fs.readFile(path.join(__dirname,'../examples/wrapper.jtpl'),'utf8');
 await fs.writeFile(path.join(project,'data.mjs'),`export default {board:{enable:true,match:'*.tpl',width:31,enabled:true,params:[{name:'rx',value:1}]}}`);
 await fs.writeFile(path.join(project,'wrapper'),wrapper);await fs.writeFile(path.join(project,'tpl/board.h.tpl'),original);
 const config={data:'data.mjs',tpl:[{files:['tpl/*.tpl'],out:'build/board.h',input_template:'wrapper'}]};
 const before=await prepareGeneration(config,{projectDir:project});
 await fs.writeFile(path.join(project,'tpl/board.h.tpl'),applyEdits(original,await formatEdits(original,options)));
 const after=await prepareGeneration(config,{projectDir:project});assert.deepEqual(after.files,before.files);assert.equal(after.matches[0].input_template_applied,true);assert.match(after.files[0].content,/#define BOARD_WIDTH 32/);assert.ok(!after.files[0].content.includes('{{.}}'));
 assert.equal(applyEdits(wrapper,await formatEdits(wrapper,options)),wrapper);
 await fs.writeFile(path.join(repo,'evidence/g5-editor/render.json'),JSON.stringify({core:JSON.parse(await fs.readFile(path.join(repo,'evidence/g5-performance/frozen-core.json'),'utf8')).sourceCommit,samples:sources.length,changed,wrapper:{actualGenerator:true,bytes:Buffer.byteLength(after.files[0].content),unchanged:true},results},null,2)+'\n');
});
test('editor providers parse/format/complete without executing template JavaScript',async()=>{
 delete globalThis.__editorMustNotExecute;const source='{%globalThis.__editorMustNotExecute=true;%}{{Math.max(1,2)}}';
 assert.deepEqual(diagnose(source),[]);await formatEdits(source,options);suggest(source,source.indexOf('Math')+4);assert.equal(globalThis.__editorMustNotExecute,undefined);
});
