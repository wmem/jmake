import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,access} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';

const graphModule=new URL('../../dist/core/graph.js',import.meta.url).href;
const program=`
import {mkdir,writeFile,readFile,readdir,rm,symlink} from 'node:fs/promises';
import path from 'node:path';
import {validateGraph,prepareGraph,runGraph,cleanGraph} from ${JSON.stringify(graphModule)};
const p=process.argv[1];await mkdir(p,{recursive:true});await writeFile(path.join(p,'source'),'value');
const instance=(key,output)=>({key,name:key,profile:null,spec:{},config:{},paths:{projectDir:p,buildRoot:path.join(p,'build')},dependencies:[],outputs:[output],artifacts:{primary:output},metadata:{},resolved:true});
const rules=['a','b','c'].map(name=>({inputs:['source','source'],orderOnly:['source'],outputs:['build/'+name],command:['cp','source','build/'+name]}));
const instances=rules.map((r,i)=>instance(String(i)+':',r.outputs[0]));
const plan={projectDir:p,buildRoot:path.join(p,'build'),rules,instances,outputs:instances.flatMap(i=>i.outputs)};
await validateGraph(plan);let readonly=false;try{await readdir(path.join(p,'build'))}catch(e){if(e.code==='ENOENT')readonly=true;else throw e;}
const callbacks=[];const first=await runGraph(await prepareGraph(plan),{jobs:2,onInstanceReady:async key=>callbacks.push(key)});
const second=await runGraph(await prepareGraph(plan),{jobs:2,onInstanceReady:async key=>callbacks.push(key)});
const requests=await readdir(path.join(p,'build/.jmake/requests'));
const ownership=await readFile(path.join(p,'build/.jmake/ownership.json'),'utf8');
const changed={...plan,rules:[{...rules[0],producerKey:'different',command:['cp','--','source','build/a']}],instances:[instance('outside:','build/a')],outputs:['build/a']};
let conflict='';try{await validateGraph(changed)}catch(e){conflict=e.message;}
const historyUnchanged=ownership===await readFile(path.join(p,'build/.jmake/ownership.json'),'utf8');
await rm(path.join(p,'source'));await writeFile(path.join(p,'outside'),'external');await symlink(path.join(p,'outside'),path.join(p,'source'));
let alias='';try{await validateGraph(plan)}catch(e){alias=e.message;}
await rm(path.join(p,'source'));await writeFile(path.join(p,'source'),'value');
await rm(path.join(p,'build/a'));await symlink(path.join(p,'outside'),path.join(p,'build/a'));
let cleanAlias='';try{await cleanGraph(p,'build',['0:'])}catch(e){cleanAlias=e.message;}
process.stdout.write(JSON.stringify({readonly,first:first.status,second:second.status,callbacks:callbacks.length,requests:requests.length,uniqueRequests:new Set(requests).size,historyUnchanged,conflict:conflict.includes('producer conflict'),alias:alias.includes('Symbolic-link'),cleanAlias:cleanAlias.includes('Symbolic-link'),outside:await readFile(path.join(p,'outside'),'utf8')}));
`;
async function execute(t,mode){
 const root=await mkdtemp(path.join(tmpdir(),'jmake-graph-observation-'));t.after(()=>rm(root,{recursive:true,force:true}));const file=path.join(root,'trace.jsonl'),env={...process.env};delete env.JMAKE_TRACE_FILE;
 if(mode==='on')env.JMAKE_TRACE_FILE=file;
 if(mode==='bad-sink'){await mkdir(file);env.JMAKE_TRACE_FILE=file;}
 const result=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['--input-type=module','-e',program,path.join(root,'project')],{env,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('error',reject);child.on('close',code=>resolve({code,stdout,stderr}));});
 assert.equal(result.code,0,result.stderr);const data=JSON.parse(result.stdout);assert.deepEqual(data,{readonly:true,first:'success',second:'success',callbacks:6,requests:2,uniqueRequests:2,historyUnchanged:true,conflict:true,alias:true,cleanAlias:true,outside:'external'});
 assert.doesNotMatch(result.stdout,/jmake\.phase-trace|graph\.inspectGraph/);
 return {file,result};
}
test('graph observation is disabled by default and retains requests, errors and ownership',async t=>{const {file}=await execute(t,'off');assert.equal(await access(file).then(()=>true,()=>false),false);});
test('enabled graph observation aggregates phases and actual path operations off stdout',async t=>{
 const {file}=await execute(t,'on');const records=(await readFile(file,'utf8')).trim().split('\n').map(line=>JSON.parse(line));assert.equal(records.length,1);const trace=records[0];assert.equal(trace.kind,'jmake.phase-trace');
 for(const label of ['graph.inspectGraph','graph.noAliases','graph.safeOutput','graph.noAliases.lstat','graph.safeOutput.lstat','graph.toolIdentity','graph.inspectGraph.visitFiles','graph.claimsFor','graph.checkProducerOwnership','graph.prepareGraph.writeGraph','graph.runGraph'])assert(trace.spans[label]?.calls>0,label);
 assert(trace.counts['graph.noAliases.lstat']>0);assert(trace.counts['graph.safeOutput.lstat']>0);assert(trace.counts['graph.toolIdentity.access']>=trace.counts['graph.toolIdentity.realpath']);
 assert(trace.counts['graph.visitFile.externalCalls']>trace.counts['graph.visitFile.uniqueExternalPerInspection']);assert(trace.counts['graph.producerRecipe.calls']>0);assert(trace.counts['graph.claimsFor.claimPairs']>0);
});
test('an unwritable graph observation sink does not change build or safety results',async t=>{await execute(t,'bad-sink');});
