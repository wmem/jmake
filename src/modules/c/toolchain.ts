import {stat,realpath} from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {resolveCommand,locate,type ToolCommand} from './command.js';
export {locate} from './command.js';
export type {ToolCommand};
export interface GccOptions {
 path?:string;prefix?:string;cc?:ToolCommand;cxx?:ToolCommand;ar?:ToolCommand;sysroot?:string;
 env?:Record<string,string>;flags?:string[];cflags?:string[];cxxflags?:string[];asflags?:string[];ldflags?:string[];
 abi?:string|Record<string,string>;[key:string]:any;
}
export type ClangOptions=GccOptions;
export function gcc(options:GccOptions={}):GccOptions {return {...options,kind:'gcc'}}
export function clang(options:ClangOptions={}):ClangOptions {return {...options,kind:'clang'}}
const identities=new Map<string,Promise<{target:string;version:string}>>();
/** 跟踪命令显式命名的工具/脚本；包装器内部读取的其他输入由工程声明。 */
async function commandInputs(argv:string[],project:string,env:Record<string,string>):Promise<string[]>{
 const inputs=[argv[0]];
 for(const argument of argv.slice(1)){
  if(!argument||argument.startsWith('-')||argument.includes('='))continue;
  let file:string|undefined;
  try{const candidate=path.resolve(project,argument);if((await stat(candidate)).isFile())file=await realpath(candidate);}catch{}
  if(!file)try{file=await locate(argument,project,env);}catch{}
  if(file&&(await stat(file)).isFile())inputs.push(file);
 }
 return [...new Set(inputs)];
}
// 只把目标选择参数带入身份查询，排除编译输出、源文件和其他阶段参数。
export function targetFlags(flags:readonly string[]):string[]{
 const result:string[]=[];
 for(let i=0;i<flags.length;i++){
  const flag=flags[i];
  if(['-target','--target','-arch','--sysroot','-isysroot'].includes(flag)){if(!flags[i+1])throw Error(`Missing value for ${flag}`);result.push(flag,flags[++i]);}
  else if(/^(--target=|--sysroot=|-m(?:arch|cpu|abi|float-abi|fpu)=|-m32$|-m64$|-mthumb$|-marm$)/.test(flag))result.push(flag);
 }
 return result;
}
export async function tools(options:GccOptions,project:string,needCxx:boolean,needArchive:boolean,environment:Record<string,string>,flags:string[]=[],queryCxx=false){
 const env={...options.env,...environment},isClang=options.kind==='clang',family=isClang?'Clang':'GCC';
 const command=(key:'cc'|'cxx'|'ar',base:string)=>options[key]??(options.path?path.join(path.resolve(project,options.path),(options.prefix??'')+base):(options.prefix??'')+base);
 const ccCommand=await resolveCommand(command('cc',isClang?'clang':'gcc'),project,env,family);
 const cxxCommand=needCxx?await resolveCommand(command('cxx',isClang?'clang++':'g++'),project,env,family):undefined;
 // realpath 会把 clang++ 解析成 clang，显式保留 C++ driver 语义。
 if(isClang&&cxxCommand)cxxCommand.push('--driver-mode=g++');
 const arCommand=needArchive?await resolveCommand(command('ar','ar'),project,env,family):undefined;
 const [ccInputs,cxxInputs,arInputs]=await Promise.all([commandInputs(ccCommand,project,env),cxxCommand?commandInputs(cxxCommand,project,env):[],arCommand?commandInputs(arCommand,project,env):[]]);
 const driver=queryCxx?cxxCommand!:ccCommand,selected=targetFlags(flags);
 const states=await Promise.all((queryCxx?cxxInputs:ccInputs).map(async file=>{const s=await stat(file,{bigint:true});return [file,String(s.mtimeNs),String(s.ctimeNs),String(s.size)];}));
 const key=JSON.stringify([options.kind??'gcc',project,driver,states,selected,env]);
 let identity=identities.get(key);
 if(!identity){
  const query=(args:string[])=>new Promise<string>((resolve,reject)=>execFile(driver[0],[...driver.slice(1),...selected,...args],{cwd:project,env:{...process.env,...env}},(error,stdout)=>error?reject(new Error(`Cannot query ${family} ${ccCommand.join(' ')}: ${error.message}`)):resolve(stdout.trim())));
  identity=Promise.all([query(['-dumpmachine']),query([isClang?'--version':'-dumpfullversion'])]).then(([target,version])=>({target,version:isClang?version.split('\n')[0]:version}));
  identities.set(key,identity);identity.catch(()=>identities.delete(key));
 }
 return {cc:ccCommand[0],cxx:cxxCommand?.[0],ar:arCommand?.[0],ccCommand,cxxCommand,arCommand,ccInputs,cxxInputs,arInputs,env,...await identity};
}
