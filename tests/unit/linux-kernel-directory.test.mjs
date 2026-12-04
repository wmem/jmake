import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {kernelDirectory} from '../../dist/modules/linux/kernel-directory.js';
import {kernelModule} from '../../dist/modules/linux/index.js';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
function environment(t,value){const previous=process.env.JMAKE_KERNEL_DIR;t.after(()=>{if(previous===undefined)delete process.env.JMAKE_KERNEL_DIR;else process.env.JMAKE_KERNEL_DIR=previous;});if(value===undefined)delete process.env.JMAKE_KERNEL_DIR;else process.env.JMAKE_KERNEL_DIR=value;}
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-kernel-dir-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));environment(t,undefined);
 const put=async(file,text)=>{await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.writeFile(path.join(root,file),text);};
 for(const name of ['configured','profile','requested','environment','dotenv'])for(const [file,text]of Object.entries({'Makefile':'# prepared fixture','.config':'CONFIG_UML=y\nCONFIG_MODULES=y\n','include/config/kernel.release':'unit','include/config/auto.conf':'','include/generated/autoconf.h':'','Module.symvers':''}))await put(name+'/'+file,text);
 await put('module.c','int module;');await put('package.json','{"type":"module"}');
 const context=(spec,parameters={},profile=null)=>({name:'sample',profile,spec,parameters,paths:{projectDir:root,buildRoot:root+'/build',targetDir:root+'/build/sample/'+(profile??'base')}});
 return {root,put,context};
}

test('内核目录按有效 Target、请求、进程环境、工程 .env 顺序选择，低优先级无效配置不干扰',async t=>{
 const f=await fixture(t);await f.put('.env','JMAKE_KERNEL_DIR=dotenv\n');process.env.JMAKE_KERNEL_DIR='environment';
 assert.equal(await kernelDirectory('configured','requested',f.root),f.root+'/configured');assert.equal(await kernelDirectory(undefined,'requested',f.root),f.root+'/requested');assert.equal(await kernelDirectory(undefined,undefined,f.root),f.root+'/environment');
 delete process.env.JMAKE_KERNEL_DIR;assert.equal(await kernelDirectory(undefined,undefined,f.root),f.root+'/dotenv');
 await fs.rm(f.root+'/.env');await fs.mkdir(f.root+'/.env');process.env.JMAKE_KERNEL_DIR='missing';assert.equal(await kernelDirectory('configured',null,f.root),f.root+'/configured');assert.equal(await kernelDirectory(undefined,'requested',f.root),f.root+'/requested');process.env.JMAKE_KERNEL_DIR='environment';assert.equal(await kernelDirectory(undefined,undefined,f.root),f.root+'/environment');
 delete process.env.JMAKE_KERNEL_DIR;await assert.rejects(kernelDirectory(undefined,undefined,f.root),/无法读取内核目录配置.*\.env/);
});

test('显式非法值、缺失目录、普通文件和未准备内核立即报错，不回退到低优先级',async t=>{
 const f=await fixture(t);await f.put('.env','JMAKE_KERNEL_DIR=dotenv\n');process.env.JMAKE_KERNEL_DIR='environment';
 for(const value of ['',null,false,7,'  ','\0']){await assert.rejects(kernelDirectory(value,'requested',f.root),/Target\/Profile kernelDir.*非空/);await assert.rejects(kernelDirectory(undefined,value,f.root),/parameters\.linux\.kernelDir.*非空/);}
 await assert.rejects(kernelDirectory('missing','requested',f.root),/无法使用内核目录.*missing.*Target\/Profile/);await assert.rejects(kernelDirectory(undefined,'missing',f.root),/无法使用内核目录.*missing.*parameters/);
 await assert.rejects(kernelDirectory('module.c',undefined,f.root),/无法使用内核目录.*module.c/);
 for(const value of ['','missing','  ']){process.env.JMAKE_KERNEL_DIR=value;await assert.rejects(kernelDirectory(undefined,undefined,f.root),/JMAKE_KERNEL_DIR/);}
 delete process.env.JMAKE_KERNEL_DIR;for(const value of ['','missing']){await f.put('.env','JMAKE_KERNEL_DIR='+value+'\n');await assert.rejects(kernelDirectory(undefined,undefined,f.root),/JMAKE_KERNEL_DIR/);}
 await fs.mkdir(f.root+'/unprepared');await f.put('.env','JMAKE_KERNEL_DIR=dotenv\n');const spec=kernelModule({kernelDir:'unprepared',files:['module.c']});await assert.rejects(spec.resolve(f.context(spec,{linux:{kernelDir:'requested'}})),/Kernel tree is not prepared.*unprepared/);await assert.rejects(fs.stat(f.root+'/build'),{code:'ENOENT'});
});

test('Profile 沿用覆盖规则，固定目录优先于请求，省略时请求内核不受全局环境影响',async t=>{
 const f=await fixture(t);process.env.JMAKE_KERNEL_DIR='missing';await f.put('.env','JMAKE_KERNEL_DIR=missing-dotenv\n');
 const fixed=kernelModule({kernelDir:'configured',files:['module.c'],profiles:{debug:{kernelDir:'profile'}}});
 const base=await fixed.resolve(f.context(fixed,{linux:{kernelDir:'requested',variant:'ctest.base'}}));assert.equal(base.metadata.linux.kernelDir,f.root+'/configured');assert(base.artifacts.ko.includes('/variants/ctest.base/'));
 const debug=await fixed.resolve(f.context(fixed,{linux:{kernelDir:'requested'}},'debug'));assert.equal(debug.metadata.linux.kernelDir,f.root+'/profile');
 const flexible=kernelModule({files:['module.c']});const selected=await flexible.resolve(f.context(flexible,{linux:{kernelDir:'requested',arch:'um',crossCompile:''}}));assert.equal(selected.metadata.linux.kernelDir,f.root+'/requested');
 await f.put('configured/.config','CONFIG_X86_64=y\nCONFIG_MODULES=y\n');await assert.rejects(fixed.resolve(f.context(fixed,{linux:{kernelDir:'requested',arch:'um'}})),/Requested ARCH=um does not match.*x86_64/);
});

test('工程 .env 使用 Node 语法，每次 resolve 重新选择，其他变量不写入进程环境',async t=>{
 const f=await fixture(t),sentinel=process.env.JMAKE_KERNEL_DIRECTORY_SENTINEL;await f.put('.env','# local kernel\nexport JMAKE_KERNEL_DIR="./dotenv"\nJMAKE_KERNEL_DIRECTORY_SENTINEL=not-exported\n');const spec=kernelModule({files:['module.c']}),ctx=f.context(spec);
 const first=await spec.resolve(ctx);assert.equal(first.metadata.linux.kernelDir,f.root+'/dotenv');assert.equal(process.env.JMAKE_KERNEL_DIRECTORY_SENTINEL,sentinel);
 await f.put('.env','JMAKE_KERNEL_DIR=./environment\n');const second=await spec.resolve(ctx);assert.equal(second.metadata.linux.kernelDir,f.root+'/environment');assert.notDeepEqual(first.rules,second.rules);assert.deepEqual(second,await spec.resolve(ctx));await assert.rejects(fs.stat(f.root+'/build'),{code:'ENOENT'});
});

test('没有配置时选择当前 Linux 内核目录，默认缺失和非 Linux 平台明确报错',async t=>{
 const f=await fixture(t);await f.put('.env','OTHER_KEY=value\n');t.mock.method(os,'release',()=>`jmake-missing-kernel-${process.pid}`);
 await assert.rejects(kernelDirectory(undefined,undefined,f.root),new RegExp('/lib/modules/jmake-missing-kernel-'+process.pid+'/build.*当前运行内核默认目录'));
 t.mock.method(os,'platform',()=>'freebsd');await assert.rejects(kernelDirectory(undefined,undefined,f.root),/只适用于 Linux/);assert.equal(await kernelDirectory('configured',undefined,f.root),f.root+'/configured');
});

test('-P 以所选工程根读取 .env 和相对环境目录，查询不创建构建状态',async t=>{
 const f=await fixture(t);await f.put('.env','JMAKE_KERNEL_DIR=dotenv\n');await f.put('jmake.js',"export default async api=>{const {kernelModule}=await api.use('@jmake/linux');api.target('sample',kernelModule({files:['module.c']}));}");
 const run=env=>spawnSync(process.execPath,[cli,'-P',f.root,'build','sample','--plan','--json'],{cwd:os.tmpdir(),env:{...process.env,...env},encoding:'utf8'});
 let result=run({});assert.equal(result.status,0,result.stdout+result.stderr);assert.equal(JSON.parse(result.stdout).instances[0].metadata.linux.kernelDir,f.root+'/dotenv');
 result=run({JMAKE_KERNEL_DIR:'environment'});assert.equal(result.status,0,result.stdout+result.stderr);assert.equal(JSON.parse(result.stdout).instances[0].metadata.linux.kernelDir,f.root+'/environment');
 await assert.rejects(fs.stat(f.root+'/build'),{code:'ENOENT'});await assert.rejects(fs.stat(f.root+'/.jmake'),{code:'ENOENT'});
});

test('Linux 并行度使用 JMAKE_JOBS，-j 同时覆盖查询和 API 请求中的局部配置',async t=>{
 const f=await fixture(t),previous=process.env.JMAKE_JOBS;delete process.env.JMAKE_JOBS;t.after(()=>{if(previous===undefined)delete process.env.JMAKE_JOBS;else process.env.JMAKE_JOBS=previous;});
 const spec=kernelModule({kernelDir:'configured',files:['module.c']});
 assert.equal((await spec.resolve(f.context(spec))).metadata.linux.innerJobs,os.availableParallelism());
 await f.put('.env','JMAKE_JOBS=7\n');assert.equal((await spec.resolve(f.context(spec))).metadata.linux.innerJobs,7);
 process.env.JMAKE_JOBS='5';assert.equal((await spec.resolve(f.context(spec))).metadata.linux.innerJobs,5);
 const local=kernelModule({kernelDir:'configured',files:['module.c'],jobs:3});assert.equal((await local.resolve(f.context(local))).metadata.linux.innerJobs,3);
 await f.put('jmake.js',"export default async api=>{const {kernelModule}=await api.use('@jmake/linux');api.target('sample',kernelModule({kernelDir:'configured',files:['module.c'],jobs:3}));}");
 const result=spawnSync(process.execPath,[cli,'-P',f.root,'build','sample','--plan','-j2','--json'],{cwd:os.tmpdir(),env:{...process.env,JMAKE_JOBS:'invalid'},encoding:'utf8'});
 assert.equal(result.status,0,result.stdout+result.stderr);assert.equal(JSON.parse(result.stdout).instances[0].metadata.linux.innerJobs,2);
 await assert.rejects(fs.stat(f.root+'/build'),{code:'ENOENT'});
});
