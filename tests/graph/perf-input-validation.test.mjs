import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
const {validateGraph,prepareGraph,runGraph}=await import(process.env.JMAKE_GRAPH_TEST_MODULE??new URL('../../dist/core/graph.js',import.meta.url).href);

async function fixture(t,count=24){
 const p=await fs.mkdtemp(path.join(tmpdir(),'jmake-input-snapshot-'));t.after(()=>fs.rm(p,{recursive:true,force:true}));await fs.mkdir(path.join(p,'src'));await fs.mkdir(path.join(p,'outside'));await fs.writeFile(path.join(p,'src/shared.h'),'original');await fs.writeFile(path.join(p,'outside/shared.h'),'external');
 const rule=i=>({inputs:['src/shared.h','src/shared.h'],orderOnly:['src/shared.h'],outputs:['build/out-'+i],command:['cp','src/shared.h','build/out-'+i]});
 const rules=Array.from({length:count},(_,i)=>rule(i));const instance={key:'all:',name:'all',profile:null,spec:{},config:{},paths:{projectDir:p,buildRoot:path.join(p,'build')},dependencies:[],outputs:rules.map(r=>r.outputs[0]),artifacts:{},metadata:{},resolved:true};
 return {p,file:path.join(p,'src/shared.h'),plan:{projectDir:p,buildRoot:path.join(p,'build'),rules,instances:[instance],outputs:instance.outputs}};
}
async function patched(method,make,fn){const original=fs[method];fs[method]=make(original);syncBuiltinESMExports();try{return await fn();}finally{fs[method]=original;syncBuiltinESMExports();}}

test('duplicate external references share one inspection, then a fresh inode snapshot check',async t=>{
 const {p,file,plan}=await fixture(t,48);let inputStat=0,inputLstat=0,parentLstat=0;
 await patched('stat',original=>async(...args)=>{if(args[0]===file)inputStat++;return original(...args);},()=>patched('lstat',original=>async(...args)=>{if(args[0]===file)inputLstat++;if(args[0]===path.dirname(file))parentLstat++;return original(...args);},()=>validateGraph(plan)));
 // A concurrent directory metadata update can request the original fresh fallback.
 assert(inputStat>=1&&inputStat<=2,String(inputStat));assert(inputLstat>=2&&inputLstat<=3,String(inputLstat));assert(parentLstat>=2&&parentLstat<=3,String(parentLstat));assert.equal(await fs.access(path.join(p,'build')).then(()=>true,()=>false),false);
});
for(const kind of ['leaf','directory'])test('mid-inspection '+kind+' symlink replacement is rejected',async t=>{
 const {p,file,plan}=await fixture(t);let replaced=false;
 await patched('stat',original=>async(...args)=>{const value=await original(...args);if(args[0]===file&&!replaced){replaced=true;if(kind==='leaf'){await fs.rename(file,file+'.saved');await fs.symlink(path.join(p,'outside/shared.h'),file);}else{await fs.rename(path.join(p,'src'),path.join(p,'src.saved'));await fs.symlink(path.join(p,'outside'),path.join(p,'src'));}}return value;},async()=>{await assert.rejects(validateGraph(plan),/Symbolic-link path is not managed/);});
 assert(replaced);assert.equal(await fs.readFile(path.join(p,'outside/shared.h'),'utf8'),'external');assert.equal(await fs.access(path.join(p,'build')).then(()=>true,()=>false),false);
});
for(const kind of ['edit','directory-restored'])test('snapshot invalidation falls back to fresh checks for a legal '+kind,async t=>{
 const {p,file,plan}=await fixture(t);let changed=false,reads=0;
 await patched('stat',original=>async(...args)=>{const value=await original(...args);if(args[0]===file){reads++;if(!changed){changed=true;await new Promise(resolve=>setTimeout(resolve,5));if(kind==='edit')await fs.writeFile(file,'updated');else{await fs.rename(path.join(p,'src'),path.join(p,'src.saved'));await fs.symlink(path.join(p,'outside'),path.join(p,'src'));await fs.rm(path.join(p,'src'));await fs.rename(path.join(p,'src.saved'),path.join(p,'src'));}}}return value;},()=>validateGraph(plan));
 assert(changed);assert.equal(reads,2);assert.equal(await fs.readFile(file,'utf8'),kind==='edit'?'updated':'original');
});
test('invalidated file type retains the regular-input error and consumer context',async t=>{
 const {file,plan}=await fixture(t);let changed=false;
 await patched('stat',original=>async(...args)=>{const value=await original(...args);if(args[0]===file&&!changed){changed=true;await fs.rm(file);await fs.mkdir(file);}return value;},async()=>{await assert.rejects(validateGraph(plan),error=>error.message===`Missing regular input: ${file} for ${path.join(plan.projectDir,'build/out-0')}`);});assert(changed);
});
test('missing-input failures are not retained by a later inspection',async t=>{
 const {file,plan}=await fixture(t);await fs.rm(file);await assert.rejects(validateGraph(plan),/Missing regular input: .* for .*out-0/);await fs.writeFile(file,'restored');await validateGraph(plan);await fs.rm(file);await fs.symlink('../outside/shared.h',file);await assert.rejects(validateGraph(plan),/Symbolic-link/);
});
test('concurrent inspections in multiple projects do not share validated inputs',async t=>{
 const fixtures=await Promise.all(Array.from({length:4},()=>fixture(t,10))),counts=new Map(fixtures.map(x=>[x.file,0]));
 await patched('stat',original=>async(...args)=>{if(counts.has(args[0]))counts.set(args[0],counts.get(args[0])+1);return original(...args);},()=>Promise.all(fixtures.flatMap(x=>Array.from({length:4},()=>validateGraph(x.plan)))));
 for(const count of counts.values())assert(count>=4&&count<=8,String(count));
});
test('managed outputs remain graph producers when also named as inputs, with groups and cycles intact',async t=>{
 const {p,plan}=await fixture(t,1);const pair={inputs:['src/shared.h'],outputs:['build/a','build/b'],command:['sh','-ec','cp src/shared.h build/a; cp src/shared.h build/b']},end={inputs:['build/a','build/b','src/shared.h','build/a'],outputs:['build/end'],command:['cp','build/b','build/end']};plan.rules=[pair,end];plan.outputs=plan.instances[0].outputs=['build/end'];
 const run=async()=>runGraph(await prepareGraph(plan),{jobs:2});assert.equal((await run()).status,'success');await fs.rm(path.join(p,'build/b'));assert.equal((await run()).status,'success');assert.equal(await fs.readFile(path.join(p,'build/end'),'utf8'),'original');
 const cyclic={...plan,rules:[{...pair,inputs:['build/end']},end]};await assert.rejects(validateGraph(cyclic),/File dependency cycle/);
 await fs.symlink(path.join(p,'src'),path.join(p,'alias'));plan.rules=[{...pair,inputs:['alias/shared.h']},end];await assert.rejects(validateGraph(plan),/Symbolic-link/);
});
test('an output redirected during input inspection is rejected before ownership is written',async t=>{
 const {p,file,plan}=await fixture(t,1);let redirected=false;
 await patched('stat',original=>async(...args)=>{const value=await original(...args);if(args[0]===file&&!redirected){redirected=true;await fs.symlink(path.join(p,'outside/shared.h'),path.join(p,'build/out-0'));}return value;},()=>assert.rejects(prepareGraph(plan),/Symbolic-link/));
 assert(redirected);assert.equal(await fs.readFile(path.join(p,'outside/shared.h'),'utf8'),'external');assert.equal(await fs.access(path.join(p,'build/.jmake/ownership.json')).then(()=>true,()=>false),false);
});
