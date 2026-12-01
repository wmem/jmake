import {test} from 'node:test';
import assert from 'node:assert/strict';
import {access,appendFile,chmod,copyFile,mkdir,mkdtemp,readFile,readdir,rm,stat,utimes,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
const repo=fileURLToPath(new URL('../../',import.meta.url)),cli=path.join(repo,'bin/jmake.mjs');
const uml=process.env.JMAKE_TEST_KERNEL_DIR??'/home/mem/work/project/common/tools/jmake/work/.cache/guest/kernel';
const host=process.env.JMAKE_TEST_HOST_KERNEL_DIR??'/usr/src/linux-headers-7.0.0-44-generic';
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
async function snapshot(root) {const result={};async function walk(dir,relative=''){for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name),key=path.join(relative,entry.name);if(entry.isDirectory()) await walk(file,key);else result[key]={bytes:(await readFile(file)).toString('base64'),mtime:await mtime(file)};}}await walk(root);return result;}
async function assertSource(p,expected) {assert.deepEqual(await snapshot(p+'/src'),expected);}
async function record(name,value) {if(evidence) {await mkdir(path.join(evidence,'observations'),{recursive:true});await writeFile(path.join(evidence,'observations',name+'.json'),JSON.stringify(value,null,2)+'\n');}}
async function preserve(name,ko,abi,symvers) {if(!evidence) return;const dir=path.join(evidence,'artifacts');await mkdir(dir,{recursive:true});await copyFile(ko,path.join(dir,name+'.ko'));await copyFile(abi,path.join(dir,name+'.abi.json'));await copyFile(symvers,path.join(dir,name+'.symvers'));for(const tool of [['modinfo','-F','vermagic',ko],['readelf','-h',ko],['nm',ko]]) {const result=await command(tool);assert.equal(result.code,0);await writeFile(path.join(dir,name+'.'+tool[0]+'.txt'),result.stdout+result.stderr);}}

for(const mode of ['generated','existing']) test(`real UML ${mode} Kbuild: dual profiles, no-op, deep header, source addition/removal and source preservation`,{timeout:120000,skip:!await has(uml+'/Module.symvers')},async t=>{
 const p=await fixture(t,mode);await source(p);
 if(mode==='existing') {await writeFile(p+'/src/Kbuild','include $(src)/config/flags.mk\nobj-m += sample.o\nsample-y := main.o sub/value.o\nccflags-y += -I$(src)/include -DVARIANT=$(VARIANT)\n');await writeFile(p+'/src/config/flags.mk','ccflags-y += -DEXISTING_FRAGMENT=1\n');}
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(uml)},sourceDir:'src',${mode==='existing'?"kbuild:true":"files:['main.c','sub/*.c'], includes:['include']"},cflags:['-DEXTRA_OPTION=2'],profiles:{a:{${mode==='existing'?"makeVars:{VARIANT:10}":"defines:{VARIANT:10}"}},b:{${mode==='existing'?"makeVars:{VARIANT:20}":"defines:{VARIANT:20}"}}},after:async ctx=>fs.appendFile(ctx.paths.projectDir+'/after',ctx.profile+'\\n')}));`);
 await mkdir(p+'/src/.git',{recursive:true});await writeFile(p+'/src/.git/keep','metadata');await mkdir(p+'/src/build',{recursive:true});await writeFile(p+'/src/build/not-source','excluded');
 const original=await snapshot(p+'/src');const query=await jmake(p,['build','sample:a','sample:b','--plan','--json']);assert.equal(JSON.parse(query.stdout).instances.length,2);assert.equal(await has(p+'/build'),false);
 const built=await jmake(p,['build','sample:a','sample:b','-j','4','--json']);const result=JSON.parse(built.stdout);assert.equal(result.status,'success');assert.equal(result.instances.length,2);assert(built.stderr.includes('"-j1"'));assert(built.stderr.includes('ARCH=um'));await assertSource(p,original);
 const a=p+'/build/sample/profiles/a/kbuild',b=p+'/build/sample/profiles/b/kbuild';assert.equal(await has(a+'/.git'),false);assert.equal(await has(a+'/build'),false);const firstSource=await snapshot(p+'/src');const initial=[await mtime(a+'/sample.ko'),await mtime(a+'/main.o'),await mtime(a+'/sub/value.o')],other=await mtime(b+'/sample.ko');
 const abi=JSON.parse(await readFile(a+'/.jmake-abi.json','utf8'));assert.equal(abi.release,(await readFile(uml+'/include/config/kernel.release','utf8')).trim());assert.equal(abi.arch,'um');assert(abi.modules[0].vermagic.startsWith(abi.release+' '));assert.equal(abi.modules[0].elfMachine,62);
 const noop=await jmake(p,['build','sample:a','sample:b','-j','4','--json']);assert(!/\b(?:CC|LD)\s+\[M\]/.test(noop.stderr),noop.stderr);assert.deepEqual([await mtime(a+'/sample.ko'),await mtime(a+'/main.o'),await mtime(a+'/sub/value.o')],initial);assert.equal(await mtime(b+'/sample.ko'),other);assert.equal((await readFile(p+'/after','utf8')).trim().split('\n').length,4);await record(mode+'-noop',{sourceBefore:original,sourceAfter:firstSource,initialMtimes:initial,noopMtimes:[await mtime(a+'/sample.ko'),await mtime(a+'/main.o'),await mtime(a+'/sub/value.o')],profileBInitial:other,profileBAfter:await mtime(b+'/sample.ko')});
 await delay(20);await writeFile(p+'/src/include/value.h','#define BIAS 4\n');const changed=await snapshot(p+'/src');await jmake(p,['build','sample:a','-j','2','--json']);assert.notEqual(await mtime(a+'/sub/value.o'),initial[2]);assert.equal(await mtime(a+'/main.o'),initial[1]);assert.equal(await mtime(b+'/sample.ko'),other);await assertSource(p,changed);await record(mode+'-header',{before:initial,after:[await mtime(a+'/sample.ko'),await mtime(a+'/main.o'),await mtime(a+'/sub/value.o')],otherProfileBefore:other,otherProfileAfter:await mtime(b+'/sample.ko')});
 await writeFile(p+'/src/sub/added.c','int obsolete_member(void); int obsolete_member(void){return 9;}\n');await utimes(p+'/src/sub/added.c',1,1);
 if(mode==='existing') await writeFile(p+'/src/Kbuild','include $(src)/config/flags.mk\nobj-m += sample.o\nsample-y := main.o sub/value.o sub/added.o\nccflags-y += -I$(src)/include -DVARIANT=$(VARIANT)\n');
 await jmake(p,['build','sample:a','-j','2','--json']);assert.match((await command(['nm',a+'/sample.ko'])).stdout,/obsolete_member/);
 await rm(p+'/src/sub/added.c');if(mode==='existing') await writeFile(p+'/src/Kbuild','include $(src)/config/flags.mk\nobj-m += sample.o\nsample-y := main.o sub/value.o\nccflags-y += -I$(src)/include -DVARIANT=$(VARIANT)\n');
 const finalSource=await snapshot(p+'/src');await jmake(p,['build','sample:a','-j','2','--json']);assert.doesNotMatch((await command(['nm',a+'/sample.ko'])).stdout,/obsolete_member/);assert.equal(await has(a+'/sub/added.c'),false);await assertSource(p,finalSource);
 await record(mode+'-final-source',{expected:finalSource,actual:await snapshot(p+'/src'),copiedStaleMemberExists:await has(a+'/sub/added.c')});
 if(evidence) await copyFile(a+'/Kbuild',path.join(evidence,'observations',mode+'-Kbuild.txt'));
 await preserve(mode+'-uml-a',a+'/sample.ko',a+'/.jmake-abi.json',a+'/Module.symvers');await preserve(mode+'-uml-b',b+'/sample.ko',b+'/.jmake-abi.json',b+'/Module.symvers');
});

test('real prepared host ABI module and generated name/main collision', {timeout:120000,skip:!await has(host+'/Module.symvers')},async t=>{
 const p=await fixture(t,'host');await writeFile(p+'/src/sample.c','#include <linux/module.h>\nstatic int __init sample_init(void){return 0;}\nstatic void __exit sample_exit(void){}\nmodule_init(sample_init);module_exit(sample_exit);MODULE_LICENSE("GPL");MODULE_DESCRIPTION("Jmake actual host headers fixture");\n');
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(host)},sourceDir:'src',files:['sample.c']}));`);const original=await snapshot(p+'/src');await jmake(p,['build','sample','-j','2','--json']);const m=p+'/build/sample/base/kbuild';assert(await has(m+'/_jmake_sample_main.c'));await assertSource(p,original);
 const abi=JSON.parse(await readFile(m+'/.jmake-abi.json','utf8'));assert.equal(abi.release,(await readFile(host+'/include/config/kernel.release','utf8')).trim());assert.equal(abi.arch,'x86_64');assert(abi.modules[0].vermagic.startsWith(abi.release+' '));await preserve('host-7-module',m+'/sample.ko',m+'/.jmake-abi.json',m+'/Module.symvers');
});

test('shared symvers supplies a real exported symbol; omission fails MODPOST and ABI mismatch fails planning',{timeout:120000,skip:!await has(uml+'/Module.symvers')},async t=>{
 const p=await fixture(t,'symbols');await mkdir(p+'/provider');await mkdir(p+'/consumer');
 await writeFile(p+'/provider/provider.c','#include <linux/module.h>\nint jmake_shared(void);int jmake_shared(void){return 9;}EXPORT_SYMBOL_GPL(jmake_shared);MODULE_LICENSE("GPL");\n');
 await writeFile(p+'/consumer/consumer.c','#include <linux/module.h>\nextern int jmake_shared(void);static int __init consumer_init(void){return jmake_shared()<0;}static void __exit consumer_exit(void){}module_init(consumer_init);module_exit(consumer_exit);MODULE_LICENSE("GPL");\n');
 const declaration=good=>`api.target('provider',kernelModule({kernelDir:${JSON.stringify(uml)},sourceDir:'provider',files:['provider.c']}));api.target('consumer',kernelModule({kernelDir:${JSON.stringify(uml)},sourceDir:'consumer',files:['consumer.c'],${good?"symbolDeps:['provider']":"deps:['provider']"}}));`;
 await config(p,declaration(false));const missing=await jmake(p,['build','consumer','-j','4','--json'],1);assert.match(missing.stderr,/jmake_shared.*undefined|undefined.*jmake_shared/);assert.equal(JSON.parse(missing.stdout).instances.find(i=>i.name==='provider').lifecycle,'success');
 await config(p,declaration(true));const success=await jmake(p,['build','consumer','-j','4','--json']);const result=JSON.parse(success.stdout);assert.equal(result.instances.length,2);const provider=result.instances.find(i=>i.name==='provider').artifacts,consumer=result.instances.find(i=>i.name==='consumer').artifacts;assert.match(await readFile(provider.symvers,'utf8'),/jmake_shared/);assert.match((await command(['nm','-u',consumer.ko])).stdout,/jmake_shared/);assert(success.stderr.includes('KBUILD_EXTRA_SYMBOLS='+provider.symvers));await preserve('symbols-provider',provider.ko,provider.abi,provider.symvers);await preserve('symbols-consumer',consumer.ko,consumer.abi,consumer.symvers);
 if(await has(host+'/Module.symvers')) {await config(p,`api.target('provider',kernelModule({kernelDir:${JSON.stringify(host)},sourceDir:'provider',files:['provider.c']}));api.target('consumer',kernelModule({kernelDir:${JSON.stringify(uml)},sourceDir:'consumer',files:['consumer.c'],symbolDeps:['provider']}));`);const mismatch=await jmake(p,['build','consumer','--plan','--json'],1);assert.match(mismatch.stderr,/ABI does not match/);}
});

test('interrupted private Kbuild scratch is discarded rather than certifying a torn object',{timeout:120000,skip:!await has(uml+'/Module.symvers')},async t=>{
 const p=await fixture(t,'recovery');await writeFile(p+'/src/main.c','#include <linux/module.h>\nMODULE_LICENSE("GPL");int jmake_valid(void);int jmake_valid(void){return 5;}\n');await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(uml)},sourceDir:'src',files:['main.c']}));`);await jmake(p,['build','sample','-j','2','--json']);const m=p+'/build/sample/base/kbuild';await writeFile(m+'/main.o','torn');await writeFile(m+'/.jmake-inflight','interrupted\n');await jmake(p,['build','sample','-j','2','--json']);assert.match((await command(['nm',m+'/main.o'])).stdout,/jmake_valid/);
});

test('prepared-kernel, unsafe makeVars, and missing generated sources fail read-only planning',async t=>{
 const p=await fixture(t,'invalid');await config(p,"api.target('bad',kernelModule({kernelDir:'src',files:['missing.c']}));");await jmake(p,['build','bad','--plan','--json'],1);assert.equal(await has(p+'/build'),false);
 if(await has(uml+'/Module.symvers')) {await writeFile(p+'/src/main.c','#include <linux/module.h>\nMODULE_LICENSE("GPL");\n');await config(p,`api.target('bad',kernelModule({kernelDir:${JSON.stringify(uml)},sourceDir:'src',files:['main.c'],makeVars:{M:'/tmp/escape'}}));`);assert.match((await jmake(p,['build','bad','--plan','--json'],1)).stderr,/Reserved or invalid/);assert.equal(await has(p+'/build'),false);}
});

test('actual CLI SIGINT drains paused Kbuild and repairs torn private objects while keeping an independent output',{timeout:120000,skip:!await has(uml+'/Module.symvers')},async t=>{
 const p=await fixture(t,'cancel');await writeFile(p+'/src/main.c','#include <linux/module.h>\nMODULE_LICENSE("GPL");int jmake_cancel_value(void);int jmake_cancel_value(void){return 7;}\n');await writeFile(p+'/source','stable');
 const wrapper=p+'/make-wrapper';await writeFile(wrapper,`#!/bin/sh\nset -eu\nfor arg do case "$arg" in M=*) m=\${arg#M=};; esac; done\nif test -e '${p}/pause'; then echo torn > "$m/main.o"; echo $$ > '${p}/writer'; touch '${p}/started'; sleep 30; fi\nexec /usr/bin/make "$@"\n`);await chmod(wrapper,0o755);
 await config(p,`api.target('sample',kernelModule({kernelDir:${JSON.stringify(uml)},sourceDir:'src',files:['main.c'],make:${JSON.stringify(wrapper)}}));api.target('good',{outputs:['build/good/base/out'],rules:[{inputs:['source'],outputs:['build/good/base/out'],command:['cp','source','build/good/base/out']}]});`);
 await jmake(p,['build','sample','good','-j','4','--json']);const original=await snapshot(p+'/src'),good=p+'/build/good/base/out',stable=await mtime(good);await writeFile(p+'/pause','');
 const argv=[process.execPath,cli,'-P',p,'build','sample','good','-j','4','--json'];const child=spawn(argv[0],argv.slice(1),{cwd:repo,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',c=>stdout+=c);child.stderr.on('data',c=>stderr+=c);const closed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({code,signal})));
 for(let i=0;i<600&&!await has(p+'/started');i++) await delay(10);assert(await has(p+'/started'));const writer=Number(await readFile(p+'/writer','utf8'));child.kill('SIGINT');const result=await closed;if(evidence) await appendFile(path.join(evidence,'commands.jsonl'),JSON.stringify({argv,...result,stdout,stderr})+'\n');assert.equal(result.code,130,stdout+stderr);assert.equal(JSON.parse(stdout).status,'cancelled');assert.equal(await has('/proc/'+writer),false);
 await rm(p+'/pause');await jmake(p,['build','sample','good','-j','4','--json']);assert.match((await command(['nm',p+'/build/sample/base/kbuild/main.o'])).stdout,/jmake_cancel_value/);assert.equal(await mtime(good),stable);await assertSource(p,original);
});
