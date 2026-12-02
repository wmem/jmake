import {test} from 'node:test';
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
