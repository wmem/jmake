import {access,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
export interface GccOptions {
 path?:string;prefix?:string;cc?:string;cxx?:string;ar?:string;sysroot?:string;
 env?:Record<string,string>;flags?:string[];cflags?:string[];cxxflags?:string[];asflags?:string[];ldflags?:string[];
 abi?:string|Record<string,string>;[key:string]:any;
}
export function gcc(options:GccOptions={}):GccOptions {return {...options,kind:'gcc'}}
const identities=new Map<string,Promise<{target:string;version:string}>>();
export async function locate(tool:string,project:string,env:Record<string,string>):Promise<string> {
 const candidates=tool.includes('/')?[path.resolve(project,tool)]:(env.PATH??process.env.PATH??'').split(path.delimiter).map(dir=>path.resolve(project,dir,tool));
 for(const candidate of candidates)try {await access(candidate,1);return await realpath(candidate)}catch{}
 throw new Error(`GCC tool not found: ${tool}; searched ${candidates.join(', ')}`);
}
export async function tools(options:GccOptions,project:string,needCxx:boolean,needArchive:boolean,environment:Record<string,string>) {
 const env={...options.env,...environment};
 const command=(key:'cc'|'cxx'|'ar',base:string)=>options[key]??(options.path?path.join(path.resolve(project,options.path),(options.prefix??'')+base):(options.prefix??'')+base);
 const cc=await locate(command('cc','gcc'),project,env);
 const cxx=needCxx?await locate(command('cxx','g++'),project,env):undefined;
 const ar=needArchive?await locate(command('ar','ar'),project,env):undefined;
 const s=await stat(cc);const key=cc+':'+s.mtimeMs+':'+s.size+':'+JSON.stringify(env);
 let identity=identities.get(key);
 if(!identity) {
  const query=(args:string[])=>new Promise<string>((resolve,reject)=>execFile(cc,args,{cwd:project,env:{...process.env,...env}},(error,stdout)=>error?reject(new Error(`Cannot query GCC ${cc}: ${error.message}`)):resolve(stdout.trim())));
  identity=Promise.all([query(['-dumpmachine']),query(['-dumpfullversion'])]).then(([target,version])=>({target,version}));identities.set(key,identity);
 }
 return {cc,cxx,ar,env,...await identity};
}
