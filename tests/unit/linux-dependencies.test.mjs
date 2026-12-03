import {test} from 'node:test';
import path from 'node:path';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,stat,rm,utimes} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {trackCommandInputs} from '../../dist/modules/linux/dependencies.js';
const run=promisify(execFile);
const time=async file=>String((await stat(file,{bigint:true})).mtimeNs);
for(const absolute of [false,true])test(`Kbuild 文件依赖保留 Make 语义：${absolute?'旧内核绝对目标':'相对子目录目标'}、带空格路径与响应文件`,async t=>{
 const p=await mkdtemp('/tmp/jmake-command-deps-');t.after(()=>rm(p,{recursive:true,force:true}));
 const root=p+'/module',kernel=p+'/kernel',cwd=absolute?kernel:root;
 await mkdir(root+'/sub',{recursive:true});await mkdir(kernel);
 const output=root+'/sub/object.o',record=root+'/sub/.object.o.cmd',target=absolute?output:'sub/object.o';
 const compiler=cwd+'/compile #1.sh',script=cwd+'/link script.lds';
 await writeFile(compiler,'compiler');await writeFile(script,'linker');
 await writeFile(cwd+'/nested.rsp',"--script='link script.lds'");await writeFile(cwd+'/flags file.rsp','@nested.rsp');
 await writeFile(root+'/input','payload');await writeFile(output,'payload');
 await utimes(root+'/input',1,1);await utimes(compiler,1,1);await utimes(script,1,1);await utimes(cwd+'/nested.rsp',1,1);await utimes(cwd+'/flags file.rsp',1,1);
 // 跟踪过程不得执行保存的命令；命令中的 make/shell 文本只作为数据读取。
 await writeFile(record,`${absolute?'cmd':'savedcmd'}_${target} := /bin/sh 'compile $(pound)1.sh' @'flags file.rsp' -o ${target} $(shell touch ${p}/executed)\n`);
 await trackCommandInputs(root,kernel,process.env);
 await assert.rejects(stat(p+'/executed'),{code:'ENOENT'});
 let text=await readFile(record,'utf8');assert(text.includes('compile\\ \\#1.sh'));assert(text.includes('link\\ script.lds'));assert(text.includes('nested.rsp'));
 // 交给真实 Make 验证追加依赖生效，且不改变原有 $< 的含义。
 const safe=text.replace(`$(shell touch ${p}/executed)`,'');await writeFile(record,safe);
 await writeFile(root+'/Makefile',`.DEFAULT_GOAL := all\npound := \\#\nall: ${target}\n${target}: input\n\tcp $< $@\n-include sub/.object.o.cmd\n`);
 const before=await time(output);await run('make',['--no-print-directory'],{cwd:root});assert.equal(await time(output),before);
 await writeFile(script,'changed linker');await run('make',['--no-print-directory'],{cwd:root});assert.notEqual(await time(output),before);assert.equal(await readFile(output,'utf8'),'payload');
 const prior=await time(record);await trackCommandInputs(root,kernel,process.env);assert.equal(await time(record),prior);
});

test('请求符号按完整目标/Profile 匹配，默认实例不会污染其他 Profile',async t=>{
 const {kernelModule}=await import('../../dist/modules/linux/index.js');
 const p=await mkdtemp('/tmp/jmake-linux-parameters-');t.after(()=>rm(p,{recursive:true,force:true}));
 for(const [file,text]of Object.entries({'Makefile':'# fixture','.config':'CONFIG_UML=y\nCONFIG_MODULES=y\n','include/config/kernel.release':'unit','include/config/auto.conf':'','include/generated/autoconf.h':'','Module.symvers':'','module.c':'int module;'})){await mkdir(p+'/'+file.substring(0,file.lastIndexOf('/')+1),{recursive:true});await writeFile(p+'/'+file,text);}
 const spec=kernelModule({defaultProfile:'release',files:['module.c'],profiles:{release:{},debug:{}}});
 const extraSymbolsByTarget={'module':['default.symvers'],'module:debug':['debug.symvers'],'module:':['base.symvers']};
 for(const [profile,expected,absent]of [['release','default.symvers','debug.symvers'],['debug','debug.symvers','default.symvers'],[null,'base.symvers','default.symvers']]){
  const result=await spec.resolve({name:'module',profile,spec,parameters:{linux:{kernelDir:p,extraSymbols:['runtime.symvers'],extraSymbolsByTarget}},paths:{projectDir:p,buildRoot:p+'/build',targetDir:p+'/build/module/'+(profile??'base')}});
  const inputs=result.rules.at(-1).inputs;assert(inputs.includes(p+'/'+expected));assert(inputs.includes(p+'/runtime.symvers'));assert(!inputs.includes(p+'/'+absent));
 }
});

test('Linux 请求变体隔离全部受管输出，重复解析稳定且非法名称在写入前拒绝',async t=>{
 const {kernelModule}=await import('../../dist/modules/linux/index.js');
 const p=await mkdtemp('/tmp/jmake-linux-variants-');t.after(()=>rm(p,{recursive:true,force:true}));
 for(const [file,text]of Object.entries({'Makefile':'# fixture','.config':'CONFIG_UML=y\nCONFIG_MODULES=y\n','include/config/kernel.release':'unit','include/config/auto.conf':'','include/generated/autoconf.h':'','Module.symvers':'','module.c':'int module;'})){await mkdir(path.dirname(p+'/'+file),{recursive:true});await writeFile(p+'/'+file,text);}
 const spec=kernelModule({files:['module.c'],profiles:{debug:{},release:{}}});
 const context=variant=>({name:'module',profile:null,spec,parameters:{linux:{kernelDir:p,...(variant===undefined?{}:{variant})}},paths:{projectDir:p,buildRoot:p+'/build',targetDir:p+'/build/module/base'}});
 const a=await spec.resolve(context('ctest.first')),again=await spec.resolve(context('ctest.first')),b=await spec.resolve(context('ctest.second')),plain=await spec.resolve(context(undefined));
 assert.deepEqual(a,again);assert(a.rules.flatMap(r=>r.outputs).every(f=>f.includes('/variants/ctest.first/')));assert(b.rules.flatMap(r=>r.outputs).every(f=>f.includes('/variants/ctest.second/')));
 const debug=await spec.resolve({...context('ctest.first'),profile:'debug',paths:{...context('ctest.first').paths,targetDir:p+'/build/module/profiles/debug'}});const release=await spec.resolve({...context('ctest.first'),profile:'release',paths:{...context('ctest.first').paths,targetDir:p+'/build/module/profiles/release'}});assert.notEqual(debug.artifacts.ko,release.artifacts.ko);assert(debug.artifacts.ko.includes('/profiles/debug/'));assert(release.artifacts.ko.includes('/profiles/release/'));
 assert(!plain.outputs.some(f=>f.includes('/variants/')));assert.equal(a.metadata.linux.kernelDir,b.metadata.linux.kernelDir);assert.notEqual(a.artifacts.ko,b.artifacts.ko);
 for(const variant of ['',null,7,'../escape','a/b','.','..','with space','x'.repeat(161)])await assert.rejects(spec.resolve(context(variant)),/variant/);
 await assert.rejects(stat(p+'/build'),{code:'ENOENT'});
});

async function legacyModuleFixture(t,options={}){
 const {kernelModule}=await import('../../dist/modules/linux/index.js'),{Registry}=await import('../../dist/core/registry.js'),{prepareGraph}=await import('../../dist/core/graph.js');
 const p=await mkdtemp('/tmp/jmake-linux-producer-');t.after(()=>rm(p,{recursive:true,force:true}));
 for(const [file,text]of Object.entries({'Makefile':'# fixture','.config':'CONFIG_UML=y\nCONFIG_MODULES=y\n','include/config/kernel.release':'unit','include/config/auto.conf':'','include/generated/autoconf.h':'','Module.symvers':'','module.c':'int module;','entry.Makefile':'# module fixture','old.symvers':''})){await mkdir(path.dirname(p+'/'+file),{recursive:true});await writeFile(p+'/'+file,text);}
 const plan=async(revision,refs=['provider'],overrides={})=>{
  const registry=new Registry(p,{default({target}){
   target('provider',kernelModule({kernelDir:p,files:['module.c'],defines:{REVISION:revision},...options,...overrides}));
   target('consumer',kernelModule({kernelDir:p,files:['module.c'],symbolDeps:['provider']}));
  }},async()=>{});await registry.configure();return registry.resolve(await registry.select(refs));
 };
 const original=await plan(1,['consumer']);
 // 模拟旧版本：没有 Target 身份，仅用配方指纹登记；生成真实计划，不执行伪内核的 Kbuild。
 await prepareGraph({...original,rules:original.rules.map(({producerKey,...rule})=>rule)});
 for(const rule of original.rules.filter(rule=>rule.command.includes('--manifest')))await run(rule.command[0],rule.command.slice(1),{cwd:p});
 const ownership=p+'/build/.jmake/ownership.json',manifest=p+'/build/provider/base/linux-plan.json';
 return {p,plan,ownership,manifest,oldOwnership:await readFile(ownership,'utf8'),oldManifest:await readFile(manifest,'utf8')};
}

test('旧 Linux 配方身份由保存计划核对后升级，查询不写入，消费者引用不阻止独立更新',async t=>{
 const {prepareGraph,validateGraph}=await import('../../dist/core/graph.js'),f=await legacyModuleFixture(t),next=await f.plan(2);
 await validateGraph(next);assert.equal(await readFile(f.ownership,'utf8'),f.oldOwnership);assert.equal(await readFile(f.manifest,'utf8'),f.oldManifest);
 await prepareGraph(next);
 const owners=JSON.parse(await readFile(f.ownership,'utf8')),prior=JSON.parse(f.oldOwnership);
 assert.match(owners.producerKeys[f.manifest],/^target:provider:/);assert.notEqual(owners.producerRecipes[f.manifest],prior.producerRecipes[f.manifest]);assert.deepEqual(owners.outputs[f.manifest],['provider:','consumer:']);
 const consumerManifest=f.p+'/build/consumer/base/linux-plan.json';assert.equal(owners.producerKeys[consumerManifest],prior.producerKeys[consumerManifest]);
 // 已登记稳定身份后不再依赖旧计划；损坏的计划仍可正常重新生成。
 await writeFile(f.manifest,'invalid saved manifest');await validateGraph(await f.plan(3));
});

test('旧 Linux 构建边可核对环境及输入列表变化，保留后续增量依赖',async t=>{
 const {prepareGraph,validateGraph}=await import('../../dist/core/graph.js'),f=await legacyModuleFixture(t);
 await writeFile(f.p+'/extra.c','int extra;');await writeFile(f.p+'/extra.symvers','');
 const next=await f.plan(2,['provider'],{files:['module.c','extra.c'],extraSymbols:['extra.symvers'],env:{REPRO_ENV:'2'}});
 await validateGraph(next);assert.equal(await readFile(f.ownership,'utf8'),f.oldOwnership);await prepareGraph(next);
 const owners=JSON.parse(await readFile(f.ownership,'utf8')),prior=JSON.parse(f.oldOwnership),ko=f.p+'/build/provider/base/kbuild/provider.ko';
 assert.match(owners.producerKeys[ko],/^target:provider:/);assert.notEqual(owners.producerRecipes[ko],prior.producerRecipes[ko]);assert.deepEqual(owners.outputs[ko],['provider:','consumer:']);
});

test('旧 Makefile 模式按保存的入口、外部符号表和环境核对后升级',async t=>{
 const {prepareGraph}=await import('../../dist/core/graph.js'),f=await legacyModuleFixture(t,{files:undefined,makefile:'entry.Makefile',extraSymbols:['old.symvers'],env:{REPRO_ENV:'old'}});
 const old=JSON.parse(f.oldManifest);assert(old.makeArgs.some(arg=>arg.includes('old.symvers')));
 await writeFile(f.p+'/new.Makefile','# changed entry');const next=await f.plan(2,['provider'],{makefile:'new.Makefile',extraSymbols:[],env:{REPRO_ENV:'new'}});await prepareGraph(next);
 const owners=JSON.parse(await readFile(f.ownership,'utf8')),ko=f.p+'/build/provider/base/kbuild/provider.ko';assert.match(owners.producerKeys[ko],/^target:provider:/);assert.deepEqual(owners.outputs[ko],['provider:','consumer:']);
});

test('旧 Linux 身份升级拒绝缺失、篡改、其他实例计划和已有稳定生产者，失败不写状态',async t=>{
 const {prepareGraph,validateGraph}=await import('../../dist/core/graph.js'),f=await legacyModuleFixture(t),next=await f.plan(2),previous=JSON.parse(f.oldManifest);
 const variants=[undefined,'invalid JSON',JSON.stringify({...previous,targetDir:f.p+'/build/other/base'}),JSON.stringify({...previous,moduleDir:f.p+'/elsewhere'}),JSON.stringify({...previous,outputs:[f.p+'/build/other.ko']}),JSON.stringify({...previous,makefileText:previous.makefileText+'# tampered\n'})];
 for(const text of variants){
  if(text===undefined)await rm(f.manifest);else await writeFile(f.manifest,text);
  for(const check of [validateGraph,prepareGraph]){await assert.rejects(check(next),/Managed output producer conflict/);assert.equal(await readFile(f.ownership,'utf8'),f.oldOwnership);}
 }
 await writeFile(f.manifest,f.oldManifest);const foreign=JSON.parse(f.oldOwnership);foreign.producerKeys[f.manifest]='target:other:stable';const foreignText=JSON.stringify(foreign);await writeFile(f.ownership,foreignText);
 for(const check of [validateGraph,prepareGraph]){await assert.rejects(check(next),/Managed output producer conflict/);assert.equal(await readFile(f.ownership,'utf8'),foreignText);}
});
