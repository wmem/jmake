import path from 'node:path';
import {withPathContext,pathContext} from './paths.js';
import {withPhase} from './phases.js';
import {legacyProducers} from './producer.js';
import type {ConfigAPI, Context, Ref, TargetSpec, Rule, Hook, CommandSpec, Instance, Plan} from './types.js';
const reserved = new Set(['install','build','clean','help','version']);
function name(value:string, kind:string):void {
 if (typeof value!=='string'|| !/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(value)||value==='.'||value==='..') throw new Error(`非法${kind}名称: ${value}`);
}
export class Registry {
 readonly targets=new Map<string,TargetSpec>(); readonly tasks=new Map<string,Hook|CommandSpec>();
 readonly publicRules:Rule[]=[]; readonly api:ConfigAPI;
 info:{name?:string;version?:string;buildRoot?:string}={}; defaultOptions:Record<string,unknown>={};
 contextFactory?: (instance?:Instance,phase?:string)=>Context;
 private configured=false; private configuring=false; private projectSet=false; private defaultsSet=false;
 private instances=new Map<string,Instance>();
 private readonly pathScope;
 constructor(readonly projectDir:string, readonly exports:Record<string,any>, readonly use:(name:string)=>Promise<any>) {
  this.projectDir=path.resolve(projectDir);this.pathScope=pathContext(this.projectDir);
  const check=()=>{if(!this.configuring) throw new Error('只能在 default 配置阶段注册声明')};
  this.api={
   project:info=>{check();if(this.projectSet)throw new Error('project 只能声明一次');this.projectSet=true;this.info={...info};const root=this.buildRoot;if(root===this.projectDir||!root.startsWith(this.projectDir+path.sep))throw new Error('buildRoot 必须是工程内独立子目录')},
   defaults:options=>{check();if(this.defaultsSet)throw new Error('defaults 只能声明一次');this.defaultsSet=true;this.defaultOptions={...options}},
   use,
   target:(n,spec)=>{check();name(n,'Target');if(this.targets.has(n))throw new Error(`重复 Target: ${n}`);if(!spec||typeof spec!=='object')throw new Error(`Target ${n} 必须是对象`);for(const p of Object.keys(spec.profiles??{}))name(p,'Profile');if(spec.defaultProfile!==undefined&&!Object.hasOwn(spec.profiles??{},spec.defaultProfile))throw new Error(`Target ${n} 未知默认 Profile: ${spec.defaultProfile}`);this.targets.set(n,spec)},
   rule:spec=>{check();if(!spec||!Array.isArray(spec.outputs))throw new Error('Rule 需要 outputs 数组');this.publicRules.push({...spec,producerKey:spec.producerKey??'public:'+JSON.stringify(spec.outputs.map(p=>path.resolve(this.projectDir,p)).sort())})},
   task:(n,spec)=>{check();name(n,'Task');if(reserved.has(n)||this.tasks.has(n))throw new Error(`Task 名称冲突: ${n} (Core/工程 Task)`);if(typeof spec!=='function'&&typeof spec?.run!=='function')throw new Error(`Task ${n} 缺少 run`);this.tasks.set(n,spec)},
   plugin:async ext=>{check();const restricted={rule:this.api.rule,task:this.api.task};if(typeof ext==='function')await ext(restricted);else if(typeof ext?.setup==='function')await ext.setup(restricted);else throw new Error('plugin 需要 setup 函数')}
  };
 }
 get buildRoot():string {return path.resolve(this.projectDir,this.info.buildRoot??'build')}
 async configure():Promise<void>{if(this.configured)return;this.configuring=true;try{if(this.exports.default!==undefined){if(typeof this.exports.default!=='function')throw new Error('default 导出必须是函数');await withPathContext(this.pathScope,()=>withPhase('configuration',()=>this.exports.default(this.api)))}this.configured=true}finally{this.configuring=false}}
 forkWithTargets(targets:Record<string,TargetSpec>):Registry {
  if(!this.configured)throw new Error('临时图只能从已配置工程派生');
  if(!targets||typeof targets!=='object'||Array.isArray(targets)||!Object.keys(targets).length)throw new Error('buildTransient 需要非空临时Target映射');
  const fork=withPathContext(this.pathScope,()=>new Registry(this.projectDir,this.exports,this.use));
  fork.info={...this.info};fork.defaultOptions={...this.defaultOptions};
  for(const [key,value] of this.targets)fork.targets.set(key,value);
  for(const [key,value] of this.tasks)fork.tasks.set(key,value);
  fork.publicRules.push(...this.publicRules);fork.configuring=true;
  try{for(const [key,value] of Object.entries(targets))fork.api.target(key,value)}finally{fork.configuring=false}
  fork.configured=true;return fork;
 }
 forkWithBuildRoot(buildRoot:string):Registry {
  if(!this.configured)throw new Error('隔离构建只能从已配置工程派生');
  const fork=withPathContext(this.pathScope,()=>new Registry(this.projectDir,this.exports,this.use));
  fork.info={...this.info,buildRoot};fork.defaultOptions={...this.defaultOptions};
  for(const [key,value]of this.targets)fork.targets.set(key,value);
  for(const [key,value]of this.tasks)fork.tasks.set(key,value);
  fork.publicRules.push(...this.publicRules);fork.configured=true;return fork;
 }
 private identity(ref:Ref):{key:string;name:string;profile:string|null;spec:TargetSpec}{
  let n:string,p:string|null|undefined;
  if(typeof ref==='string'){const parts=ref.split(':');if(parts.length>2)throw new Error(`非法实例引用: ${ref}`);n=parts[0];p=parts.length===2?(parts[1]||null):undefined}
  else if(ref&&typeof ref==='object'){n=ref.target;p=ref.profile}else throw new Error('目标引用必须是字符串或 {target,profile}');
  name(n,'Target');const spec=this.targets.get(n);if(!spec)throw new Error(`未知 Target: ${n}`);
  if(p===undefined)p=spec.defaultProfile??null;
  if(p!==null){name(p,'Profile');if(!Object.hasOwn(spec.profiles??{},p))throw new Error(`Target ${n} 未知 Profile: ${p}`)}
  return {key:`${n}:${p??''}`,name:n,profile:p,spec};
 }
 private context(instance:Instance,phase:string):Context {
  const allowed=new Set<string>();
  const add=(key:string)=>{if(allowed.has(key))return;allowed.add(key);for(const dep of this.instances.get(key)?.dependencies??[])add(dep)};
  for(const dep of instance.dependencies)add(dep);
  const target=(ref:Ref)=>{const key=this.identity(ref).key;if(!allowed.has(key))throw new Error(`${instance.key} 未声明实例依赖 ${key}`);return this.get(ref)};
  if(this.contextFactory)return {...this.contextFactory(instance,phase),target};
  const unavailable=()=>{throw new Error(`${phase} 阶段不可执行此操作`)};
  return {parameters:Object.freeze({}),paths:instance.paths,name:instance.name,profile:instance.profile,config:instance.config,spec:instance.spec,defaults:this.defaultOptions,options:{},args:[],signal:new AbortController().signal,target,withProjectLock:unavailable,isolateBuild:unavailable,use:this.use,log:()=>{},build:unavailable,buildTransient:unavailable,managed:unavailable,exec:unavailable};
 }
 async select(refs?:Ref[]):Promise<Instance[]> {return withPathContext(this.pathScope,()=>withPhase('planning',()=>this.selectInstances(refs)))}
 private async selectInstances(refs?:Ref[]):Promise<Instance[]> {
  this.instances=new Map(); const result:Instance[]=[];const visiting:string[]=[];
  const visit=async(ref:Ref):Promise<Instance>=>{
   const id=this.identity(ref);if(visiting.includes(id.key))throw new Error(`实例依赖环: ${[...visiting,id.key].join(' → ')}`);
   const found=this.instances.get(id.key);if(found)return found;
   const instance:Instance={...id,config:{...id.spec,...(id.profile===null?{}:id.spec.profiles![id.profile])},paths:{projectDir:this.projectDir,buildRoot:this.buildRoot,targetDir:path.join(this.buildRoot,id.name,id.profile===null?'base':`profiles/${id.profile}`)},dependencies:[],outputs:[],artifacts:{},metadata:{},resolved:false};
   this.instances.set(id.key,instance);visiting.push(id.key);
   const deps=id.spec.dependencies?await id.spec.dependencies(this.context(instance,'dependencies')):instance.config.deps??[];
   if(!Array.isArray(deps))throw new Error(`${id.key} dependencies 必须返回引用数组`);
   for(const dep of deps){const d=await visit(dep);if(!instance.dependencies.includes(d.key))instance.dependencies.push(d.key)}
   visiting.pop();result.push(instance);return instance;
  };
  const requested=refs?.length?refs:[...this.targets].filter(([,s])=>s.default!==false).map(([n])=>n);
  for(const ref of requested)await visit(ref);
  return result;
 }
 get(ref:Ref):Readonly<Instance>{const {key}=this.identity(ref);const instance=this.instances.get(key);if(!instance)throw new Error(`实例不在当前请求中: ${key}`);if(!instance.resolved)throw new Error(`实例 ${key} 的产物尚未解析（仅能在依赖 resolve 完成后读取）`);return Object.freeze({...instance,outputs:Object.freeze([...instance.outputs]) as unknown as string[],artifacts:Object.freeze({...instance.artifacts}),metadata:Object.freeze({...instance.metadata})})}
 async resolve(instances:Instance[]):Promise<Plan>{return withPathContext(this.pathScope,()=>withPhase('planning',()=>this.resolveInstances(instances)))}
 private async resolveInstances(instances:Instance[]):Promise<Plan>{
  const rules=[...this.publicRules];
  for(const instance of instances){instance.resolved=false;instance.outputs=[];instance.artifacts={};instance.metadata={}}
  for(const instance of instances){
   const value=instance.spec.resolve?await instance.spec.resolve(this.context(instance,'resolve')):instance.config;
   if(!value||!Array.isArray(value.outputs))throw new Error(`${instance.key} resolve 需要 outputs 数组`);
   instance.outputs=value.outputs.map((p:string)=>path.resolve(this.projectDir,p));
   instance.artifacts=Object.fromEntries(Object.entries(value.artifacts??{}).map(([k,p])=>[k,path.resolve(this.projectDir,p as string)]));
   instance.metadata={...value.metadata};instance.resolved=true;
   const staticShared=!instance.spec.resolve&&!(instance.profile!==null&&Object.hasOwn(instance.spec.profiles?.[instance.profile]??{},'rules'));
   // 身份跟随声明实例和输出组，配方变化只影响判脏。静态共享规则保留跨 Profile 的身份。
   rules.push(...(value.rules??[]).map((rule:Rule)=>{
    const resolved={...rule,producerKey:rule.producerKey??'target:'+(staticShared?instance.name:instance.key)+':'+JSON.stringify(rule.outputs.map(p=>path.resolve(this.projectDir,p)).sort())};
    const history=legacyProducers.get(rule);if(history)legacyProducers.set(resolved,history);return resolved;
   }));
  }
  return {projectDir:this.projectDir,buildRoot:this.buildRoot,instances,rules,outputs:[...new Set(instances.flatMap(i=>i.outputs))]};
 }
}
