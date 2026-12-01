const assert=require('node:assert/strict'),{test}=require('node:test');
const{scanTags,project,diagnose,lexJS}=require('../dist/template');const{suggest}=require('../dist/completion');const{formatEdits,applyEdits}=require('../dist/formatter');
const options={tabSize:4,insertSpaces:true};const format=async source=>applyEdits(source,await formatEdits(source,options));
test('scanner matches the Core four literal closers, escaping and exact wrapper slot',()=>{
 const source=String.raw`\{{ escaped }} \\{% escaped %} {(text)} {# c #} {{v}} {*x*} {%let x=1;%}`;assert.deepEqual(scanTags(source).map(t=>t.kind),['comment','expression','raw','code']);assert.equal(scanTags('{{ "}}" }}')[0].bodyEnd,4);assert.deepEqual(diagnose('BEGIN\n{{.}}\nEND'),[]);assert.equal(diagnose('{{ . }}').length,1);
});
test('real JS diagnostics map syntax, duplicate declarations, unfinished flow and Unicode to source offsets',()=>{
 assert.deepEqual(diagnose('{% for(const p of params){ %}C {{p.name}};{% } %}'),[]);
 for(const opener of ['{{','{*','{%','{#']){const[issue]=diagnose('literal\n'+opener+' incomplete');assert.equal(issue.start,8);assert.match(issue.message,/未闭合/)}
 const source='你好 😀\r\n{% const value=; %}';const[issue]=diagnose(source);assert.ok(issue.start>=source.indexOf('const')&&issue.start<source.indexOf('%}'));assert.match(issue.message,/JavaScript/);
 for(const source of ['{% if(ok){ %}','{{ a + }}','{%const x=1;const x=2;%}','{% await Promise.resolve(1); %}','{{name // comment\n}}'])assert.equal(diagnose(source).length,1,source);
});
test('actual TypeScript JS completions resolve locals, object members, standard libraries and configured fields',()=>{
 const labels=(s,extra)=>suggest(s,s.length,extra).map(x=>x.label);
 assert.deepEqual(labels('{{ tem'),['template']);assert.deepEqual(labels('{{ template.'),['name','path']);assert.ok(labels('{{ Math.').includes('max'));assert.ok(labels('{{ JSON.').includes('stringify'));
 assert.ok(labels('{%const width=32;%}{{ wid').includes('width'));assert.deepEqual(labels('{%const item={address:1};%}{{item.'),['address']);assert.deepEqual(labels('{{root.project.',{'root.project.version':'Version'}),['version']);
 assert.deepEqual(labels('{%const 宽度=32;%}{{ 宽'),['宽度']);assert.deepEqual(labels('{%const 芯片={地址:1};%}{{芯片.'),['地址']);
 for(const s of ['plain','{# comment',String.raw`\{{ escaped`,'{{ "root','{{ `root','{% // root','{% /* root','{{ /root','{%const re=/root'])assert.deepEqual(labels(s),[],s);
 assert.equal(lexJS('/* closed */ ').blocked,false);assert.equal(lexJS('// comment\n ').blocked,false);
});
test('formatting handles cross-tag JS and selection while preserving literals, comments and wrapper slots',async()=>{
 const source='{%if(ok){%}\n  {{width+1}}\n{%}else{%}\n{*body*}\n{%}%}';const expected='{% if (ok) { %}\n  {{ width + 1 }}\n{% } else { %}\n{* body *}\n{% } %}';assert.equal(await format(source),expected);assert.equal(await format(expected),expected);
 const value='  C \r\n\treturn {{width+1}}; \r\n{#  untouched  #}\r\n'+String.raw`\{{ignored}}`+'{{.}}';assert.equal(await format(value),value.replace('{{width+1}}','{{ width + 1 }}'));
 const selected='{%if(ok){%}\n{{a+1}}\n{{b+1}}\n{%}%}',start=selected.indexOf('{{a'),end=start+'{{a+1}}'.length;
 assert.equal(applyEdits(selected,await formatEdits(selected,options,{start,end})),selected.replace('{{a+1}}','{{ a + 1 }}'));assert.deepEqual(await formatEdits(selected,options,{start:start+1,end:end-1}),[]);
});
test('formatting refuses malformed syntax or unsafe boundary changes and preserves string literal structure',async()=>{
 for(const s of ['{{x','{{a+}}','{%if(ok){%}{{x}}','{% const x = "%}"; %}'])assert.equal(await format(s),s);
 for(const s of ['{%const s=`\n  keep me\n\tand me\n`;%}{{s}}','{%const s=String.raw`\\n \\t`;%}{{s}}','{%const s="line\\\n  keep";%}{{s}}']){const value=await format(s);assert.deepEqual(diagnose(value),[]);assert.equal(await format(value),value)}
});
