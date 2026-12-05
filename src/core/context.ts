import path from 'node:path';
import {spawn} from 'node:child_process';
import {withProjectLock} from './lock.js';
import {assertBuildAllowed,assertManagedAllowed} from './phases.js';
import {currentOutput} from './output.js';
import {currentBuildJobs} from './jobs.js';
import type {BuildOptions, BuildResult, Context, ExecOptions, ExecResult, GraphResult, Instance, Paths, Ref, Rule, TargetSpec} from './types.js';

export interface ContextServices {
 paths:Paths; instance?:Instance; defaults?:Record<string,unknown>; options?:Record<string,any>; args?:string[];
 signal?:AbortSignal; json?:boolean; phase?:string; update?:boolean; parameters?:Readonly<Record<string,any>>;
 target:(ref:Ref)=>Readonly<Instance>; use:(name:string)=>Promise<any>;
 build:(refs?:Ref[],options?:BuildOptions)=>Promise<BuildResult>;
 buildTransient?:(targets:Record<string,TargetSpec>,refs?:Ref[],options?:BuildOptions)=>Promise<BuildResult>;
 isolateBuild?:(name:string)=>Context;
 managed:(rules:Rule[],options?:{owner?:string;outputs?:string[]}&BuildOptions)=>Promise<GraphResult>;
}
export function createContext(services:ContextServices):Context {
 const {instance}=services;
 const signal=services.signal??new AbortController().signal;
 const context:Context={
  parameters:services.parameters??Object.freeze({}),
  jobs:currentBuildJobs(),
  paths:instance?.paths??services.paths,name:instance?.name,profile:instance?.profile,
  artifacts:instance?.resolved?{...instance.artifacts}:undefined,defaults:services.defaults,
  config:instance?.config,spec:instance?.spec,options:services.options??{},args:services.args??[],signal,update:services.update,
  target:services.target,use:services.use,
  withProjectLock(fn){return withProjectLock(services.paths.projectDir,fn,signal)},
  isolateBuild(name) {
   if(services.phase&&services.phase!=='task'&&services.phase!=='command')throw new Error(`ctx.isolateBuild is not allowed during ${services.phase}`);
   assertBuildAllowed();signal.throwIfAborted();
   if(!services.isolateBuild)throw new Error('Isolated builds are unavailable in this context');
   return services.isolateBuild(name);
  },
  log(message) {const line=typeof message==='string'?message:JSON.stringify(message),channel=services.json?'stderr':'stdout',output=currentOutput();if(output)output(channel,`${line}\n`);else process[channel].write(`${line}\n`)},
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
  const output=currentOutput(),collect=options.stdio==='pipe'||json,pipe=collect||!!output;
  const child=spawn(program,args,{cwd:options.cwd,env:{...process.env,...options.env},stdio:pipe?['inherit','pipe','pipe']:'inherit',detached:process.platform!=='win32'});
  let stdout='',stderr='',timer:NodeJS.Timeout|undefined,outputError:unknown;
  const kill=(signal:NodeJS.Signals)=>{try {if(child.pid&&process.platform!=='win32')process.kill(-child.pid,signal);else child.kill(signal)}catch{}};
  let terminating=false;
  const abort=()=>{if(terminating)return;terminating=true;kill('SIGTERM');timer=setTimeout(()=>kill('SIGKILL'),1000);timer.unref()};
  options.signal?.addEventListener('abort',abort,{once:true});
  if(options.signal?.aborted)abort();
  for(const channel of ['stdout','stderr'] as const)child[channel]?.setEncoding('utf8').on('data',(text:string)=>{
   if(collect){if(channel==='stdout')stdout+=text;else stderr+=text;}
   if(options.stdio!=='pipe')try{if(output)output(channel,text);else if(json)process.stderr.write(text);}catch(error){outputError??=error instanceof Error?error:new Error('输出回调失败：'+String(error));abort();}
  });
  const cleanup=()=>{if(timer)clearTimeout(timer);options.signal?.removeEventListener('abort',abort)};
  child.on('error',error=>{cleanup();reject(new Error(`Cannot execute ${program} in ${options.cwd??process.cwd()}: ${error.message}`,{cause:error}))});
  child.on('close',(code,signal)=>{
   if(options.signal?.aborted)kill('SIGKILL');
   cleanup();const result={code:code??(signal==='SIGINT'?130:1),stdout,stderr};
   if(outputError){reject(outputError);return;}
   if(options.signal?.aborted) {reject(options.signal.reason??new Error('Execution cancelled'));return}
   if(result.code!==0&&!options.allowFailure)reject(new Error(`${program} exited ${result.code} in ${options.cwd??process.cwd()}${stderr?`: ${stderr.trim()}`:''}`));else resolve(result);
  });
 });
}
