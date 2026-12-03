import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
async function fixture(t,files){const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-p4-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));for(const [p,value] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(root,p)),{recursive:true});await fs.writeFile(path.join(root,p),value)}return root}
const run=(root,args)=>spawnSync(process.execPath,[cli,'-P',root,...args],{encoding:'utf8'});
const ok=r=>assert.equal(r.status,0,r.stdout+'\n'+r.stderr);
const config={data:'data/root.mjs',tpl:[{files:['tpl/*.h.tpl'],out:'build/gen/board.h'},{files:['tpl/*.c.tpl'],out:'build/gen/board.c'}],debugDataOut:'build/gen/data.json',debugMatchOut:'build/gen/match.json'};
const base={
 'data/root.mjs':`dtc_include('./chip.mjs');export default {board:{enable:true,match:'board.*.tpl',value:dtc_get('chip.value')}}`,
 'data/chip.mjs':`export default {chip:{value:7}}`,
 'tpl/board.h.tpl':'#define VALUE {{ value }}\n',
 'tpl/board.c.tpl':'#include "board.h"\nint value(void){return VALUE;}\n',
 'main.c':'#include <stdio.h>\nint value(void);int main(){printf("%d\\n",value());return 0;}\n',
 'jmake.js':`import {appendFileSync} from 'node:fs';export const dtc=${JSON.stringify({main:config})};export const beforeBuild=()=>appendFileSync(new URL('./hooks',import.meta.url),'before\\n');export const afterBuild=()=>appendFileSync(new URL('./hooks',import.meta.url),'after\\n');export default async ({use,target})=>{const {dtcTarget}=await use('@jmake/dtc');const c=await use('@jmake/c');target('generated',dtcTarget(dtc));target('app',c.binary({toolchain:c.gcc(),deps:['generated'],files:['main.c','build/gen/board.c'],includes:['build/gen'],headers:['build/gen/board.h']}));}`
};
test('P4 Command/API数据查询与规划只读，主动生成不触发Hook且共享受管no-op',async t=>{
 const root=await fixture(t,base);let result=run(root,['dtc','--query','chip.value','--json']);ok(result);assert.equal(JSON.parse(result.stdout).groups.main,7);await assert.rejects(fs.access(path.join(root,'build')));
 result=run(root,['dtc','--plan','--json']);ok(result);assert.equal(JSON.parse(result.stdout).rules.length,1);await assert.rejects(fs.access(path.join(root,'build')));
 ok(run(root,['dtc']));assert.equal(await fs.readFile(path.join(root,'build/gen/board.h'),'utf8'),'#define VALUE 7');await assert.rejects(fs.access(path.join(root,'hooks')));
 const before=(await fs.stat(path.join(root,'build/gen/board.h'),{bigint:true})).mtimeNs;ok(run(root,['dtc']));assert.equal((await fs.stat(path.join(root,'build/gen/board.h'),{bigint:true})).mtimeNs,before);
 const data=JSON.parse(await fs.readFile(path.join(root,'build/gen/data.json')));assert.equal(data.board.name,undefined);const match=JSON.parse(await fs.readFile(path.join(root,'build/gen/match.json')));assert.equal(match[0].matchedObjects[0].name,'board');
});
test('P4 首次并行C/H生产、深层include与模板集合增删、相同字节restat',async t=>{
 const root=await fixture(t,base);ok(run(root,['build','app','-j','4']));const app=path.join(root,'build/app/base/app');assert.equal(spawnSync(app,{encoding:'utf8'}).stdout,'7\n');const first=(await fs.stat(app,{bigint:true})).mtimeNs;ok(run(root,['build','app','-j','4']));assert.equal((await fs.stat(app,{bigint:true})).mtimeNs,first);
 await fs.writeFile(path.join(root,'data/chip.mjs'),'export default {chip:{value:8}}');ok(run(root,['build','app','-j','4']));assert.equal(spawnSync(app,{encoding:'utf8'}).stdout,'8\n');const h=(await fs.stat(path.join(root,'build/gen/board.h'),{bigint:true})).mtimeNs;
 await fs.writeFile(path.join(root,'tpl/empty.h.tpl'),'{# no bytes #}');await fs.utimes(path.join(root,'tpl/empty.h.tpl'),1,1);ok(run(root,['build','app','-j','4']));assert.equal((await fs.stat(path.join(root,'build/gen/board.h'),{bigint:true})).mtimeNs,h);
 await fs.rm(path.join(root,'tpl/empty.h.tpl'));ok(run(root,['build','app','-j','4']));assert.equal((await fs.stat(path.join(root,'build/gen/board.h'),{bigint:true})).mtimeNs,h);
});
test('P4 strict节点启用/排序/metadata系统优先、wrapper和四标签字节',async t=>{
 const config={data:'root.mjs',tpl:[{files:['tpl/*.tpl'],out:'build/out',input_template:'wrapper'}]};
 const root=await fixture(t,{'root.mjs':`export default {z:{enable:true,match:'*.tpl',name:'explicit',root:'wrong',template:'wrong',output:'wrong'},a:{enable:true,match:'*.tpl'},disabled:{enable:1,match:'*'}}`,
 'tpl/t.tpl':`{{ name }}:{{ parent.name }}:{{ root.name }}:{{ template.name }}:{% for(let i=0;i<2;i++){ %}{* '<'+i+'>' *}{% } %}{# comment #}\r\n`,'wrapper':'BEGIN\n{{.}}\nEND\n','jmake.js':`export const dtc=${JSON.stringify({main:config})}`});
 ok(run(root,['dtc']));assert.equal(await fs.readFile(path.join(root,'build/out'),'utf8'),'BEGIN\na:root:root:t.tpl:<0><1>\nexplicit:root:root:t.tpl:<0><1>\nEND\n');
});
test('P4 模板/数据失败不执行消费者、修复恢复、缺字段诊断与所有权共享clean',async t=>{
 const root=await fixture(t,base);await fs.writeFile(path.join(root,'tpl/board.h.tpl'),'{{ absent.x }}');const failed=run(root,['build','app','-j','4']);assert.notEqual(failed.status,0);assert.match(failed.stderr,/board.h.tpl:1.*root.board/);await assert.rejects(fs.access(path.join(root,'build/app/base/app')));
 await fs.writeFile(path.join(root,'tpl/board.h.tpl'),'#define VALUE {{ value }}\n');ok(run(root,['dtc']));ok(run(root,['build','app','-j','4']));ok(run(root,['clean','generated']));await fs.access(path.join(root,'build/gen/board.h'));ok(run(root,['clean','--all']));await assert.rejects(fs.access(path.join(root,'build/gen/board.h')));await fs.access(path.join(root,'data/root.mjs'));
});
test('P4 双Profile共享生产者与历史clean保持其它实例所有权',async t=>{
 const files={...base};files['jmake.js']=`import {fileURLToPath} from 'node:url';export const dtc=${JSON.stringify({main:config})};export default async ({use,rule,target})=>{const {dtcRules}=await use('@jmake/dtc');const rules=await dtcRules(dtc,{projectDir:fileURLToPath(new URL('.',import.meta.url))});rules.forEach(rule);target('gen',{outputs:rules.flatMap(r=>r.outputs),profiles:{debug:{},release:{}}})}`;
 const root=await fixture(t,files);ok(run(root,['build','gen:debug','gen:release','-j','4']));const mtime=(await fs.stat(path.join(root,'build/gen/board.h'),{bigint:true})).mtimeNs;
 ok(run(root,['clean','gen:debug']));await fs.access(path.join(root,'build/gen/board.h'));ok(run(root,['build','gen:release','-j','4']));assert.equal((await fs.stat(path.join(root,'build/gen/board.h'),{bigint:true})).mtimeNs,mtime);
 await fs.writeFile(path.join(root,'jmake.js'),'export default()=>{}');ok(run(root,['clean','gen:release']));await assert.rejects(fs.access(path.join(root,'build/gen/board.h')));
});
test('P4 SystemVerilog生成、特殊绝对/相对路径与缺wrapper回退',async t=>{
 const data="data/root '$ 空.mjs",template="tpl/module '$ 空.tpl",output="build/gen '$ 空/module.sv";
 const root=await fixture(t,{[data]:`export default {m:{enable:true,match:'*.tpl',width:8}}`,[template]:'module m(output logic [{{ width-1 }}:0] q);\nassign q = 0;\nendmodule\n','jmake.js':`export const dtc=${JSON.stringify({main:{data,tpl:[{files:[template],out:output,input_template:'missing-wrapper'}]}})}`});
 ok(run(root,['dtc']));assert.equal(await fs.readFile(path.join(root,output),'utf8'),'module m(output logic [7:0] q);\nassign q = 0;\nendmodule');const mtime=(await fs.stat(path.join(root,output),{bigint:true})).mtimeNs;ok(run(root,['dtc']));assert.equal((await fs.stat(path.join(root,output),{bigint:true})).mtimeNs,mtime);
});
