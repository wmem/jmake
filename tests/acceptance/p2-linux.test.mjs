import {test} from 'node:test';
import assert from 'node:assert/strict';
import {access,appendFile,chmod,copyFile,mkdir,mkdtemp,readFile,readdir,realpath as fsRealpath,rm,stat,symlink as createSymlink,utimes,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir,release,availableParallelism} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
const repo=fileURLToPath(new URL('../../',import.meta.url)),cli=path.join(repo,'bin/jmake.mjs');
const runningKernel=path.join('/lib/modules',release(),'build'),host=process.env.JMAKE_TEST_HOST_KERNEL_DIR??runningKernel;
const evidence=process.env.JMAKE_LINUX_EVIDENCE?path.resolve(process.env.JMAKE_LINUX_EVIDENCE):undefined;
const has=async p=>access(p).then(()=>true,()=>false),mtime=async p=>String((await stat(p,{bigint:true})).mtimeNs);
async function command(argv,options={}) {
 const started=Date.now();const result=await new Promise((resolve,reject)=>{const child=spawn(argv[0],argv.slice(1),{cwd:repo,env:{...process.env,...options.env},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',chunk=>stdout+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);child.on('error',reject);child.on('close',(code,signal)=>resolve({code,signal,stdout,stderr,ms:Date.now()-started}));});
 if(evidence) {await mkdir(evidence,{recursive:true});await appendFile(path.join(evidence,'commands.jsonl'),JSON.stringify({argv,...result})+'\n');}
 return result;
}
async function jmake(p,args,code=0,env={}) {const result=await command([process.execPath,cli,'-P',p,...args],{env});assert.equal(result.code,code,result.stdout+result.stderr);return result;}
async function fixture(t,name) {const p=await mkdtemp(path.join(tmpdir(),'jmake-linux-'+name+'-'));t.after(()=>rm(p,{recursive:true,force:true}));await mkdir(p+'/src',{recursive:true});await writeFile(p+'/package.json','{"type":"module"}\n');return p;}
async function config(p,body) {await writeFile(p+'/jmake.js',`import fs from 'node:fs/promises';export default async api=>{const {kernelModule}=await api.use('@jmake/linux');${body}}\n`);}
async function source(p) {
 await mkdir(p+'/src/sub',{recursive:true});await mkdir(p+'/src/include',{recursive:true});await mkdir(p+'/src/config',{recursive:true});
 await writeFile(p+'/src/include/value.h','#define BIAS 3\n');
 await writeFile(p+'/src/main.c','#include <linux/module.h>\nextern int sample_value(void);\nstatic int __init sample_init(void){return sample_value()<0;}\nstatic void __exit sample_exit(void){}\nmodule_init(sample_init); module_exit(sample_exit); MODULE_LICENSE("GPL"); MODULE_DESCRIPTION("Jmake P2 isolation fixture");\n');
 await writeFile(p+'/src/sub/value.c','#include "value.h"\n#ifndef EXTRA_OPTION\n#error missing cflags\n#endif\nint sample_value(void); int sample_value(void){return BIAS+VARIANT+EXTRA_OPTION;}\n');
}
async function snapshot(root) {const result={};async function walk(dir,relative=''){for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name),key=path.join(relative,entry.name);if(entry.isDirectory()) await walk(file,key);else if(!/(?:\.o|\.ko|\.cmd|\.mod|\.mod\.c|\.symvers)$/.test(entry.name)&&!['modules.order','Module.symvers'].includes(entry.name)) result[key]={bytes:(await readFile(file)).toString('base64'),mtime:await mtime(file)};}}await walk(root);return result;}
async function assertSource(p,expected) {assert.deepEqual(await snapshot(p+'/src'),expected);}
async function record(name,value) {if(evidence) {await mkdir(path.join(evidence,'observations'),{recursive:true});await writeFile(path.join(evidence,'observations',name+'.json'),JSON.stringify(value,null,2)+'\n');}}
async function preserve(name,ko,abi,symvers) {if(!evidence) return;const dir=path.join(evidence,'artifacts');await mkdir(dir,{recursive:true});await copyFile(ko,path.join(dir,name+'.ko'));await copyFile(abi,path.join(dir,name+'.abi.json'));await copyFile(symvers,path.join(dir,name+'.symvers'));for(const tool of [['modinfo','-F','vermagic',ko],['readelf','-h',ko],['nm',ko]]) {const result=await command(tool);assert.equal(result.code,0);await writeFile(path.join(dir,name+'.'+tool[0]+'.txt'),result.stdout+result.stderr);}}

for(const mode of ['generated','existing']) test(`host ${mode} Kbuild: dual profiles, no-op, deep header, source addition/removal and source preservation`,{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,mode);await source(p);
 if(mode==='existing') {await writeFile(p+'/src/Makefile','ifneq ($(KERNELRELEASE),)\ninclude $(src)/config/flags.mk\nobj-m += sample.o\nsample-y := main.o sub/value.o\nccflags-y += -I$(src)/include -DVARIANT=$(VARIANT)\nelse\n.PHONY: all\nall:\n\t$(MAKE) -C $(KDIR) M=$(CURDIR) MO=$(MODULE_OUTPUT) modules\nendif\n');await writeFile(p+'/src/config/flags.mk','ccflags-y += -DEXISTING_FRAGMENT=1\n');}
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(host)},${mode==='existing'?"makefile:'src/Makefile'":"files:['src/main.c','src/sub/*.c'], includes:['src/include']"},cflags:['-DEXTRA_OPTION=2'],jobs:2,profiles:{a:{jobs:3,${mode==='existing'?`makeVars:{VARIANT:10,MODULE_OUTPUT:${JSON.stringify(p+'/origin-a')}},outputDir:${JSON.stringify(p+'/origin-a')}`:"defines:{VARIANT:10}"}},b:{${mode==='existing'?`makeVars:{VARIANT:20,MODULE_OUTPUT:${JSON.stringify(p+'/origin-b')}},outputDir:${JSON.stringify(p+'/origin-b')}`:"defines:{VARIANT:20}"}}},after:async ctx=>fs.appendFile(ctx.paths.projectDir+'/after',ctx.profile+'\\n')}));`);
 await mkdir(p+'/src/.git',{recursive:true});await writeFile(p+'/src/.git/keep','metadata');await mkdir(p+'/src/build',{recursive:true});await writeFile(p+'/src/build/not-source','excluded');
 const original=await snapshot(p+'/src');const query=await jmake(p,['build','sample:a','sample:b','--plan','--json']);assert.equal(JSON.parse(query.stdout).instances.length,2);assert.equal(await has(p+'/build'),false);
 const built=await jmake(p,['build','sample:a','sample:b','-j','4','--json']);const result=JSON.parse(built.stdout);assert.equal(result.status,'success');assert.equal(result.instances.length,2);assert(built.stderr.includes('"-j3"'));assert(built.stderr.includes('"-j2"'));assert.deepEqual(result.instances.map(item=>item.metadata.linux.innerJobs),[3,2]);await assertSource(p,original);
 const a=p+'/build/sample/profiles/a/kbuild',b=p+'/build/sample/profiles/b/kbuild';
 const objectRoot=mode==='existing'?p+'/origin-a':a;
 const mainObject=mode==='existing'?objectRoot+'/main.o':objectRoot+'/obj/project/src/main.c.o';
 const valueObject=mode==='existing'?objectRoot+'/sub/value.o':objectRoot+'/obj/project/src/sub/value.c.o';assert.equal(await has(a+'/.git'),false);assert.equal(await has(a+'/build'),false);const firstSource=await snapshot(p+'/src');const initial=[await mtime(a+'/sample.ko'),await mtime(mainObject),await mtime(valueObject)],other=await mtime(b+'/sample.ko');
 if(mode==='generated'){
  assert.equal(await has(a+'/main.c'),false);
  assert.equal(await has(a+'/sub/value.c'),false);
  const dependencies=await readFile(a+'/obj/project/src/.main.c.o.cmd','utf8');
  assert(dependencies.includes(p+'/src/main.c'));
  assert((await readFile(a+'/obj/project/src/sub/.value.c.o.cmd','utf8')).includes(p+'/src/include/value.h'));
 }
 const abi=JSON.parse(await readFile(a+'/.jmake-abi.json','utf8'));assert.equal(abi.release,(await readFile(host+'/include/config/kernel.release','utf8')).trim());assert(built.stderr.includes('ARCH='+abi.arch));assert(abi.modules[0].vermagic.startsWith(abi.release+' '));assert(abi.modules[0].elfMachine>0);
 const generatedMakefileTime=mode==='generated'?await mtime(a+'/Makefile'):undefined;
 const noop=await jmake(p,['build','sample:a','sample:b','-j','4','--json']);if(mode==='generated')assert(!/\b(?:CC|LD)\s+\[M\]/.test(noop.stderr),noop.stderr);if(mode==='generated')assert.deepEqual([await mtime(a+'/sample.ko'),await mtime(mainObject),await mtime(valueObject)],initial);if(mode==='generated')assert.equal(await mtime(b+'/sample.ko'),other);assert.equal((await readFile(p+'/after','utf8')).trim().split('\n').length,4);await record(mode+'-noop',{sourceBefore:original,sourceAfter:firstSource,initialMtimes:initial,noopMtimes:[await mtime(a+'/sample.ko'),await mtime(mainObject),await mtime(valueObject)],profileBInitial:other,profileBAfter:await mtime(b+'/sample.ko')});
 if(mode==='generated'){
  assert.equal(await mtime(a+'/Makefile'),generatedMakefileTime);
  await writeFile(p+'/src/unrelated.txt','ignored');
  await jmake(p,['build','sample:a','-j','2','--json']);
  assert.equal(await mtime(a+'/Makefile'),generatedMakefileTime);
  assert.equal(await mtime(a+'/sample.ko'),initial[0]);
  await rm(p+'/src/unrelated.txt');
 }
 await delay(20);await writeFile(p+'/src/include/value.h','#define BIAS 4\n');const changed=await snapshot(p+'/src');await jmake(p,['build','sample:a','-j','2','--json']);assert.notEqual(await mtime(valueObject),initial[2]);if(mode==='generated')assert.equal(await mtime(mainObject),initial[1]);assert.equal(await mtime(b+'/sample.ko'),other);await assertSource(p,changed);await record(mode+'-header',{before:initial,after:[await mtime(a+'/sample.ko'),await mtime(mainObject),await mtime(valueObject)],otherProfileBefore:other,otherProfileAfter:await mtime(b+'/sample.ko')});
 await writeFile(p+'/src/sub/added.c','int obsolete_member(void); int obsolete_member(void){return 9;}\n');await utimes(p+'/src/sub/added.c',1,1);
 if(mode==='existing') await writeFile(p+'/src/Makefile',(await readFile(p+'/src/Makefile','utf8')).replace('sample-y := main.o sub/value.o','sample-y := main.o sub/value.o sub/added.o'));
 await jmake(p,['build','sample:a','-j','2','--json']);assert.match((await command(['nm',a+'/sample.ko'])).stdout,/obsolete_member/);
 await rm(p+'/src/sub/added.c');if(mode==='existing') await writeFile(p+'/src/Makefile','ifneq ($(KERNELRELEASE),)\ninclude $(src)/config/flags.mk\nobj-m += sample.o\nsample-y := main.o sub/value.o\nccflags-y += -I$(src)/include -DVARIANT=$(VARIANT)\nelse\n.PHONY: all\nall:\n\t$(MAKE) -C $(KDIR) M=$(CURDIR) MO=$(MODULE_OUTPUT) modules\nendif\n');
 const finalSource=await snapshot(p+'/src');await jmake(p,['build','sample:a','-j','2','--json']);assert.doesNotMatch((await command(['nm',a+'/sample.ko'])).stdout,/obsolete_member/);assert.equal(await has(a+'/sub/added.c'),false);await assertSource(p,finalSource);
 await record(mode+'-final-source',{expected:finalSource,actual:await snapshot(p+'/src'),copiedStaleMemberExists:await has(a+'/sub/added.c')});
 if(evidence) await copyFile((mode==='existing'?p+'/origin-a':a)+'/Makefile',path.join(evidence,'observations',mode+'-Kbuild.txt'));
 await jmake(p,['build','sample:b','-j','2','--json']);
 const beforeJobsChange=await mtime(b+'/sample.ko');
 const current=await readFile(p+'/jmake.js','utf8');
 await writeFile(p+'/jmake.js',current.replace('jobs:2','jobs:4'));
 const changedJobs=await jmake(p,['build','sample:b','-j','2','--json']);
 assert(changedJobs.stderr.includes('"-j4"'));
 assert.equal(JSON.parse(changedJobs.stdout).instances[0].metadata.linux.innerJobs,4);
 assert.equal(await mtime(b+'/sample.ko'),beforeJobsChange);
 await preserve(mode+'-host-a',a+'/sample.ko',a+'/.jmake-abi.json',a+'/Module.symvers');await preserve(mode+'-host-b',b+'/sample.ko',b+'/.jmake-abi.json',b+'/Module.symvers');
});

test('real prepared host ABI module and generated name/main collision', {timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'host');await writeFile(p+'/src/sample.c','#include <linux/module.h>\nstatic int __init sample_init(void){return 0;}\nstatic void __exit sample_exit(void){}\nmodule_init(sample_init);module_exit(sample_exit);MODULE_LICENSE("GPL");MODULE_DESCRIPTION("Jmake actual host headers fixture");\n');
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(host)},files:['src/sample.c']}));`);const original=await snapshot(p+'/src');const built=await jmake(p,['build','sample','-j','2','--json']);assert(built.stderr.includes('"-j1"'));assert.equal(JSON.parse(built.stdout).instances[0].metadata.linux.innerJobs,1);const m=p+'/build/sample/base/kbuild';assert.equal(await has(m+'/sample.c'),false);assert.equal(await has(m+'/obj/project/src/sample.c.o'),true);await assertSource(p,original);
 const abi=JSON.parse(await readFile(m+'/.jmake-abi.json','utf8'));assert.equal(abi.release,(await readFile(host+'/include/config/kernel.release','utf8')).trim());assert(abi.arch);assert(abi.modules[0].vermagic.startsWith(abi.release+' '));await preserve('host-module',m+'/sample.ko',m+'/.jmake-abi.json',m+'/Module.symvers');
});

test('shared symvers supplies a real exported symbol; omission fails MODPOST and ABI mismatch fails planning',{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'symbols');await mkdir(p+'/provider');await mkdir(p+'/consumer');
 await writeFile(p+'/provider/provider.c','#include <linux/module.h>\nint jmake_shared(void);int jmake_shared(void){return 9;}EXPORT_SYMBOL_GPL(jmake_shared);MODULE_LICENSE("GPL");\n');
 await writeFile(p+'/consumer/consumer.c','#include <linux/module.h>\nextern int jmake_shared(void);static int __init consumer_init(void){return jmake_shared()<0;}static void __exit consumer_exit(void){}module_init(consumer_init);module_exit(consumer_exit);MODULE_LICENSE("GPL");\n');
 const declaration=good=>`api.target('provider',kernelModule({kernelDir:${JSON.stringify(host)},files:['provider/provider.c']}));api.target('consumer',kernelModule({kernelDir:${JSON.stringify(host)},files:['consumer/consumer.c'],${good?"symbolDeps:['provider']":"deps:['provider']"}}));`;
 await config(p,declaration(false));const missing=await jmake(p,['build','consumer','-j','4','--json'],1);assert.match(missing.stderr,/jmake_shared.*undefined|undefined.*jmake_shared/);assert.equal(JSON.parse(missing.stdout).instances.find(i=>i.name==='provider').lifecycle,'success');
 await config(p,declaration(true));const success=await jmake(p,['build','consumer','-j','4','--json']);const result=JSON.parse(success.stdout);assert.equal(result.instances.length,2);const provider=result.instances.find(i=>i.name==='provider').artifacts,consumer=result.instances.find(i=>i.name==='consumer').artifacts;assert.match(await readFile(provider.symvers,'utf8'),/jmake_shared/);assert.match((await command(['nm','-u',consumer.ko])).stdout,/jmake_shared/);assert(success.stderr.includes('KBUILD_EXTRA_SYMBOLS='+provider.symvers));await preserve('symbols-provider',provider.ko,provider.abi,provider.symvers);await preserve('symbols-consumer',consumer.ko,consumer.abi,consumer.symvers);
 const alternate=path.join(p,'alternate-kernel');
 for(const file of ['Makefile','.config','include/config/auto.conf','include/generated/autoconf.h','Module.symvers']){
  await mkdir(path.dirname(path.join(alternate,file)),{recursive:true});
  await copyFile(path.join(host,file),path.join(alternate,file));
 }
 await writeFile(path.join(alternate,'include/config/kernel.release'),'incompatible-test-release');
 await config(p,`api.target('provider',kernelModule({kernelDir:${JSON.stringify(host)},files:['provider/provider.c']}));api.target('consumer',kernelModule({kernelDir:${JSON.stringify(alternate)},files:['consumer/consumer.c'],symbolDeps:['provider']}));`);const mismatch=await jmake(p,['build','consumer','--plan','--json'],1);assert.match(mismatch.stderr,/ABI does not match/);
});

test('symbolDeps 消费者存在时模块可独立修改版本宏，后续消费和 no-op 保持正常',{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'producer-update');
 await writeFile(p+'/src/provider.c','#include <linux/module.h>\n#define STRING_(x) #x\n#define STRING(x) STRING_(x)\nint jmake_shared(void);int jmake_shared(void){return REPRO_REVISION;}EXPORT_SYMBOL_GPL(jmake_shared);MODULE_LICENSE("GPL");MODULE_VERSION(STRING(REPRO_REVISION));\n');
 await writeFile(p+'/src/consumer.c','#include <linux/module.h>\nextern int jmake_shared(void);static int __init start(void){return jmake_shared()<0;}static void __exit stop(void){}module_init(start);module_exit(stop);MODULE_LICENSE("GPL");\n');
 const declaration=`const common={kernelDir:${JSON.stringify(host)},jobs:${availableParallelism()}};api.target('provider',kernelModule({...common,files:['src/provider.c'],defines:{REPRO_REVISION:process.env.REPRO_REVISION??'1'}}));api.target('consumer',kernelModule({...common,files:['src/consumer.c'],symbolDeps:['provider']}));`;
 await config(p,declaration);await jmake(p,['build','consumer','--json'],0,{REPRO_REVISION:'1'});
 const root=p+'/build/provider/base/kbuild',ko=root+'/provider.ko',consumer=p+'/build/consumer/base/kbuild/consumer.ko',object=root+'/obj/project/src/provider.c.o';
 assert.match((await readFile(ko)).toString('latin1'),/\0version=1\0/);const oldConsumer=await mtime(consumer),oldObject=await mtime(object);
 await jmake(p,['build','provider','--json'],0,{REPRO_REVISION:'2'});assert.match((await readFile(ko)).toString('latin1'),/\0version=2\0/);assert.notEqual(await mtime(object),oldObject);assert.equal(await mtime(consumer),oldConsumer);
 const before=await Promise.all([ko,object].map(mtime));await jmake(p,['build','provider','--json'],0,{REPRO_REVISION:'2'});assert.deepEqual(await Promise.all([ko,object].map(mtime)),before);
 const result=JSON.parse((await jmake(p,['build','consumer','--json'],0,{REPRO_REVISION:'2'})).stdout);assert.equal(result.status,'success');assert.match(await readFile(root+'/Module.symvers','utf8'),/jmake_shared/);
 const owners=JSON.parse(await readFile(p+'/build/.jmake/ownership.json','utf8'));assert.deepEqual(owners.outputs[ko],['provider:','consumer:']);
});

test('未配置目录使用当前内核，进程环境/.env 选择同一内核保持真实 Kbuild 增量',{timeout:120000,skip:!await has(runningKernel+'/Module.symvers')},async t=>{
 const p=await fixture(t,'kernel-directory');await writeFile(p+'/src/main.c','#include <linux/module.h>\nint directory_value(void);int directory_value(void){return 1;}MODULE_LICENSE("GPL");MODULE_VERSION("1");\n');
 await config(p,`api.target('sample',kernelModule({files:['src/main.c'],jobs:${availableParallelism()}}));`);
 const inherited={JMAKE_KERNEL_DIR:undefined},built=JSON.parse((await jmake(p,['build','sample','--json'],0,inherited)).stdout),actual=await fsRealpath(runningKernel);
 assert.equal(built.instances[0].metadata.linux.kernelDir,actual);assert.equal(built.instances[0].metadata.linux.release,release());
 const ko=p+'/build/sample/base/kbuild/sample.ko',object=p+'/build/sample/base/kbuild/obj/project/src/main.c.o',initial=await Promise.all([ko,object].map(mtime));assert.match((await readFile(ko)).toString('latin1'),/\0version=1\0/);
 await writeFile(p+'/.env','JMAKE_KERNEL_DIR=missing-dotenv\n');await jmake(p,['build','sample','--json'],0,{JMAKE_KERNEL_DIR:runningKernel});assert.deepEqual(await Promise.all([ko,object].map(mtime)),initial);
 await createSymlink(runningKernel,p+'/headers','dir');await writeFile(p+'/.env','JMAKE_KERNEL_DIR=./headers\n');await jmake(p,['build','sample','--json'],0,inherited);assert.deepEqual(await Promise.all([ko,object].map(mtime)),initial);
 await writeFile(p+'/.env','# same kernel\nJMAKE_KERNEL_DIR=./headers\nUNRELATED=changed\n');await jmake(p,['build','sample','--json'],0,inherited);assert.deepEqual(await Promise.all([ko,object].map(mtime)),initial);
 const invalid=await jmake(p,['build','sample','--json'],1,{JMAKE_KERNEL_DIR:'missing-environment'});assert.match(invalid.stderr,/missing-environment.*进程环境变量 JMAKE_KERNEL_DIR/);assert.deepEqual(await Promise.all([ko,object].map(mtime)),initial);
 await writeFile(p+'/src/main.c',(await readFile(p+'/src/main.c','utf8')).replace('return 1','return 2').replace('VERSION("1")','VERSION("2")'));await jmake(p,['build','sample','--json'],0,inherited);assert.match((await readFile(ko)).toString('latin1'),/\0version=2\0/);assert.notEqual(await mtime(object),initial[1]);
});

test('interrupted private Kbuild scratch is discarded rather than certifying a torn object',{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'recovery');await writeFile(p+'/src/main.c','#include <linux/module.h>\nMODULE_LICENSE("GPL");int jmake_valid(void);int jmake_valid(void){return 5;}\n');await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(host)},files:['src/main.c']}));`);await jmake(p,['build','sample','-j','2','--json']);const m=p+'/build/sample/base/kbuild';await writeFile(m+'/obj/project/src/main.c.o','torn');await writeFile(m+'/.jmake-inflight','interrupted\n');await jmake(p,['build','sample','-j','2','--json']);assert.match((await command(['nm',m+'/obj/project/src/main.c.o'])).stdout,/jmake_valid/);
});

test('prepared-kernel, unsafe makeVars, and missing generated sources fail read-only planning',async t=>{
 const p=await fixture(t,'invalid');await config(p,"api.target('bad',kernelModule({kernelDir:'src',files:['missing.c']}));");await jmake(p,['build','bad','--plan','--json'],1);assert.equal(await has(p+'/build'),false);
 if(await has(host+'/Module.symvers')) {await writeFile(p+'/src/main.c','#include <linux/module.h>\nMODULE_LICENSE("GPL");\n');await config(p,`api.target('bad',kernelModule({kernelDir:${JSON.stringify(host)},files:['src/main.c'],makeVars:{M:'/tmp/escape'}}));`);assert.match((await jmake(p,['build','bad','--plan','--json'],1)).stderr,/Reserved or invalid/);assert.equal(await has(p+'/build'),false);}
});

test('actual CLI SIGINT drains paused Kbuild and repairs torn private objects while keeping an independent output',{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'cancel');await writeFile(p+'/src/main.c','#include <linux/module.h>\nMODULE_LICENSE("GPL");int jmake_cancel_value(void);int jmake_cancel_value(void){return 7;}\n');await writeFile(p+'/source','stable');
 const wrapper=p+'/make-wrapper';await writeFile(wrapper,`#!/bin/sh\nset -eu\nfor arg do case "$arg" in M=*) m=\${arg#M=};; esac; done\nif test -e '${p}/pause'; then echo torn > "$m/obj/project/src/main.c.o"; echo $$ > '${p}/writer'; touch '${p}/started'; sleep 30; fi\nexec /usr/bin/make "$@"\n`);await chmod(wrapper,0o755);
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(host)},files:['src/main.c'],make:${JSON.stringify(wrapper)}}));api.target('good',{outputs:['build/good/base/out'],rules:[{inputs:['source'],outputs:['build/good/base/out'],command:['cp','source','build/good/base/out']}]});`);
 await jmake(p,['build','sample','good','-j','4','--json']);const original=await snapshot(p+'/src'),good=p+'/build/good/base/out',stable=await mtime(good);await writeFile(p+'/pause','');
 const argv=[process.execPath,cli,'-P',p,'build','sample','good','-j','4','--json'];const child=spawn(argv[0],argv.slice(1),{cwd:repo,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',c=>stdout+=c);child.stderr.on('data',c=>stderr+=c);const closed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({code,signal})));
 for(let i=0;i<600&&!await has(p+'/started');i++) await delay(10);assert(await has(p+'/started'));const writer=Number(await readFile(p+'/writer','utf8'));child.kill('SIGINT');const result=await closed;if(evidence) await appendFile(path.join(evidence,'commands.jsonl'),JSON.stringify({argv,...result,stdout,stderr})+'\n');assert.equal(result.code,130,stdout+stderr);assert.equal(JSON.parse(stdout).status,'cancelled');assert.equal(await has('/proc/'+writer),false);
 await rm(p+'/pause');await jmake(p,['build','sample','good','-j','4','--json']);assert.match((await command(['nm',p+'/build/sample/base/kbuild/obj/project/src/main.c.o'])).stdout,/jmake_cancel_value/);assert.equal(await mtime(good),stable);await assertSource(p,original);
});


test('kernelModule jobs rejects invalid values before writing a build tree',async t=>{
 const p=await fixture(t,'invalid-jobs');
 for(const jobs of ['0','-1','1.5','NaN','Infinity','9007199254740992','"4"','null','true']){
  await config(p,`api.target('bad',kernelModule({kernelDir:'missing',jobs:${jobs}}));`);
  const result=await jmake(p,['build','bad','--plan','--json'],1);
  assert.match(result.stderr,/jobs must be a positive safe integer/);
  assert.equal(await has(p+'/build'),false);
 }
 await config(p,"api.target('bad',kernelModule({kernelDir:'missing',jobs:2,profiles:{invalid:{jobs:0}}}));");
 assert.match((await jmake(p,['build','bad:invalid','--plan','--json'],1)).stderr,/jobs must be a positive safe integer/);
});


test('source globs and external same-name C files build directly without rewriting Makefile on no-op',{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'direct-files');
 const external=await mkdtemp(path.join(tmpdir(),'jmake-external-c-'));
 t.after(()=>rm(external,{recursive:true,force:true}));
 await mkdir(p+'/src/other');
 await writeFile(p+'/src/shared.c','#include <linux/module.h>\nextern int first(void);extern int second(void);static int __init start(void){return first()+second()==3?0:-1;}static void __exit stop(void){}module_init(start);module_exit(stop);MODULE_LICENSE("GPL");\n');
 await writeFile(p+'/src/other/shared.c','int first(void);int first(void){return 1;}\n');
 await writeFile(external+'/shared.c','int second(void);int second(void){return 2;}\n');
 await writeFile(p+'/src/extra.c','int extra_c(void);int extra_c(void){return 0;}\n');
 await writeFile(p+'/src/extra.inc','.text\n');
 await writeFile(p+'/src/extra.s',`.include "${p}/src/extra.inc"\n.section .note.GNU-stack,"",@progbits\n`);
 await writeFile(p+'/src/extra.S','#ifndef ASM_FEATURE\n#error missing assembly definition\n#endif\n.section .note.GNU-stack,"",@progbits\n');
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(host)},files:['src/**/*.c','src/extra.S','src/extra.s',${JSON.stringify(external+'/shared.c')}],defines:{ASM_FEATURE:1},ldflags:['--build-id=none'],jobs:3}));`);
 const original=await snapshot(p+'/src');
 const built=await jmake(p,['build','sample','--json']);
 const dir=p+'/build/sample/base/kbuild';
 for(const file of ['obj/project/src/shared.c.o','obj/project/src/other/shared.c.o','obj/project/src/extra.c.o','obj/project/src/extra.S.o','obj/project/src/extra.s.o','obj/external/'+external.slice(1)+'/shared.c.o'])assert.equal(await has(dir+'/'+file),true,file);
 assert.match(built.stderr,/obj\/project\/src\/shared\.c\.o/);
 await assertSource(p,original);
 const text=await readFile(dir+'/Makefile','utf8');
 for(const source of [p+'/src/shared.c',p+'/src/other/shared.c',external+'/shared.c'])assert(text.includes(source));
 const stamp=await mtime(dir+'/Makefile'),binary=await mtime(dir+'/sample.ko');
 await jmake(p,['build','sample','--json']);
 assert.equal(await mtime(dir+'/Makefile'),stamp);
 assert.equal(await mtime(dir+'/sample.ko'),binary);
 assert.equal(await has(dir+'/shared.c'),false);
 const assembly=dir+'/obj/project/src/extra.s.o',before=await mtime(assembly);await writeFile(p+'/src/extra.inc','.text\n# changed\n');await jmake(p,['build','sample','--json']);assert.notEqual(await mtime(assembly),before);
 const state=JSON.parse(await readFile(dir+'/.jmake-kernel.json','utf8'));state.version=2;await writeFile(dir+'/.jmake-kernel.json',JSON.stringify(state));await writeFile(dir+'/sample-input-0.o','old layout');await jmake(p,['build','sample','--json']);assert.equal(await has(dir+'/sample-input-0.o'),false);assert.equal(JSON.parse(await readFile(dir+'/.jmake-kernel.json','utf8')).version,3);
});


test('custom Makefile runs in its own directory and publishes multiple modules from its default output directory',{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'makefile-entry');
 for(const name of ['first','second']){
  await writeFile(p+'/src/'+name+'.c','#include <linux/module.h>\nstatic int __init start(void){return 0;}static void __exit stop(void){}module_init(start);module_exit(stop);MODULE_LICENSE("GPL");\n');
 }
 await writeFile(p+'/src/Kbuild','obj-m := first.o second.o\n');
 await writeFile(p+'/src/Build.mk','.PHONY: all\nall:\n\t$(MAKE) -C $(KDIR) M=$(CURDIR) modules\n');
 await config(p,`api.target('bundle',kernelModule({kernelDir:${JSON.stringify(host)},makefile:'src/Build.mk',modules:['first','second'],jobs:2}));`);
 const result=JSON.parse((await jmake(p,['build','bundle','--json'])).stdout);
 assert.equal(result.status,'success');
 for(const name of ['first','second']){
  const published=result.instances[0].artifacts[name+'.ko'];
  assert(published.startsWith(p+'/build/bundle/base/kbuild/'));
  assert.deepEqual(await readFile(published),await readFile(p+'/src/'+name+'.ko'));
 }
 const output=p+'/build/bundle/base/kbuild/first.ko',stamp=await mtime(output);
 await jmake(p,['build','bundle','--json']);
 assert.equal(await mtime(output),stamp);
 await jmake(p,['clean','--all','--json']);
 assert.equal(await has(output),false);
 assert.equal(await has(p+'/src/first.ko'),true);
});

for(const mode of ['generated','existing']) test(`host ${mode} Kbuild: compiler/linker scripts and linker files are real dependencies`,{timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'script-inputs-'+mode);
 const compiler=(await readFile(host+'/.config','utf8')).match(/^CONFIG_CC_VERSION_TEXT="([^ ]+)/m)?.[1];
 assert(compiler,'prepared kernel must record its C compiler');
 await writeFile(p+'/src/main.c','#include <linux/module.h>\n#ifndef JMAKE_SCRIPT_BYTE\n#define JMAKE_SCRIPT_BYTE 0\n#endif\nstatic const unsigned char marker[] __used __section(".jmake_compile")={JMAKE_SCRIPT_BYTE};\nMODULE_LICENSE("GPL");\n');
 const cc=p+'/compile.sh',ld=p+'/link.sh',script=p+'/module.lds';
 async function compilerScript(value){await writeFile(cc,`#!/bin/sh\nexec ${compiler} -DJMAKE_SCRIPT_BYTE=${value} "$@"\n`);await chmod(cc,0o755);}
 async function linkerScript(value){await writeFile(ld,`#!/bin/sh\nexec ld --defsym=jmake_link_byte=${value} "$@"\n`);await chmod(ld,0o755);}
 async function sectionScript(value){await writeFile(script,`SECTIONS { .jmake_link : { BYTE(${value}); *(.jmake_link) } } INSERT AFTER .text;\n`);}
 await compilerScript(1);await linkerScript(1);await sectionScript(1);
 if(mode==='existing')await writeFile(p+'/src/Makefile','ifneq ($(KERNELRELEASE),)\nobj-m := sample.o\nsample-y := main.o\nelse\n.PHONY: all\nall:\n\t$(MAKE) -C $(KDIR) M=$(CURDIR) modules\nendif\n');
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(host)},${mode==='existing'?"makefile:'src/Makefile'":"files:['src/main.c']"},makeVars:{CC:${JSON.stringify(cc)},LD:${JSON.stringify(ld)}},ldflags:['-T',${JSON.stringify(script)}]}));`);
 const dir=p+'/build/sample/base/kbuild',raw=mode==='existing'?p+'/src':dir,object=raw+(mode==='existing'?'/main.o':'/obj/project/src/main.c.o');
 async function section(name){const result=await command(['objdump','-s','-j',name,dir+'/sample.ko']);assert.equal(result.code,0,result.stderr);return result.stdout.match(/^\s*0000\s+([0-9a-f]+)/m)?.[1];}
 async function linkValue(){const result=await command(['nm',dir+'/sample.ko']);assert.equal(result.code,0,result.stderr);return Number.parseInt(result.stdout.match(/^([0-9a-f]+) A jmake_link_byte$/m)?.[1]??'NaN',16);}
 await jmake(p,['build','sample','--json']);
 assert.equal(await section('.jmake_compile'),'01');assert.equal(await linkValue(),1);assert.match(await section('.jmake_link'),/^01/);
 const first=[await mtime(object),await mtime(raw+'/sample.mod.o'),await mtime(dir+'/sample.ko')];
 await jmake(p,['build','sample','--json']);assert.deepEqual([await mtime(object),await mtime(raw+'/sample.mod.o'),await mtime(dir+'/sample.ko')],first);
 // 模拟升级前已有的 .cmd，验证无需清理旧构建目录即可补齐依赖。
 for(const name of await readdir(raw))if(/^\..+\.(?:o|ko)\.cmd$/.test(name)){
  const file=raw+'/'+name,text=await readFile(file,'utf8'),cut=text.indexOf('\n# Jmake 命令文件依赖：');
  if(cut>=0)await writeFile(file,text.slice(0,cut));
 }
 // 仅修改编译脚本内容，命令和脚本路径均保持不变。
 await delay(20);await compilerScript(2);await jmake(p,['build','sample','--json']);
 assert.equal(await section('.jmake_compile'),'02');assert.notEqual(await mtime(object),first[0]);assert.notEqual(await mtime(raw+'/sample.mod.o'),first[1]);
 const compiled=[await mtime(object),await mtime(raw+'/sample.mod.o')];
 await delay(20);await linkerScript(2);await jmake(p,['build','sample','--json']);
 assert.equal(await linkValue(),2);assert.deepEqual([await mtime(object),await mtime(raw+'/sample.mod.o')],compiled);
 const beforeScript=await mtime(dir+'/sample.ko');
 await delay(20);await sectionScript(2);await jmake(p,['build','sample','--json']);
 assert.match(await section('.jmake_link'),/^02/);assert.notEqual(await mtime(dir+'/sample.ko'),beforeScript);assert.deepEqual([await mtime(object),await mtime(raw+'/sample.mod.o')],compiled);
 const unchanged=[await mtime(object),await mtime(raw+'/sample.mod.o'),await mtime(dir+'/sample.ko')];
 const noop=await jmake(p,['build','sample','--json']);assert(!/\b(?:CC|LD)\s+\[M\]/.test(noop.stderr),noop.stderr);assert.deepEqual([await mtime(object),await mtime(raw+'/sample.mod.o'),await mtime(dir+'/sample.ko')],unchanged);
 // 删除旧包装脚本并切换到新路径，不应被旧依赖阻塞，也不应重编译 C。
 await linkerScript(3);await copyFile(ld,p+'/replacement.sh');await chmod(p+'/replacement.sh',0o755);await rm(ld);
 await writeFile(p+'/jmake.js',(await readFile(p+'/jmake.js','utf8')).replaceAll(JSON.stringify(ld),JSON.stringify(p+'/replacement.sh')));
 await jmake(p,['build','sample','--json']);assert.equal(await linkValue(),3);assert.deepEqual([await mtime(object),await mtime(raw+'/sample.mod.o')],compiled);
 // 丢失已记录的脚本必须失败，不能继续确认旧产物。
 await rm(script);await jmake(p,['build','sample','--json'],1);
});
