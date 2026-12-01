import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,readdir,lstat,stat,rm,utimes} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';import os from 'node:os';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs'),evidence=path.resolve(process.env.JMAKE_G3_EVIDENCE??path.join(repo,'evidence/g3-review/dtc',new Date().toISOString().replaceAll(':','-')));
await mkdir(evidence,{recursive:true});await writeFile(path.join(evidence,'environment.json'),JSON.stringify({repo,head:spawnSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).stdout.trim(),node:process.version,model:'gpt-6.1-sol/high declared',actualServiceTier:'unknown'},null,2));
async function fixture(t,name,files={}){const root=await mkdtemp(path.join(os.tmpdir(),'jmake-p4-review-')),dir=path.join(evidence,name),commands=[],changes=[];await mkdir(path.join(dir,'fixture'),{recursive:true});
 const put=async(rel,value)=>{await mkdir(path.dirname(path.join(root,rel)),{recursive:true});await writeFile(path.join(root,rel),value);await mkdir(path.dirname(path.join(dir,'fixture',rel)),{recursive:true});await writeFile(path.join(dir,'fixture',rel),value);changes.push({afterCommand:commands.length,path:rel,value})};
 const start=(args,options={})=>{const argv=options.program?[options.program,...args]:[process.execPath,cli,...args],record={argv,cwd:options.cwd??root,env:options.env??{},start:new Date().toISOString()};commands.push(record);const child=spawn(argv[0],argv.slice(1),{cwd:record.cwd,env:{...process.env,NO_COLOR:'1',...options.env},detached:true,stdio:['ignore','pipe','pipe']});record.pid=child.pid;let stdout='',stderr='';child.stdout.on('data',c=>stdout+=c);child.stderr.on('data',c=>stderr+=c);const done=new Promise((resolve,reject)=>{const timer=setTimeout(()=>{record.timedOut=true;try{process.kill(-child.pid,'SIGKILL')}catch{}},30000);child.once('error',reject);child.once('close',(code,signal)=>{clearTimeout(timer);Object.assign(record,{code,signal,stdout,stderr,end:new Date().toISOString()});resolve(record)})});return {child,done}};
 await put('package.json','{"type":"module"}');for(const [rel,value]of Object.entries(files))await put(rel,value);
 t.after(async()=>{const state=[],observed=path.join(dir,'observed-final');async function walk(dir,prefix=''){for(const name of await readdir(dir)){if(name==='.git')continue;const rel=path.join(prefix,name),s=await lstat(path.join(dir,name),{bigint:true});state.push({path:rel,mtimeNs:String(s.mtimeNs),mode:Number(s.mode&0o777n),size:String(s.size)});if(s.isDirectory())await walk(path.join(dir,name),rel);else if(s.isFile()&&(rel==='hooks'||rel==='consumers'||rel==='scan.json'||rel.startsWith('build/')&&!rel.includes('/.jmake/')&&(/\.(json|txt|c|h|sv)$/.test(rel)||['out','end','shared','from-option','from-config'].includes(name)))){const dest=path.join(observed,rel);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,await readFile(path.join(dir,name)))}}}await walk(root);await writeFile(path.join(dir,'result.json'),JSON.stringify({root,commands,changes,state},null,2))});
 return {root,put,start,run:(args,options)=>start(args,options).done,exists:rel=>existsSync(path.join(root,rel)),text:rel=>readFile(path.join(root,rel),'utf8'),mtime:async rel=>String((await stat(path.join(root,rel),{bigint:true})).mtimeNs)};}
const ok=r=>assert.equal(r.code,0,r.argv.join(' ')+'\n'+r.stdout+'\n'+r.stderr),bad=r=>{assert.equal(r.signal,null,r.stderr);assert.ok(Number.isInteger(r.code)&&r.code!==0,r.stdout+r.stderr)};
const config=(data='data/root.mjs')=>({data,tpl:[{files:['tpl/*.tpl'],out:'build/generated/out.txt'}]});

test('DTC01/02/09 synchronous include, imported defaults, live references, caller paths and request isolation',async t=>{
 const f=await fixture(t,'data-synchronous',{'data/imported.mjs':`dtc_get_root().runs=(dtc_get_root().runs??0)+1;export default {includedOnly:{value:8}};`,'data/base.mjs':`export default {chip:{clock:24,list:[1,2],same:null}};`,'data/nested/helper.mjs':`export function apply(){dtc_include('./inside.mjs')}`,'data/nested/inside.mjs':`export default {nested:{value:77}};`,
 'data/root.mjs':`import './imported.mjs';import {apply} from './nested/helper.mjs';if(dtc_get_root().includedOnly!==undefined)throw Error('IMPORT_DEFAULT_MERGED');const root=dtc_get_root();dtc_include('./base.mjs');const chip=dtc_get('chip');dtc_update('chip',{clock:48,list:[9],same:null});dtc_replace('created.deep',true);dtc_remove('absent.path');if(root.chip!==chip||chip.clock!==48)throw Error('LIVE_REFERENCE_LOST');apply();dtc_include('./imported.mjs');dtc_include('./imported.mjs');export default {board:{enable:true,match:'*.tpl'}};`,
 'tpl/a.tpl':'{{ chip }}','jmake.js':`export const dtc=${JSON.stringify(config())};export default async({use,task})=>{const {evaluate}=await use('@jmake/dtc');task('twice',async ctx=>({a:await evaluate(dtc,{projectDir:ctx.paths.projectDir}),b:await evaluate(dtc,{projectDir:ctx.paths.projectDir})}));};`});
 let r=await f.run(['dtc','--query','.','--json']);ok(r);const tree=JSON.parse(r.stdout);assert.equal(tree.runs,1);assert.equal(tree.chip.clock,48);assert.deepEqual(tree.chip.list,[9]);assert.equal(tree.nested.value,77);assert.equal(tree.created.deep,true);assert.equal(tree.includedOnly.value,8);assert.equal(f.exists('build'),false);
 r=await f.run(['twice','--json']);ok(r);const {a,b}=JSON.parse(r.stdout);assert.equal(a.runs,1);assert.deepEqual(a,b);assert.equal(f.exists('build'),false);
});

for(const [name,source,pattern]of [
 ['type-conflict',`dtc_include('./base.mjs');export default {chip:{clock:{bad:true}}};`,/chip.*clock|clock/],
 ['include-cycle',`dtc_include('./cycle.mjs');export default {};`,/cycle|环/],
 ['top-level-await',`import './awaited.mjs';export default {};`,/top-level await|ERR_REQUIRE_ASYNC_MODULE/],
 ['function-field',`export default {chip:{fn:()=>1}};`,/root\.chip\.fn/],
 ['undefined-field',`export default {chip:{missing:undefined}};`,/root\.chip\.missing/],
 ['special-instance',`export default {chip:{date:new Date()}};`,/root\.chip\.date/],
 ['scalar-path',`dtc_include('./base.mjs');dtc_replace('chip.clock.value',1);export default {};`,/clock|非对象|object/]
])test('DTC01/02 '+name+' fails with field/file diagnostics and no outputs',async t=>{
 const f=await fixture(t,name,{'data/root.mjs':source,'data/base.mjs':`export default {chip:{clock:24}};`,'data/cycle.mjs':`dtc_include('./root.mjs');`,'data/awaited.mjs':'await Promise.resolve();export const value=1;','jmake.js':`export const dtc=${JSON.stringify(config())};`});const r=await f.run(['dtc','--query','.','--json']);bad(r);assert.match(r.stderr,pattern);assert.equal(f.exists('build'),false);
});

test('DTC03/04 direct render is byte-equivalent to isolated legacy Lua across all four tags and CRLF',async t=>{
 const cases=[
 {name:'escape',lua:'{{ text }}',js:'{{ text }}',context:{text:'<&"\'/中文'},escape:true},
 {name:'raw',lua:'{* text *}',js:'{* text *}',context:{text:'<&"\'/中文'},escape:true},
 {name:'loop-crlf',lua:'A\r\n  {% for _, value in ipairs(items) do %}\r\n{{ value }}\r\n  {% end %}\r\nZ\r\n',js:'A\r\n  {% for (const value of items) { %}\r\n{{ value }}\r\n  {% } %}\r\nZ\r\n',context:{items:['甲','乙']},escape:false},
 {name:'if-comment',lua:'{% if enabled then %}{{ label }}{# comment #}{% else %}OFF{% end %}\n',js:'{% if (enabled) { %}{{ label }}{# comment #}{% } else { %}OFF{% } %}\n',context:{enabled:true,label:'ON'},escape:false},
 {name:'escaped-opener',lua:'\\{{ ignored }}\r\n',js:'\\{{ ignored }}\r\n',context:{ignored:'wrong'},escape:false},
 {name:'echo',lua:`{% echo('A', 1, nil, 'B') %}`,js:`{% echo('A', 1, null, 'B') %}`,context:{},escape:false}
 ];
 const f=await fixture(t,'template-legacy',{'cases.json':JSON.stringify(cases),'jmake.js':`import {readFileSync} from 'node:fs';export default async({use,task})=>{const {render}=await use('@jmake/dtc');task('vectors',()=>Object.fromEntries(JSON.parse(readFileSync(new URL('./cases.json',import.meta.url))).map(c=>[c.name,render(c.js,c.context,{escape:c.escape})])));};`});
 ok(await f.run(['clone','--no-local','/home/mem/work/project/common/tools/xmake/xdtc',path.join(f.root,'legacy')],{program:'git'}));
 ok(await f.run(['-C',path.join(f.root,'legacy'),'rev-parse','HEAD'],{program:'git'}));
 await f.put('legacy-render.lua',`local json=import("core.base.json")\nlocal template=import("xdtc.template",{rootdir=${JSON.stringify(path.join(f.root,'legacy/modules'))},anonymous=true})\nlocal cases=json.decode(io.readfile(${JSON.stringify(path.join(f.root,'cases.json'))}))\nos.mkdir("legacy-out")\nfor _,case in ipairs(cases) do io.writefile(path.join("legacy-out",case.name..".txt"),template.render(case.lua,case.context,{escape=case.escape})) end\n`);
 ok(await f.run(['lua',path.join(f.root,'legacy-render.lua')],{program:'xmake',env:{XMAKE_GLOBALDIR:path.join(f.root,'xmake-global')}}));const r=await f.run(['vectors','--json']);ok(r);const rendered=JSON.parse(r.stdout);
 for(const item of cases){const old=await f.text('legacy-out/'+item.name+'.txt');await f.put('observed/'+item.name+'.legacy.txt',old);await f.put('observed/'+item.name+'.js.txt',rendered[item.name]);assert.equal(rendered[item.name],old,item.name);}
});

test('DTC04/05 legacy generator wrapper metadata and both debug files retain observable semantics',async t=>{
 const dtc={data:'data.mjs',tpl:[{files:['tpl/*.tpl'],out:'build/out.txt',input_template:'wrapper.txt'}],debugDataOut:'build/debug-data.json',debugMatchOut:'build/debug-match.json'};
 const f=await fixture(t,'generator-legacy',{'data.mjs':`export default {z:{enable:true,match:'*.tpl',name:'explicit',items:[1,2]},a:{enable:true,match:'*.tpl',items:[3]},disabled:{enable:1,match:'*'}};`,'old-data.lua':`return {z={enable=true,match="*.tpl",name="explicit",items={1,2}},a={enable=true,match="*.tpl",items={3}},disabled={enable=1,match="*"}}`,
 'wrapper.txt':'BEGIN\r\n{{.}}\r\nEND\r\n','tpl/module.tpl':'{{ name }}|{{ parent.name }}|{{ root.name }}|{{ template.name }}|{% for _,v in ipairs(items) do %}{* v *}{% end %}\r\n','jmake.js':`export const dtc=${JSON.stringify(dtc)};`});
 ok(await f.run(['clone','--no-local','/home/mem/work/project/common/tools/xmake/xdtc',path.join(f.root,'legacy')],{program:'git'}));ok(await f.run(['-C',path.join(f.root,'legacy'),'rev-parse','HEAD'],{program:'git'}));await f.put('old-generate.lua',`local xdtc=import("xdtc",{rootdir=${JSON.stringify(path.join(f.root,'legacy/modules'))},anonymous=true})\nxdtc.run({base_dir=os.curdir(),data="old-data.lua",tpl={{files={"tpl/*.tpl"},out="build/out.txt",input_template="wrapper.txt"}},debugDataOut="old-debug/data.json",debugMatchOut="old-debug/match.json"})\n`);ok(await f.run(['lua',path.join(f.root,'old-generate.lua')],{program:'xmake',env:{XMAKE_GLOBALDIR:path.join(f.root,'xmake-global')}}));
 const oldOut=await f.text('build/out.txt'),oldData=JSON.parse(await f.text('old-debug/data.json')),oldMatch=JSON.parse(await f.text('old-debug/match.json'));await f.put('observed/legacy-output.txt',oldOut);await f.put('observed/legacy-data.json',JSON.stringify(oldData,null,2));await f.put('observed/legacy-match.json',JSON.stringify(oldMatch,null,2));
 await f.put('tpl/module.tpl','{{ name }}|{{ parent.name }}|{{ root.name }}|{{ template.name }}|{% for(const v of items){ %}{* v *}{% } %}\r\n');ok(await f.run(['dtc']));const newData=JSON.parse(await f.text('build/debug-data.json')),newMatch=JSON.parse(await f.text('build/debug-match.json'));await f.put('observed/js-data.json',JSON.stringify(newData,null,2));await f.put('observed/js-match.json',JSON.stringify(newMatch,null,2));assert.deepEqual({output:await f.text('build/out.txt'),data:newData,match:newMatch},{output:oldOut,data:oldData,match:oldMatch},'legacy generated bytes and debug observations');
});

test('DTC06/07/10/12 shared dual profiles generate C/H before first parallel build and preserve restat',async t=>{
 const cfg={data:'data/root.mjs',tpl:[{files:['tpl/*.h.tpl'],out:'build/gen/value.h'},{files:['tpl/*.c.tpl'],out:'build/gen/value.c'}],debugDataOut:'build/gen/data.json',debugMatchOut:'build/gen/match.json'};
 const f=await fixture(t,'shared-c-graph',{'data/value.mjs':'export const value=5;','data/root.mjs':`import {value} from './value.mjs';export default {board:{enable:true,match:'value.*.tpl',value}};`,'tpl/value.h.tpl':'int generated(void);\n#define EXPECTED {{ value }}\n','tpl/value.c.tpl':'int generated(void){return {{ value }};}\n','main.c':'#include "value.h"\nint main(void){return generated()==EXPECTED?0:1;}\n',
 'jmake.js':`import {fileURLToPath} from 'node:url';import {appendFileSync} from 'node:fs';export const dtc=${JSON.stringify(cfg)};export const beforeBuild=()=>appendFileSync(new URL('./hooks',import.meta.url),'before\\n');export const afterBuild=()=>appendFileSync(new URL('./hooks',import.meta.url),'after\\n');export default async({use,rule,target})=>{const {dtcRules}=await use('@jmake/dtc'),{binary}=await use('@jmake/c');const rules=await dtcRules(dtc,{projectDir:fileURLToPath(new URL('.',import.meta.url))});rules.forEach(rule);target('gen',{outputs:rules.flatMap(r=>r.outputs),profiles:{a:{},b:{}}});target('app',binary({files:['main.c','build/gen/value.c'],includes:['build/gen'],headers:['build/gen/value.h'],deps:['gen:a','gen:b']}));};`});
 for(const args of [['dtc','--query','board.value','--json'],['dtc','--plan','--json'],['build','app','--plan','--json']]){const r=await f.run(args);ok(r);JSON.parse(r.stdout);assert.equal(f.exists('build'),false);assert.equal(f.exists('hooks'),false);}
 ok(await f.run(['dtc']));assert.equal(f.exists('hooks'),false,'active command invoked Project hooks');
 ok(await f.run(['build','app','-j','4']));ok(await f.run([],{program:path.join(f.root,'build/app/base/app')}));const first=await f.mtime('build/app/base/app');ok(await f.run(['build','app','-j','4']));assert.equal(await f.mtime('build/app/base/app'),first);
 await f.put('data/value.mjs','export const value=6;');ok(await f.run(['build','app','-j','4']));assert.match(await f.text('build/gen/value.h'),/EXPECTED 6/);const changed=await f.mtime('build/app/base/app'),header=await f.mtime('build/gen/value.h');
 await f.put('tpl/empty.h.tpl','{# no bytes #}');await utimes(path.join(f.root,'tpl/empty.h.tpl'),1,1);ok(await f.run(['build','app','-j','4']));assert.equal(await f.mtime('build/gen/value.h'),header);assert.equal(await f.mtime('build/app/base/app'),changed);await rm(path.join(f.root,'tpl/empty.h.tpl'));ok(await f.run(['build','app','-j','4']));assert.equal(await f.mtime('build/app/base/app'),changed);
 await f.put('observed/incremental-mtimes.json',JSON.stringify({firstBuildApplication:first,afterDeepImportApplication:changed,headerAfterDeepImport:header,applicationAfterTemplateAddAndRemove:await f.mtime('build/app/base/app'),headerAfterTemplateAddAndRemove:await f.mtime('build/gen/value.h')},null,2));await f.put('observed/generated-header.txt',await f.text('build/gen/value.h'));await f.put('observed/generated-source.c',await f.text('build/gen/value.c'));
 ok(await f.run(['clean','gen:a']));assert.equal(f.exists('build/gen/value.h'),true);await f.put('jmake.js','export default()=>{};');ok(await f.run(['clean','gen:b']));assert.equal(f.exists('build/gen/value.h'),true,'app reference must still own shared outputs');ok(await f.run(['clean','app']));assert.equal(f.exists('build/gen/value.h'),true,'active Command retains its managed ownership');ok(await f.run(['clean','--all']));assert.equal(f.exists('build/gen/value.h'),false);assert.equal(f.exists('data/root.mjs'),true);
});

test('DTC11 special paths and wrapper appearance preserve SystemVerilog bytes; duplicate outputs fail',async t=>{
 const data="data/board '$ 空.mjs",tpl="tpl/module '$ 空.tpl",output="build/gen '$ 空/module.sv",cfg={data,tpl:[{files:[tpl],out:output,input_template:'wrapper.txt'}]};
 const f=await fixture(t,'special-sv',{[data]:`export default {board:{enable:true,match:'*.tpl',width:8}};`,[tpl]:'module m(output logic [{{ width-1 }}:0] q);\nassign q=0;\nendmodule\n','jmake.js':`export const dtc=${JSON.stringify(cfg)};`});ok(await f.run(['dtc']));const plain=await f.text(output);assert.equal(plain,'module m(output logic [7:0] q);\nassign q=0;\nendmodule');await f.put('wrapper.txt','PREFIX\n{{.}}\nSUFFIX\n');ok(await f.run(['dtc']));assert.equal(await f.text(output),'PREFIX\n'+plain+'\nSUFFIX\n');
 await f.put('jmake.js',`export const dtc=${JSON.stringify({...cfg,debugDataOut:output})};`);const r=await f.run(['dtc']);bad(r);assert.match(r.stderr,/重复输出|Duplicate/);assert.equal(await f.text(output),'PREFIX\n'+plain+'\nSUFFIX\n');
});

test('DTC10 independently selected Profiles cannot overwrite a shared path using different producers',async t=>{
 const f=await fixture(t,'profile-producer-conflict',{'a.mjs':`export default {board:{enable:true,match:'*.tpl',value:'A'}};`,'b.mjs':`export default {board:{enable:true,match:'*.tpl',value:'B'}};`,'tpl/a.tpl':'{{ value }}','jmake.js':`export default async({use,target})=>{const {dtcTarget}=await use('@jmake/dtc');target('gen',{...dtcTarget(ctx=>({data:ctx.profile+'.mjs',tpl:[{files:['tpl/*.tpl'],out:'build/shared.txt'}]})),profiles:{a:{},b:{}}});};`});
 ok(await f.run(['build','gen:a','-j','4']));assert.equal(await f.text('build/shared.txt'),'A');const r=await f.run(['build','gen:b','-j','4']);await f.put('observed/after-profile-b.txt',await f.text('build/shared.txt'));bad(r);assert.equal(await f.text('build/shared.txt'),'A','a different producer overwrote another instance shared output');
 await f.put('a.mjs',`export default {board:{enable:true,match:'*.tpl',value:'A2'}};`);ok(await f.run(['build','gen:a','-j','4']));assert.equal(await f.text('build/shared.txt'),'A2','normal data changes were blocked after a rejected foreign producer');
 await f.put('jmake.js',`export default async({use,target})=>{const {dtcTarget}=await use('@jmake/dtc');target('gen',{...dtcTarget({data:'b.mjs',tpl:[{files:['tpl/*.tpl'],out:'build/shared.txt'}]}),profiles:{a:{},b:{}}});};`);ok(await f.run(['build','gen:a','-j','4']));assert.equal(await f.text('build/shared.txt'),'B','one current owner cannot evolve its configuration');
});

test('DTC08 SIGINT terminates a busy data Worker without generating files or invoking Hook',async t=>{
 const f=await fixture(t,'cancel-data-worker',{'root.mjs':`import {writeFileSync} from 'node:fs';writeFileSync(new URL('./started',import.meta.url),'started');while(true){};export default {};`,'jmake.js':`export const dtc=${JSON.stringify({data:'root.mjs',tpl:[{files:['tpl/*.tpl'],out:'build/out'}]})};export const beforeBuild=()=>{throw Error('HOOK_MUST_NOT_RUN')};`});
 const active=f.start(['dtc','--query','.','--json']);const deadline=Date.now()+5000;while(!f.exists('started')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));assert.ok(f.exists('started'));active.child.kill('SIGINT');const r=await active.done;assert.equal(r.code,130,r.stderr);assert.equal(f.exists('build'),false);assert.doesNotMatch(r.stderr,/HOOK_MUST_NOT_RUN/);
});

test('DTC08 a killed partial publication cannot release consumers and is discarded before the next scan',async t=>{
 const cfg={data:'data.mjs',tpl:[{files:['tpl/*.h.tpl'],out:'build/gen/value.h'},{files:['tpl/*.c.tpl'],out:'build/gen/value.c'}]};
 const f=await fixture(t,'killed-publication',{'data.mjs':`export default {board:{enable:true,match:'*.tpl',value:1}};`,'tpl/value.h.tpl':'H{{ value }}','tpl/value.c.tpl':'C{{ value }}','source':'stable',
 'fault.c':String.raw`#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <signal.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
int rename(const char*a,const char*b){int(*real)(const char*,const char*)=dlsym(RTLD_NEXT,"rename");int r=real(a,b);const char*t=getenv("DTC_REVIEW_TARGET"),*m=getenv("DTC_REVIEW_MARKER");if(!r&&t&&m&&!strcmp(b,t)&&strstr(a,".tmp")){int f=open(m,O_CREAT|O_TRUNC|O_WRONLY,0600);write(f,"hit",3);close(f);raise(SIGSTOP);}return r;}
`,
 'jmake.js':`import {fileURLToPath} from 'node:url';import {existsSync,writeFileSync} from 'node:fs';export default async({use,rule,target})=>{const {dtcRules}=await use('@jmake/dtc');const rules=await dtcRules(${JSON.stringify(cfg)},{projectDir:fileURLToPath(new URL('.',import.meta.url))});rules.forEach(rule);rule({inputs:['build/gen/value.h','build/gen/value.c'],outputs:['build/end'],command:['sh','-ec','cat build/gen/value.h build/gen/value.c > build/end; echo consumer >> consumers']});target('end',{outputs:['build/end'],before:()=>{if(existsSync(new URL('./check',import.meta.url)))writeFileSync(new URL('./scan.json',import.meta.url),JSON.stringify(['build/gen/value.h','build/gen/value.c'].map(p=>existsSync(new URL('./'+p,import.meta.url)))))}});rule({inputs:['source'],outputs:['build/good'],command:['cp','source','build/good']});target('good',{outputs:['build/good']});};`});
 ok(await f.run(['-shared','-fPIC','fault.c','-ldl','-o','fault.so'],{program:'cc'}));ok(await f.run(['build','end','good','-j','4']));const good=await f.mtime('build/good');await f.put('data.mjs',`export default {board:{enable:true,match:'*.tpl',value:2}};`);
 const active=f.start(['build','end','good','-j','4'],{env:{LD_PRELOAD:path.join(f.root,'fault.so'),DTC_REVIEW_TARGET:path.join(f.root,'build/gen/value.h'),DTC_REVIEW_MARKER:path.join(f.root,'published-first')}});const deadline=Date.now()+6000;while(!f.exists('published-first')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));assert.ok(f.exists('published-first'));assert.equal(await f.text('build/gen/value.h'),'H2');assert.equal(await f.text('build/gen/value.c'),'C1');assert.equal((await f.text('consumers')).trim().split('\n').length,1);active.child.kill('SIGKILL');assert.equal((await active.done).signal,'SIGKILL');
 await f.put('check','');ok(await f.run(['build','end','good','-j','4']));assert.deepEqual(JSON.parse(await f.text('scan.json')),[false,false]);assert.equal(await f.text('build/end'),'H2C2');assert.equal((await f.text('consumers')).trim().split('\n').length,2);assert.equal(await f.mtime('build/good'),good);
});

test('DTC06/08 explicit dynamic inputs rebuild and template failures identify file line and node without publishing',async t=>{
 const cfg={data:'data.mjs',inputs:['settings.json'],tpl:[{files:['tpl/*.tpl'],out:'build/out'}]};const f=await fixture(t,'explicit-input-error',{'settings.json':'{"value":1}','data.mjs':`import {readFileSync} from 'node:fs';export default {board:{enable:true,match:'*.tpl',value:JSON.parse(readFileSync(new URL('./settings.json',import.meta.url))).value}};`,'tpl/value.tpl':'{{ value }}','jmake.js':`export const dtc=${JSON.stringify(cfg)};`});
 ok(await f.run(['dtc']));assert.equal(await f.text('build/out'),'1');await f.put('settings.json','{"value":2}');ok(await f.run(['dtc']));assert.equal(await f.text('build/out'),'2');await f.put('tpl/value.tpl','prefix\n{{ missing.value }}\n');const r=await f.run(['dtc']);bad(r);assert.match(r.stderr,/value\.tpl:2.*root\.board/);assert.equal(await f.text('build/out'),'2');
});

test('DTC09/10/11 absolute and relative configurations identify the same shared producer',async t=>{
 const cfg={data:'data.mjs',tpl:[{files:['tpl/*.tpl'],out:'build/shared'}]};const f=await fixture(t,'absolute-relative-producer',{'data.mjs':`export default {board:{enable:true,match:'*.tpl',value:7}};`,'tpl/value.tpl':'{{ value }}',
 'jmake.js':`import {fileURLToPath} from 'node:url';export const dtc=${JSON.stringify(cfg)};export default async({use,target})=>{const {dtcTarget}=await use('@jmake/dtc');const absolute=p=>fileURLToPath(new URL(p,import.meta.url));target('gen',dtcTarget({data:absolute('./data.mjs'),tpl:[{files:[absolute('./tpl/*.tpl')],out:absolute('./build/shared')}]}));};`});
 ok(await f.run(['dtc']));const first=await f.mtime('build/shared');ok(await f.run(['build','gen','-j','4']));assert.equal(await f.text('build/shared'),'7');assert.equal(await f.mtime('build/shared'),first);ok(await f.run(['clean','gen']));assert.equal(f.exists('build/shared'),true);ok(await f.run(['clean','--all']));assert.equal(f.exists('build/shared'),false);
});

test('DTC06 runtime-only module dependencies require explicit inputs before publishing',async t=>{
 const cfg={data:'root.mjs',inputs:['counter'],tpl:[{files:['tpl/*.tpl'],out:'build/out'}]};const f=await fixture(t,'runtime-dependency',{'counter':'0','a.mjs':`export default {current:{value:'A'}};`,'b.mjs':`export default {current:{value:'B'}};`,'root.mjs':`import {readFileSync,writeFileSync} from 'node:fs';const p=new URL('./counter',import.meta.url),n=Number(readFileSync(p,'utf8'));writeFileSync(p,String(n+1));dtc_include(n===0?'./a.mjs':'./b.mjs');export default {board:{enable:true,match:'*.tpl',value:dtc_get('current.value')}};`,'tpl/a.tpl':'{{ value }}','jmake.js':`export const dtc=${JSON.stringify(cfg)};`});
 const r=await f.run(['dtc']);bad(r);assert.match(r.stderr,/未规划依赖|补充.*inputs/);assert.match(r.stderr,/b\.mjs/);assert.equal(f.exists('build/out'),false);
 await f.put('counter','0');await f.put('jmake.js',`export const dtc=${JSON.stringify({...cfg,inputs:['counter','b.mjs']})};`);ok(await f.run(['dtc']));assert.equal(await f.text('build/out'),'B');
});

test('DTC09 public dtcRules metadata option matches the same config option at execution time',async t=>{
 const f=await fixture(t,'metadata-option',{'data.mjs':`export default {board:{enable:true,match:'*.tpl'}};`,'tpl/name.tpl':'{{ root.name ?? "NO_METADATA" }}',
 'jmake.js':`import {fileURLToPath} from 'node:url';export default async({use,target,rule})=>{const {dtcRules,dtcTarget}=await use('@jmake/dtc');const cfg=out=>({data:'data.mjs',tpl:[{files:['tpl/*.tpl'],out}]});const rules=await dtcRules(cfg('build/from-option'),{projectDir:fileURLToPath(new URL('.',import.meta.url)),metadata:false});rules.forEach(rule);target('option',{outputs:rules.flatMap(r=>r.outputs)});target('config',dtcTarget({...cfg('build/from-config'),metadata:false}));};`});
 ok(await f.run(['build','option','config','-j','4']));const option=await f.text('build/from-option'),config=await f.text('build/from-config');await f.put('observed/options-vs-config.json',JSON.stringify({option,config}));assert.equal(config,'NO_METADATA');assert.equal(option,config,'the accepted DataOptions.metadata value affected planning but was lost from the runtime rule');
});

for(const transient of [false,true])test(`Core seam a captured Task context cannot start a nested build from ${transient?'transient':'ordinary'} before`,async t=>{
 const f=await fixture(t,'captured-context-'+transient,{'jmake.js':`import {appendFileSync} from 'node:fs';const log=s=>appendFileSync(new URL('./hooks',import.meta.url),s+'\\n');export const beforeBuild=()=>log('project.before');export const afterBuild=()=>log('project.after');let outer;const spec={outputs:[],before:()=>outer.build(['dep'],{jobs:2})};export default({target,task})=>{target('dep',{outputs:[]});${transient?'':"target('temp',spec);"}task('probe',async ctx=>{outer=ctx;try{${transient?"await ctx.buildTransient({temp:spec},['temp'],{jobs:2})":"await ctx.build(['temp'],{jobs:2})"};return {incorrectlyAllowed:true}}catch(error){return {incorrectlyAllowed:false,result:error.result,message:String(error)}}});};`});
 const r=await f.run(['probe','--json']);ok(r);const result=JSON.parse(r.stdout);assert.equal(result.incorrectlyAllowed,false,'ctx identity must not bypass the active Hook recursion restriction');assert.equal(result.result.status,'failed');assert.equal((await f.text('hooks')).trim(),'project.before','a forbidden child request executed lifecycle side effects');
});
