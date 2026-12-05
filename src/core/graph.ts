import { access, lstat, mkdir, readFile, realpath, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {BigIntStats,Stats} from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import {buildJobs} from './jobs.js';
import { setTimeout as delay } from 'node:timers/promises';
import type { Plan, Rule, GraphOptions, PreparedGraph, GraphResult, EdgeResult } from './types.js';
import { beginTrace, traceCount, traceMetric, traceEnabled } from './trace.js';
import { withGraphLock, runLockedCommand, runnerPath, abortError, waitForLockedCommandIdle } from './lock.js';
import {legacyProducers} from './producer.js';

type Edge={id:string; rule:Rule; inputs:string[]; outputs:string[]; orderOnly:string[]; depfile:string; command:string[]; cwd:string; spec:string; generation:string; dependencies:string[]};
type Owned={version:1; projectDir:string; buildRoot:string; outputs:Record<string,string[]>; producerKeys?:Record<string,string>; producerRecipes?:Record<string,string>};
type Graph=PreparedGraph & {edges:Edge[]; ownerFile:string; root:string};
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,24);
const exists=async(p:string)=>{try {await access(p);return true;}catch{return false;}};
const inside=(root:string,p:string)=>p.startsWith(root+path.sep);
const POLICY_SENTINEL='@jmake-edge-policy-v1';
const ninja=(s:string)=>s.replaceAll('$',()=> '$$').replaceAll(' ','$ ').replaceAll(':','$:');
const shell=(s:string)=>"'"+s.replaceAll("'","'\\''")+"'";
const commandLine=(args:string[])=>args.map(shell).join(' ').replaceAll('$',()=> '$$');
function legal(s:string) {if(/[\0\r\n]/.test(s)) throw Error(`Unsupported NUL/newline in path or argument: ${JSON.stringify(s)}`);return s;}
async function atomic(file:string,data:string|Buffer) {const temp=file+'.'+randomUUID()+'.tmp';await writeFile(temp,data,{mode:0o600});await rename(temp,file);}
type InspectionSnapshot={nodes:Map<string,BigIntStats>;incomplete:boolean};
async function noAliases(p:string,snapshot?:InspectionSnapshot) {
 const endTrace=beginTrace('graph.noAliases');try {
 let part=path.parse(p).root;
 for(const name of p.slice(part.length).split(path.sep)) {
  part=path.join(part,name);let node:Stats|BigIntStats|undefined=snapshot?.nodes.get(part);
  if(node)traceCount('graph.noAliases.snapshotHits');
  else {
   traceCount('graph.noAliases.lstat');const endLstat=beginTrace('graph.noAliases.lstat');
   try {node=snapshot?await lstat(part,{bigint:true}):await lstat(part);}
   catch(e:any){if(e.code==='ENOENT') {traceCount('graph.noAliases.missing');if(snapshot)snapshot.incomplete=true;return;}throw e;}
   finally{endLstat();}
  }
  if(node.isSymbolicLink())throw Error(`Symbolic-link path is not managed: ${part}`);
  if(snapshot&&!snapshot.nodes.has(part))snapshot.nodes.set(part,node as BigIntStats);
 }
 }finally{endTrace();}
}
// This snapshot belongs to one read-only inspectGraph invocation. Recovery,
// output validation, state creation and native execution never consume it.
async function recheckInspection(snapshot:InspectionSnapshot,inputs:Map<string,Edge|undefined>) {
 const endTrace=beginTrace('graph.inspectGraph.recheckInputs');try {
  let changed=snapshot.incomplete;
  for(const [file,before] of snapshot.nodes) {
   traceCount('graph.inspectGraph.recheckLstat');const endLstat=beginTrace('graph.inspectGraph.recheckLstat');
   let current:BigIntStats;
   try {current=await lstat(file,{bigint:true});}catch {changed=true;continue;}finally{endLstat();}
   if(current.isSymbolicLink())throw Error(`Symbolic-link path is not managed: ${file}`);
   if(before.dev!==current.dev||before.ino!==current.ino||before.mode!==current.mode||before.ctimeNs!==current.ctimeNs)changed=true;
  }
  if(changed) {
   // Legitimate edits are allowed. Re-run the original fresh checks in first
   // encounter order, retaining the corresponding consumer's error context.
   traceCount('graph.inspectGraph.snapshotFallbacks');
   for(const [file,consumer] of inputs) {
    await noAliases(file);traceCount('graph.inspectGraph.fallbackStat');const current=await stat(file).catch(()=>undefined);
    if(!current?.isFile())throw Error(`Missing regular input: ${file}${consumer?' for '+consumer.outputs.join(', '):''}`);
   }
  }
 }finally{endTrace();}
}
async function safeOutput(root:string,state:string,p:string) {
 const endTrace=beginTrace('graph.safeOutput');try {
 if(!path.isAbsolute(p)||path.normalize(p)!==p||!inside(root,p)||p===state||inside(state,p)) throw Error(`Output outside managed build root: ${p}`);
 await noAliases(p);traceCount('graph.safeOutput.lstat');const endLstat=beginTrace('graph.safeOutput.lstat');try {const st=await lstat(p).catch(()=>undefined);if(st&&!st.isFile()) throw Error(`Output must be a regular file: ${p}`);}finally{endLstat();}
 }finally{endTrace();}
}
async function ownership(file:string,projectDir:string,buildRoot:string):Promise<Owned> {
 const endTrace=beginTrace('graph.ownership');try {
 try {const data=JSON.parse(await readFile(file,'utf8'));if(data.version!==1||data.projectDir!==projectDir||data.buildRoot!==buildRoot) throw Error('Ownership root mismatch');return data;}
 catch(e:any) {if(e.code==='ENOENT') return {version:1,projectDir,buildRoot,outputs:{}};throw e;}
 }finally{endTrace();}
}
function claimsFor(plan:Plan,producer:Map<string,Edge>,project:string,edges:Edge[]) {
 const endTrace=beginTrace('graph.claimsFor');try {
 const claims=new Map<string,Set<string>>();
 const claim=(file:string,key:string)=>{traceCount('graph.claimsFor.claimPairs');const refs=claims.get(file)??new Set<string>();refs.add(key);claims.set(file,refs)};
 for(const instance of plan.instances){
  const visited=new Set<string>();
  const visit=(output:string)=>{traceCount('graph.claimsFor.visits');const edge=producer.get(output);if(!edge)return;if(visited.has(edge.id)){traceCount('graph.claimsFor.visitedHits');return;}visited.add(edge.id);for(const file of [...edge.outputs,...(edge.depfile?[edge.depfile]:[])])claim(file,instance.key);for(const input of [...edge.inputs,...edge.orderOnly])visit(input)};
  for(const output of instance.outputs)visit(pathOf(project,output));
 }
 if(!plan.instances.length)for(const edge of edges)for(const output of [...edge.outputs,...(edge.depfile?[edge.depfile]:[])])claim(output,'managed');
 traceCount('graph.claimsFor.claimedPaths',claims.size);return claims;
 }finally{endTrace();}
}
function producerRecipe(edge:Edge):string {
 traceCount('graph.producerRecipe.calls');traceCount('graph.producerRecipe.inputEntries',edge.inputs.length);
 return 'recipe:'+digest({command:edge.command,inputs:[...new Set(edge.inputs)].sort(),cwd:edge.cwd,env:Object.entries(edge.rule.env??{}).sort(([a],[b])=>a.localeCompare(b)),depfile:edge.depfile});
}
async function legacyProducerRecipe(edge:Edge,project:string):Promise<string|undefined> {
 const previous=await legacyProducers.get(edge.rule)?.();if(!previous)return;
 // 历史配方必须属于同一个输出组，不能借另一个产物的记录取得所有权。
 const outputs=previous.outputs.map(file=>pathOf(project,file));
 if(JSON.stringify(outputs.sort())!==JSON.stringify([...edge.outputs].sort()))return;
 const cwd=pathOf(project,previous.cwd??project),env=previous.env??{};
 const command=[await toolIdentity(previous.command[0],cwd,env),...previous.command.slice(1)];
 return producerRecipe({...edge,rule:previous,command,cwd,inputs:(previous.inputs??[]).map(file=>pathOf(project,file)),depfile:previous.depfile?pathOf(project,previous.depfile):''});
}
async function checkProducerOwnership(owners:Owned,edges:Edge[],claims:Map<string,Set<string>>,project:string) {
 const endTrace=beginTrace('graph.checkProducerOwnership');try {
 for(const edge of edges){
  traceCount('graph.checkProducerOwnership.edges');const recipe=producerRecipe(edge),key=edge.rule.producerKey??recipe;let legacyRecipe:Promise<string|undefined>|undefined;
  for(const output of [...edge.outputs,...(edge.depfile?[edge.depfile]:[])]){
   traceCount('graph.checkProducerOwnership.paths');const previous=owners.producerKeys?.[output];
   if(previous===undefined&&(owners.outputs[output]??[]).some(owner=>!claims.get(output)?.has(owner)))throw Error(`Historical managed producer is unknown: ${output}; clean its owners or request them together before replacement`);
   const previousRecipe=owners.producerRecipes?.[output]??(previous?.startsWith('recipe:')?previous:undefined);
   if(previous!==undefined&&previous!==key&&previousRecipe!==recipe){
    const outside=(owners.outputs[output]??[]).filter(owner=>!claims.get(output)?.has(owner));
    if(outside.length){
     // 只允许缺少逻辑身份的旧配方升级，已有的不同稳定生产者不能通过迁移接管。
     if(edge.rule.producerKey&&previous.startsWith('recipe:')&&previous===previousRecipe&&previous===await (legacyRecipe??=legacyProducerRecipe(edge,project)))continue;
     throw Error(`Managed output producer conflict: ${output}; referenced by ${outside.join(', ')}`);
    }
   }
  }
 }
 }finally{endTrace();}
}
async function invalidate(state:string,id:string,outputs:string[]) {
 const dir=path.join(state,'invalidated');await noAliases(dir);await mkdir(dir,{recursive:true});
 const file=path.join(dir,id);await noAliases(file);const old=(await readFile(file,'utf8').catch(e=>{if(e.code==='ENOENT')return '0';throw e;})).trim();
 if(!/^\d+$/.test(old)) throw Error(`Invalid generation for edge ${id}`);
 await atomic(file,String(BigInt(old)+1n)+'\n');
 // Previously exported immutable graphs must also retry a restored old/future mtime.
 // Remove only this output group's Ninja command receipts, preserving independent edges.
 const log=path.join(state,'.ninja_log');await noAliases(log);
 const previous=await readFile(log,'utf8').catch(e=>{if(e.code==='ENOENT')return undefined;throw e;});
 if(previous!==undefined) {const names=new Set(outputs);const filtered=previous.split('\n').filter(line=>!names.has(line.split('\t')[3])).join('\n');if(filtered!==previous) await atomic(log,filtered);}
}
async function recover(state:string,root:string):Promise<Set<string>> {
 const endTrace=beginTrace('graph.recover');try {
 const changed=new Set<string>(),dir=path.join(state,'pending');await noAliases(dir);await mkdir(dir,{recursive:true});
 for(const id of await readdir(dir)) {
  traceCount('graph.recover.pendingRecords');
  if(!/^[a-f0-9]{24}$/.test(id)) throw Error(`Invalid pending record ${id}`);
  const pending=path.join(dir,id),backup=path.join(state,'backups',id);await noAliases(pending);await noAliases(backup);
  const fields=(await readFile(pending,'utf8')).split('\0');const n=Number(fields[0]);
  if(!Number.isInteger(n)||n<1||n>fields.length-2) throw Error(`Invalid pending outputs ${id}`);
  const outputs=fields.slice(1,n+1),depfile=fields[n+1],envCount=Number(fields[n+3]),policyIndex=n+4+envCount;
  const preserve=Number.isInteger(envCount)&&envCount>=0&&fields[policyIndex]===POLICY_SENTINEL&&fields[policyIndex+1]==='preserve';
  for(const output of [...outputs,...(depfile?[depfile]:[])]) await safeOutput(root,state,output);
  if(preserve) {
   const code=await runLockedCommand([runnerPath,'--restore',state,pending,id,root]);
   if(code!==0) throw Error(`Cannot restore protected output group ${id} (exit ${code})`);
  }else for(const output of outputs) await rm(output,{force:true});
  if(depfile&&!outputs.includes(depfile)) await rm(depfile,{force:true});
  await invalidate(state,id,outputs);changed.add(id);
  await rm(path.join(state,'confirmed',id),{force:true});await rm(pending);
  // Backups remain intact until pending is gone, so interrupted restoration is repeatable.
  await noAliases(backup);await rm(backup,{force:true,recursive:true});
 }
 return changed;
 }finally{endTrace();}
}
function pathOf(project:string,p:string) {traceCount('graph.pathOf.calls');const result=legal(path.resolve(project,legal(p)));if(/[|\t]/.test(result)) throw Error(`Unsupported Ninja path: ${result}`);return result;}
async function toolIdentity(command:string,cwd:string,env:Record<string,string>) {
 const endTrace=beginTrace('graph.toolIdentity');try {
 const search=command.includes('/')?[path.resolve(cwd,command)]:(env.PATH??process.env.PATH??'').split(path.delimiter).map(d=>path.resolve(cwd,d,command));
 for(const candidate of search) {traceCount('graph.toolIdentity.candidates');try {traceCount('graph.toolIdentity.access');await access(candidate,1);traceCount('graph.toolIdentity.realpath');return await realpath(candidate);}catch{traceCount('graph.toolIdentity.rejectedCandidates');}}
 throw Error(`Executable not found: ${command} (cwd ${cwd})`);
 }finally{endTrace();}
}
async function inspectGraph(plan:Plan) {
 const endTrace=beginTrace('graph.inspectGraph');try {
  const project=await realpath(plan.projectDir),root=pathOf(project,plan.buildRoot),state=path.join(root,'.jmake');
  if(root===project||inside(root,project)) throw Error('Build root must not contain the project root');
  await noAliases(root);await noAliases(state);
  const producer=new Map<string,Edge>();const all:Edge[]=[];
  const endRules=beginTrace('graph.inspectGraph.rules');try {
  for(const rule of plan.rules) {
   traceCount('graph.inspectGraph.rules');
   if(rule.preserveOnFailure!==undefined&&typeof rule.preserveOnFailure!=='boolean') throw Error('preserveOnFailure must be boolean');
   if(rule.producerKey!==undefined&&(typeof rule.producerKey!=='string'||!rule.producerKey))throw Error('Rule producerKey must be a nonempty string');
   if(!rule.outputs?.length||!rule.command?.length||rule.command.some(s=>typeof s!=='string'||s.includes('\0'))) throw Error('Rule requires outputs and a nonempty argv');
   const outputs=rule.outputs.map(p=>pathOf(project,p));
   if(new Set(outputs).size!==outputs.length) throw Error(`Duplicate output in rule: ${outputs[0]}`);
   for(const output of outputs) await safeOutput(root,state,output);
   const cwd=pathOf(project,rule.cwd??project);traceCount('graph.inspectGraph.cwdStat');if(!(await stat(cwd)).isDirectory()) throw Error(`Invalid cwd ${cwd}`);
   const tool=await toolIdentity(rule.command[0],cwd,rule.env??{});
   const edge:Edge={id:digest([...outputs].sort()),rule,outputs,inputs:(rule.inputs??[]).map(p=>pathOf(project,p)),orderOnly:(rule.orderOnly??[]).map(p=>pathOf(project,p)),depfile:rule.depfile?pathOf(project,rule.depfile):'',command:[tool,...rule.command.slice(1)],cwd,spec:'',generation:'',dependencies:[]};
   if(edge.depfile) await safeOutput(root,state,edge.depfile);
   for(const output of outputs) {if(producer.has(output)) throw Error(`Duplicate producer: ${output}`);producer.set(output,edge);}all.push(edge);
  }
  }finally{endRules();}
  const observedExternal=traceEnabled?new Set<string>():undefined;
  const externalInputs=new Map<string,Edge|undefined>(),snapshot:InspectionSnapshot={nodes:new Map(),incomplete:false};
  const selected=new Set<Edge>(),visiting=new Set<Edge>();
  async function visitFile(file:string,consumer?:Edge) {
   traceCount('graph.visitFile.calls');const source=producer.get(file);
   if(source) {if(visiting.has(source)) throw Error(`File dependency cycle: ${file}`);if(selected.has(source)) {traceCount('graph.visitFile.selectedHits');return;}
    visiting.add(source);for(const p of [...source.inputs,...source.orderOnly]) await visitFile(p,source);visiting.delete(source);selected.add(source);
   } else {
    traceCount('graph.visitFile.externalCalls');observedExternal?.add(file);
    if(externalInputs.has(file)){traceCount('graph.visitFile.externalHits');return;}
    await noAliases(file,snapshot);traceCount('graph.visitFile.stat');const s=await stat(file).catch(()=>undefined);
    if(!s?.isFile())throw Error(`Missing regular input: ${file}${consumer?' for '+consumer.outputs.join(', '):''}`);
    externalInputs.set(file,consumer);
   }
  }
  const goals=[...new Set([...plan.outputs,...plan.instances.flatMap(i=>i.outputs)].map(p=>pathOf(project,p)))];
  const endVisits=beginTrace('graph.inspectGraph.visitFiles');try {for(const output of goals) await visitFile(output);}finally{endVisits();if(observedExternal)traceCount('graph.visitFile.uniqueExternalPerInspection',observedExternal.size);}
  const edges=[...selected];
  for(const edge of edges) edge.dependencies=[...new Set([...edge.inputs,...edge.orderOnly].map(p=>producer.get(p)?.id).filter((p):p is string=>!!p))];
  const pools=new Map<string,number>();
  for(const edge of edges) {
   for(const [key,value] of Object.entries(edge.rule.env??{})) if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||typeof value!=='string'||value.includes('\0')) throw Error(`Invalid environment ${key}`);
   if(edge.rule.description) legal(edge.rule.description);
   const pool=edge.rule.pool;if(typeof pool==='object') {if(!/^[\w.-]+$/.test(pool.name)||!Number.isInteger(pool.depth)||pool.depth<1) throw Error('Invalid pool');const old=pools.get(pool.name);if(old&&old!==pool.depth) throw Error(`Pool depth conflict: ${pool.name}`);pools.set(pool.name,pool.depth);}
  }
  for(const edge of edges) if(typeof edge.rule.pool==='string'&&edge.rule.pool!=='console'&&!pools.has(edge.rule.pool)) throw Error(`Unknown pool ${edge.rule.pool}`);
  const instanceMap=new Map(plan.instances.map(i=>[i.key,i]));if(instanceMap.size!==plan.instances.length) throw Error('Duplicate instance key');
  const seen=new Set<string>(),active=new Set<string>();
  const visitInstance=(key:string)=>{if(active.has(key)) throw Error(`Instance dependency cycle: ${key}`);if(seen.has(key)) return;const instance=instanceMap.get(key);if(!instance) throw Error(`Unknown instance dependency ${key}`);active.add(key);for(const dependency of instance.dependencies) visitInstance(dependency);active.delete(key);seen.add(key);};
  for(const instance of plan.instances) visitInstance(instance.key);
  const endArtifacts=beginTrace('graph.inspectGraph.artifactReachability');try {
  for(const instance of plan.instances) {
   traceCount('graph.artifactReachability.instances');const reachable=new Set<string>(),walked=new Set<string>();
   const visit=(output:string)=>{traceCount('graph.artifactReachability.visits');const edge=producer.get(output);if(!edge)return;if(walked.has(edge.id)){traceCount('graph.artifactReachability.visitedHits');return;}walked.add(edge.id);for(const file of edge.outputs) reachable.add(file);for(const input of [...edge.inputs,...edge.orderOnly]) visit(input);};
   for(const output of instance.outputs) visit(pathOf(project,output));
   for(const [role,artifact] of Object.entries(instance.artifacts)) if(!reachable.has(pathOf(project,artifact))) throw Error(`Artifact ${instance.key}.${role} is not a reachable managed output: ${artifact}`);
  }
  }finally{endArtifacts();}
  await recheckInspection(snapshot,externalInputs);
  traceCount('graph.inspectGraph.selectedEdges',edges.length);traceMetric('graph.inspectGraph.lastShape',{rules:plan.rules.length,edges:edges.length,goals:goals.length,instances:plan.instances.length});
  return {project,root,state,producer,edges,goals,pools};
 }finally{endTrace();}
}
/** Perform the same planning checks without writing or invoking lifecycle callbacks. */
export async function validateGraph(plan:Plan):Promise<void> {
 const endTrace=beginTrace('graph.validateGraph');try {
 const project=await realpath(plan.projectDir),pending=path.join(pathOf(project,plan.buildRoot),'.jmake','pending');
 await noAliases(pending);if(await exists(pending)&&(await readdir(pending)).length) throw Error('Interrupted outputs are pending recovery; run build or clean before querying this graph');
 const graph=await inspectGraph(plan);
 const owners=await ownership(path.join(graph.state,'ownership.json'),graph.project,graph.root);
 await checkProducerOwnership(owners,graph.edges,claimsFor(plan,graph.producer,graph.project,graph.edges),graph.project);
 }finally{endTrace();}
}
/** Recover before before/resolve scans; callers may already hold the reentrant lock. */
export async function recoverGraph(projectDir:string,buildRoot:string,signal?:AbortSignal):Promise<void> {
 const endTrace=beginTrace('graph.recoverGraph');try {
 return await withGraphLock(projectDir,buildRoot,async()=>{
  await waitForLockedCommandIdle();
  const project=await realpath(projectDir),root=pathOf(project,buildRoot),state=path.join(root,'.jmake');await noAliases(root);await noAliases(state);
  if(signal?.aborted) throw abortError();
  if(await exists(state)) await recover(state,root);
 },signal);
 }finally{endTrace();}
}
export async function prepareGraph(plan:Plan,options:GraphOptions={}):Promise<PreparedGraph> {
 const endTrace=beginTrace('graph.prepareGraph');try {
 return await withGraphLock(plan.projectDir,plan.buildRoot,async()=>{
  if(options.signal?.aborted) throw abortError();
  await waitForLockedCommandIdle();
  const project=await realpath(plan.projectDir),root=pathOf(project,plan.buildRoot),state=path.join(root,'.jmake');
  await noAliases(root);await mkdir(state,{recursive:true});await noAliases(state);
  for(const dir of ['pending','confirmed','spec','requests','backups','invalidated']) await mkdir(path.join(state,dir),{recursive:true});
  await recover(state,root);await rm(path.join(state,'cancel'),{force:true});
  const {producer,edges,goals,pools}=await inspectGraph(plan);
  // Read-only input snapshots never authorize a later write. Recheck every
  // selected output/depfile after inspection and before persisting ownership.
  const endOutputs=beginTrace('graph.prepareGraph.recheckOutputs');try {
   for(const edge of edges)for(const output of [...edge.outputs,...(edge.depfile?[edge.depfile]:[])]){traceCount('graph.prepareGraph.freshOutputChecks');await safeOutput(root,state,output);}
  }finally{endOutputs();}
  const ownerFile=path.join(state,'ownership.json'),endOwnership=beginTrace('graph.prepareGraph.ownership');try {
  const owners=await ownership(ownerFile,project,root);
  const claims=claimsFor(plan,producer,project,edges);await checkProducerOwnership(owners,edges,claims,project);
  // Historical ownership remains until clean; a live other owner cannot silently
  // switch logical producer merely because its Profile is absent from this request.
  for(const [output,keys] of claims){const refs=owners.outputs[output]??=[];for(const key of keys)if(!refs.includes(key))refs.push(key)}
  owners.producerKeys??={};owners.producerRecipes??={};
  for(const edge of edges)for(const output of [...edge.outputs,...(edge.depfile?[edge.depfile]:[])]){
   const recipe=producerRecipe(edge),prior=owners.producerKeys[output];
   owners.producerKeys[output]=edge.rule.producerKey??(owners.producerRecipes[output]===recipe?prior:undefined)??recipe;
   owners.producerRecipes[output]=recipe;
  }
  await atomic(ownerFile,JSON.stringify(owners,null,2)+'\n');
  }finally{endOwnership();}
  const endWrite=beginTrace('graph.prepareGraph.writeGraph');try {
  const lines=['# Generated by Jmake. File graph only; no JavaScript lifecycle.',`builddir = ${ninja(state)}`,''];
  for(const [name,depth] of pools) lines.push(`pool ${name}`,`  depth = ${depth}`);
  lines.push('build __jmake_always: phony');
  for(const edge of edges) {
   traceCount('graph.prepareGraph.writeEdges');for(const output of [...edge.outputs,...(edge.depfile?[edge.depfile]:[])]) await mkdir(path.dirname(output),{recursive:true});
   const env=Object.entries(edge.rule.env??{}).map(([k,v])=>{if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)||v.includes('\0')) throw Error(`Invalid environment ${k}`);return k+'='+v;});
   const generationFile=path.join(state,'invalidated',edge.id);await noAliases(generationFile);if(!await exists(generationFile)) await atomic(generationFile,'0\n');
   const generation=(await readFile(generationFile,'utf8')).trim();edge.generation=generation;if(!/^\d+$/.test(generation))throw Error(`Invalid generation for edge ${edge.id}`);
   const fields=[String(edge.outputs.length),...edge.outputs,edge.depfile,edge.cwd,String(env.length),...env,POLICY_SENTINEL,edge.rule.preserveOnFailure?'preserve':'discard',generation,...edge.command];
   // The ordinary input list belongs to this edge's command identity even when argv omits it.
   const identity=digest({fields,inputs:edge.inputs});edge.spec=path.join(state,'spec',edge.id+'-'+identity);
   if(!await exists(edge.spec)) {traceCount('graph.prepareGraph.createdSpecs');await atomic(edge.spec,fields.join('\0')+'\0');}else traceCount('graph.prepareGraph.existingSpecs');
   const name='edge_'+edge.id;
   lines.push(`rule ${name}`,`  command = ${commandLine([runnerPath,'--edge',state,edge.spec,edge.id])}`);
   if(edge.rule.description) lines.push(`  description = ${legal(edge.rule.description).replaceAll('$',()=> '$$')}`);
   if(edge.depfile) lines.push('  deps = msvc',`  msvc_deps_prefix = JMAKE_DEP_${edge.id}:`);
   if(edge.rule.restat) lines.push('  restat = 1');
   const pool=edge.rule.pool;if(pool) {const poolName=typeof pool==='string'?pool:pool.name;if(poolName!=='console'&&!pools.has(poolName)) throw Error(`Unknown pool ${poolName}`);lines.push('  pool = '+poolName);}
   lines.push(`build ${edge.outputs.map(ninja).join(' ')}: ${name}${edge.inputs.length?' '+edge.inputs.map(ninja).join(' '):''} | ${ninja(edge.command[0])} ${ninja(generationFile)}${edge.rule.always?' __jmake_always':''}${edge.orderOnly.length?' || '+edge.orderOnly.map(ninja).join(' '):''}`,'');
  }
  if(goals.length) lines.push('default '+goals.map(ninja).join(' '));
  const ninjaFile=path.join(state,'build-'+digest(lines)+'.ninja');await atomic(ninjaFile,lines.join('\n')+'\n');
  traceMetric('graph.prepareGraph.lastShape',{edges:edges.length,ninjaLines:lines.length,instances:plan.instances.length});
  return {plan,ninjaFile,stateDir:state,edges,ownerFile,root} as Graph;
  }finally{endWrite();}
 },options.signal);
 }finally{endTrace();}
}

export async function runGraph(prepared:PreparedGraph,options:GraphOptions={}):Promise<GraphResult> {
 const endTrace=beginTrace('graph.runGraph');try {
 return await withGraphLock<GraphResult>(prepared.plan.projectDir,prepared.plan.buildRoot,async()=>{
  let graph=prepared as Graph;const state=graph.stateDir;
  await waitForLockedCommandIdle();
  const endRecovery=beginTrace('graph.runGraph.recovery');try {
  const recovered=await recover(state,graph.root);
  if(recovered.size||(await Promise.all(graph.edges.map(async edge=>(await readFile(path.join(state,'invalidated',edge.id),'utf8')).trim()!==edge.generation))).some(Boolean)) graph=await prepareGraph(graph.plan,options) as Graph;
  }finally{endRecovery();}
  const plan=graph.plan;await rm(path.join(state,'cancel'),{force:true});
  const request=path.join(state,'requests',randomUUID());await mkdir(request,{recursive:true});
  const markers=new Map(plan.instances.map((instance,i)=>[instance.key,path.join(request,'files-'+i)]));
  const instances:NonNullable<GraphResult['instances']>=Object.fromEntries(plan.instances.map(i=>[i.key,{files:'unknown',lifecycle:'not-started'}]));
  const instanceKeys=new Set(plan.instances.map(i=>i.key));for(const i of plan.instances) for(const dep of i.dependencies) if(!instanceKeys.has(dep)) throw Error(`Unknown instance dependency ${dep}`);
  const journal=path.join(request,'result.json');
  const save=()=>atomic(journal,JSON.stringify({status:'running',instances},null,2));await save();
  const lines=[`include ${ninja(graph.ninjaFile)}`,'rule jmake_instance_ready','  command = $stamp'];
  for(const i of plan.instances) {const marker=markers.get(i.key)!;const outputs=i.outputs.map(p=>pathOf(plan.projectDir,p));
   lines.push(`build ${ninja(marker)}: jmake_instance_ready${outputs.length?' '+outputs.map(ninja).join(' '):''}`,`  stamp = ${commandLine([runnerPath,'--stamp',marker,...outputs])}`);}
  const online=path.join(request,'online.ninja');await atomic(online,lines.join('\n')+'\n');
  const jobs=await buildJobs(plan.projectDir,options.jobs);
  const goals=plan.instances.length?[...markers.values()]:plan.outputs.map(p=>pathOf(plan.projectDir,p));
  if(!goals.length) return {status:'success',code:0,edges:[],instances};
  traceMetric('graph.runGraph.lastShape',{edges:graph.edges.length,instances:plan.instances.length,jobs});
  const argv=['ninja','-C',plan.projectDir,'-f',online,'-k0','-j',String(jobs),...(options.verbose?['-v']:[]),...(options.explain?['-d','explain']:[]),...goals];
  const endNinja=beginTrace('graph.runGraph.ninja');
  let exited=false,exitCode=1,executionError:unknown;const running=runLockedCommand(argv,options.signal,options.onOutput).then(code=>{exitCode=code;},error=>{executionError=error;}).finally(()=>{exited=true;endNinja();});
  const started=new Set<string>();let serial=Promise.resolve();let active=0;
  const check=async()=>{
   traceCount('graph.runGraph.readinessPolls');for(const i of plan.instances) {
    const item=instances[i.key];if(await exists(markers.get(i.key)!)) item.files='success';
    if(started.has(i.key)||options.signal?.aborted) continue;
    if(i.dependencies.some(dep=>['failed','blocked'].includes(instances[dep].lifecycle))) {item.lifecycle='blocked';started.add(i.key);continue;}
    if(item.files!=='success'||!i.dependencies.every(dep=>instances[dep].lifecycle==='success')) continue;
    started.add(i.key);active++;
    serial=serial.then(async()=>{
     if(options.signal?.aborted) return;
     item.lifecycle='unknown';await save();
     try {await options.onInstanceReady?.(i.key);item.lifecycle=options.signal?.aborted?'unknown':'success';}
     catch(error) {item.lifecycle=options.signal?.aborted?'unknown':'failed';item.error=error instanceof Error?error.message:String(error);}
     await save();
    }).finally(()=>{active--;});
   }
  };
  while(!exited) {await check();await delay(10);}
  await running;
  if(executionError){await serial;throw executionError;}
  // Successful independent instances are still completed after a failed Ninja branch.
  for(;;) {await check();if(active) {await serial;continue;}break;}
  const cancelled=!!options.signal?.aborted||exitCode===130;
  const endResults=beginTrace('graph.runGraph.results');try {
  const edges:EdgeResult[]=[];const byId=new Map<string,EdgeResult>();
  for(const e of graph.edges) {
   traceCount('graph.runGraph.resultEdges');const pending=await exists(path.join(state,'pending',e.id));
   const confirmed=await exists(path.join(state,'confirmed',e.id));
   const good=confirmed&&!pending&&(await Promise.all(e.outputs.map(exists))).every(Boolean);
   const dependencyBlocked=e.dependencies.some(id=>byId.get(id)?.status!=='success');
   const result:EdgeResult={id:e.id,outputs:e.outputs,status:pending?(cancelled?'unknown':'failed'):dependencyBlocked?(cancelled?'unknown':'blocked'):good?'success':cancelled?'unknown':'blocked'};
   if(pending&&!cancelled) result.error='Command failed or did not confirm every output';edges.push(result);byId.set(e.id,result);
  }
  const producer=new Map(graph.edges.flatMap(e=>e.outputs.map(p=>[p,e] as const)));
  for(const i of plan.instances) {
   const item=instances[i.key];if(item.files!=='success') {
    const seen=new Set<string>();let failed=false,unknown=false;
    const visit=(output:string)=>{const e=producer.get(output);if(!e||seen.has(e.id)) return;seen.add(e.id);const result=byId.get(e.id)!;failed ||= result.status==='failed';unknown ||= result.status==='unknown';for(const id of e.dependencies) {traceCount('graph.runGraph.dependencyLinearLookups');const dep=graph.edges.find(e=>e.id===id);if(dep) visit(dep.outputs[0]);}};
    for(const output of i.outputs) visit(pathOf(plan.projectDir,output));item.files=cancelled||unknown?'unknown':failed?'failed':'blocked';
   }
   if(item.lifecycle==='not-started') item.lifecycle=cancelled?'not-started':'blocked';
  }
  const failed=exitCode!==0||edges.some(e=>e.status!=='success')||Object.values(instances).some(i=>i.lifecycle!=='success');
  const result:GraphResult={status:cancelled?'cancelled':failed?'failed':'success',code:cancelled?130:failed?(exitCode||1):0,edges,instances};
  await atomic(journal,JSON.stringify(result,null,2)+'\n');return result;
  }finally{endResults();}
 },options.signal).catch(error=>{
  if(options.signal?.aborted||error?.name==='AbortError') return {status:'cancelled',code:130,edges:[],instances:Object.fromEntries(prepared.plan.instances.map(i=>[i.key,{files:'unknown',lifecycle:'not-started'}]))} as GraphResult;
  throw error;
 });
 }finally{endTrace();}
}

export async function cleanGraph(projectDir:string,buildRoot:string,keys?:string[],all=false):Promise<string[]> {
 const endTrace=beginTrace('graph.cleanGraph');try {
 return await withGraphLock(projectDir,buildRoot,async()=>{
  await waitForLockedCommandIdle();
  const project=await realpath(projectDir),root=pathOf(project,buildRoot),state=path.join(root,'.jmake');await noAliases(root);
  if(!await exists(state)) return [];await noAliases(state);await recover(state,root);
  const file=path.join(state,'ownership.json'),owners=await ownership(file,project,root),removed:string[]=[];
  const isolated=path.join(state,'isolated');await noAliases(isolated);
  if(await exists(isolated))for(const entry of await readdir(isolated,{withFileTypes:true})) {
   if(!entry.isDirectory()||entry.isSymbolicLink())throw Error(`Invalid isolated build directory: ${entry.name}`);
   removed.push(...await cleanGraph(project,path.join(isolated,entry.name),keys,all));
  }
  const matches=(owner:string)=>all||!keys?.length||keys.some(key=>owner===key||(!key.includes(':')&&owner.startsWith(key+':')));
  // Validate all planned deletions before touching a file, including historical targets.
  const deletions=Object.entries(owners.outputs).filter(([,refs])=>refs.some(matches)&&refs.every(matches));
  for(const [output] of deletions) await safeOutput(root,state,output);
  for(const [output,refs] of Object.entries(owners.outputs)) {
   const remaining=refs.filter(ref=>!matches(ref));if(remaining.length) owners.outputs[output]=remaining;
   else if(refs.some(matches)) {if(await exists(output)) {await rm(output);removed.push(output);}delete owners.outputs[output];if(owners.producerKeys)delete owners.producerKeys[output];if(owners.producerRecipes)delete owners.producerRecipes[output];}
  }
  await atomic(file,JSON.stringify(owners,null,2)+'\n');return removed;
 });
 }finally{endTrace();}
}
