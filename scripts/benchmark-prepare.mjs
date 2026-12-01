import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {repo,evidence,fixture,frozen,sample,manifest,sha,execute,environment,writeJSON,configure,build,validateOutputs,compareCompile,compareLink} from './benchmark-lib.mjs';

const args=new Set(process.argv.slice(2));
await fs.mkdir(path.join(evidence,'scratch'),{recursive:true});
await fs.mkdir(path.join(evidence,'smoke'),{recursive:true});
if(!args.has('--reuse-runtime')) {
 let tar,details;
 if(args.has('--frozen')) {
  tar=path.join(evidence,'frozen-core.tar.gz');
  const record=JSON.parse(await fs.readFile(path.join(evidence,'frozen-core.json'),'utf8'));
  assert.equal(sha(await fs.readFile(tar)),record.sha256,'Frozen tarball identity');
 } else {
  await execute('npm',['run','build'],{cwd:repo,log:path.join(evidence,'smoke/core-build.json')});
  const packDir=path.join(evidence,'scratch/pack');await fs.mkdir(packDir,{recursive:true});
  const packed=await execute('npm',['pack','--json','--pack-destination',packDir],{cwd:repo,log:path.join(evidence,'smoke/core-pack.json')});
  details=JSON.parse(packed.stdout)[0];tar=path.join(packDir,details.filename);
  await fs.copyFile(tar,path.join(evidence,'frozen-core.tar.gz'));
 }
 const runtime=path.join(evidence,'scratch/runtime');await fs.mkdir(runtime,{recursive:true});
 await fs.writeFile(path.join(runtime,'package.json'),JSON.stringify({name:'frozen-benchmark-runtime',version:'1.0.0',private:true,type:'module'}));
 await execute('npm',['install','--ignore-scripts','--no-audit','--no-fund',tar],{cwd:runtime,log:path.join(evidence,'smoke/core-install.json')});
 if(details) {
  const git=await execute('git',['rev-parse','HEAD'],{cwd:repo});
  await writeJSON(path.join(evidence,'frozen-core.json'),{sourceCommit:git.stdout.trim(),filename:details.filename,sha256:sha(await fs.readFile(tar)),integrity:details.integrity,files:details.files.map(file=>file.path),runtime:frozen});
 }
}
await fs.rm(fixture,{recursive:true,force:true});await fs.mkdir(fixture,{recursive:true});
for(const entry of manifest.files) {
 const bytes=await fs.readFile(path.join(sample,'vendor',entry.file));assert.equal(sha(bytes),entry.sha256,`Snapshot hash ${entry.file}`);
}
await fs.cp(path.join(sample,'vendor'),path.join(fixture,'vendor'),{recursive:true});
await fs.writeFile(path.join(fixture,'package.json'),JSON.stringify({private:true,type:'module'}));
for(const target of manifest.targets) {
 const dir=path.join(fixture,'generated',target.suite);await fs.mkdir(dir,{recursive:true});
 await fs.copyFile(path.join(sample,'main.c'),path.join(dir,'main.c'));
 await fs.writeFile(path.join(dir,'registry.c'),`#include <cautest/cautest.h>\nCAUTEST_SUITE_DECLARE(${target.suite});\nCAUTEST_REGISTRY(benchmark_registry, CAUTEST_SUITE_REF(${target.suite}));\n`);
}
await fs.mkdir(path.join(fixture,'bin'),{recursive:true});
const realGcc=(await execute('sh',['-c','command -v gcc'],{cwd:repo})).stdout.trim(),realNinja=(await execute('sh',['-c','command -v ninja'],{cwd:repo})).stdout.trim();
await execute(realGcc,['-std=c11','-O2','-Wall','-Wextra',`-DREAL_GCC=${JSON.stringify(await fs.realpath(realGcc))}`,`-DREAL_NINJA=${JSON.stringify(await fs.realpath(realNinja))}`,path.join(sample,'instrument.c'),'-o',path.join(fixture,'bin/gcc')]);
await fs.copyFile(path.join(fixture,'bin/gcc'),path.join(fixture,'bin/ninja'));
const tools={};for(const [name,program,args]of [['gcc',realGcc,['--version']],['ninja',realNinja,['--version']],['xmake','xmake',['--version']],['node',process.execPath,['--version']]])tools[name]=(await execute(program,args)).stdout;
await writeJSON(path.join(evidence,'toolchain.json'),{tools,compiler:await fs.realpath(realGcc),ninja:await fs.realpath(realNinja),node:process.execPath,ccache:'Disabled: Xmake build.ccache=false; CCACHE_DISABLE=1/SCCACHE_DISABLE=1; native instrumentation execs absolute real GCC',cpu:(await execute('sh',['-c','nproc; taskset -pc $$'])).stdout,environment:Object.fromEntries(['PATH','CCACHE_DISABLE','SCCACHE_DISABLE','XMAKE_ROOT','LC_ALL','TERM'].map(key=>[key,environment()[key]])),removedEnvironment:['CC','CXX','AR','LD','CFLAGS','CXXFLAGS','CPPFLAGS','LDFLAGS'],snapshotFiles:manifest.files.length,targets:manifest.targets.length,originalLibraryTUs:18,componentCompileActions:manifest.targets.reduce((n,target)=>n+target.files.length+3,0)});
await configure('-O0');
const smoke={};
for(const engine of ['jmake','xmake']) {
 console.log(`Functional smoke (excluded from measurements): ${engine}`);
 smoke[engine]=await build(engine,path.join(evidence,'smoke',engine),2);
 smoke[engine].outputs=await validateOutputs(engine,path.join(evidence,'smoke'));
}
const comparison=compareCompile(smoke.jmake.actions,smoke.xmake.actions);
await writeJSON(path.join(evidence,'smoke/argv-comparison.json'),comparison);
assert.equal(comparison.equal,true,'Executed semantic compile argv differ; inspect smoke/argv-comparison.json');
const links=compareLink(smoke.jmake.actions,smoke.xmake.actions);await writeJSON(path.join(evidence,'smoke/link-comparison.json'),links);assert.equal(links.equal,true,'Executed semantic link argv differ');
assert.deepEqual(smoke.jmake.outputs.map(({target,result,symbols})=>({target,result,symbols})),smoke.xmake.outputs.map(({target,result,symbols})=>({target,result,symbols})));
const summaries=Object.fromEntries(Object.entries(smoke).map(([engine,value])=>[engine,{compile:value.compile,link:value.link,queries:value.query,passed:value.outputs.reduce((n,t)=>n+t.result.passed,0),targets:value.outputs.length}]));
await writeJSON(path.join(evidence,'smoke/summary.json'),{status:'ready-for-quiet-window',measurements:false,smokeJobs:2,measurementJobs:20,summaries});
console.log(JSON.stringify(summaries,null,2));
