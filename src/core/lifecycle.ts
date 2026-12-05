import {withPathContext,pathContext} from './paths.js';
import {traceAsync} from './trace.js';
import {randomUUID} from 'node:crypto';
import {requestParameters} from './parameters.js';
import {createContext} from './context.js';
import {prepareGraph,runGraph,recoverGraph} from './graph.js';
import {withProjectLock,withIsolatedBuildLock} from './lock.js';
import path from 'node:path';
import {BuildError} from './types.js';
import {withPhase,assertBuildAllowed,assertManagedAllowed} from './phases.js';
import {withOutput} from './output.js';
import {withBuildJobs} from './jobs.js';
import type {BuildOptions,BuildResult,Context,GraphResult,Instance,InstanceResult,Plan,Ref,Rule,TargetSpec} from './types.js';

export interface LifecycleRegistry {
 buildRoot:string;defaultOptions:Record<string,unknown>;
 contextFactory?:(instance?:Instance,phase?:string)=>Context;
 forkWithTargets?(targets:Record<string,TargetSpec>):LifecycleRegistry;
 forkWithBuildRoot?(buildRoot:string):LifecycleRegistry;
 select(refs?:Ref[]):Promise<Instance[]>;resolve(instances:Instance[]):Promise<Plan>;get(ref:Ref):Readonly<Instance>;
}
export class Lifecycle {
 private readonly pathScope;
 private currentOptions:BuildOptions={};
 constructor(readonly projectDir:string,readonly exports:Record<string,any>,readonly registry:LifecycleRegistry,readonly modules:{use:(name:string)=>Promise<any>},readonly json=false,readonly signal:AbortSignal=new AbortController().signal,private readonly isolated=false) {
  this.pathScope=pathContext(this.projectDir);
  registry.contextFactory=(instance,phase)=>this.context(phase??'resolve',instance);
 }
 context(phase='task',instance?:Instance,options:Record<string,any>={},args:string[]=[]):Context {
  return createContext({paths:{projectDir:this.projectDir,buildRoot:this.registry.buildRoot},instance,defaults:this.registry.defaultOptions,phase,options,args,json:this.json,signal:this.currentOptions.signal??this.signal,parameters:this.currentOptions.parameters,
   target:ref=>{
    const target=this.registry.get(ref);
    if(instance) {
     const allowed=new Set<string>();
     const visit=(key:string)=>{if(allowed.has(key))return;allowed.add(key);for(const dependency of this.registry.get(key).dependencies)visit(dependency)};
     for(const dependency of instance.dependencies)visit(dependency);
     if(!allowed.has(target.key))throw new Error(`${instance.key} cannot read ${target.key}: target is not a declared dependency`);
    }
    return target;
   },use:name=>this.modules.use(name),build:(refs,opts)=>this.build(refs,opts),buildTransient:(targets,refs,opts)=>this.buildTransient(targets,refs,opts),managed:(rules,opts)=>this.managed(rules,opts),isolateBuild:name=>{
    if(this.isolated)throw new Error('不能嵌套创建隔离构建上下文');
    if(typeof name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,191}$/.test(name)||name.includes('..'))throw new Error('隔离构建名称必须是安全标识符');
    if(!this.registry.forkWithBuildRoot)throw new Error('Registry does not support isolated builds');
    const root=path.join(this.registry.buildRoot,'.jmake','isolated',name),fork=this.registry.forkWithBuildRoot(root);
    return withPathContext(this.pathScope,()=>new Lifecycle(this.projectDir,this.exports,fork,this.modules,this.json,this.signal,true)).context(phase,undefined,options,args);
   }});
 }
 async buildTransient(targets:Record<string,TargetSpec>,refs?:Ref[],options:BuildOptions={}):Promise<BuildResult>{
  assertBuildAllowed();
  if(!this.registry.forkWithTargets)throw new Error('Registry does not support transient targets');
  const fork=this.registry.forkWithTargets(targets);
  const lifecycle=withPathContext(this.pathScope,()=>new Lifecycle(this.projectDir,this.exports,fork,this.modules,this.json,options.signal??this.signal,this.isolated));
  return lifecycle.build(refs?.length?refs:Object.keys(targets),options);
 }
 async managed(rules:Rule[],options:{owner?:string;outputs?:string[]}&BuildOptions={}):Promise<GraphResult> {
  assertManagedAllowed();
  const signal=options.signal??this.signal;
  const locked=this.isolated ? <T>(fn:()=>Promise<T>)=>withIsolatedBuildLock(this.projectDir,this.registry.buildRoot,fn,signal) : <T>(fn:()=>Promise<T>)=>withProjectLock(this.projectDir,fn,signal);
  return locked(async()=>{
   signal.throwIfAborted();
   const key=options.owner??'managed',outputs=options.outputs??rules.flatMap(rule=>rule.outputs);
   const instance:Instance={key,name:key,profile:null,spec:{},config:{},paths:{projectDir:this.projectDir,buildRoot:this.registry.buildRoot},dependencies:[],outputs,artifacts:{},metadata:{},resolved:true};
   const plan:Plan={projectDir:this.projectDir,buildRoot:this.registry.buildRoot,instances:[instance],rules,outputs};
   const graph=await traceAsync('lifecycle.prepareGraph',()=>prepareGraph(plan,{...options,signal}));
   const result=await runGraph(graph,{...options,signal});
   if(result.status!=='success')throw new Error(`Managed graph ${result.status}`);
   return result;
  });
 }
 async build(refs?:Ref[],options:BuildOptions={}):Promise<BuildResult> {
  assertBuildAllowed();return withBuildJobs(options.jobs,()=>withOutput(options.onOutput,()=>withPathContext(this.pathScope,()=>withPhase('build request',()=>this.buildRequest(refs,options)))));
 }
 private async buildRequest(refs?:Ref[],options:BuildOptions={}):Promise<BuildResult> {
  const signal=options.signal??this.signal;
  const result:BuildResult={requestId:randomUUID(),status:'failed',projectDir:this.projectDir,buildRoot:this.registry.buildRoot,instances:[],edges:[]};
  try {
   const locked=this.isolated ? <T>(fn:()=>Promise<T>)=>withIsolatedBuildLock(this.projectDir,this.registry.buildRoot,fn,signal) : <T>(fn:()=>Promise<T>)=>withProjectLock(this.projectDir,fn,signal);
   return await locked(async()=>{
    this.currentOptions={...options,signal,parameters:requestParameters(options.parameters)};
    let instances:Instance[]=[],phase='selection',active:InstanceResult|undefined;
    const states=new Map<string,InstanceResult>();
    try {
     signal.throwIfAborted();phase='recovery';await recoverGraph(this.projectDir,this.registry.buildRoot);phase='selection';instances=await traceAsync('lifecycle.select',()=>this.registry.select(refs));
     for(const instance of instances) {const state:InstanceResult={key:instance.key,name:instance.name,profile:instance.profile,files:'unknown',lifecycle:'not-started',artifacts:{}};states.set(instance.key,state);result.instances.push(state)}
     phase='beforeBuild';await this.hook(this.exports.beforeBuild,this.context(phase));
     for(const instance of instances) {signal.throwIfAborted();phase=`before ${instance.key}`;active=states.get(instance.key);await this.hook(instance.spec.before,this.context('before',instance));active=undefined}
     signal.throwIfAborted();phase='resolve';const plan=await traceAsync('lifecycle.resolve',()=>this.registry.resolve(instances));
     result.buildRoot=plan.buildRoot;
     phase='prepareGraph';const graph=await traceAsync('lifecycle.prepareGraph',()=>prepareGraph(plan,{...options,signal}));
     let afterQueue:Promise<void>=Promise.resolve();
     const onInstanceReady=(key:string):Promise<void>=>{
      const task=afterQueue.then(async()=>{
       signal.throwIfAborted();const instance=instances.find(item=>item.key===key);const state=states.get(key);
       if(!instance||!state)throw new Error(`Unknown ready instance ${key}`);
       if(state.lifecycle!=='not-started') {if(state.lifecycle==='failed')throw new Error(state.error);return}
       state.files='success';
       const failedDependency=instance.dependencies.find(dependency=>states.get(dependency)?.lifecycle!=='success');
       if(failedDependency) {state.lifecycle='blocked';state.error=`Dependency ${failedDependency} did not complete`;throw new Error(state.error)}
       state.lifecycle='unknown';
       try {await this.hook(instance.spec.after,this.context('after',instance));signal.throwIfAborted();state.lifecycle='success';state.artifacts={...instance.artifacts}}
       catch(error) {state.lifecycle=signal.aborted?'unknown':'failed';state.error=String(error);throw error}
      });
      afterQueue=task.catch(()=>{});return task;
     };
     phase='graph';const execution=await traceAsync('lifecycle.runGraph',()=>runGraph(graph,{...options,signal,onInstanceReady}));await afterQueue;
     result.edges=execution.edges;
     for(const instance of instances) {
      const state=states.get(instance.key)!;const graphState=execution.instances?.[instance.key];
      if(graphState) {state.files=graphState.files;if(state.lifecycle==='not-started')state.lifecycle=graphState.lifecycle;if(graphState.error&&!state.error)state.error=graphState.error}
      if(state.lifecycle==='not-started'&&execution.status!=='success')state.lifecycle=signal.aborted?'not-started':'blocked';
      if(state.files!=='success'||state.lifecycle!=='success'){state.artifacts={};delete state.metadata}else state.metadata={...instance.metadata};
     }
     if(signal.aborted||execution.status==='cancelled') {result.status='cancelled';throw new Error('Build cancelled')}
     if(execution.status!=='success'||result.instances.some(state=>state.lifecycle!=='success'||state.files!=='success')) throw new Error('File graph or instance lifecycle failed');
     phase='afterBuild';await this.hook(this.exports.afterBuild,this.context(phase));signal.throwIfAborted();result.status='success';return result;
    } catch(error) {
     result.status=signal.aborted?'cancelled':'failed';
     if(active) {active.lifecycle=signal.aborted?'unknown':'failed';active.error=String(error)}
     throw new BuildError(`Build ${result.requestId} ${result.status} during ${phase}: ${String(error)}`,result);
    } finally {this.currentOptions={}}
   });
  } catch(error) {if(error instanceof BuildError)throw error;result.status=signal.aborted?'cancelled':'failed';throw new BuildError(`Build ${result.status}: ${String(error)}`,result)}
 }
 private async hook(hook:unknown,context:Context):Promise<void> {
  context.signal.throwIfAborted();
  if(hook===undefined)return;
  if(typeof hook!=='function')throw new Error('Hook must be a function');
  await withPhase('build Hook',()=>hook(context));
 }
}
