import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
for(const name of ['hello','generated'])test('可复制手册工程 '+name+' 的正式CLI查询/首次并行/no-op/运行/clean',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-manual-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const source=path.resolve(import.meta.dirname,'../../examples',name);
 await fs.cp(source,dir,{recursive:true,filter:file=>!path.relative(source,file).split(path.sep).some(part=>['build','.jmake','.jmake-lock','node_modules'].includes(part))});
 const run=(...args)=>{const r=spawnSync(process.execPath,[cli,'-P',dir,...args,'--json'],{encoding:'utf8'});assert.equal(r.status,0,r.stdout+r.stderr);return JSON.parse(r.stdout)};
 run('install');run('build','--list');run('build','--plan');
 const build=run('build','-j4'),hello=build.instances.find(i=>i.name==='hello'),exe=hello.artifacts.executable;
 assert.equal(build.status,'success');assert.equal(spawnSync(exe,[],{encoding:'utf8'}).stdout,name==='hello'?'hello\n':'clock=48000000\n');
 const before=(await fs.stat(exe,{bigint:true})).mtimeNs;run('build','-j4');assert.equal((await fs.stat(exe,{bigint:true})).mtimeNs,before);
 if(name==='hello'){const r=run('check-debug');assert.equal(r.status,'success');assert.ok(r.requestId)}
 else {assert.equal(run('board-clock').clock,48000000);assert.match(await fs.readFile(path.join(dir,'build/generated/board.sv'),'utf8'),/48000000/);run('dtc');}
 run('clean','--all');await assert.rejects(fs.access(exe));
 const child=path.join(dir,name==='hello'?'src':'tpl');const missing=spawnSync(process.execPath,[cli,'build'],{cwd:child,encoding:'utf8'});assert.notEqual(missing.status,0);assert.match(missing.stderr,/jmake/);
});
