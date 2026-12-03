import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
const run=(dir,args)=>spawnSync(process.execPath,[cli,'-P',dir,...args],{encoding:'utf8'});
const ok=r=>assert.equal(r.status,0,r.stdout+r.stderr);
test('顺序Profile不同解析producer拒绝覆盖，失败不登记owner，同owner可演进',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-producers-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const config=text=>`export default({target})=>target('gen',{profiles:{a:{text:${JSON.stringify(text)}},b:{text:'B'}},resolve:ctx=>({outputs:['build/shared'],rules:[{outputs:['build/shared'],command:['sh','-ec','printf "%s" "$1" > build/shared','write',ctx.config.text]}]})})`;
 await fs.writeFile(path.join(dir,'jmake.js'),config('A'));ok(run(dir,['build','gen:a']));const bad=run(dir,['build','gen:b']);assert.notEqual(bad.status,0);assert.match(bad.stderr,/producer conflict/);assert.equal(await fs.readFile(path.join(dir,'build/shared'),'utf8'),'A');
 let owners=JSON.parse(await fs.readFile(path.join(dir,'build/.jmake/ownership.json')));assert.deepEqual(owners.outputs[path.join(dir,'build/shared')],['gen:a']);
 await fs.writeFile(path.join(dir,'jmake.js'),config('A2'));ok(run(dir,['build','gen:a']));assert.equal(await fs.readFile(path.join(dir,'build/shared'),'utf8'),'A2');
});
test('一个全局producer可跨请求共享和演进，等价managed动作不误冲突',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-producer-public-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));await fs.writeFile(path.join(dir,'source'),'data');
 const config=extra=>`export default({rule,target,task})=>{const shared={inputs:['source'${extra?",'older'":''}],outputs:['build/shared'],command:['cp','source','build/shared']};rule(shared);target('gen',{outputs:['build/shared'],profiles:{a:{},b:{}}});task('managed',ctx=>ctx.managed([shared],{owner:'command'}))}`;
 await fs.writeFile(path.join(dir,'jmake.js'),config(false));ok(run(dir,['build','gen:a']));ok(run(dir,['build','gen:b']));ok(run(dir,['managed']));
 await fs.writeFile(path.join(dir,'older'),'old');await fs.utimes(path.join(dir,'older'),1,1);await fs.writeFile(path.join(dir,'jmake.js'),config(true));ok(run(dir,['build','gen:a']));assert.equal(await fs.readFile(path.join(dir,'build/shared'),'utf8'),'data');
});

test('动态 Target 被消费者引用后仍可独立更新配方、输入和环境，保留引用及增量',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-producer-update-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 await fs.writeFile(path.join(dir,'input'),'input');await fs.writeFile(path.join(dir,'older'),'older');await fs.utimes(path.join(dir,'older'),1,1);
 const config=(revision,extra=false)=>`export default({target})=>{
 target('provider',{resolve:()=>({outputs:['build/provider/out'],rules:[{inputs:['input'${extra?",'older'":''}],outputs:['build/provider/out'],env:{REVISION:${JSON.stringify(revision)}},command:['sh','-ec','printf "%s" "$REVISION" > build/provider/out; echo build >> attempts']}]})});
 target('consumer',{deps:['provider'],resolve:ctx=>({outputs:['build/consumer/out'],rules:[{inputs:ctx.target('provider').outputs,outputs:['build/consumer/out'],command:['cp','build/provider/out','build/consumer/out']}]})});
 }`;
 await fs.writeFile(path.join(dir,'jmake.js'),config('1'));ok(run(dir,['build','consumer']));
 const consumer=path.join(dir,'build/consumer/out'),before=await fs.stat(consumer,{bigint:true});
 for(const [revision,extra]of [['2',false],['2',true]]){
  await fs.writeFile(path.join(dir,'jmake.js'),config(revision,extra));ok(run(dir,['build','provider']));
  assert.equal(await fs.readFile(path.join(dir,'build/provider/out'),'utf8'),'2');assert.equal(await fs.readFile(consumer,'utf8'),'1');assert.equal((await fs.stat(consumer,{bigint:true})).mtimeNs,before.mtimeNs);
 }
 const attempts=await fs.readFile(path.join(dir,'attempts'),'utf8');ok(run(dir,['build','provider']));assert.equal(await fs.readFile(path.join(dir,'attempts'),'utf8'),attempts);
 const owners=JSON.parse(await fs.readFile(path.join(dir,'build/.jmake/ownership.json')));assert.deepEqual(owners.outputs[path.join(dir,'build/provider/out')],['provider:','consumer:']);
 ok(run(dir,['build','consumer']));assert.equal(await fs.readFile(consumer,'utf8'),'2');
 ok(run(dir,['clean','provider']));assert.equal(await fs.readFile(path.join(dir,'build/provider/out'),'utf8'),'2');ok(run(dir,['clean','consumer']));await assert.rejects(fs.stat(path.join(dir,'build/provider/out')),{code:'ENOENT'});
});

test('动态 Target 身份区分其他 Target 和 Profile，冲突及只读查询不改历史状态',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-producer-origin-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 await fs.writeFile(path.join(dir,'jmake.js'),`export default({target})=>{const spec={profiles:{other:{}},resolve:ctx=>({outputs:['build/shared'],rules:[{outputs:['build/shared'],command:['sh','-ec','printf "%s" "$1" > build/shared','write',ctx.name+':'+ctx.profile]}]})};target('provider',spec);target('intruder',spec);target('consumer',{deps:['provider'],outputs:['build/consumer'],rules:[{inputs:['build/shared'],outputs:['build/consumer'],command:['cp','build/shared','build/consumer']}]})}`);
 ok(run(dir,['build','consumer']));const file=path.join(dir,'build/.jmake/ownership.json'),owners=await fs.readFile(file,'utf8');
 for(const target of ['intruder','provider:other'])for(const flags of [[],['--plan']]){const bad=run(dir,['build',target,...flags]);assert.notEqual(bad.status,0);assert.match(bad.stderr,/producer conflict/);assert.equal(await fs.readFile(file,'utf8'),owners);assert.equal(await fs.readFile(path.join(dir,'build/shared'),'utf8'),'provider:null');}
 const duplicate=run(dir,['build','provider','intruder']);assert.notEqual(duplicate.status,0);assert.match(duplicate.stderr,/Duplicate producer/);assert.equal(await fs.readFile(file,'utf8'),owners);
});
