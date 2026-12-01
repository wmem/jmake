import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {repo,evidence,fixture,frozen,sample,manifest,sha,execute,environment,writeJSON,readJSON,configure,build,validateOutputs,compareCompile,compareLink,distribution} from './benchmark-lib.mjs';

const args=process.argv.slice(2),smoke=args.includes('--smoke');
const option=(name,fallback)=>args.includes(name)?Number(args[args.indexOf(name)+1]):fallback;
const rounds=option('--rounds',smoke?1:5),jobs=option('--jobs',smoke?2:20);
assert.ok(Number.isInteger(rounds)&&rounds>0);assert.ok(Number.isInteger(jobs)&&jobs>0);
if(!smoke&&rounds<5)throw new Error('Formal measurements require at least five rounds');
const root=path.join(evidence,smoke?'scenario-smoke':'runs');
await fs.mkdir(root,{recursive:true});
const changedSource='vendor/cmlib/src/cmlib/core/algorithm/cm_crc.c',changedHeader='vendor/cmlib/src/include/cm_def.h';
const originals=new Map();for(const file of [changedSource,changedHeader])originals.set(file,await fs.readFile(path.join(sample,file)));
const results=[],states=[];
for(let round=0;round<rounds;round++) {
 for(const [file,bytes] of originals)await fs.writeFile(path.join(fixture,file),bytes);
 await configure('-O0');
 const engines=round%2?['xmake','jmake']:['jmake','xmake'];
 let objectMaps={};
 for(const scenario of ['cold','noop','single-source','public-header','flags']) {
  if(scenario==='single-source'||scenario==='public-header') {
   const file=scenario==='single-source'?changedSource:changedHeader;
   await fs.writeFile(path.join(fixture,file),Buffer.concat([originals.get(file),Buffer.from(`\n/* benchmark ${scenario} round ${round+1}: semantic source unchanged */\n`)]));
  }
  if(scenario==='flags')await configure('-O2');
  const pair={};
  for(const engine of engines) {
   if(scenario==='cold') {
    await fs.rm(path.join(fixture,'build',engine),{recursive:true,force:true});
    if(engine==='xmake')await fs.rm(path.join(fixture,'.xmake'),{recursive:true,force:true});
   }
   const directory=path.join(root,`round-${round+1}`,scenario,engine);
   const state={round:round+1,scenario,engine,loadBefore:os.loadavg(),time:new Date().toISOString()};
   const value=await build(engine,directory,jobs);
   state.loadAfter=os.loadavg();states.push(state);
   const outputs=await validateOutputs(engine,directory);
   pair[engine]={...value,outputs};
   results.push({round:round+1,scenario,engine,order:engines.indexOf(engine)+1,ms:value.ms,ninjaMs:engine==='jmake'?value.ninjaMs:null,outsideNinjaMs:engine==='jmake'?value.ms-value.ninjaMs:null,compile:value.compile,link:value.link,ninjaActions:value.ninjaActions,metadataActions:value.metadataActions,readyActions:value.readyActions,probeCompile:value['probe-compile'],compilerQueries:value.query,ninja:value.ninja,passed:outputs.reduce((n,target)=>n+target.result.passed,0),targets:outputs.length});
   console.log(`${smoke?'SMOKE EXCLUDED':'MEASURE'} round=${round+1} ${scenario} ${engine}: ${value.ms.toFixed(1)}ms cc=${value.compile} link=${value.link}`);
  }
  const compiled=compareCompile(pair.jmake.actions,pair.xmake.actions);
  const linked=compareLink(pair.jmake.actions,pair.xmake.actions,objectMaps);objectMaps=linked.objectMaps;
  await writeJSON(path.join(root,`round-${round+1}`,scenario,'comparison.json'),{compile:compiled,link:linked});
  assert.equal(compiled.equal,true,`Compile argv differ at ${round}/${scenario}`);
  assert.equal(linked.equal,true,`Link argv differ at ${round}/${scenario}`);
  assert.deepEqual(pair.jmake.outputs.map(({target,result,symbols})=>({target,result,symbols})),pair.xmake.outputs.map(({target,result,symbols})=>({target,result,symbols})),`Runtime/symbol differences at ${scenario}`);
  if(scenario==='noop')for(const engine of engines){assert.equal(pair[engine].compile,0);assert.equal(pair[engine].link,0)}
  if(scenario==='single-source')for(const engine of engines){assert.equal(pair[engine].compile,1);assert.equal(pair[engine].link,1)}
  if(scenario==='cold'||scenario==='flags')for(const engine of engines){assert.equal(pair[engine].compile,manifest.targets.reduce((n,t)=>n+t.files.length+3,0));assert.equal(pair[engine].link,24)}
 }
 await writeJSON(path.join(root,'partial.json'),{smoke,jobs,results,states});
}
const queries=[];
// These are separately labelled diagnostic requests, never part of build times.
for(const mode of ['--plan','--generate'])for(let round=0;round<rounds;round++) {
 const args=[frozen,'build',mode,'--json'];if(mode==='--generate')args.push('--output',path.join(fixture,'export.ninja'));
 const run=await execute(process.execPath,args,{log:path.join(root,`query-${mode.slice(2)}-${round+1}.json`)});
 queries.push({mode,round:round+1,ms:run.ms});
}
const summary={status:'success',measurements:!smoke,jobs,rounds,sourceCommit:manifest.sources.cmlib.commit,frozenCore:await readJSON(path.join(evidence,'frozen-core.json')),scriptCommit:(await execute('git',['rev-parse','HEAD'],{cwd:repo})).stdout.trim(),scriptHashes:Object.fromEntries(await Promise.all(['benchmark.mjs','benchmark-lib.mjs','benchmark-prepare.mjs'].map(async file=>[file,sha(await fs.readFile(path.join(repo,'scripts',file)))]))),results,states,distributions:Object.fromEntries(['cold','noop','single-source','public-header','flags'].map(scenario=>[scenario,Object.fromEntries(['jmake','xmake'].map(engine=>[engine,distribution(results.filter(r=>r.scenario===scenario&&r.engine===engine).map(r=>r.ms))]))])),queries,queryDistributions:Object.fromEntries(['--plan','--generate'].map(mode=>[mode,distribution(queries.filter(q=>q.mode===mode).map(q=>q.ms))]))};
await writeJSON(path.join(evidence,smoke?'scenario-smoke.json':'results.json'),summary);
// Keep exact argv/process/ELF evidence compact, with a directly readable summary.
const archive=path.join(evidence,smoke?'scenario-smoke.tar.gz':'runs.tar.gz');
await execute('tar',['-czf',archive+'.tmp','-C',evidence,path.basename(root)]);
await fs.rename(archive+'.tmp',archive);
const retained=path.join(evidence,'scratch',path.basename(root)+'-raw');
await fs.rm(retained,{recursive:true,force:true});await fs.rename(root,retained);
