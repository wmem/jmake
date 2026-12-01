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
