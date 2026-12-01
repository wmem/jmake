import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {parseOptions} from '../../dist/core/commands.js';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
test('重复选项保留类型和次序，首次显式值替换默认且不修改声明',()=>{
 const schema={tag:{type:'string',repeatable:true,default:['default']},count:{type:'number',repeatable:true},flag:{type:'boolean',repeatable:true}};
 assert.deepEqual(parseOptions(['--tag=a','--tag','b','--count','2','--count=3','--flag','--flag=false'],schema).options,{tag:['a','b'],count:[2,3],flag:[true,false]});assert.deepEqual(schema.tag.default,['default']);assert.deepEqual(parseOptions([],schema).options,{tag:['default']});
});
test('正式Task返回结构码和纯JSON，参数/配置错用已声明码，普通字符串返回仍JSON',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-command-result-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 await fs.writeFile(path.join(dir,'jmake.js'),`export default({task})=>{task('result',{errorExitCode:3,options:{tag:{type:'string',repeatable:true},code:{type:'number'}},run:ctx=>({kind:'jmake.command-result',code:ctx.options.code??2,data:{tags:ctx.options.tag,status:'ERROR'}})});task('plain',()=> 'text');task('bad',{errorExitCode:0,run(){return 'must fail'}});task('wrong-code',()=>({kind:'jmake.command-result',code:256,data:null}))}`);
 const run=args=>spawnSync(process.execPath,[cli,'-P',dir,...args],{encoding:'utf8'});
 let r=run(['result','--tag','a','--tag','b','--json']);assert.equal(r.status,2,r.stderr);assert.deepEqual(JSON.parse(r.stdout),{tags:['a','b'],status:'ERROR'});
 r=run(['result','--unknown','--json']);assert.equal(r.status,3);assert.equal(JSON.parse(r.stdout).status,'failed');
 r=run(['plain','--json']);assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout),'text');
 r=run(['bad','--json']);assert.equal(r.status,1);r=run(['wrong-code','--json']);assert.equal(r.status,1);
});
