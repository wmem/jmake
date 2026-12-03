import {withPathContext,currentPathContext} from '../../core/paths.js';
import {access} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadProject} from '../../core/config.js';
import type {ExecOptions,ExecResult} from '../../core/types.js';

export const configKeys=['version','branch','installDir','dependencies','devDependencies','init'];

export interface InitContext {
 name:string;source:string;ref:string;commit:string;
 paths:{projectDir:string;packageDir:string};signal:AbortSignal;
 log(message:unknown):void;
 exec(program:string,args?:string[],options?:ExecOptions):Promise<ExecResult>;
}
async function packageConfig(directory:string){
 const exists=(file:string)=>access(file).then(()=>true,()=>false);
 if(!await exists(path.join(directory,'jmake.js'))&&!await exists(path.join(directory,'jmake.mjs')))return {};
 const config=(await loadProject(directory,currentPathContext())).exports.install?.spm??{};
 if(!config||typeof config!=='object'||Array.isArray(config))throw Error('install.spm 必须是对象');
 for(const key of Object.keys(config))if(!configKeys.includes(key))throw Error('未知 install.spm 配置字段 '+key);
 if(config.init!==undefined&&typeof config.init!=='function')throw Error('install.spm.init 必须是函数');
 return config;
}
async function main(){
 const [mode,directory,payload,rawContext]=process.argv.slice(2);
 return withPathContext(JSON.parse(mode==='--describe'?payload:rawContext),async()=>{
 if(mode==='--describe'){
  // 配置顶层日志转到 stderr，stdout 只传递配置；不执行 default 或其他安装入口。
  const output=process.stdout.write.bind(process.stdout);
  process.stdout.write=process.stderr.write.bind(process.stderr);
  const {init,...manifest}=await packageConfig(directory);
  output(JSON.stringify({manifest,hasInit:typeof init==='function'})+'\n');
 }else if(mode==='--init'){
  const config=await packageConfig(directory);if(!config.init)return;
  const controller=new AbortController();
  for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>controller.abort(Error('SPM 初始化已取消')));
  const info=JSON.parse(payload),ctx:InitContext={...info,signal:controller.signal,
   log(message){process.stderr.write((typeof message==='string'?message:JSON.stringify(message))+'\n')},
   async exec(program,args=[],options={}){
    const signal=options.signal??controller.signal;signal.throwIfAborted();
    return new Promise<ExecResult>((resolve,reject)=>{
     // 子进程继承初始化进程组，由 Core 在取消时统一终止，避免后台写入者残留。
     const child=spawn(program,args,{cwd:path.resolve(directory,options.cwd??'.'),env:{...process.env,...options.env},stdio:options.stdio==='pipe'?['ignore','pipe','pipe']:'inherit'});
     let stdout='',stderr='';child.stdout?.on('data',value=>stdout+=value);child.stderr?.on('data',value=>stderr+=value);
     const abort=()=>child.kill('SIGTERM');signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
     const cleanup=()=>signal.removeEventListener('abort',abort);
     child.once('error',error=>{cleanup();reject(error)});
     child.once('close',(code)=>{cleanup();if(signal.aborted){reject(signal.reason);return}const result={code:code??1,stdout,stderr};if(result.code&&!options.allowFailure)reject(Error(`${program} 退出 ${result.code}: ${stderr}`));else resolve(result)});
    });
   }
  };
  await config.init(ctx);controller.signal.throwIfAborted();
 }else throw Error('Invalid SPM package action');
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(error=>{process.stderr.write(String(error)+'\n');process.exitCode=1});
