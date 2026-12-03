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
