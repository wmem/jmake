import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
test('JSON结果拒绝顶层函数/Symbol并保留普通空返回和显式空data语义',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-json-result-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 await fs.writeFile(path.join(dir,'jmake.js'),`export default({task})=>{task('function-result',()=>()=>42);task('symbol-result',()=>Symbol('result'));task('to-json-empty',()=>({toJSON(){return undefined}}));task('plain-result',()=>({value:42}));task('void-result',()=>{});task('explicit-empty',()=>({kind:'jmake.command-result',code:0,data:undefined}));task('explicit-error',()=>({kind:'jmake.command-result',code:2,data:undefined}))}`);
 for(const name of ['function-result','symbol-result','to-json-empty']){const r=spawnSync(process.execPath,[cli,'-P',dir,name,'--json'],{encoding:'utf8'});assert.equal(r.status,1,r.stderr);const data=JSON.parse(r.stdout);assert.equal(data.status,'failed');assert.match(data.error,/not JSON serializable/)}
 const run=name=>{const r=spawnSync(process.execPath,[cli,'-P',dir,name,'--json'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout)};
 assert.deepEqual(run('void-result'),{status:'success'});assert.equal(run('explicit-empty'),null);
 assert.deepEqual(run('plain-result'),{value:42});
 const error=spawnSync(process.execPath,[cli,'-P',dir,'explicit-error','--json'],{encoding:'utf8'});
 assert.equal(error.status,2,error.stderr);assert.equal(JSON.parse(error.stdout),null);
});
