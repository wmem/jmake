import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {prepareDTC,dtcRules,evaluate} from '../../dist/modules/dtc/index.js';
const cli=path.resolve('bin/jmake.mjs');
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-dtc-prepared-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));const put=async(file,text)=>{await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.writeFile(path.join(root,file),text)};await put('package.json','{"type":"module"}');await put('value.txt','one');await put('selector.txt','./a.mjs');await put('a.mjs','export default {selected:"A"}');await put('b.mjs','export default {selected:"B"}');await put('root.mjs',`import {readFileSync} from 'node:fs';dtc_include(readFileSync(new URL('./selector.txt',import.meta.url),'utf8'));export default {enable:true,match:'*.tpl',value:readFileSync(new URL('./value.txt',import.meta.url),'utf8')}`);await put('value.tpl','{{ value }}|{{ selected }}');return {root,put,config:{data:'root.mjs',metadata:false,inputs:['value.txt','selector.txt'],tpl:[{files:['value.tpl'],out:'build/value.h'}]}}}
const execute=rule=>spawnSync(rule.command[0],rule.command.slice(1),{cwd:rule.cwd,encoding:'utf8'});
const ok=result=>assert.equal(result.status,0,result.stdout+'\n'+result.stderr);

test('prepareDTC composes exactly the existing rules and fresh tree; execution still reevaluates dynamic dependencies before publishing',async t=>{
 const {root,put,config}=await fixture(t),options={projectDir:root};
 const prepared=await prepareDTC(config,options);assert.deepEqual(prepared.rules,await dtcRules(config,options));assert.deepEqual(prepared.generation.tree,await evaluate(config,options));await assert.rejects(fs.access(path.join(root,'build')));
 assert.equal(prepared.generation.files[0].content,'one|A');
 // External reads remain live even when config identity and module paths are unchanged.
 await put('value.txt','two');const second=await prepareDTC(config,options);assert.equal(second.generation.tree.value,'two');assert.equal(second.generation.files[0].content,'two|A');
 // A prepared rule is a plan, not cached evaluated output: its process reads anew.
 await put('value.txt','three');ok(execute(second.rules[0]));assert.equal(await fs.readFile(path.join(root,'build/value.h'),'utf8'),'three|A');
 const published=(await fs.stat(path.join(root,'build/value.h'))).mtimeMs;
 await put('selector.txt','./b.mjs');const failed=execute(second.rules[0]);assert.equal(failed.status,1);assert.match(failed.stderr,/新增未规划依赖.*b\.mjs/);assert.equal(await fs.readFile(path.join(root,'build/value.h'),'utf8'),'three|A');assert.equal((await fs.stat(path.join(root,'build/value.h'))).mtimeMs,published);
 const recovered=await prepareDTC(config,options);assert.ok(recovered.generation.inputs.includes(path.join(root,'b.mjs')));ok(execute(recovered.rules[0]));assert.equal(await fs.readFile(path.join(root,'build/value.h'),'utf8'),'three|B');
 // Rendering and include failures are still reported during preparation, before publishing.
 await put('value.tpl','{{ missing() }}');await assert.rejects(prepareDTC(config,options),/value\.tpl:1.*root/);assert.equal(await fs.readFile(path.join(root,'build/value.h'),'utf8'),'three|B');await put('selector.txt','./absent.mjs');await assert.rejects(prepareDTC(config,options),/absent\.mjs/);
});

test('prepareDTC calls are fresh rather than cached, and cancellation is isolated across concurrent preparations',async t=>{
 const {root,put,config}=await fixture(t);
 await put('count.mjs',`import {readFileSync,writeFileSync} from 'node:fs';const file=new URL('./counter',import.meta.url);let count=0;try{count=Number(readFileSync(file,'utf8'))}catch{}writeFileSync(file,String(++count));export default {enable:true,match:'*.tpl',value:count,selected:'fresh'}`);
 const counted={...config,data:'count.mjs'};assert.equal((await prepareDTC(counted,{projectDir:root})).generation.tree.value,1);assert.equal((await prepareDTC(counted,{projectDir:root})).generation.tree.value,2);await dtcRules(counted,{projectDir:root});assert.equal(await fs.readFile(path.join(root,'counter'),'utf8'),'3');
 await put('slow.mjs',`Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000);export default {enable:true,match:'*.tpl',value:'slow',selected:'slow'}`);
 const controller=new AbortController(),reason=Error('isolated cancellation');const cancelled=prepareDTC({...config,data:'slow.mjs'},{projectDir:root,signal:controller.signal});const rejection=assert.rejects(cancelled,error=>error===reason);setTimeout(()=>controller.abort(reason),20);
 const good=await prepareDTC(config,{projectDir:root});await rejection;assert.equal(good.generation.tree.value,'one');assert.equal((await prepareDTC(config,{projectDir:root})).generation.tree.value,'one');await assert.rejects(prepareDTC(config,{projectDir:root,signal:controller.signal}),error=>error===reason);
});

test('real CLI prepared rules keep plan read-only and build independent Profiles with failure recovery and no-op',async t=>{
 const {root,put,config}=await fixture(t);
 await put('jmake.js',`export default async api=>{const dtc=await api.use('@jmake/dtc');api.target('a',{profiles:{debug:{},release:{}},async resolve(ctx){const config=${JSON.stringify(config)};config.tpl[0].out='build/'+ctx.profile+'/value.h';const prepared=await dtc.prepareDTC(config,{projectDir:ctx.paths.projectDir,signal:ctx.signal});return {rules:prepared.rules,outputs:prepared.generation.outputs,metadata:{value:prepared.generation.tree.value}}}})};`);
 const run=args=>spawnSync(process.execPath,[cli,'-P',root,...args],{encoding:'utf8'});
 const plan=run(['build','a:debug','a:release','--plan','--json']);ok(plan);await assert.rejects(fs.access(path.join(root,'build')));const parsed=JSON.parse(plan.stdout);assert.equal(parsed.rules.length,2);assert.deepEqual(parsed.instances.map(i=>i.metadata.value),['one','one']);
 ok(run(['build','a:debug','a:release','-j','2','--json']));const file=profile=>path.join(root,'build',profile,'value.h');assert.equal(await fs.readFile(file('debug'),'utf8'),'one|A');assert.equal(await fs.readFile(file('release'),'utf8'),'one|A');const stamp=(await fs.stat(file('debug'))).mtimeMs;
 const noop=run(['build','a:debug','a:release','-j','2','--json']);ok(noop);assert.doesNotMatch(noop.stderr,/DTC 生成/);assert.equal((await fs.stat(file('debug'))).mtimeMs,stamp);
 await put('value.tpl','{{ missing() }}');const failed=run(['build','a:debug','-j','2','--json']);assert.equal(failed.status,1);assert.match(failed.stderr,/value\.tpl:1/);assert.equal(await fs.readFile(file('release'),'utf8'),'one|A');
 await put('value.tpl','{{ value }}|{{ selected }}');await put('value.txt','recovered');ok(run(['build','a:debug','a:release','-j','2','--json']));assert.equal(await fs.readFile(file('debug'),'utf8'),'recovered|A');assert.equal(await fs.readFile(file('release'),'utf8'),'recovered|A');
});
