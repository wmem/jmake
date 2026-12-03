import {defaultProjectDir,pathContext,currentPathContext} from '../../core/paths.js';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {prepareGeneration,runtimeFiles} from './generator.js';
import type {Generation} from './generator.js';
import {query} from './data.js';
import {generationArguments} from './transport.js';
import {selectGroups,checkGroupOutputs,inGroup} from './groups.js';
import {recoverGraph,validateGraph} from '../../core/graph.js';
import {assertManagedAllowed} from '../../core/phases.js';
import type {DTCConfig,DTCGroups,DTCOptions,DTCSelection} from './types.js';
import type {Context,Rule,TargetSpec,CommandSpec,GraphResult,Instance} from '../../core/types.js';
export * from './types.js';
export {evaluate,evaluateDetailed,query} from './data.js';
export {compile,render} from './template.js';
export {prepareGeneration,discover,matchSegment} from './generator.js';
export type {Generation} from './generator.js';
export interface PreparedDTC {groups:Record<string,Generation>;rules:Rule[]}

async function prepareGroup(name:string,config:DTCConfig,options:DTCOptions,runtime:string[]):Promise<{generation:Generation;rule:Rule}> {
 const projectDir=defaultProjectDir(options.projectDir);config={...config,metadata:options.metadata??config.metadata};
 const generation=await prepareGeneration(config,{...options,projectDir}),inputs=[...new Set([...generation.inputs,...runtime])];
 const absolute=(p:string|undefined)=>p===undefined?undefined:path.resolve(projectDir,p);
 // 组名和生成器配置确定身份；额外输入只参与判脏，保留原有 Profile 配置冲突检查。
 const producerKey='@jmake/dtc:'+JSON.stringify({group:name,data:absolute(config.data),metadata:config.metadata!==false,tpl:config.tpl?.map(task=>({files:task.files.map(absolute),out:absolute(task.out),escape:(task.escape??config.escape)===true,input_template:absolute(task.input_template)})),debugDataOut:absolute(config.debugDataOut),debugMatchOut:absolute(config.debugMatchOut)});
 const rule:Rule={producerKey,inputs,outputs:generation.outputs,command:[process.execPath,fileURLToPath(new URL('./generate.js',import.meta.url)),'--jmake-path-context',JSON.stringify(currentPathContext()??pathContext(projectDir)),'--group',name,...generationArguments(config,projectDir,generation.inputs)],restat:true,description:'DTC 生成 ['+name+'] '+generation.outputs.join(', ')};
 return {generation,rule};
}

// 同次准备同时提供每组的树和规则；不接受外部旧树，也不跨调用缓存。
export async function prepareDTC(config:DTCGroups,options:DTCOptions={}):Promise<PreparedDTC>{
 const selected=selectGroups(config,options.group),groups:Array<[string,Generation]>=[],rules:Rule[]=[];
 options.signal?.throwIfAborted();const runtime=await runtimeFiles();
 for(const [name,group]of selected){
  const prepared=await inGroup(name,()=>prepareGroup(name,group,options,runtime),options.signal);
  groups.push([name,prepared.generation]);rules.push(prepared.rule);
 }
 checkGroupOutputs(groups.map(([name,generation])=>[name,generation.outputs]),defaultProjectDir(options.projectDir));
 return {groups:Object.fromEntries(groups),rules};
}
export async function dtcRules(config:DTCGroups,options:DTCOptions={}):Promise<Rule[]>{return (await prepareDTC(config,options)).rules}
export function dtcTarget(config:DTCGroups|((ctx:Context)=>DTCGroups|Promise<DTCGroups>),options:DTCSelection={}):TargetSpec {
 return {async resolve(ctx:Context){
  const effective=typeof config==='function'?await config(ctx):config;
  const rules=await dtcRules(effective,{...options,projectDir:ctx.paths.projectDir,signal:ctx.signal});
  return {outputs:rules.flatMap(rule=>rule.outputs),rules,artifacts:Object.fromEntries(rules.flatMap(rule=>rule.outputs).map((file,index)=>[index===0?'primary':`output${index+1}`,file]))};
 }};
}
function ruleGroups(prepared:PreparedDTC):Array<[string,{rules:Rule[]}]>{return Object.keys(prepared.groups).map((name,index)=>[name,{rules:[prepared.rules[index]]}])}
const commandOwner=(name:string)=>'dtc-command/'+name;
const command:CommandSpec={summary:'按名称生成 DTC 文件；省略名称时执行全部组',configKey:'dtc',options:{query:{type:'string'},plan:{type:'boolean'}},async run(ctx,config:DTCGroups){
 if(!config)throw Error('工程缺少顶层 export const dtc 命名分组配置');
 if(ctx.args.length>1)throw Error('dtc 最多指定一个组名');
 const options={group:ctx.args[0],projectDir:ctx.paths.projectDir,signal:ctx.signal};
 if(ctx.options.query!==undefined){
  const values:Array<[string,unknown]>=[];
  for(const [name,group]of selectGroups(config,options.group))values.push([name,await inGroup(name,()=>query(group,ctx.options.query,options),ctx.signal)]);
  const result={groups:Object.fromEntries(values)};if(!ctx.options.json)ctx.log(JSON.stringify(result,null,2));return result;
 }
 if(ctx.options.plan){
  const prepared=await prepareDTC(config,options),result={groups:Object.fromEntries(ruleGroups(prepared)),rules:prepared.rules};
  if(!ctx.options.json)ctx.log(JSON.stringify(result,null,2));return result;
 }
 assertManagedAllowed();
 return ctx.withProjectLock(async()=>{
  await recoverGraph(ctx.paths.projectDir,ctx.paths.buildRoot,ctx.signal);
  const prepared=await prepareDTC(config,options),batches=ruleGroups(prepared),results:Array<[string,GraphResult]>=[];
  // 先核对全部选中组的历史所有权，避免后面一组的已知冲突发生在前面一组写入之后。
  for(const [name,{rules}]of batches){
   const key=commandOwner(name),instance:Instance={key,name:key,profile:null,spec:{},config:{},paths:ctx.paths,dependencies:[],outputs:rules.flatMap(rule=>rule.outputs),artifacts:{},metadata:{},resolved:true};
   await inGroup(name,()=>validateGraph({projectDir:ctx.paths.projectDir,buildRoot:ctx.paths.buildRoot,instances:[instance],rules,outputs:instance.outputs}),ctx.signal);
  }
  for(const [name,{rules}]of batches)results.push([name,await inGroup(name,()=>ctx.managed(rules,{owner:commandOwner(name),signal:ctx.signal}),ctx.signal)]);
  return {status:'success',groups:Object.fromEntries(results)};
 });
}};
export const commands={dtc:command};
