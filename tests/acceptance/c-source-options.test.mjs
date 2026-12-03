import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../../bin/jmake.mjs',import.meta.url));
async function exec(program,args,cwd){return new Promise((resolve,reject)=>{const c=spawn(program,args,{cwd});let stdout='',stderr='';c.stdout.on('data',d=>stdout+=d);c.stderr.on('data',d=>stderr+=d);c.on('error',reject);c.on('close',code=>resolve({code,stdout,stderr}));});}
async function fixture(t,config,files){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-c-options-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));for(const [name,text]of Object.entries({'package.json':'{"type":"module"}',...files,'jmake.js':config})){await fs.mkdir(path.dirname(path.join(dir,name)),{recursive:true});await fs.writeFile(path.join(dir,name),text);}return dir;}
const run=(dir,args=['build','--json'])=>exec(process.execPath,[cli,'-P',dir,...args],dir);
async function build(dir,refs=[]){const r=await run(dir,['build',...refs,'--json']);assert.equal(r.code,0,r.stdout+r.stderr);return JSON.parse(r.stdout);}
const instance=(result,name)=>result.instances.find(i=>i.name===name);
const stamp=async file=>(await fs.stat(file,{bigint:true})).mtimeNs;

test('逐源 glob/exclude/replace，默认未命中跳过，私有宏不泄漏',async t=>{
 const dir=await fixture(t,`export default async({use,target,defaults})=>{const c=await use('@jmake/c');defaults({c:{perSource:[{files:['lib/*.c'],exclude:['lib/unused.c'],defines:{KERNEL:7}}]}});target('lib',c.staticLibrary({default:false,files:['lib/a.c'],perSource:[{files:['lib/*.c'],cflags:c.replace(['-O2'])}]}));target('app',c.binary({files:['main.c'],deps:['lib']}));}`,{'lib/a.c':'#ifndef KERNEL\n#error missing\n#endif\nint a(void){return KERNEL;}','main.c':'#ifdef KERNEL\n#error leaked\n#endif\nint a(void);int main(void){return a()==7?0:1;}'});
 const result=await build(dir);assert.equal((await exec(instance(result,'app').artifacts.primary,[],dir)).code,0);
 await fs.writeFile(path.join(dir,'jmake.js'),`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c'],perSource:[{files:['missing/*.c'],defines:['X']}]}));}`);
 const failed=await run(dir);assert.notEqual(failed.code,0);assert.match(failed.stderr,/perSource files did not match/);
});

test('object 菱形依赖只链接一次，单源目标不归档不链接',async t=>{
 const dir=await fixture(t,`export default async({use,target})=>{const c=await use('@jmake/c');target('common',c.object({default:false,files:['common.c']}));for(const name of ['a','b'])target(name,c.staticLibrary({default:false,files:[name+'*.c'],deps:['common']}));target('app',c.binary({files:['main.c'],deps:['a','b']}));}`,{'common.c':'int aside(void);int common(void){return aside();}','a_extra.c':'int aside(void){return 5;}','a.c':'int common(void);int a(void){return common();}','b.c':'int common(void);int b(void){return common();}','main.c':'int a(void);int b(void);int main(void){return a()+b()==10?0:1;}'});
 const result=await build(dir),app=instance(result,'app'),common=instance(result,'common');assert.equal((await exec(app.artifacts.primary,[],dir)).code,0);
 assert.equal(app.metadata.c.commands.find(c=>c.stage==='link').expandedArguments.filter(arg=>arg===common.artifacts.object).length,1);assert.equal(common.metadata.c.commands.length,1);assert.equal(common.artifacts.archive,undefined);
 await fs.writeFile(path.join(dir,'jmake.js'),`export default async({use,target})=>{const c=await use('@jmake/c');target('bad',c.object({files:['*.c']}));}`);assert.match((await run(dir)).stderr,/exactly one/);
});

test('副产物缺失只恢复对应阶段，无变化不重建，clean 删除产物',async t=>{
 const dir=await fixture(t,`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c'],cflags:['-fstack-usage'],compileOutputs:({object})=>[object.replace(/\\.o$/,'.su')],ldflags:['-Wl,-Map,build/app.map'],linkOutputs:['build/app.map']}));}`,{'main.c':'int main(void){return 0;}'});
 const first=await build(dir),app=instance(first,'app'),db=JSON.parse(await fs.readFile(app.artifacts.compileCommands,'utf8')),object=db[0].output,su=object.replace(/\.o$/,'.su'),map=path.join(dir,'build/app.map');const a=await stamp(object),b=await stamp(app.artifacts.primary);
 await build(dir);assert.equal(await stamp(object),a);assert.equal(await stamp(app.artifacts.primary),b);
 await fs.rm(map);await build(dir);assert.equal(await stamp(object),a);assert.ok(await stamp(app.artifacts.primary)>b);
 await fs.rm(su);await build(dir);assert.ok(await stamp(object)>a);assert.ok((await fs.stat(su)).isFile());
 const clean=await run(dir,['clean','app']);assert.equal(clean.code,0,clean.stderr);assert.equal(await fs.stat(su).catch(()=>null),null);assert.equal(await fs.stat(map).catch(()=>null),null);
});

test('env cc 的查询和编译保留固定 argv，响应文件不吞包装器参数',async t=>{
 const dir=await fixture(t,`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({toolchain:c.gcc({cc:'env WRAPPED=yes cc'}),files:['main.c'],responseFile:true}));}`,{'main.c':'int main(void){return 0;}'});
 const result=await build(dir),app=instance(result,'app');assert.equal((await exec(app.artifacts.primary,[],dir)).code,0);
 const command=app.metadata.c.commands[0].arguments;assert.equal(path.basename(command[0]),'env');assert.deepEqual(command.slice(1,3),['WRAPPED=yes','cc']);assert.match(command[3],/^@/);assert.ok(app.metadata.c.toolchain.version);
});

test('Clang C++/Sanitizer 和 ARM 对象目标身份与实际编译一致',async t=>{
 const dir=await fixture(t,`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({default:false,toolchain:c.clang(),files:['main.cpp'],cflags:['-fsanitize=undefined'],ldflags:['-fsanitize=undefined']}));target('probe',c.object({default:false,toolchain:c.clang(),files:['probe.c'],cflags:['--target=arm-none-eabi','-mcpu=cortex-m4','-mthumb','-ffreestanding']}));}`,{'main.cpp':'#include <vector>\nint main(){return std::vector<int>{0}[0];}','probe.c':'int probe(void){return 1;}'});
 const result=await build(dir,['app','probe']),probe=instance(result,'probe');assert.equal((await exec(instance(result,'app').artifacts.primary,[],dir)).code,0);assert.match(probe.metadata.c.toolchain.target,/arm/);assert.match(probe.metadata.c.abi.target,/arm/);assert.equal(probe.metadata.c.abi.mcpu,'cortex-m4');assert.match((await exec('readelf',['-h',probe.artifacts.object],dir)).stdout,/Machine:\s+ARM/);
});

test('构建请求参数贯穿选择与生命周期，后续请求和瞬态构建互不泄漏',async t=>{
 const dir=await fixture(t,`import fs from 'node:fs/promises';const seen=[];function capture(stage,ctx){seen.push([stage,ctx.parameters]);if(ctx.parameters.linux){if(!Object.isFrozen(ctx.parameters.linux))throw Error('mutable request')}}export default async({target,task})=>{target('probe',{default:false,dependencies(ctx){capture('dependencies',ctx);return []},before:ctx=>capture('before',ctx),resolve(ctx){capture('resolve',ctx);return {outputs:[]}},after:ctx=>capture('after',ctx)});task('verify',async ctx=>{await ctx.build(['probe'],{parameters:{linux:{kernelDir:'/prepared/a',extraSymbols:['a']}}});await ctx.build(['probe']);await ctx.buildTransient({temporary:{resolve(c){capture('transient',c);return {outputs:[]}}}},['temporary'],{parameters:{purpose:'test'}});await fs.writeFile(ctx.paths.projectDir+'/seen.json',JSON.stringify(seen));});}`,{});
 const r=await run(dir,['verify']);assert.equal(r.code,0,r.stdout+r.stderr);const seen=JSON.parse(await fs.readFile(path.join(dir,'seen.json'),'utf8'));assert.deepEqual(seen.slice(0,4).map(x=>x[0]),['dependencies','before','resolve','after']);assert(seen.slice(0,4).every(x=>x[1].linux.kernelDir==='/prepared/a'));assert(seen.slice(4,8).every(x=>Object.keys(x[1]).length===0));assert.deepEqual(seen[8],['transient',{purpose:'test'}]);
});

test('Clang 原始汇编的真实 include 依赖参与增量',async t=>{
 const dir=await fixture(t,`export default async({use,target})=>{const c=await use('@jmake/c');target('probe',c.object({toolchain:c.clang(),files:['probe.s'],includes:['.']}));}`,{'probe.s':'.include "defs.inc"\n.text\n.globl probe\nprobe:\nmov $VALUE, %eax\nret\n','defs.inc':'.set VALUE, 7\n'});
 const first=await build(dir),object=instance(first,'probe').artifacts.object,old=await stamp(object);await build(dir);assert.equal(await stamp(object),old);await fs.writeFile(path.join(dir,'defs.inc'),'.set VALUE, 8\n');await build(dir);assert.ok(await stamp(object)>old);assert.match(await fs.readFile(object+'.d','utf8'),/defs.inc/);
});

test('env 包装的编译脚本修改后重新编译，未改源码也取得新结果',async t=>{
 const dir=await fixture(t,'',{'main.c':'#include <stdio.h>\nint main(void){printf("%d\\n",VALUE);}','compiler.sh':'#!/bin/sh\nexec cc -DVALUE=1 "$@"\n'});const wrapper=path.join(dir,'compiler.sh');await fs.chmod(wrapper,0o755);
 await fs.writeFile(path.join(dir,'jmake.js'),`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c'],toolchain:c.gcc({cc:['env',${JSON.stringify(wrapper)}]})}));}`);
 const result=await build(dir),app=instance(result,'app');assert.equal((await exec(app.artifacts.primary,[],dir)).stdout,'1\n');await fs.writeFile(wrapper,'#!/bin/sh\nexec cc -DVALUE=2 "$@"\n');await build(dir);assert.equal((await exec(app.artifacts.primary,[],dir)).stdout,'2\n');
});
