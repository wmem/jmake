import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir,availableParallelism} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {buildJobs,withBuildJobs,currentBuildJobs} from '../../dist/core/jobs.js';

async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'jmake-jobs-'));t.after(()=>rm(root,{recursive:true,force:true}));
 for(const key of ['JMAKE_JOBS','JMAKE_CTEST_JOBS']){const previous=process.env[key];delete process.env[key];t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});}
 return root;
}
test('构建并行度使用可用 CPU，按显式请求、局部配置、进程环境、工程 .env 选择',async t=>{
 const root=await fixture(t);process.env.JMAKE_CTEST_JOBS='not-a-number';
 assert.equal(await buildJobs(root),availableParallelism());
 await writeFile(root+'/.env','export JMAKE_JOBS="7"\nJMAKE_JOBS_SENTINEL=not-exported\n');
 const sentinel=process.env.JMAKE_JOBS_SENTINEL;
 assert.equal(await buildJobs(root),7);assert.equal(process.env.JMAKE_JOBS_SENTINEL,sentinel);
 process.env.JMAKE_JOBS='5';assert.equal(await buildJobs(root),5);assert.equal(await buildJobs(root,3),3);
 assert.equal(await withBuildJobs(2,()=>buildJobs(root,3)),2);assert.equal(currentBuildJobs(),undefined);
 delete process.env.JMAKE_JOBS;await writeFile(root+'/.env','JMAKE_JOBS=6\n');assert.equal(await buildJobs(root),6);
 const values=await Promise.all([2,4].map(jobs=>withBuildJobs(jobs,async()=>{await new Promise(resolve=>setTimeout(resolve,10));return buildJobs(root);})));assert.deepEqual(values,[2,4]);
});
test('非法并行度不回退，高优先级有效值不读取低优先级 .env',async t=>{
 const root=await fixture(t);
 for(const value of ['', '0','-1','1.5','abc','Infinity','1e2','9007199254740992']){
  process.env.JMAKE_JOBS=value;await assert.rejects(buildJobs(root),/JMAKE_JOBS.*正安全整数/);
  delete process.env.JMAKE_JOBS;await writeFile(root+'/.env','JMAKE_JOBS="'+value+'"\n');await assert.rejects(buildJobs(root),/\.env.*JMAKE_JOBS.*正安全整数/);
 }
 for(const value of [0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'4',null])await assert.rejects(buildJobs(root,value),/jobs must be a positive safe integer/);
 await rm(root+'/.env');await mkdir(root+'/.env');await assert.rejects(buildJobs(root),/无法读取工程并行度配置/);
 assert.equal(await buildJobs(root,2),2);process.env.JMAKE_JOBS='3';assert.equal(await buildJobs(root),3);
});
test('实际 CLI 的 Ninja 使用所选工程 .env，环境和 -j 依次覆盖',async t=>{
 const root=await fixture(t),trace=root+'/trace.jsonl',cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
 await writeFile(root+'/jmake.js',`export default ({target})=>target('sample',{outputs:['build/out'],rules:[{outputs:['build/out'],command:[process.execPath,'-e',"require('fs').mkdirSync('build',{recursive:true});require('fs').writeFileSync('build/out','ok')"]}]});`);
 await writeFile(root+'/.env','JMAKE_JOBS=3\n');
 for(const [args,env,expected]of [[[],{},3],[[],{JMAKE_JOBS:'2'},2],[['-j4'],{JMAKE_JOBS:'invalid'},4],[['--jobs=5'],{},5]]){
  await writeFile(trace,'');const result=spawnSync(process.execPath,[cli,'-P',root,'build','sample',...args,'--json'],{cwd:tmpdir(),env:{...process.env,JMAKE_TRACE_FILE:trace,...env},encoding:'utf8'});
  assert.equal(result.status,0,result.stdout+result.stderr);
  const records=(await readFile(trace,'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(records.find(record=>record.metrics['graph.runGraph.lastShape']).metrics['graph.runGraph.lastShape'].jobs,expected);
 }
});
