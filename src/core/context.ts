import path from 'node:path';
import {spawn} from 'node:child_process';
import {withProjectLock} from './lock.js';
import {assertBuildAllowed,assertManagedAllowed} from './phases.js';
import type {BuildOptions, BuildResult, Context, ExecOptions, ExecResult, GraphResult, Instance, Paths, Ref, Rule, TargetSpec} from './types.js';

export interface ContextServices {
 paths:Paths; instance?:Instance; defaults?:Record<string,unknown>; options?:Record<string,any>; args?:string[];
 signal?:AbortSignal; json?:boolean; phase?:string; update?:boolean; parameters?:Readonly<Record<string,any>>;
 target:(ref:Ref)=>Readonly<Instance>; use:(name:string)=>Promise<any>;
 build:(refs?:Ref[],options?:BuildOptions)=>Promise<BuildResult>;
 buildTransient?:(targets:Record<string,TargetSpec>,refs?:Ref[],options?:BuildOptions)=>Promise<BuildResult>;
 managed:(rules:Rule[],options?:{owner?:string;outputs?:string[]}&BuildOptions)=>Promise<GraphResult>;
}
export function createContext(services:ContextServices):Context {
 const {instance}=services;
 const signal=services.signal??new AbortController().signal;
 const context:Context={
  parameters:services.parameters??Object.freeze({}),
  paths:instance?.paths??services.paths,name:instance?.name,profile:instance?.profile,
  artifacts:instance?.resolved?{...instance.artifacts}:undefined,defaults:services.defaults,
  config:instance?.config,spec:instance?.spec,options:services.options??{},args:services.args??[],signal,update:services.update,
  target:services.target,use:services.use,
  withProjectLock(fn){return withProjectLock(services.paths.projectDir,fn,signal)},
  log(message) {const line=typeof message==='string'?message:JSON.stringify(message);(services.json?process.stderr:process.stdout).write(`${line}\n`)},
  build(refs,options) {
   if(services.phase&&services.phase!=='task'&&services.phase!=='command') return Promise.reject(new Error(`ctx.build is not allowed during ${services.phase}`));
   try{assertBuildAllowed()}catch(error){return Promise.reject(error)}
   signal.throwIfAborted();return services.build(refs,{...options,signal:options?.signal??signal});
  },
  buildTransient(targets,refs,options) {
   if(services.phase&&services.phase!=='task'&&services.phase!=='command')return Promise.reject(new Error(`ctx.buildTransient is not allowed during ${services.phase}`));
   if(!services.buildTransient)return Promise.reject(new Error('Transient builds are unavailable in this context'));
   try{assertBuildAllowed()}catch(error){return Promise.reject(error)}
   signal.throwIfAborted();return services.buildTransient(targets,refs,{...options,signal:options?.signal??signal});
  },
  managed(rules,options) {
   if(services.phase&&['resolve','dependencies','configure'].includes(services.phase))return Promise.reject(new Error(`Managed writes are not allowed during ${services.phase}`));
   try{assertManagedAllowed()}catch(error){return Promise.reject(error)}
   signal.throwIfAborted();return services.managed(rules,{...options,signal:options?.signal??signal});
  },
  exec(program,args=[],options={}) {return execute(program,args,{...options,cwd:path.resolve(services.paths.projectDir,options.cwd??'.'),signal:options.signal??signal},services.json??false)}
 };
 return context;
}

export async function execute(program:string,args:string[]=[],options:ExecOptions={},json=false):Promise<ExecResult> {
 options.signal?.throwIfAborted();
 return await new Promise((resolve,reject)=>{
  const pipe=options.stdio==='pipe'||json;
  const child=spawn(program,args,{cwd:options.cwd,env:{...process.env,...options.env},stdio:pipe?['inherit','pipe','pipe']:'inherit',detached:process.platform!=='win32'});
  let stdout='',stderr='',timer:NodeJS.Timeout|undefined;
  const kill=(signal:NodeJS.Signals)=>{try {if(child.pid&&process.platform!=='win32')process.kill(-child.pid,signal);else child.kill(signal)}catch{}};
  const abort=()=>{kill('SIGTERM');timer=setTimeout(()=>kill('SIGKILL'),1000);timer.unref()};
  options.signal?.addEventListener('abort',abort,{once:true});
  if(options.signal?.aborted)abort();
  child.stdout?.on('data',chunk=>{stdout+=chunk;if(json&&options.stdio!=='pipe')process.stderr.write(chunk)});
  child.stderr?.on('data',chunk=>{stderr+=chunk;if(json&&options.stdio!=='pipe')process.stderr.write(chunk)});
  const cleanup=()=>{if(timer)clearTimeout(timer);options.signal?.removeEventListener('abort',abort)};
  child.on('error',error=>{cleanup();reject(new Error(`Cannot execute ${program} in ${options.cwd??process.cwd()}: ${error.message}`,{cause:error}))});
  child.on('close',(code,signal)=>{
   if(options.signal?.aborted)kill('SIGKILL');
   cleanup();const result={code:code??(signal==='SIGINT'?130:1),stdout,stderr};
   if(options.signal?.aborted) {reject(options.signal.reason??new Error('Execution cancelled'));return}
   if(result.code!==0&&!options.allowFailure)reject(new Error(`${program} exited ${result.code} in ${options.cwd??process.cwd()}${stderr?`: ${stderr.trim()}`:''}`));else resolve(result);
  });
 });
}
