import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-top-use-中文-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));await fs.writeFile(path.join(root,'package.json'),'{"type":"module"}');return root;}
const put=(root,file,text)=>fs.writeFile(path.join(root,file),text);
const run=(root,...args)=>spawnSync(process.execPath,[cli,'-P',root,...args],{cwd:os.tmpdir(),encoding:'utf8'});
const ok=r=>assert.equal(r.status,0,r.stdout+r.stderr);
test('顶层 DTC 读取 include 数据并驱动首次 install，普通模块仍在回调加载',async t=>{
 const root=await fixture(t);await fs.mkdir(path.join(root,'plugin'));
 await put(root,'plugin/package.json','{"name":"fixture-plugin","version":"1.0.0","type":"module","exports":"./index.js"}');await put(root,'plugin/index.js','export const value=42;');
 await put(root,'defaults.mjs','export default {project:{name:"demo",version:"1.2.3"},value:1};');
 await put(root,'data.mjs',`dtc_include('./defaults.mjs');dtc_update_root({value:2,install:{modules:{'fixture-plugin':jmake.projectPath('plugin')}}});`);
 await put(root,'jmake.js',`const d=await jmake.use('@jmake/dtc');const config=await d.evaluate('data.mjs',{metadata:false});export const install=config.install;
 export default async api=>{const again=await api.use('@jmake/dtc');if(again!==d)throw Error('内置模块缓存身份不同');const tool=await api.use('fixture-plugin');api.project(config.project);api.task('probe',{run:()=>({value:config.value,tool:tool.value,project:jmake.projectDir()})});};`);
 ok(run(root,'install','--json'));const result=run(root,'probe','--json');ok(result);assert.deepEqual(JSON.parse(result.stdout),{value:2,tool:42,project:root});
 await assert.rejects(fs.access(path.join(root,'build')));
});
test('全局 use 只加载四个内置模块，不启用外部包和本地脚本，不隐式安装',async t=>{
 const root=await fixture(t);await put(root,'secret.mjs',"throw Error('不应读取文件');");
 await put(root,'jmake.js',`const names=['@jmake/c','@jmake/linux','@jmake/spm','@jmake/dtc'];const modules=await Promise.all(names.map(name=>jmake.use(name)));if(modules.some(m=>!m))throw Error('缺少模块');
 for(const name of ['fixture-plugin','./secret.mjs',jmake.projectPath('secret.mjs')]){let blocked=false;try{await jmake.use(name)}catch(error){blocked=error.message.includes('仅加载 Core 内置模块')}if(!blocked)throw Error('未阻止 '+name);}
 export default({task})=>task('probe',{run:()=>({ok:true})});`);
 const result=run(root,'probe','--json');ok(result);assert.deepEqual(JSON.parse(result.stdout),{ok:true});await assert.rejects(fs.access(path.join(root,'.jmake')));
});
test('顶层 await 不改变数据同步合同，普通 help/version 不求值工程，数据变化重新读取',async t=>{
 const root=await fixture(t);await put(root,'data.mjs','export default {value:1};');
 await put(root,'jmake.js',`const {evaluate}=await jmake.use('@jmake/dtc');const config=await evaluate('data.mjs',{metadata:false});export default({task})=>task('probe',{run:()=>config});`);
 let result=run(root,'probe','--json');ok(result);assert.equal(JSON.parse(result.stdout).value,1);await put(root,'data.mjs','export default {value:2};');result=run(root,'probe','--json');ok(result);assert.equal(JSON.parse(result.stdout).value,2);
 await put(root,'data.mjs','await Promise.resolve();export default {value:3};');result=run(root,'probe','--json');assert.equal(result.status,1);assert.match(result.stderr,/top-level await/);
 ok(run(root,'help'));ok(run(root,'version'));
});
