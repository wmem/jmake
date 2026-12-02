// Non-author probes for Graph request-local inspection and explicit DTC composition.
// Run after the owner has built the selected runtime; no product source is edited.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'../..'),phase=process.argv[2]??'optimized';
assert.match(phase,/^[a-z0-9-]+$/);
const evidence=path.join(root,'evidence/perf-p0-p1/regression-docs',phase+'-independent');await fs.mkdir(evidence,{recursive:true});
const records=[];
async function fixture(name,source,files){const dir=await fs.mkdtemp(path.join(evidence,name+'-'));await fs.writeFile(path.join(dir,'package.json'),'{"type":"module"}');await fs.writeFile(path.join(dir,'jmake.js'),source);for(const [file,bytes]of Object.entries(files)){await fs.mkdir(path.dirname(path.join(dir,file)),{recursive:true});await fs.writeFile(path.join(dir,file),bytes)}return dir;}
function run(cli,dir,args,code=0){const result=spawnSync(process.execPath,[cli,'-P',dir,...args],{encoding:'utf8',maxBuffer:16*1024*1024});records.push({program:process.execPath,args:[cli,'-P',dir,...args],cwd:dir,code:result.status,signal:result.signal,stdout:result.stdout,stderr:result.stderr});assert.equal(result.status,code,result.stdout+'\n'+result.stderr);return JSON.parse(result.stdout);}
const graphSource=`import fs from 'node:fs/promises';
export default ({target,task})=>{
 for(const name of ['a','b','c'])target(name,{outputs:['build/'+name],artifacts:{primary:'build/'+name},rules:[{inputs:Array(7).fill('deep/source'),orderOnly:['deep/source'],outputs:['build/'+name],command:['cp','deep/source','build/'+name]}]});
 task('sequence',async ctx=>{
  const inspect=async names=>{try{const result=await ctx.build(names);return {status:result.status,instances:result.instances.map(i=>i.name),artifacts:result.instances.map(i=>Object.keys(i.artifacts))}}catch(error){return {status:error.result?.status,message:error.message,instances:error.result?.instances?.map(i=>i.name),artifacts:error.result?.instances?.map(i=>Object.keys(i.artifacts))}}};
  const first=await inspect(['a']);await fs.rm(new URL('./deep/source',import.meta.url));
  const missing=await inspect(['b','c']);const bAbsent=await fs.access(new URL('./build/b',import.meta.url)).then(()=>false,()=>true);
  await fs.writeFile(new URL('./deep/source',import.meta.url),'second');const repaired=await inspect(['b']);
  await fs.rm(new URL('./deep/source',import.meta.url));await fs.symlink('../outside',new URL('./deep/source',import.meta.url));const alias=await inspect(['c']);
  await fs.rm(new URL('./deep/source',import.meta.url));await fs.writeFile(new URL('./deep/source',import.meta.url),'third');const final=await inspect(['c']);
  return {first,missing,bAbsent,repaired,alias,final,bytes:await fs.readFile(new URL('./build/c',import.meta.url),'utf8')};
 });
};`;
try{
 const graph=[];
 for(const [name,cli]of [['observed',path.join(root,'.cache/observed-runtime/bin/jmake.mjs')],['current',path.join(root,'bin/jmake.mjs')]]){
  const dir=await fixture('graph-'+name,graphSource,{'deep/source':'first',outside:'OUTSIDE'}),result=run(cli,dir,['sequence','--json']);
  for(const key of ['first','repaired','final'])assert.equal(result[key].status,'success',key);
  assert.equal(result.missing.status,'failed');assert.deepEqual(result.missing.instances,['b','c']);assert.match(result.missing.message,/Missing regular input:.*deep\/source.*build\/b/);assert.equal(result.bAbsent,true);
  assert.equal(result.alias.status,'failed');assert.deepEqual(result.alias.instances,['c']);assert.match(result.alias.message,/Symbolic-link path is not managed/);assert.equal(result.bytes,'third');
  for(const failed of [result.missing,result.alias])assert(failed.artifacts.every(roles=>roles.length===0),'failed request must not expose stale roles');
  graph.push({name,result});
 }
 const native=[];
 for(const preserve of [false,true]){
  const cli=path.join(root,'bin/jmake.mjs'),source="export default({target})=>target('p',{outputs:['build/a','build/b'],artifacts:{primary:'build/b'},rules:[{inputs:['input','writer.mjs'],outputs:['build/a','build/b'],preserveOnFailure:"+preserve+",command:[process.execPath,'writer.mjs'],description:'NATIVE_RETRY_CHECK'}]});";
  const dir=await fixture('native-recovery-'+preserve,source,{input:'payload',outside:'OUTSIDE','writer.mjs':"import fs from 'node:fs';fs.writeFileSync('started','yes');for(const name of ['a','b'])fs.writeFileSync('build/'+name,fs.readFileSync('input'));"});
  const first=run(cli,dir,['build','p','--json','-j','2']);assert.equal(first.status,'success');await fs.rm(path.join(dir,'started'));
  const state=path.join(dir,'build/.jmake'),specs=await fs.readdir(path.join(state,'spec'));assert.equal(specs.length,1);const spec=path.join(state,'spec',specs[0]),id=specs[0].split('-')[0];
  await fs.rename(path.join(dir,'build/b'),path.join(dir,'saved-b'));await fs.symlink(path.join(dir,'outside'),path.join(dir,'build/b'));
  const program=path.join(root,'dist/jmake-runner'),args=['--edge',state,spec,id],bad=spawnSync(program,args,{cwd:dir,encoding:'utf8'});records.push({program,args,cwd:dir,code:bad.status,signal:bad.signal,stdout:bad.stdout,stderr:bad.stderr});assert.equal(bad.status,65,bad.stderr);assert.match(bad.stderr,/unsafe output destination/);await assert.rejects(fs.access(path.join(dir,'started')));assert.equal(await fs.readFile(path.join(dir,'outside'),'utf8'),'OUTSIDE');
  const pending=await fs.readdir(path.join(state,'pending'));assert.equal(pending.length,1,'unsafe attempt must retain recovery responsibility');
  await fs.rm(path.join(dir,'build/b'));await fs.rename(path.join(dir,'saved-b'),path.join(dir,'build/b'));
  const repaired=run(cli,dir,['build','p','--json','-j','2']);assert.equal(repaired.status,'success');assert.equal(await fs.readFile(path.join(dir,'started'),'utf8'),'yes','next ordinary CLI request must really execute after recovery');assert.equal(await fs.readFile(path.join(dir,'build/b'),'utf8'),'payload');assert.deepEqual(await fs.readdir(path.join(state,'pending')),[]);native.push({preserve,first:first.status,unsafeExit:bad.status,pendingAfterRefusal:pending.length,nextCLI:repaired.status,writerActuallyRetried:true,outsideUnchanged:true});
 }
 const source=`import fs from 'node:fs';const config={data:'data.mjs',metadata:false,inputs:['count'],tpl:[{files:['value.tpl'],out:'build/value.txt'}]};
 export default async({task,use,target})=>{const dtc=await use('@jmake/dtc');task('prepare',async ctx=>{const p=await dtc.prepareDTC(config,{projectDir:ctx.paths.projectDir});return {tree:p.generation.tree,content:p.generation.files[0].content,outputs:p.rules[0].outputs,preparedOutputs:p.generation.outputs}});task('legacy',async ctx=>{await dtc.dtcRules(config,{projectDir:ctx.paths.projectDir});return {count:Number(fs.readFileSync(new URL('./count',import.meta.url),'utf8'))}});target('generated',{async resolve(ctx){const p=await dtc.prepareDTC(config,{projectDir:ctx.paths.projectDir});return {outputs:p.generation.outputs,artifacts:{primary:p.generation.outputs[0]},rules:p.rules}}});};`;
 const dir=await fixture('dtc-composition',source,{'count':'0','data.mjs':`import fs from 'node:fs';const file=new URL('./count',import.meta.url),value=Number(fs.readFileSync(file,'utf8'))+1;fs.writeFileSync(file,String(value));export default {node:{enable:true,match:'*.tpl',value}};`,'value.tpl':'{{ value }}'}),cli=path.join(root,'bin/jmake.mjs');
 const prepared=[];
 for(const expected of [1,2]){const result=run(cli,dir,['prepare','--json']);assert.equal(result.tree.node.value,expected);assert.equal(result.content,String(expected));assert.deepEqual(result.outputs,result.preparedOutputs);await assert.rejects(fs.access(path.join(dir,'build/value.txt')));prepared.push(result);}
 assert.equal(run(cli,dir,['legacy','--json']).count,3,'legacy dtcRules must evaluate afresh');
 const built=run(cli,dir,['build','generated','--json','-j','2']);assert.equal(built.status,'success');assert.equal(await fs.readFile(path.join(dir,'count'),'utf8'),'5','one preparation plus a fresh execution worker');assert.equal(await fs.readFile(path.join(dir,'build/value.txt'),'utf8'),'5');
 await fs.writeFile(path.join(dir,'data.mjs'),`throw Error('INDEPENDENT_FRESH_DATA_FAILURE');`);
 const failed=run(cli,dir,['build','generated','--json','-j','2'],1);assert.equal(failed.status,'failed');assert.equal(failed.instances.length,1);assert(failed.instances.every(i=>Object.keys(i.artifacts).length===0));assert.equal(await fs.readFile(path.join(dir,'build/value.txt'),'utf8'),'5');
 await fs.writeFile(path.join(evidence,'result.json'),JSON.stringify({status:'PASS',graph,native,dtc:{prepared,legacyFresh:true,workerCount:5,executionBytes:'5',failedCurrentRequestEmptyRoles:true,oldBytesPreserved:true}},null,2)+'\n');console.log('Independent Graph/DTC probes PASS');
}catch(error){process.exitCode=1;await fs.writeFile(path.join(evidence,'failure.json'),JSON.stringify({status:'FAIL',error:error.stack},null,2)+'\n');console.error(error.stack)}finally{await fs.writeFile(path.join(evidence,'commands.json'),JSON.stringify(records,null,2)+'\n')}
