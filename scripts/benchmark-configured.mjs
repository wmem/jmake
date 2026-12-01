import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {repo,evidence,fixture,execute,writeJSON,readJSON,configure,build,validateOutputs,compareCompile,compareLink,distribution,sha} from './benchmark-lib.mjs';
const root=path.join(evidence,'configured-cold'),jobs=20,rounds=5;
await fs.mkdir(root,{recursive:true});
await configure('-O0');
// Establish both configurations first. These real builds are explicitly untimed
// setup, retained separately, and never counted as measured output-cold rounds.
for(const engine of ['jmake','xmake'])await build(engine,path.join(root,'untimed-setup',engine),jobs);
const results=[];
for(let round=0;round<rounds;round++) {
 const engines=round%2?['xmake','jmake']:['jmake','xmake'],pair={};
 for(const engine of engines) {
  await fs.rm(path.join(fixture,'build',engine),{recursive:true,force:true});
  const directory=path.join(root,`round-${round+1}`,engine),loadBefore=os.loadavg();
  const value=await build(engine,directory,jobs),loadAfter=os.loadavg();
  const outputs=await validateOutputs(engine,directory);pair[engine]={...value,outputs};
  assert.equal(value.compile,141);assert.equal(value.link,24);
  results.push({round:round+1,engine,order:engines.indexOf(engine)+1,ms:value.ms,compile:value.compile,link:value.link,ninjaActions:value.ninjaActions,metadataActions:value.metadataActions,readyActions:value.readyActions,ninjaMs:engine==='jmake'?value.ninjaMs:null,outsideNinjaMs:engine==='jmake'?value.ms-value.ninjaMs:null,passed:outputs.reduce((n,t)=>n+t.result.passed,0),loadBefore,loadAfter});
  console.log(`CONFIGURED OUTPUT COLD round=${round+1} ${engine} ${value.ms.toFixed(1)}ms cc=${value.compile} link=${value.link}`);
 }
 const compile=compareCompile(pair.jmake.actions,pair.xmake.actions),link=compareLink(pair.jmake.actions,pair.xmake.actions);
 await writeJSON(path.join(root,`round-${round+1}`,'comparison.json'),{compile,link});
 assert.equal(compile.equal,true);assert.equal(link.equal,true);
 assert.deepEqual(pair.jmake.outputs.map(({target,result,symbols})=>({target,result,symbols})),pair.xmake.outputs.map(({target,result,symbols})=>({target,result,symbols})));
}
await writeJSON(path.join(evidence,'configured-cold.json'),{status:'success',measurements:true,definition:'Only build/engine removed; Xmake .xmake configuration retained. Jmake persistence lives under build/jmake and is removed with outputs. Both project configurations established in excluded untimed setup.',jobs,rounds,scriptCommit:(await execute('git',['rev-parse','HEAD'],{cwd:repo})).stdout.trim(),scriptSha256:sha(await fs.readFile(new URL(import.meta.url))),frozenCore:await readJSON(path.join(evidence,'frozen-core.json')),results,distributions:Object.fromEntries(['jmake','xmake'].map(engine=>[engine,distribution(results.filter(row=>row.engine===engine).map(row=>row.ms))]))});
await execute('tar',['-czf',path.join(evidence,'configured-cold.tar.gz'),'-C',evidence,path.basename(root)]);
const retained=path.join(evidence,'scratch/configured-cold-raw');await fs.rm(retained,{recursive:true,force:true});await fs.rename(root,retained);
