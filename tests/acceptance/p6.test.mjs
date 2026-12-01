import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=path.resolve(import.meta.dirname,'../..');
const manifest=JSON.parse(await fs.readFile(path.join(root,'examples/performance/cmlib-core/manifest.json'),'utf8'));

test('P6 representative source snapshot retains all selected real targets and exact original bytes',async()=>{
 assert.equal(manifest.sources.cmlib.commit,'fc509b73302a752b094e80d2ff5166f183cbf29d');
 assert.equal(manifest.targets.length,24);
 assert.equal(manifest.targets.reduce((n,target)=>n+target.files.length+3,0),141);
 const inputs=new Set(manifest.files.map(file=>'vendor/'+file.file));
 for(const target of manifest.targets){for(const file of target.files)assert.ok(inputs.has(file),`${target.name}: ${file}`);if(target.linkerScript)assert.ok(inputs.has(target.linkerScript))}
 for(const file of manifest.files) {
  const bytes=await fs.readFile(path.join(root,'examples/performance/cmlib-core/vendor',file.file));
  assert.equal(bytes.length,file.bytes,file.file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256,file.file);
 }
});

test('P6 real-tool scenario smoke verifies equivalent work and 83 original cases per engine',async()=>{
 const report=JSON.parse(await fs.readFile(path.join(root,'evidence/g5-performance/scenario-smoke.json'),'utf8'));
 assert.equal(report.measurements,false);
 for(const engine of ['jmake','xmake']) {
  for(const [scenario,compile,link]of [['cold',141,24],['noop',0,0],['single-source',1,1],['public-header',60,24],['flags',141,24]]) {
   const result=report.results.find(row=>row.engine===engine&&row.scenario===scenario);
   assert.ok(result,`${engine}/${scenario}`);assert.equal(result.compile,compile);assert.equal(result.link,link);assert.equal(result.passed,83);assert.equal(result.targets,24);
  }
 }
});
