import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {prepareGeneration,runtimeFiles} from './generator.js';
import type {Generation} from './generator.js';
import {query} from './data.js';
import {generationArguments} from './transport.js';
import type {DTCConfig,DataOptions} from './types.js';
import type {Context,Rule,TargetSpec,CommandSpec} from '../../core/types.js';
export * from './types.js';
export {evaluate,evaluateDetailed,query} from './data.js';
export {compile,render} from './template.js';
export {prepareGeneration,discover,matchSegment} from './generator.js';
export type {Generation} from './generator.js';
export interface PreparedDTC {generation:Generation;rules:Rule[]}
// Explicit composition: one fresh preparation supplies both the tree and rules.
// Never accept/cache a caller-supplied tree; execution still reevaluates data.
export async function prepareDTC(config:DTCConfig,options:DataOptions={}):Promise<PreparedDTC>{
 const projectDir=path.resolve(options.projectDir??process.cwd());config={...config,metadata:options.metadata??config.metadata};
 const generation=await prepareGeneration(config,{...options,projectDir}),inputs=[...new Set([...generation.inputs,...await runtimeFiles()])];
 const absolute=(p:string|undefined)=>p===undefined?undefined:path.resolve(projectDir,p);
 // Extra inputs declare dependencies, not a different logical generator. They
 // remain in the real edge and worker arguments, so membership changes rebuild.
 const producerKey='@jmake/dtc:'+JSON.stringify({data:absolute(config.data),metadata:config.metadata!==false,tpl:config.tpl?.map(task=>({files:task.files.map(absolute),out:absolute(task.out),escape:(task.escape??config.escape)===true,input_template:absolute(task.input_template)})),debugDataOut:absolute(config.debugDataOut),debugMatchOut:absolute(config.debugMatchOut)});

 return {generation,rules:[{producerKey,inputs,outputs:generation.outputs,command:[process.execPath,fileURLToPath(new URL('./generate.js',import.meta.url)),...generationArguments(config,projectDir,generation.inputs)],restat:true,description:'DTC 生成 '+generation.outputs.join(', ')}]};
}
export async function dtcRules(config:DTCConfig,options:DataOptions={}):Promise<Rule[]>{return (await prepareDTC(config,options)).rules}
export function dtcTarget(config:DTCConfig|((ctx:Context)=>DTCConfig|Promise<DTCConfig>)):TargetSpec{return {async resolve(ctx){const effective=typeof config==='function'?await config(ctx):config,rules=await dtcRules(effective,{projectDir:ctx.paths.projectDir,signal:ctx.signal});return {outputs:rules.flatMap(r=>r.outputs),rules,artifacts:Object.fromEntries(rules.flatMap(r=>r.outputs).map((p,i)=>[i===0?'primary':`output${i+1}`,p]))}}}}
const command:CommandSpec={summary:'从同步 JS 数据与四标签模板生成受管文件',configKey:'dtc',options:{query:{type:'string'},plan:{type:'boolean'}},async run(ctx,config:DTCConfig){
 if(!config)throw Error('工程缺少顶层 export const dtc 配置');
 if(ctx.options.query!==undefined){const value=await query(config,ctx.options.query,{projectDir:ctx.paths.projectDir,signal:ctx.signal});if(!ctx.options.json)ctx.log(typeof value==='string'?value:JSON.stringify(value,null,2));return value}
 const rules=await dtcRules(config,{projectDir:ctx.paths.projectDir,signal:ctx.signal});if(ctx.options.plan){if(!ctx.options.json)ctx.log(JSON.stringify(rules,null,2));return {rules}}
 return ctx.managed(rules,{owner:'dtc-command',signal:ctx.signal});
}};
export const commands={dtc:command};
